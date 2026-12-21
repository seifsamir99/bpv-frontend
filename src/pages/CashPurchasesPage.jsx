import React, { useEffect, useMemo, useState } from 'react';
import {
  HiCash, HiCamera, HiCheck, HiTrash, HiPencil, HiExclamation, HiRefresh, HiDownload, HiPlus, HiSearch,
  HiX, HiChevronLeft, HiChevronRight, HiDocumentDuplicate, HiOutlineUser,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import SlideOutPanel from '../components/SlideOutPanel';
import useCashPurchases from '../hooks/useCashPurchases';
import {
  updateInvoice, deleteInvoice, rereadInvoice, addInvoice, addPhotos, addCash, bpvCandidates, addCheque,
  updateSource, deleteSource, photoUrl, downloadExport,
} from '../services/cashPurchasesApi';

// Cash Purchases: what the cash buyer (Ahmed) photographed on his phone, the
// money it was paid from, and what is still with him. Balances are worked out
// by the server from the records; nothing here is stored as a total.
// See directives/cash_purchases.md.

const aed = (n) => (n === null || n === undefined || n === ''
  ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const dmy = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const firstOfMonth = () => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)); };

// What the AI read the document as, and what was bought. Shown as plain text, editable in the panel.
const DOC_TYPES = [['tax_invoice', 'Tax invoice'], ['invoice', 'Invoice'], ['receipt', 'Receipt']];
const CATEGORIES = [['materials', 'Materials'], ['fuel', 'Fuel'], ['food', 'Food'], ['tools', 'Tools'],
  ['transport', 'Transport'], ['other', 'Other']];
const labelOf = (list, v) => list.find(([k]) => k === v)?.[1];
const kindLine = (inv) => {
  const parts = [labelOf(DOC_TYPES, inv.docType), labelOf(CATEGORIES, inv.category)].filter(Boolean);
  if (parts.length) return parts.join(' · ');
  return inv.aiStatus === 'pending' ? '' : 'Type not read';
};
const isPetty = (inv) => inv.kind === 'petty';
// Handed over by the supplier: nobody was paid by this person, so it is never counted as money.
const isSupplier = (inv) => inv.kind === 'supplier';

function Stat({ label, value, tone = 'slate', hint }) {
  const tones = { slate: 'text-slate-800', emerald: 'text-emerald-700', rose: 'text-rose-600', amber: 'text-amber-600' };
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${tones[tone]}`}>{value}</p>
      {hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Money sources
// ---------------------------------------------------------------------------
function SourceCard({ s, active, onSelect, onChanged, setError, repay }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const start = (e) => {
    e.stopPropagation();
    setForm({ amount: s.amount, date: s.date, givenBy: s.givenBy, note: s.note });
    setEditing(true);
  };
  const save = async () => {
    try {
      const changes = { amount: form.amount, date: form.date, note: form.note };
      if (s.kind === 'cash') changes.givenBy = form.givenBy;
      await updateSource(s.id, changes);
      setEditing(false);
      onChanged();
    } catch (err) { setError(err.message); }
  };
  const remove = async () => {
    if (repay) {
      if (!window.confirm(`Remove this repayment of AED ${aed(s.amount)}? It will count as owed again.`)) return;
    } else if (!window.confirm(`Remove ${s.label}?\n\nThe ${s.invoiceCount} item(s) paid from it stay, with no money source, and still count against what he holds.`)) return;
    try { await deleteSource(s.id); onChanged(); } catch (err) { setError(err.message); }
  };
  const leftTone = s.left < -0.005 ? 'text-rose-600' : s.left > 0.005 ? 'text-emerald-700' : 'text-slate-400';

  if (editing) {
    return (
      <div className="bg-white rounded-lg border border-blue-300 p-3 space-y-2">
        <p className="text-sm font-semibold text-slate-700">{s.label}</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="input-label">Amount</label>
            <input className="input-field" inputMode="decimal" value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Date</label>
            <input type="date" className="input-field" value={form.date || ''}
              onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
        </div>
        {s.kind === 'cash' && (
          <div>
            <label className="input-label">Given by</label>
            <input className="input-field" value={form.givenBy} onChange={(e) => setForm({ ...form, givenBy: e.target.value })} />
          </div>
        )}
        <div>
          <label className="input-label">Note</label>
          <input className="input-field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 text-sm rounded-lg bg-slate-100 text-slate-700">Cancel</button>
          <button type="button" onClick={save} className="btn-gradient-blue text-sm">Save</button>
        </div>
      </div>
    );
  }

  return (
    <div role="button" tabIndex={0} onClick={onSelect} onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      className={`rounded-lg border p-3 cursor-pointer transition-colors ${active ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate">
            {s.kind === 'cheque' ? <HiDocumentDuplicate className="inline w-4 h-4 mr-1 text-blue-500" /> : <HiCash className="inline w-4 h-4 mr-1 text-emerald-600" />}
            {s.label}
          </p>
          <p className="text-xs text-slate-500">
            {dmy(s.date) || 'no date'}{s.kind === 'cash' && s.addedBy === 'employee' ? ' · recorded by him' : ''}{s.note ? ` · ${s.note}` : ''}
          </p>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <button type="button" onClick={start} className="p-1 text-slate-400 hover:text-blue-600" title="Edit"><HiPencil className="w-4 h-4" /></button>
          <button type="button" onClick={(e) => { e.stopPropagation(); remove(); }} className="p-1 text-slate-400 hover:text-rose-600" title="Remove"><HiTrash className="w-4 h-4" /></button>
        </div>
      </div>
      {repay ? <p className="mt-1 font-semibold text-slate-800 tabular-nums">AED {aed(s.amount)}</p> : <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
        <div><p className="text-slate-500">Given</p><p className="font-semibold text-slate-700">{aed(s.amount)}</p></div>
        <div><p className="text-slate-500">Spent ({s.invoiceCount})</p><p className="font-semibold text-slate-700">{aed(s.covered)}</p></div>
        <div><p className="text-slate-500">Left</p><p className={`font-semibold ${leftTone}`}>{Math.abs(s.left) <= 0.005 ? 'Done' : aed(s.left)}</p></div>
      </div>}
    </div>
  );
}

function AddChequePanel({ employeeId, onAdded, onClose }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);
  const [amounts, setAmounts] = useState({});

  const search = async (query) => {
    setErr(null);
    setRows(null);
    try { setRows(await bpvCandidates(employeeId, query)); } catch (e) { setErr(e.message); setRows([]); }
  };
  useEffect(() => { search(''); }, [employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (r) => {
    const key = `${r.bpvNo}|${r.chequeNo}`;
    try {
      await addCheque(employeeId, { bpvNo: r.bpvNo, chequeNo: r.chequeNo, amount: amounts[key] ?? r.amount });
      setRows((list) => list.map((x) => (x === r ? { ...x, linked: true } : x)));
      onAdded();
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Tick the cheques that were given to him for buying. His salary cheques are left out. A cheque paid through
        someone else (e.g. Mohammed Hesham): search its cheque or BPV number. If only part of a cheque was his money,
        change the amount before adding.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); search(q); }} className="flex gap-2">
        <input className="input-field" placeholder="Cheque no. or BPV no." value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn-gradient-blue flex items-center gap-1"><HiSearch className="w-4 h-4" /> Find</button>
        {q && <button type="button" onClick={() => { setQ(''); search(''); }} className="px-3 rounded-lg bg-slate-100 text-sm">Suggested</button>}
      </form>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      {rows === null && <p className="text-sm text-slate-500">Loading…</p>}
      {rows && !rows.length && <p className="text-sm text-slate-500">No cheques found.</p>}
      <div className="space-y-2">
        {(rows || []).map((r) => {
          const key = `${r.bpvNo}|${r.chequeNo}`;
          return (
            <div key={key} className={`border rounded-lg p-3 ${r.linked ? 'bg-emerald-50 border-emerald-200' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">Cheque {r.chequeNo} · BPV {r.bpvNo} · {r.chequeDate}</p>
                  <p className="text-xs text-slate-600">{r.company}</p>
                  <p className="text-xs text-slate-500 line-clamp-2">{r.description}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {r.linked ? (
                    <span className="text-xs font-medium text-emerald-700 flex items-center gap-1"><HiCheck className="w-4 h-4" /> Added</span>
                  ) : (
                    <>
                      <input className="input-field w-28 text-right" inputMode="decimal" value={amounts[key] ?? r.amount}
                        onChange={(e) => setAmounts({ ...amounts, [key]: e.target.value })} title="Amount that was his" />
                      <button type="button" onClick={() => add(r)} className="btn-gradient-green text-sm">Add</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-end"><button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700">Close</button></div>
    </div>
  );
}

function AddCashPanel({ employeeId, onAdded, onClose, owed }) {
  const repay = owed !== undefined;      // paying back what they spent, not handing over a float
  const [form, setForm] = useState({ amount: owed > 0 ? String(owed) : '', givenBy: repay ? 'Office' : 'Manager', date: ymd(new Date()), note: '' });
  const [err, setErr] = useState(null);
  const save = async () => {
    try { await addCash(employeeId, form); onAdded(); onClose(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="space-y-3">
      <div><label className="input-label">Amount (AED)</label>
        <input className="input-field" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus /></div>
      <div><label className="input-label">Given by</label>
        <input className="input-field" value={form.givenBy} onChange={(e) => setForm({ ...form, givenBy: e.target.value })} /></div>
      <div><label className="input-label">Date</label>
        <input type="date" className="input-field" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
      <div><label className="input-label">Note</label>
        <input className="input-field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700">Cancel</button>
        <button type="button" onClick={save} className="btn-gradient-green">{repay ? 'Record repayment' : 'Add cash'}</button>
      </div>
    </div>
  );
}

function AddInvoicePanel({ employeeId, sources, onAdded, onClose }) {
  const [form, setForm] = useState({ total: '', sourceId: '', supplier: '', invoiceNo: '', note: '' });
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await addInvoice(employeeId, form, files); onAdded(); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">For a paper invoice he handed in, or invoices already spent before the app (one line with their total). The photo is optional.</p>
      <div><label className="input-label">Total paid (AED)</label>
        <input className="input-field" inputMode="decimal" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} autoFocus /></div>
      <div><label className="input-label">Paid from</label>
        <select className="input-field" value={form.sourceId} onChange={(e) => setForm({ ...form, sourceId: e.target.value })}>
          <option value="">No source</option>
          {sources.map((s) => <option key={s.id} value={s.id}>{s.label} (left {aed(s.left)})</option>)}
        </select></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="input-label">Supplier</label>
          <input className="input-field" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></div>
        <div><label className="input-label">Invoice no.</label>
          <input className="input-field" value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} /></div>
      </div>
      <div><label className="input-label">Note</label>
        <input className="input-field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
      <div><label className="input-label">Photo (optional)</label>
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...e.target.files])} className="text-sm" /></div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700">Cancel</button>
        <button type="button" onClick={save} disabled={busy} className="btn-gradient-blue">{busy ? 'Saving…' : 'Add invoice'}</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// One invoice: photos + editable fields
// ---------------------------------------------------------------------------
const FIELDS = [
  ['supplier', 'Supplier', 'text'], ['supplierTrn', 'Supplier TRN', 'text'], ['invoiceNo', 'Invoice no.', 'text'],
  ['invoiceDate', 'Invoice date', 'date'], ['invExVat', 'Ex-VAT (on invoice)', 'num'], ['invVat', 'VAT (on invoice)', 'num'],
  ['invTotal', 'Total (on invoice)', 'num'], ['amount', 'Amount counted', 'num'], ['site', 'Site', 'text'],
  ['officeNote', 'Office note', 'text'],
];

const PETTY_FIELDS = [
  ['paidTo', 'Given to', 'text'], ['purpose', 'What for', 'text'], ['amount', 'Amount', 'num'],
  ['invoiceDate', 'Date', 'date'], ['officeNote', 'Office note', 'text'],
];

function InvoiceDetail({ inv, sources, onChanged, onClose, setError, repay }) {
  const [page, setPage] = useState(0);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const petty = isPetty(inv);
  const supplier = isSupplier(inv);
  const fields = petty ? PETTY_FIELDS : supplier ? FIELDS.filter(([k]) => k !== 'amount') : FIELDS;
  useEffect(() => {
    const f = {};
    fields.forEach(([k]) => { f[k] = inv[k] ?? ''; });
    f.sourceId = inv.sourceId ?? '';
    if (!petty) { f.docType = inv.docType ?? ''; f.category = inv.category ?? ''; }
    setForm(f);
    setPage(0);
  }, [inv.id, inv.kind, inv.updatedAt, inv.aiStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (extra = {}) => {
    setSaving(true);
    try {
      const changes = { ...form, ...extra };
      if (changes.sourceId === '') changes.sourceId = null;
      await updateInvoice(inv.id, changes);
      onChanged();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  };
  const remove = async () => {
    const what = petty ? `this petty cash to ${inv.paidTo}` : 'this invoice';
    if (!window.confirm(`Delete ${what} (AED ${aed(inv.amount)}) and its photos?`)) return;
    try { await deleteInvoice(inv.id); onClose(); onChanged(); } catch (err) { setError(err.message); }
  };
  const setWhoPaid = async (kind) => {
    try { await updateInvoice(inv.id, { kind }); onChanged(); } catch (err) { setError(err.message); }
  };
  const reread = async () => { try { await rereadInvoice(inv.id); onChanged(); } catch (err) { setError(err.message); } };
  const morePhotos = async (e) => {
    if (!e.target.files?.length) return;
    try { await addPhotos(inv.id, e.target.files); onChanged(); } catch (err) { setError(err.message); }
  };
  const ids = inv.photoIds || [];
  const vatCheck = inv.invExVat !== null && inv.invVat !== null && inv.invTotal !== null
    && Math.abs(Number(inv.invExVat) + Number(inv.invVat) - Number(inv.invTotal)) > 0.05;

  return (
    <div className="space-y-4">
      {ids.length ? (
        <div>
          <a href={photoUrl(ids[page])} target="_blank" rel="noreferrer" title="Open full size">
            <img src={photoUrl(ids[page])} alt={`Invoice page ${page + 1}`} className="w-full rounded-lg border border-slate-200 bg-slate-50" />
          </a>
          <a href={`${photoUrl(ids[page])}?download=1&name=${encodeURIComponent(
               (petty ? ['petty_cash', inv.paidTo, `p${page + 1}`] : [inv.supplier || 'invoice', inv.invoiceNo, `p${page + 1}`])
                 .filter(Boolean).join('_'))}`}
             className="mt-2 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
            <HiDownload className="w-4 h-4" /> Download this photo
          </a>
          {ids.length > 1 && (
            <div className="flex items-center justify-center gap-3 mt-2 text-sm">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="p-1 disabled:opacity-30"><HiChevronLeft className="w-5 h-5" /></button>
              Page {page + 1} of {ids.length}
              <button type="button" disabled={page === ids.length - 1} onClick={() => setPage(page + 1)} className="p-1 disabled:opacity-30"><HiChevronRight className="w-5 h-5" /></button>
            </div>
          )}
        </div>
      ) : <p className="text-sm text-slate-500 bg-slate-50 rounded-lg p-4 text-center">{petty ? 'No paper attached' : 'No photo'}</p>}
      <label className="text-sm text-blue-600 cursor-pointer inline-flex items-center gap-1">
        <HiCamera className="w-4 h-4" /> Add a photo / page
        <input type="file" accept="image/*" multiple className="hidden" onChange={morePhotos} />
      </label>

      {petty ? (
        <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3 space-y-1">
          <p>Cash he handed someone at site, recorded {dmy(inv.createdAt)}. There is no invoice: it goes on the
            "Petty cash given" sheet, with no VAT.{inv.note ? ` His note: "${inv.note}"` : ''}</p>
        </div>
      ) : (
      <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3 space-y-1">
        <p>Sent {dmy(inv.createdAt)} by {inv.addedBy === 'office' ? 'the office' : 'phone'}. {supplier ? 'The supplier handed it over: nothing was paid by this person.' : <>Total typed: <b>AED {aed(inv.typedTotal)}</b>.</>}{inv.note ? ` Note: "${inv.note}"` : ''}</p>
        {inv.aiStatus === 'pending' && <p className="text-blue-600">Reading the invoice…</p>}
        {inv.aiStatus === 'failed' && <p className="text-rose-600">Could not read the photo: {inv.aiError}</p>}
        {inv.aiStatus === 'skipped' && <p className="text-slate-500">{inv.aiError || 'Not read by AI'}</p>}
        {inv.billedTo !== undefined && inv.aiStatus === 'done' && (
          <p>Billed to: <b>{inv.billedTo || 'blank / cash'}</b> · {inv.isTaxInvoice ? 'Tax invoice' : <span className="text-amber-700">Not a tax invoice</span>}</p>
        )}
        {inv.aiNotes && <p className="text-amber-700">AI note: {inv.aiNotes}</p>}
        {inv.mismatch && <p className="text-amber-700 font-medium">The invoice total ({aed(inv.invTotal)}) is not the amount counted ({aed(inv.amount)}).</p>}
        {vatCheck && <p className="text-amber-700">Ex-VAT + VAT does not add up to the invoice total.</p>}
        {inv.duplicate && <p className="text-rose-600 font-medium">Another invoice has the same supplier and number: possible duplicate.</p>}
      </div>
      )}

      {!petty && (
        <div>
          <label className="input-label" htmlFor="who-paid">Who paid?</label>
          <select id="who-paid" className="input-field" value={inv.kind} onChange={(e) => setWhoPaid(e.target.value)}>
            <option value="invoice">Paid by this person</option>
            <option value="supplier">Not paid: the supplier gave the invoice</option>
          </select>
        </div>
      )}
      {!supplier && !repay && <div>
        <label className="input-label">Paid from</label>
        <select className="input-field" value={form.sourceId ?? ''} onChange={(e) => setForm({ ...form, sourceId: e.target.value })}>
          <option value="">No source</option>
          {sources.map((s) => <option key={s.id} value={s.id}>{s.label} (left {aed(s.left)})</option>)}
        </select>
      </div>}
      {!petty && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="input-label">Type</label>
            <select className="input-field" value={form.docType ?? ''} onChange={(e) => setForm({ ...form, docType: e.target.value })}>
              <option value="">Not set</option>
              {DOC_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div>
            <label className="input-label">Category</label>
            <select className="input-field" value={form.category ?? ''} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Not set</option>
              {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([key, label, type]) => (
          <div key={key} className={['officeNote', 'purpose', 'paidTo'].includes(key) ? 'col-span-2' : ''}>
            <label className="input-label">{label}</label>
            <input className="input-field" type={type === 'date' ? 'date' : 'text'} inputMode={type === 'num' ? 'decimal' : undefined}
              value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
          </div>
        ))}
      </div>
      {!petty && <p className="text-xs text-slate-500">{supplier ? 'No money is counted for this one.' : repay ? '"Amount counted" is what the company owes back. It starts as the total they typed.' : '"Amount counted" is what comes off his money. It starts as what he typed.'} Only tax invoices go on the VAT claim sheet.</p>}

      <div className="flex flex-wrap gap-2 justify-between pt-2 border-t border-slate-200">
        <div className="flex gap-2">
          <button type="button" onClick={remove} className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 text-sm flex items-center gap-1"><HiTrash className="w-4 h-4" /> Delete</button>
          {ids.length > 0 && !petty && (
            <button type="button" onClick={reread} className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm flex items-center gap-1" title="Fill the empty fields again from the photo">
              <HiRefresh className="w-4 h-4" /> Read again
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => save()} className="btn-gradient-blue text-sm">Save</button>
          <button type="button" disabled={saving} onClick={() => save({ checked: !inv.checked })}
            className={inv.checked ? 'px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm' : 'btn-gradient-green text-sm'}>
            {inv.checked ? 'Un-check' : 'Save + mark checked'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function CashPurchasesPage() {
  const cp = useCashPurchases();
  const { data } = cp;
  const [sourceFilter, setSourceFilter] = useState(null);   // null = all, 'none' = without source, or id
  const [show, setShow] = useState('all');                   // all | unchecked | flagged
  const [openId, setOpenId] = useState(null);
  const [panel, setPanel] = useState(null);                  // cheque | cash | invoice
  const [range, setRange] = useState({ from: firstOfMonth(), to: ymd(new Date()) });

  useEffect(() => { setSourceFilter(null); setOpenId(null); }, [cp.employeeId]);

  // Start the download range at his earliest invoice, so an invoice dated last month is not left out.
  const earliest = useMemo(() => {
    const days = (data?.invoices || []).map((i) => i.invoiceDate || (i.createdAt ? ymd(new Date(i.createdAt)) : null)).filter(Boolean);
    return days.length ? days.reduce((a, b) => (a < b ? a : b)) : null;
  }, [data]);
  useEffect(() => {
    setRange({ from: earliest && earliest < firstOfMonth() ? earliest : firstOfMonth(), to: ymd(new Date()) });
  }, [cp.employeeId, earliest]);

  const invoices = useMemo(() => {
    let list = data?.invoices || [];
    if (sourceFilter === 'none') list = list.filter((i) => i.sourceId === null && !isSupplier(i));
    else if (sourceFilter !== null) list = list.filter((i) => i.sourceId === sourceFilter);
    if (show === 'unchecked') list = list.filter((i) => !i.checked);
    if (show === 'flagged') list = list.filter((i) => i.mismatch || i.duplicate || i.aiStatus === 'failed');
    if (show === 'petty') list = list.filter(isPetty);
    return list;
  }, [data, sourceFilter, show]);

  const open = data?.invoices.find((i) => i.id === openId);
  const unchecked = data?.invoices.filter((i) => !i.checked).length || 0;
  const repay = data?.mode === 'repay';                       // pays himself and is paid back (staff page)
  const owed = repay ? Math.round(-data.totals.withHim * 100) / 100 : undefined;
  const noSource = repay ? 0 : data?.invoices.filter((i) => i.sourceId === null && !isSupplier(i)).length || 0;
  const pettyCount = data?.invoices.filter(isPetty).length || 0;
  const supplierCount = data?.invoices.filter(isSupplier).length || 0;
  const invoiceCount = (data?.invoices.length || 0) - pettyCount;
  const buyer = cp.buyers.find((b) => String(b.id) === String(cp.employeeId));

  const quickCheck = async (inv) => {
    try { await updateInvoice(inv.id, { checked: !inv.checked }); cp.reload(); } catch (err) { cp.setError(err.message); }
  };
  const download = async (kind) => {
    try { await downloadExport(cp.employeeId, kind, range.from, range.to); } catch (err) { cp.setError(err.message); }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader title="Cash Purchases" subtitle="Invoices sent from the phone, the money they came from, and what the company owes back" icon={HiCash} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {cp.error && (
          <div className="flex items-center gap-2 bg-rose-50 text-rose-700 rounded-lg p-3 text-sm">
            <HiExclamation className="w-5 h-5" /><span className="flex-1">{cp.error}</span>
            <button type="button" onClick={() => cp.setError(null)}><HiX className="w-4 h-4" /></button>
          </div>
        )}

        {!cp.loading && !cp.buyers.length && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-600">
            Nobody has a cash purchases link yet. On <b>Employees</b>, press the cash icon next to the person (e.g. Ahmed),
            then copy his link and send it to him.
          </div>
        )}

        {cp.buyers.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {cp.buyers.length > 1 ? (
              <select className="input-field w-auto" value={cp.employeeId} onChange={(e) => cp.setEmployeeId(e.target.value)}>
                {cp.buyers.map((b) => <option key={b.id} value={b.id}>{b.name}{b.unchecked ? ` (${b.unchecked} to check)` : ''}</option>)}
              </select>
            ) : <p className="font-semibold text-slate-800">{buyer?.name}</p>}
            {buyer && !buyer.enabled && data && !repay && <span className="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded-full">Link switched off</span>}
            <button type="button" onClick={cp.reload} className="p-2 text-slate-500 hover:text-blue-600" title="Refresh"><HiRefresh className="w-5 h-5" /></button>
          </div>
        )}

        {cp.loading && cp.employeeId && !data && <p className="text-slate-500">Loading…</p>}

        {data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {repay && (
                <>
                  <Stat label="Paid for the company" value={`AED ${aed(data.totals.spent)}`} hint={`${invoiceCount - supplierCount} paid · ${supplierCount} from suppliers`} />
                  <Stat label="Repaid" value={`AED ${aed(data.totals.given)}`} hint={`${data.sources.length} repayment${data.sources.length === 1 ? '' : 's'}`} />
                  <Stat label={owed < 0 ? 'Repaid too much' : 'Company owes'} value={`AED ${aed(Math.abs(owed))}`} tone={owed > 0.005 ? 'amber' : 'slate'}
                    hint={owed > 0.005 ? 'Not paid back yet' : 'Nothing to pay back'} />
                </>
              )}
              {!repay && <Stat label="Money given" value={`AED ${aed(data.totals.given)}`} hint={`${data.sources.length} cheques / cash`} />}
              {!repay && <Stat label="Spent" value={`AED ${aed(data.totals.spent)}`}
                hint={`${invoiceCount} invoice${invoiceCount === 1 ? '' : 's'} · ${pettyCount} petty cash`} />}
              {!repay && <Stat label="Still with him" value={`AED ${aed(data.totals.withHim)}`} tone={data.totals.withHim < 0 ? 'rose' : 'emerald'}
                hint={data.totals.withHim < 0 ? 'Invoices are more than the money recorded' : 'Should match the cash he holds'} />}
              <Stat label="To check" value={unchecked} tone={unchecked ? 'amber' : 'slate'} hint={noSource ? `${noSource} with no money source` : 'not ticked yet'} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Money */}
              <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 h-fit">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-semibold text-slate-800">{repay ? 'Repayments' : 'Money given'}</h2>
                  <div className="flex gap-1">
                    {!repay && <button type="button" onClick={() => setPanel('cheque')} className="px-2.5 py-1.5 text-xs rounded-lg bg-blue-50 text-blue-700 font-medium flex items-center gap-1"><HiPlus className="w-3.5 h-3.5" /> BPV cheque</button>}
                    <button type="button" onClick={() => setPanel('cash')} className="px-2.5 py-1.5 text-xs rounded-lg bg-emerald-50 text-emerald-700 font-medium flex items-center gap-1"><HiPlus className="w-3.5 h-3.5" /> {repay ? 'Record repayment' : 'Cash'}</button>
                  </div>
                </div>
                <div className="space-y-2">
                  {!repay && <button type="button" onClick={() => setSourceFilter(null)}
                    className={`w-full text-left text-sm px-3 py-2 rounded-lg border ${sourceFilter === null ? 'border-blue-500 bg-blue-50 font-medium' : 'border-slate-200'}`}>
                    All spending
                  </button>}
                  {data.sources.map((s) => (
                    <SourceCard key={s.id} s={s} repay={repay} active={!repay && sourceFilter === s.id} onSelect={() => { if (!repay) setSourceFilter(s.id); }}
                      onChanged={cp.reload} setError={cp.setError} />
                  ))}
                  {noSource > 0 && (
                    <button type="button" onClick={() => setSourceFilter('none')}
                      className={`w-full text-left text-sm px-3 py-2 rounded-lg border ${sourceFilter === 'none' ? 'border-amber-500 bg-amber-50' : 'border-amber-200 text-amber-800'}`}>
                      {noSource} with no money source
                    </button>
                  )}
                  {!data.sources.length && <p className="text-sm text-slate-500">{repay ? 'Nothing repaid yet.' : 'No money recorded yet. Add the BPV cheques he is still spending.'}</p>}
                </div>
              </section>

              {/* Invoices */}
              <section className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex bg-slate-100 rounded-lg p-0.5 text-sm">
                    {[['all', 'All'], ['unchecked', `To check (${unchecked})`], ['flagged', 'Flagged'], ['petty', `Petty cash (${pettyCount})`]].map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setShow(k)}
                        className={`px-3 py-1.5 rounded-md ${show === k ? 'bg-white shadow-sm font-semibold text-slate-800' : 'text-slate-500'}`}>{l}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setPanel('invoice')} className="px-3 py-1.5 text-sm rounded-lg bg-slate-100 text-slate-700 flex items-center gap-1"><HiPlus className="w-4 h-4" /> Type in an invoice</button>
                </div>

                {!invoices.length && <p className="text-sm text-slate-500 py-6 text-center">Nothing here.</p>}
                <div className="divide-y divide-slate-100">
                  {invoices.map((inv) => {
                    const petty = isPetty(inv);
                    const warnings = [
                      inv.mismatch && <span key="m" className="text-amber-700">invoice says {aed(inv.invTotal)}</span>,
                      inv.duplicate && <span key="d" className="text-rose-600">possible duplicate</span>,
                      inv.aiStatus === 'failed' && <span key="f" className="text-rose-600">not read</span>,
                    ].filter(Boolean);
                    return (
                    <div key={inv.id} className="relative py-2.5 flex items-center gap-3">
                      {petty && <span aria-hidden className="absolute inset-y-1 -left-4 w-[3px] rounded-r bg-amber-400" />}
                      <button type="button" onClick={() => setOpenId(inv.id)} className="flex-shrink-0">
                        {inv.photoIds.length ? (
                          <img src={photoUrl(inv.photoIds[0], true)} alt="" className="w-12 h-16 object-cover rounded border border-slate-200" loading="lazy" />
                        ) : (
                          <div className="w-12 h-16 rounded border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400">
                            {petty ? <HiOutlineUser className="w-5 h-5" /> : <HiCamera className="w-5 h-5" />}
                          </div>
                        )}
                      </button>
                      <button type="button" onClick={() => setOpenId(inv.id)} className="flex-1 min-w-0 text-left">
                        <p className="text-sm font-semibold text-slate-800 truncate">
                          {petty ? <>Cash to {inv.paidTo}</> : (inv.supplier || (inv.aiStatus === 'pending' ? 'Reading…' : 'Supplier?'))}
                          {!petty && inv.invoiceNo && <span className="font-normal text-slate-500"> · #{inv.invoiceNo}</span>}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {dmy(inv.invoiceDate || inv.createdAt)} · {isSupplier(inv) ? 'from the supplier, not paid' : repay ? 'paid by them' : inv.sourceLabel || <span className="text-amber-700">no money source</span>}{inv.site ? ` · ${inv.site}` : ''}
                          {petty && inv.purpose ? ` · "${inv.purpose}"` : ''}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {petty ? <span className="text-slate-400">Petty cash, no invoice</span> : <span className="text-slate-600">{kindLine(inv)}</span>}
                          {warnings.map((w) => <React.Fragment key={w.key}>{' · '}{w}</React.Fragment>)}
                        </p>
                      </button>
                      <div className="text-right flex-shrink-0">
                        <p className={`text-sm font-semibold tabular-nums ${isSupplier(inv) ? 'text-slate-400' : 'text-slate-800'}`}>{aed(isSupplier(inv) ? inv.invTotal : inv.amount)}</p>
                        {!petty && <p className="text-xs text-slate-500 tabular-nums">{inv.invVat ? `VAT ${aed(inv.invVat)}` : 'no VAT'}</p>}
                      </div>
                      <button type="button" onClick={() => quickCheck(inv)} title={inv.checked ? 'Checked: click to un-check' : 'Mark checked'}
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${inv.checked ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 text-transparent hover:text-slate-300'}`}>
                        <HiCheck className="w-5 h-5" />
                      </button>
                    </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Downloads */}
            <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-wrap items-end gap-3">
              <div>
                <p className="font-semibold text-slate-800">Download for VAT</p>
                <p className="text-xs text-slate-500">By invoice date (or the day it was sent if no date was read). The Excel has three sheets: tax invoices (the VAT claim), other receipts, petty cash given; the ZIP has the same three folders.</p>
              </div>
              <div><label className="input-label">From</label>
                <input type="date" className="input-field" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></div>
              <div><label className="input-label">To</label>
                <input type="date" className="input-field" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>
              <button type="button" onClick={() => download('xlsx')} className="btn-gradient-green flex items-center gap-1"><HiDownload className="w-4 h-4" /> Excel</button>
              <button type="button" onClick={() => download('zip')} className="btn-gradient-purple flex items-center gap-1"><HiDownload className="w-4 h-4" /> Photos (ZIP)</button>
            </section>
          </>
        )}
      </main>

      <SlideOutPanel isOpen={!!open} onClose={() => setOpenId(null)} title={!open ? '' : isSupplier(open) ? 'Invoice from the supplier' : `${isPetty(open) ? 'Petty cash' : 'Invoice'} · AED ${aed(open.amount)}`}>
        {open && <InvoiceDetail inv={open} repay={repay} sources={data.sources} onChanged={cp.reload} onClose={() => setOpenId(null)} setError={cp.setError} />}
      </SlideOutPanel>
      <SlideOutPanel isOpen={panel === 'cheque'} onClose={() => setPanel(null)} title="Add a BPV cheque">
        {panel === 'cheque' && <AddChequePanel employeeId={cp.employeeId} onAdded={cp.reload} onClose={() => setPanel(null)} />}
      </SlideOutPanel>
      <SlideOutPanel isOpen={panel === 'cash'} onClose={() => setPanel(null)} title={repay ? 'Record a repayment' : 'Add cash given'}>
        {panel === 'cash' && <AddCashPanel owed={owed} employeeId={cp.employeeId} onAdded={cp.reload} onClose={() => setPanel(null)} />}
      </SlideOutPanel>
      <SlideOutPanel isOpen={panel === 'invoice'} onClose={() => setPanel(null)} title="Type in an invoice">
        {panel === 'invoice' && <AddInvoicePanel employeeId={cp.employeeId} sources={data?.sources || []} onAdded={cp.reload} onClose={() => setPanel(null)} />}
      </SlideOutPanel>
    </div>
  );
}
