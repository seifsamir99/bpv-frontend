import React, { useEffect, useMemo, useState } from 'react';
import {
  HiInbox, HiDownload, HiRefresh, HiTrash, HiExclamation, HiCheck,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import useMaterialRequests from '../hooks/useMaterialRequests';
import { downloadMaterialListPdf } from '../services/materialRequestsApi';

// Material Requests: what site engineers sent from their /materials/<token>
// link. The office sends the material list (plain PDF, no letterhead, no
// prices) to suppliers for a quotation, then makes the LPO on /lpo from the
// quote as usual. See directives/material_requests.md.

const STATUSES = [
  { id: 'new', label: 'New', cls: 'bg-blue-100 text-blue-700' },
  { id: 'sent', label: 'Sent to supplier', cls: 'bg-amber-100 text-amber-700' },
  { id: 'done', label: 'Done', cls: 'bg-emerald-100 text-emerald-700' },
  { id: 'rejected', label: 'Rejected', cls: 'bg-rose-100 text-rose-700' },
];
const STATUS_OF = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

const when = (iso) => new Date(iso).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

function StatusPill({ status }) {
  const s = STATUS_OF[status] || STATUS_OF.new;
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}

// One request, editable. Edits are local until "Save"; the PDF button saves
// first so the supplier always gets what the screen shows.
function RequestDetail({ request, onSave, onDelete }) {
  const init = () => ({
    qty: Object.fromEntries(request.items.map((i) => [i.id, String(i.qty)])),
    brand: Object.fromEntries(request.items.map((i) => [i.id, i.brand || ''])),
    removed: new Set(),
    status: request.status,
    lpoNumber: request.lpoNumber || '',
    officeNote: request.officeNote || '',
  });
  const [form, setForm] = useState(init);
  const [ticked, setTicked] = useState(() => new Set(request.items.map((i) => i.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setForm(init());
    setTicked(new Set(request.items.map((i) => i.id)));
    setError(null);
  }, [request.id, request.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const kept = request.items.filter((i) => !form.removed.has(i.id));
  const dirty = form.status !== request.status
    || form.lpoNumber !== (request.lpoNumber || '')
    || form.officeNote !== (request.officeNote || '')
    || form.removed.size > 0
    || request.items.some((i) => parseFloat(form.qty[i.id]) !== Number(i.qty))
    || request.items.some((i) => form.brand[i.id].trim() !== (i.brand || ''));

  const changes = () => {
    const c = { status: form.status, lpoNumber: form.lpoNumber, officeNote: form.officeNote };
    const itemsChanged = form.removed.size > 0
      || request.items.some((i) => parseFloat(form.qty[i.id]) !== Number(i.qty))
      || request.items.some((i) => form.brand[i.id].trim() !== (i.brand || ''));
    if (itemsChanged) {
      c.items = kept.map((i) => ({ id: i.id, qty: parseFloat(form.qty[i.id]), brand: form.brand[i.id].trim() }));
    }
    return c;
  };

  const validate = () => {
    if (!kept.length) return 'A request needs at least one item. Use Delete to drop the whole request.';
    const bad = kept.find((i) => !(parseFloat(form.qty[i.id]) > 0));
    return bad ? `Enter a quantity for "${bad.description}".` : null;
  };

  const save = async () => {
    const v = validate();
    if (v) { setError(v); return false; }
    setBusy(true);
    setError(null);
    try {
      await onSave(request.id, changes());
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pdf = async () => {
    const ids = kept.filter((i) => ticked.has(i.id)).map((i) => i.id);
    if (!ids.length) { setError('Tick at least one item for the PDF.'); return; }
    if (dirty && !(await save())) return;
    setBusy(true);
    try {
      await downloadMaterialListPdf(request.id, request.requestNo, ids);
      // The list is going to a supplier: a New request becomes "Sent to supplier"
      // (change it back from the dropdown if it was only a look).
      if (request.status === 'new' && form.status === 'new') await onSave(request.id, { status: 'sent' });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleTick = (id) => setTicked((t) => {
    const n = new Set(t);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const allTicked = kept.length > 0 && kept.every((i) => ticked.has(i.id));

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      <div className="p-5 border-b border-slate-100">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-800">{request.requestNo}</h2>
            <p className="text-sm text-slate-500">
              {request.engineerName} · <span className="font-medium text-slate-700">{request.site}</span> · {when(request.createdAt)}
            </p>
          </div>
          <StatusPill status={request.status} />
        </div>
        {request.note && (
          <p className="mt-3 text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
            <span className="font-semibold">Engineer's note:</span> {request.note}
          </p>
        )}
      </div>

      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
          <tr>
            <th className="w-10 px-3 py-2 text-center">
              <input type="checkbox" checked={allTicked} title="Tick all for the PDF"
                onChange={() => setTicked(allTicked ? new Set() : new Set(kept.map((i) => i.id)))} />
            </th>
            <th className="px-3 py-2 text-left">Description</th>
            <th className="px-3 py-2 text-left w-24">Unit</th>
            <th className="px-3 py-2 text-right w-28">Qty</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {kept.map((i) => (
            <tr key={i.id} className={ticked.has(i.id) ? '' : 'opacity-50'}>
              <td className="px-3 py-2 text-center">
                <input type="checkbox" checked={ticked.has(i.id)} onChange={() => toggleTick(i.id)} />
              </td>
              <td className="px-3 py-2 text-slate-800">
                {i.description}
                {i.addedByEngineer && (
                  <span title="The engineer typed this in; it was added to the Materials Library. Check its name and category on /materials."
                    className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">new: added to library</span>
                )}
                {!i.inLibrary && (
                  <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">not in library</span>
                )}
                <input className="mt-1 block w-56 max-w-full text-xs px-2 py-1 border border-slate-200 rounded focus:border-blue-400 outline-none"
                  placeholder="Brand (optional, goes on the PDF)" value={form.brand[i.id] ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, brand: { ...f.brand, [i.id]: e.target.value } }))} />
              </td>
              <td className="px-3 py-2 text-slate-600">{i.unit || '—'}</td>
              <td className="px-3 py-2 text-right">
                <input className="input-field text-right !py-1 w-24 ml-auto" inputMode="decimal"
                  value={form.qty[i.id] ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, qty: { ...f.qty, [i.id]: e.target.value.replace(/[^0-9.]/g, '') } }))} />
              </td>
              <td className="px-2 py-2 text-center">
                <button type="button" title="Remove from this request"
                  onClick={() => setForm((f) => ({ ...f, removed: new Set([...f.removed, i.id]) }))}
                  className="p-1.5 text-slate-300 hover:text-red-600 hover:bg-red-50 rounded">
                  <HiTrash className="w-4 h-4" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {form.removed.size > 0 && (
        <p className="px-5 py-2 text-xs text-slate-500">
          {form.removed.size} item{form.removed.size === 1 ? '' : 's'} removed (not saved yet).{' '}
          <button type="button" className="text-blue-600 underline"
            onClick={() => setForm((f) => ({ ...f, removed: new Set() }))}>Undo</button>
        </p>
      )}

      <div className="p-5 border-t border-slate-100 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={pdf} disabled={busy} className="btn-gradient-blue flex items-center gap-2 disabled:opacity-50">
            <HiDownload className="w-5 h-5" />
            Material list PDF ({kept.filter((i) => ticked.has(i.id)).length} items)
          </button>
          <span className="text-xs text-slate-500">Plain list for the supplier: no letterhead, no prices. Untick lines to split between suppliers.</span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="input-label">Status</label>
            <select className="input-field" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="input-label">LPO no. (once ordered)</label>
            <input className="input-field" placeholder="e.g. LPO-1730" value={form.lpoNumber}
              onChange={(e) => setForm((f) => ({ ...f, lpoNumber: e.target.value }))} />
          </div>
          <div>
            <label className="input-label">Office note (engineer doesn't see it)</label>
            <input className="input-field" placeholder="e.g. sent to Vialli + Danube" value={form.officeNote}
              onChange={(e) => setForm((f) => ({ ...f, officeNote: e.target.value }))} />
          </div>
        </div>

        {error && (
          <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
            <HiExclamation className="w-4 h-4 flex-shrink-0" /> {error}
          </p>
        )}

        <div className="flex items-center justify-between">
          <button type="button" disabled={busy}
            onClick={() => window.confirm(`Delete ${request.requestNo} completely? The engineer will no longer see it either.`) && onDelete(request.id)}
            className="text-sm text-slate-400 hover:text-red-600 flex items-center gap-1">
            <HiTrash className="w-4 h-4" /> Delete request
          </button>
          <div className="flex items-center gap-3">
            {savedFlash && <span className="text-sm text-emerald-600 flex items-center gap-1"><HiCheck className="w-4 h-4" /> Saved</span>}
            {dirty && (
              <button type="button" className="text-sm text-slate-500 hover:text-slate-700"
                onClick={() => setForm(init())} disabled={busy}>Discard</button>
            )}
            <button type="button" onClick={save} disabled={busy || !dirty}
              className="btn-gradient-purple disabled:opacity-40">
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MaterialRequestsPage() {
  const mr = useMaterialRequests();
  const [selectedId, setSelectedId] = useState(null);
  const selected = useMemo(
    () => mr.requests.find((r) => r.id === selectedId) || mr.requests[0] || null,
    [mr.requests, selectedId],
  );

  const tabs = [...STATUSES, { id: '', label: 'All' }];

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader
        title="Material Requests"
        subtitle="What site engineers asked for. Send the list to suppliers for prices, then make the LPO."
        icon={HiInbox}
        onAction={mr.reload}
        actionLabel="Refresh"
        actionIcon={HiRefresh}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-wrap gap-2 mb-4">
          {tabs.map((t) => {
            const n = t.id ? mr.counts[t.id] : Object.values(mr.counts).reduce((a, b) => a + b, 0);
            return (
              <button key={t.id || 'all'} type="button" onClick={() => { mr.setStatus(t.id); setSelectedId(null); }}
                className={`px-3 py-1.5 rounded-full text-sm border ${mr.status === t.id
                  ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-slate-400'}`}>
                {t.label} <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>

        {mr.error && <p className="mb-4 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{mr.error}</p>}

        {mr.loading && !mr.requests.length ? (
          <p className="text-slate-500">Loading…</p>
        ) : !mr.requests.length ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
            {mr.status === 'new'
              ? 'No new requests. Engineers send them from their material request link (switch it on per person on the Employees page).'
              : 'Nothing here.'}
          </div>
        ) : (
          <div className="grid lg:grid-cols-[22rem_1fr] gap-4 items-start">
            <ul className="bg-white rounded-xl shadow-sm border border-slate-200 divide-y divide-slate-100 lg:max-h-[75vh] overflow-y-auto">
              {mr.requests.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 ${selected?.id === r.id ? 'bg-blue-50 border-l-4 border-blue-500' : 'border-l-4 border-transparent'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">{r.requestNo}</span>
                      <StatusPill status={r.status} />
                    </div>
                    <p className="text-sm text-slate-600">{r.engineerName} · {r.site}</p>
                    <p className="text-xs text-slate-400">
                      {when(r.createdAt)} · {r.items.length} item{r.items.length === 1 ? '' : 's'}
                      {r.lpoNumber ? ` · ${r.lpoNumber}` : ''}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            {selected && (
              <RequestDetail
                key={selected.id}
                request={selected}
                onSave={mr.save}
                onDelete={async (id) => { await mr.remove(id); setSelectedId(null); }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
