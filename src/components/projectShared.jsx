import React, { useEffect, useMemo, useState } from 'react';
import { HiX } from 'react-icons/hi';

// Shared by /projects and /client-invoices: the same invoices, two views.

export const money = (v) =>
  Number(v || 0).toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const today = () => new Date().toISOString().split('T')[0];
export const dmy = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : iso || '');

export function Card({ children, className = '' }) {
  return <div className={`bg-white rounded-xl shadow-sm border border-slate-200 ${className}`}>{children}</div>;
}

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-start justify-center overflow-y-auto p-4">
      <div className={`bg-white rounded-xl shadow-xl w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} my-8`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="font-semibold text-slate-800">{title}</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100"><HiX className="w-5 h-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ErrorLine({ text }) {
  if (!text) return null;
  return <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-3">{text}</p>;
}

export function InvoiceModal({ project, preview, onClose, onSave }) {
  const [form, setForm] = useState({
    kind: 'interim', invoice_date: today(), client_pc: '', cumulative_work: '', amount_ex_vat: '', note: '',
  });
  const [pv, setPv] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const amountKey = form.kind === 'advance' ? 'amount_ex_vat' : 'cumulative_work';

  // Live figures straight from the server, so the maths exists in one place.
  useEffect(() => {
    if (!form[amountKey]) { setPv(null); setErr(''); return undefined; }
    const t = setTimeout(async () => {
      try { setPv(await preview(form)); setErr(''); } catch (e) { setPv(null); setErr(e.message); }
    }, 350);
    return () => clearTimeout(t);
  }, [form.kind, form[amountKey]]); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = useMemo(() => (pv ? (form.kind === 'advance' ? [
    ['Advance (ex VAT)', pv.total_ex_vat], [`VAT ${project.vat_pct}%`, pv.vat], ['Payable with VAT', pv.payable, true],
  ] : [
    ['Previous work done', pv.prev_work, false, `${pv.prev_pct.toFixed(2)}%`],
    ['Current work done', pv.current_work, false, `${pv.current_pct.toFixed(2)}%`],
    ['Cumulative work done', pv.cumulative_work, false, `${pv.cumulative_pct.toFixed(2)}%`],
    [`Less advance recovery (${project.advance_recovery_pct}%)`, -pv.advance_recovery],
    [`Less retention (${project.retention_pct}%)`, -pv.retention],
    ['Previous certified paid amount', -pv.prev_certified],
    ['Total amount', pv.total_ex_vat],
    [`VAT (${project.vat_pct}%)`, pv.vat],
    ['Payable amount with VAT', pv.payable, true],
  ]) : []), [pv, form.kind, project]);

  return (
    <Modal title={`New tax invoice${pv ? ` ${pv.invoice_no}` : ''} — ${project.code}`} onClose={onClose} wide>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="input-label">Type</label>
          <select value={form.kind} onChange={set('kind')} className="input-field">
            <option value="interim">Interim (against client PC)</option>
            <option value="final">Final</option>
            <option value="advance">Advance payment</option>
          </select>
        </div>
        <div>
          <label className="input-label">Invoice date</label>
          <input type="date" value={form.invoice_date} onChange={set('invoice_date')} className="input-field" />
        </div>
        {form.kind === 'advance' ? (
          <div className="sm:col-span-2">
            <label className="input-label">Advance amount (ex VAT)</label>
            <input type="number" step="0.01" value={form.amount_ex_vat} onChange={set('amount_ex_vat')} className="input-field" />
          </div>
        ) : (
          <>
            <div>
              <label className="input-label">Client certificate no.</label>
              <input value={form.client_pc} onChange={set('client_pc')} placeholder="PC4" className="input-field" />
            </div>
            <div>
              <label className="input-label">Cumulative work certified to date</label>
              <input type="number" step="0.01" value={form.cumulative_work} onChange={set('cumulative_work')}
                     placeholder="from the client's PC" className="input-field" />
            </div>
          </>
        )}
      </div>
      {form.kind !== 'advance' && (
        <p className="text-xs text-slate-500 mt-2">
          Type the client's <b>cumulative</b> "total work done" figure from their certificate, not this month's.
          Compare the payable below with the client's net amount before saving.
        </p>
      )}

      {pv && (
        <div className="mt-4 rounded-lg border border-slate-200 divide-y divide-slate-100">
          {lines.map(([label, v, strong, extra]) => (
            <div key={label} className={`flex justify-between px-3 py-1.5 text-sm ${strong ? 'font-bold bg-slate-50' : ''}`}>
              <span>{label}{extra && <span className="text-slate-400 ml-2">{extra}</span>}</span>
              <span className="tabular-nums">{v < 0 ? `(${money(-v)})` : money(v)}</span>
            </div>
          ))}
          <p className="px-3 py-1.5 text-xs text-slate-500">{pv.amount_in_words}</p>
        </div>
      )}
      {pv?.over_contract && (
        <p className="text-sm text-amber-700 mt-2">This goes over the contract value. Saving will ask you to confirm.</p>
      )}
      <ErrorLine text={err} />
      <div className="flex justify-end gap-2 mt-5">
        <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300">Cancel</button>
        <button disabled={!pv || saving} className="btn-gradient-blue disabled:opacity-50" onClick={async () => {
          const data = { ...form };
          if (pv.over_contract) {
            if (!window.confirm('Cumulative work is over the contract value. Issue anyway (variation)?')) return;
            data.allow_overrun = true;
          }
          setSaving(true); setErr('');
          try { await onSave(data); } catch (e) { setErr(e.message); } finally { setSaving(false); }
        }}>Issue invoice</button>
      </div>
    </Modal>
  );
}
