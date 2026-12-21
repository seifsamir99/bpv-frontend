import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HiTruck, HiUpload, HiX, HiPlus, HiSearch, HiChevronLeft, HiChevronRight } from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import useDeliveryOrders from '../hooks/useDeliveryOrders';
import {
  uploadScan, matchLines, updateOrder, deleteOrder, rereadOrder, setLpoClosed, pageUrl,
} from '../services/deliveryOrdersApi';

// Delivery Orders: suppliers' signed delivery notes with their scan, and what is
// still to come on each LPO. Only checked ones count as delivered; every figure
// is worked out by the server. See directives/delivery_orders.md.

const dmy = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const qty = (n) => (n === null || n === undefined ? '-' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 }));
const shortLpo = (n) => (n ? `LPO ${n.replace(/^LPO-(\d{4}-)?/, '')}` : 'No LPO');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const PLAIN = 'px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-700 hover:border-slate-400 disabled:opacity-40';
const DARK = 'px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-700 disabled:opacity-40';

// ---------------------------------------------------------------------------
// One delivery order: the scan beside what it says
// ---------------------------------------------------------------------------
const toForm = (o) => ({
  supplier: o.supplier, supplierTrn: o.supplierTrn, doNo: o.doNo, reference: o.reference, doDate: o.doDate,
  receivedDate: o.receivedDate, lpoNumber: o.lpoNumber, site: o.site, note: o.note, officeNote: o.officeNote,
  lines: o.lines.map((l) => ({ ...l })),
});

function Scan({ pageIds }) {
  const [page, setPage] = useState(0);
  if (!pageIds.length) return <p className="p-6 text-sm text-slate-500">No scan on this one.</p>;
  const i = Math.min(page, pageIds.length - 1);
  return (
    <div>
      {pageIds.length > 1 && (
        <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-600">
          <button type="button" aria-label="Previous page" disabled={i === 0} onClick={() => setPage(i - 1)}
            className="p-1 disabled:opacity-30"><HiChevronLeft className="w-5 h-5" /></button>
          Page {i + 1} of {pageIds.length}
          <button type="button" aria-label="Next page" disabled={i === pageIds.length - 1} onClick={() => setPage(i + 1)}
            className="p-1 disabled:opacity-30"><HiChevronRight className="w-5 h-5" /></button>
        </div>
      )}
      <a href={pageUrl(pageIds[i])} target="_blank" rel="noreferrer" title="Open full size">
        <img src={pageUrl(pageIds[i])} alt={`Delivery order, page ${i + 1}`} className="w-full" />
      </a>
    </div>
  );
}

function Field({ label, children, wide }) {
  return <label className={`block ${wide ? 'col-span-2' : ''}`}><span className="input-label">{label}</span>{children}</label>;
}

function Detail({ order, sites, lpos, onClose, onChanged, onOpen }) {
  const [form, setForm] = useState(() => toForm(order));
  const [dirty, setDirty] = useState(false);
  const [lpo, setLpo] = useState(null);      // the match result for the LPO typed in the form
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const lpoChanged = useRef(false);
  const reading = order.aiStatus === 'pending';

  useEffect(() => {
    setForm(toForm(order));
    setDirty(false);
    setError(null);
    lpoChanged.current = false;
  }, [order.id, order.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Compare the items with the LPO whenever either changes.
  const lineText = JSON.stringify(form.lines.map((l) => [l.itemCode, l.description, l.unit]));
  useEffect(() => {
    if (!form.lpoNumber.trim()) {
      setLpo(null);
      return undefined;
    }
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const res = await matchLines(form.lpoNumber, form.lines);
        if (!alive) return;
        setLpo(res);
        if (lpoChanged.current) {
          lpoChanged.current = false;
          const keys = new Set(res.lpoLines.map((l) => l.key));
          setForm((f) => ({
            ...f,
            lines: f.lines.map((l, i) => ({
              ...l, lpoItemKey: keys.has(l.lpoItemKey) ? l.lpoItemKey : res.lines[i]?.autoKey || null,
            })),
          }));
        }
      } catch (err) { if (alive) setError(err.message); }
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [form.lpoNumber, lineText]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key, value) => {
    if (key === 'lpoNumber') lpoChanged.current = true;
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };
  const setLine = (i, changes) => set('lines', form.lines.map((l, j) => (j === i ? { ...l, ...changes } : l)));
  const text = (key, props = {}) => (
    <input className="input-field" value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
  );

  const close = () => {
    if (dirty && !window.confirm('Close without saving your changes?')) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  });

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try { await fn(); await onChanged(); return true; } catch (err) {
      setError(err.message);
      return false;
    } finally { setBusy(false); }
  };
  const save = () => run(() => updateOrder(order.id, form));
  const check = async () => {
    const changes = dirty ? { ...form, checked: true } : { checked: true };
    const ok = await run(async () => {
      try { await updateOrder(order.id, changes); } catch (err) {
        if (!err.needsConfirm || !window.confirm(`${err.message}\n\nCheck it anyway?`)) throw err;
        await updateOrder(order.id, { ...changes, confirmDuplicate: true });
      }
    });
    if (ok) onClose();
  };
  const remove = async () => {
    if (!window.confirm('Delete this delivery order and its scan? This cannot be undone.')) return;
    if (await run(() => deleteOrder(order.id))) onClose();
  };

  const options = lpo?.lpoLines || [];
  const nameOf = (key) => options.find((l) => l.key === key)?.description;

  return (
    <div className="fixed inset-0 z-[10000] bg-white flex flex-col" role="dialog" aria-label="Delivery order">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-200">
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-slate-900 truncate">
            {order.supplier || 'Supplier not known yet'}{(order.doNo || order.reference) && ` · ${order.doNo || order.reference}`}
          </h2>
          <p className="text-sm text-slate-500">
            {order.checked ? 'Checked' : 'To check'} · {order.addedBy === 'employee' ? `sent by ${order.sentBy}` : 'added by the office'} {dmy(order.createdAt)}
          </p>
        </div>
        <button type="button" onClick={close} aria-label="Close" className="p-2 text-slate-500 hover:text-slate-900"><HiX className="w-5 h-5" /></button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden lg:grid lg:grid-cols-2">
        <div className="bg-slate-100 lg:overflow-y-auto"><Scan key={order.id} pageIds={order.pageIds} /></div>

        <div className="lg:overflow-y-auto border-l border-slate-200">
          <fieldset disabled={reading || busy} className="p-5 space-y-5 min-w-0">
            {reading && <p className="text-sm text-slate-600">Reading the paper. The details appear here in a moment.</p>}
            {order.aiStatus === 'failed' && <p className="text-sm text-rose-700">{order.aiError}</p>}
            {order.aiNotes && <p className="text-sm text-amber-800">Read from the paper: {order.aiNotes}</p>}
            {order.duplicateOf.length > 0 && (
              <p className="text-sm text-rose-700">
                This number from this supplier is filed twice.{' '}
                <button type="button" className="underline" onClick={() => !dirty && onOpen(order.duplicateOf[0])}>Open the other one</button>
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Supplier" wide>{text('supplier')}</Field>
              <Field label="DO number">{text('doNo')}</Field>
              <Field label="Other reference (job no.)">{text('reference')}</Field>
              <Field label="DO date">{text('doDate', { type: 'date' })}</Field>
              <Field label="Received on">{text('receivedDate', { type: 'date' })}</Field>
              <Field label="LPO">
                {text('lpoNumber', { list: 'do-lpos', placeholder: 'None' })}
                <datalist id="do-lpos">
                  {lpos.map((l) => <option key={l.number} value={l.number}>{l.supplier} {dmy(l.date)}</option>)}
                </datalist>
              </Field>
              <Field label="Site">
                <select className="input-field" value={form.site} onChange={(e) => set('site', e.target.value)}>
                  <option value="">Not set</option>
                  {[...new Set([...sites, form.site].filter(Boolean))].map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              {lpo && (
                <p className="col-span-2 -mt-1 text-sm text-slate-500">
                  {lpo.found ? `${lpo.lpoNumber}, ${lpo.supplier}` : `${form.lpoNumber} is not in LPO History, so there is nothing to compare with.`}
                </p>
              )}
              {(order.addedBy === 'employee' || form.note) && <Field label="Engineer's note" wide>{text('note')}</Field>}
              <Field label="Office note" wide>{text('officeNote')}</Field>
            </div>

            <div>
              <p className="font-medium text-slate-900 mb-1">Items</p>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {form.lines.map((l, i) => {
                  const hint = !l.lpoItemKey && lpo?.lines[i]?.suggestedKey;
                  return (
                    <li key={i} className="py-3 space-y-2">
                      <div className="flex gap-2">
                        <input aria-label="Description" className="input-field flex-1 min-w-0" value={l.description}
                          onChange={(e) => setLine(i, { description: e.target.value })} />
                        <input aria-label="Quantity" inputMode="decimal" className="input-field !w-24 text-right tabular-nums" value={l.qty}
                          onChange={(e) => setLine(i, { qty: e.target.value })} />
                        <input aria-label="Unit" className="input-field !w-20" value={l.unit}
                          onChange={(e) => setLine(i, { unit: e.target.value })} />
                        <button type="button" aria-label="Remove item" className="text-slate-400 hover:text-rose-600"
                          onClick={() => set('lines', form.lines.filter((_, j) => j !== i))}><HiX className="w-4 h-4" /></button>
                      </div>
                      {lpo?.found && (
                        <select aria-label="LPO line" value={nameOf(l.lpoItemKey) ? l.lpoItemKey : ''}
                          onChange={(e) => setLine(i, { lpoItemKey: e.target.value || null })}
                          className={`input-field text-sm ${l.lpoItemKey ? '' : 'text-amber-800'}`}>
                          <option value="">Which LPO line is this? Not matched</option>
                          {options.map((o) => <option key={o.key} value={o.key}>{o.description} ({qty(o.ordered)} {o.unit})</option>)}
                        </select>
                      )}
                      {hint && (
                        <p className="text-sm text-slate-600">
                          Closest: {nameOf(hint)}.{' '}
                          <button type="button" className="text-blue-700 underline" onClick={() => setLine(i, { lpoItemKey: hint })}>Use it</button>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button type="button" className="mt-2 text-sm text-slate-700 flex items-center gap-1"
                onClick={() => set('lines', [...form.lines, { itemCode: '', description: '', unit: '', qty: '', lpoItemKey: null }])}>
                <HiPlus className="w-4 h-4" /> Add an item
              </button>
            </div>
          </fieldset>
        </div>
      </div>

      <div className="border-t border-slate-200 px-5 py-3">
        {error && <p className="text-sm text-rose-700 mb-2">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={remove} disabled={busy} className="px-3 py-2 text-sm text-rose-700 hover:underline">Delete</button>
          {!order.checked && order.pageIds.length > 0 && (
            <button type="button" disabled={busy || reading} className="px-3 py-2 text-sm text-slate-600 hover:underline"
              onClick={() => run(() => rereadOrder(order.id))}>Read again</button>
          )}
          <span className="flex-1" />
          <button type="button" onClick={save} disabled={busy || reading || !dirty} className={PLAIN}>Save</button>
          {order.checked
            ? <button type="button" onClick={() => run(() => updateOrder(order.id, { checked: false }))} disabled={busy} className={PLAIN}>Un-check</button>
            : <button type="button" onClick={check} disabled={busy || reading} className={DARK}>{dirty ? 'Save and mark checked' : 'Mark checked'}</button>}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------
function OrderRow({ o, onOpen }) {
  const reading = o.aiStatus === 'pending';
  const unmatched = o.lpoNumber && o.lines.some((l) => !l.lpoItemKey);
  return (
    <button type="button" onClick={() => onOpen(o.id)} className="w-full text-left py-3 px-1 flex items-center gap-4 hover:bg-slate-50">
      {o.pageIds.length
        ? <img src={pageUrl(o.pageIds[0], true)} alt="" loading="lazy" className="w-10 h-14 object-cover border border-slate-200 flex-shrink-0" />
        : <span className="w-10 h-14 border border-slate-200 flex-shrink-0" />}
      <span className="flex-1 min-w-0">
        <span className="block font-medium text-slate-900 truncate">
          {o.supplier || (reading ? 'Reading…' : 'Supplier not known')}
          {(o.doNo || o.reference) && <span className="font-normal text-slate-500"> · {o.doNo || o.reference}</span>}
        </span>
        <span className="block text-sm text-slate-500 truncate">
          {[plural(o.lines.length, 'item'), o.site, o.addedBy === 'employee' && `from ${o.sentBy}`, o.note && `"${o.note}"`].filter(Boolean).join(' · ')}
        </span>
        {(o.aiStatus === 'failed' || o.duplicateOf.length > 0 || (unmatched && !reading)) && (
          <span className="block text-sm">
            {o.aiStatus === 'failed' && !o.supplier && <span className="text-rose-700">Not read, type it in. </span>}
            {o.duplicateOf.length > 0 && <span className="text-rose-700">Filed twice. </span>}
            {unmatched && <span className="text-amber-800">Some items not matched to the LPO.</span>}
          </span>
        )}
      </span>
      <span className="text-right text-sm flex-shrink-0">
        <span className="block text-slate-700 tabular-nums">{dmy(o.receivedDate || o.doDate) || dmy(o.createdAt)}</span>
        <span className={`block ${o.lpoNumber ? 'text-slate-700' : 'text-slate-400'}`}>{shortLpo(o.lpoNumber)}</span>
      </span>
    </button>
  );
}

function Section({ title, orders, onOpen }) {
  if (!orders.length) return null;
  return (
    <section>
      <h2 className="text-sm font-medium text-slate-500 mb-1">{title} ({orders.length})</h2>
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {orders.map((o) => <OrderRow key={o.id} o={o} onOpen={onOpen} />)}
      </div>
    </section>
  );
}

function LpoBlock({ lpo, onOpen, onToggle }) {
  const [open, setOpen] = useState(!lpo.closed && !lpo.complete);
  const arrived = lpo.items.filter((i) => i.toCome === 0).length;
  return (
    <section className="border-t border-slate-300 pt-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-slate-900 hover:underline">{lpo.lpoNumber}</button>
        <span className="text-slate-700">{lpo.supplier}</span>
        <span className="text-sm text-slate-500">
          {dmy(lpo.lpoDate)} · {lpo.closed ? 'nothing more to come' : lpo.complete ? 'all delivered' : `${arrived} of ${plural(lpo.items.length, 'item')} complete`}
        </span>
        <span className="flex-1" />
        {!(lpo.complete && !lpo.closed) && (
          <button type="button" onClick={() => onToggle(lpo)} className="text-sm text-slate-600 underline">
            {lpo.closed ? 'Open it again' : 'Nothing more to come'}
          </button>
        )}
      </div>
      <p className="text-sm text-slate-500 mt-1">
        Deliveries:{' '}
        {lpo.orders.map((o, i) => (
          <React.Fragment key={o.id}>
            {i > 0 && ', '}
            <button type="button" className="underline text-slate-700" onClick={() => onOpen(o.id)}>{o.doNo || 'no number'}</button>
            {!o.checked && ' (to check)'}
          </React.Fragment>
        ))}
      </p>
      {open && (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 border-b border-slate-200">
                <th className="text-left font-medium py-1.5">Item</th><th className="text-left font-medium px-3">Unit</th>
                <th className="text-right font-medium px-3">Ordered</th><th className="text-right font-medium px-3">Delivered</th>
                <th className="text-right font-medium pl-3">To come</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lpo.items.map((it) => (
                <tr key={it.key} className="align-top">
                  <td className="py-1.5 text-slate-800">
                    {it.description}
                    {it.waiting > 0 && <span className="block text-amber-800">{qty(it.waiting)} more on a DO still to check</span>}
                    {it.unitNote && <span className="block text-amber-800">{it.unitNote}: the figures may not compare</span>}
                  </td>
                  <td className="px-3 py-1.5 text-slate-500">{it.unit}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{qty(it.ordered)}</td>
                  <td className={`px-3 py-1.5 text-right tabular-nums ${it.delivered ? 'text-slate-900' : 'text-slate-400'}`}>{qty(it.delivered)}</td>
                  <td className="pl-3 py-1.5 text-right tabular-nums font-medium">
                    {it.extra > 0 ? <span className="text-rose-700">{qty(it.extra)} extra</span>
                      : lpo.closed ? <span className="text-slate-400">{qty(it.toCome)}</span> : qty(it.toCome)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {lpo.unmatched.length > 0 && (
            <div className="text-sm text-amber-800 mt-2">
              On a DO but not matched to a line above:
              <ul>{lpo.unmatched.map((u, i) => (
                <li key={i}>
                  {qty(u.qty)} {u.unit} {u.description}{' '}
                  <button type="button" className="underline" onClick={() => onOpen(u.orderId)}>match it</button>
                </li>
              ))}</ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
export default function DeliveryOrdersPage() {
  const { data, lpos, reading, error, setError, reload } = useDeliveryOrders();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (...parts) => {
    const hay = parts.flat().join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const shown = useMemo(() => (data?.orders || []).filter((o) => has(
    o.supplier, o.doNo, o.reference, o.lpoNumber, o.site, o.note, o.officeNote, o.lines.map((l) => `${l.itemCode} ${l.description}`),
  )), [data, search]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownLpos = (lpos || []).filter((l) => has(l.lpoNumber, l.supplier, l.project,
    l.items.map((i) => i.description), l.orders.map((o) => o.doNo)));
  const open = data?.orders.find((o) => o.id === openId);

  const onFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try { await uploadScan(files); setTab('all'); setSearch(''); await reload(); } catch (err) { setError(err.message); } finally { setUploading(false); }
  };
  const toggleClosed = async (lpo) => {
    try { await setLpoClosed(lpo.lpoNumber, !lpo.closed); await reload(); } catch (err) { setError(err.message); }
  };

  return (
    <div className="min-h-screen bg-white">
      <PageHeader title="Delivery Orders" subtitle="Signed delivery notes, and what is still to come on each LPO" icon={HiTruck}
        onAction={() => !uploading && fileRef.current?.click()} actionLabel={uploading ? 'Uploading…' : 'Upload scan'} actionIcon={HiUpload} />
      <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple className="hidden" onChange={onFiles} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {error && (
          <p className="text-sm text-rose-700 flex gap-2"><span className="flex-1">{error}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setError(null)}><HiX className="w-4 h-4" /></button></p>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex gap-5" role="tablist">
            {[['all', 'All DOs'], ['lpo', 'By LPO']].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`pb-1 border-b-2 ${tab === k ? 'border-slate-900 text-slate-900 font-medium' : 'border-transparent text-slate-500'}`}>{label}</button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[220px]">
            <HiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input type="search" className="input-field" style={{ paddingLeft: '2.25rem' }} value={search}
              placeholder="Supplier, DO number, LPO or item" onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {(uploading || reading > 0) && (
          <p className="text-sm text-slate-600">{uploading ? 'Uploading the scan…' : `Reading ${plural(reading, 'page')}. You can leave this page; it carries on.`}</p>
        )}
        {!data && !error && <p className="text-slate-500">Loading…</p>}

        {data && tab === 'all' && (
          <>
            <Section title="To check" orders={shown.filter((o) => !o.checked)} onOpen={setOpenId} />
            <Section title="Checked" orders={shown.filter((o) => o.checked)} onOpen={setOpenId} />
            {!shown.length && (
              <p className="text-slate-500">{data.orders.length ? 'Nothing matches the search.' : 'No delivery orders yet. Upload a scan; one PDF can hold several.'}</p>
            )}
          </>
        )}

        {lpos && tab === 'lpo' && (
          <>
            <p className="text-sm text-slate-500">
              Counts only the DOs filed here and marked checked. Anything delivered before that still shows as to come.
            </p>
            {[...shownLpos].sort((a, b) => (a.closed || a.complete) - (b.closed || b.complete)).map((l) => (
              <LpoBlock key={`${l.lpoNumber}-${l.closed}`} lpo={l} onOpen={setOpenId} onToggle={toggleClosed} />
            ))}
            {!shownLpos.length && <p className="text-slate-500">{lpos.length ? 'Nothing matches the search.' : 'No delivery order has an LPO yet.'}</p>}
          </>
        )}
      </main>

      {open && (
        <Detail key={open.id} order={open} sites={data.sites} lpos={data.lpos} onClose={() => setOpenId(null)}
          onChanged={reload} onOpen={setOpenId} />
      )}
    </div>
  );
}
