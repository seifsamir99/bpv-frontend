import React, { useRef, useState } from 'react';
import {
  HiReceiptTax, HiPlus, HiTrash, HiPencil, HiExclamation, HiDocumentText, HiPhotograph, HiUpload, HiX,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import { Card, ErrorLine, InvoiceModal, Modal, dmy, money, today } from '../components/projectShared';
import { useClientInvoices } from '../hooks/useClientInvoices';
import { fileUrl, generatedUrl } from '../services/clientInvoicesApi';

// /client-invoices: every tax invoice Newell issued to a main contractor, with the
// actual PDF and a copy of the cheque that paid it. Same records as /projects.
// Two kinds of site: 'calculated' (issued from the client's certificate, the app
// prints the PDF) and 'recorded' (typed as issued, PDF uploaded). The server
// decides which, and works out every total.

const ACCEPT = '.pdf,image/jpeg,image/png,image/webp';
const STORE_KEY = 'clientInvoices.client';

// "M/S Sumer Contracting Co. LLC" -> "Sumer Contracting"
const shortName = (name) =>
  name.replace(/^M\/S\.?\s*/i, '').replace(/\s+(co\.?\s*)?(l\.?l\.?c\.?)\s*$/i, '').trim();

export default function ClientInvoicesPage() {
  const ci = useClientInvoices();
  const { clients, loading, error } = ci;
  const [picked, setPicked] = useState(() => {
    try { return localStorage.getItem(STORE_KEY) || ''; } catch { return ''; }
  });
  const [modal, setModal] = useState(null); // {type: 'certificate'|'recorded'|'choose'|'cheque', site, invoice}
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const client = clients.find((c) => c.client === picked) || clients[0];
  const pick = (name) => {
    setPicked(name);
    setActionError('');
    try { localStorage.setItem(STORE_KEY, name); } catch { /* private mode */ }
  };

  const run = async (fn) => {
    setBusy(true); setActionError('');
    try { await fn(); } catch (e) { setActionError(e.message); } finally { setBusy(false); }
  };

  const newInvoice = (site) => setModal({
    site, type: { calculated: 'certificate', recorded: 'recorded' }[site.mode] || 'choose',
  });
  const close = () => setModal(null);

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader title="Main Contractor Invoices" subtitle="Our invoices, with the PDF and cheque copies" icon={HiReceiptTax} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <ErrorLine text={error} />
        {loading && <p className="text-slate-500">Loading…</p>}

        {clients.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {clients.map((c) => (
              <button
                key={c.client}
                onClick={() => pick(c.client)}
                className={`text-left px-4 py-2 rounded-xl border ${
                  c === client ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'
                }`}
              >
                <span className="block font-semibold">{shortName(c.client)}</span>
                <span className={`block text-xs tabular-nums ${c === client ? 'text-blue-100' : 'text-slate-500'}`}>
                  Owed {money(c.totals.owed)}
                </span>
              </button>
            ))}
          </div>
        )}

        <ErrorLine text={actionError} />

        {client?.sites.map((site) => (
          <Site
            key={site.project.id}
            site={site}
            busy={busy}
            onNewInvoice={() => newInvoice(site)}
            onNewCheque={() => setModal({ type: 'cheque', site })}
            onEdit={(invoice) => setModal({ type: 'recorded', site, invoice })}
            onUpload={(kind, ownerId, file) => run(() => ci.addFile(kind, ownerId, file))}
            onDeleteFile={(f) => {
              if (window.confirm(`Delete the file "${f.filename}"? It can't be brought back.`)) run(() => ci.deleteFile(f.token));
            }}
            onDeleteInvoice={(inv) => {
              if (window.confirm(`Delete invoice ${inv.invoice_no} and its PDF? Cheques recorded against it stay, not linked to any invoice.`)) {
                run(() => ci.deleteInvoice(inv.id));
              }
            }}
            onDeleteReceipt={(r) => {
              if (window.confirm(`Delete the payment of AED ${money(r.amount)}${r.cheque_no ? ` (cheque ${r.cheque_no})` : ''}?`)) {
                run(() => ci.deleteReceipt(r.id));
              }
            }}
          />
        ))}

        <p className="text-xs text-slate-400">
          These are the same invoices and payments as on Projects. To add a new contractor, add the site on the Projects page first.
        </p>
      </main>

      {modal?.type === 'choose' && (
        <Modal title={`First invoice for ${modal.site.project.code}`} onClose={close}>
          <p className="text-sm text-slate-600 mb-4">How are this contractor's invoices made? All later invoices for this site follow the same way.</p>
          <div className="space-y-2">
            <button onClick={() => setModal({ ...modal, type: 'recorded' })}
                    className="w-full text-left p-3 rounded-lg border border-slate-300 hover:border-blue-400">
              <b>I have the invoice</b>
              <span className="block text-sm text-slate-500">Type its amounts and upload its PDF.</span>
            </button>
            <button onClick={() => setModal({ ...modal, type: 'certificate' })}
                    className="w-full text-left p-3 rounded-lg border border-slate-300 hover:border-blue-400">
              <b>Make it from their payment certificate</b>
              <span className="block text-sm text-slate-500">The app works out the amounts and prints the PDF.</span>
            </button>
          </div>
        </Modal>
      )}
      {modal?.type === 'certificate' && (
        <InvoiceModal
          project={modal.site.project}
          preview={(form) => ci.previewInvoice(modal.site.project.id, form)}
          onClose={close}
          onSave={async (data) => { await ci.issueInvoice(modal.site.project.id, data); close(); }}
        />
      )}
      {modal?.type === 'recorded' && (
        <RecordedModal
          site={modal.site}
          invoice={modal.invoice}
          onClose={close}
          onSave={async (data, file) => {
            if (modal.invoice) await ci.updateInvoice(modal.site.project.id, modal.invoice.id, data, file);
            else await ci.addInvoice(modal.site.project.id, data, file);
            close();
          }}
        />
      )}
      {modal?.type === 'cheque' && client && (
        <ChequeModal
          client={client}
          site={modal.site}
          onClose={close}
          onSave={async (data, file) => { await ci.recordPayment(data, file); close(); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

// A button that opens the file picker. The input is cleared after each pick so
// the same file can be chosen again after an error.
function UploadButton({ label, title, disabled, onFile, className }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" disabled={disabled} title={title} onClick={() => input.current.click()}
              className={`inline-flex items-center gap-1 disabled:opacity-50 ${className}`}>
        <HiUpload className="w-3.5 h-3.5" /> {label}
      </button>
      <input ref={input} type="file" accept={ACCEPT} className="hidden"
             onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
}

const CHIP = 'px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap';
const ADD = `${CHIP} border border-dashed border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-600`;

function FileChip({ file, label, tone, busy, onDelete }) {
  const Icon = file.mime === 'application/pdf' ? HiDocumentText : HiPhotograph;
  const color = tone === 'old' ? 'bg-slate-100 text-slate-500 line-through' : 'bg-blue-50 text-blue-700 hover:bg-blue-100';
  return (
    <span className={`inline-flex items-center gap-1 ${CHIP} ${color}`}>
      <a href={fileUrl(file)} target="_blank" rel="noreferrer" title={file.filename} className="inline-flex items-center gap-1">
        <Icon className="w-3.5 h-3.5" /> {label}
      </a>
      <button type="button" disabled={busy} onClick={() => onDelete(file)} title="Delete this file"
              aria-label={`Delete ${file.filename}`} className="text-slate-400 hover:text-red-600">
        <HiX className="w-3 h-3" />
      </button>
    </span>
  );
}

function Payment({ r, busy, onUpload, onDeleteFile, onDeleteReceipt }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-0.5">
      <span className="tabular-nums font-medium whitespace-nowrap">{money(r.amount)}</span>
      <span className="text-xs text-slate-500 whitespace-nowrap" title={[r.bank, r.note].filter(Boolean).join(' · ')}>
        {r.cheque_no ? `Chq ${r.cheque_no}` : 'No cheque no.'} · {dmy(r.receipt_date)}
      </span>
      {r.files.map((f, i) => (
        <FileChip key={f.token} file={f} label={r.files.length > 1 ? `Copy ${i + 1}` : 'Copy'} busy={busy} onDelete={onDeleteFile} />
      ))}
      <UploadButton label={r.files.length ? 'Add' : 'Cheque copy'} title="Upload a photo or PDF of this cheque" disabled={busy}
                    onFile={(f) => onUpload('cheque', r.id, f)} className={ADD} />
      <button type="button" onClick={() => onDeleteReceipt(r)} disabled={busy} title="Delete this payment"
              aria-label="Delete this payment" className="text-slate-300 hover:text-red-600"><HiTrash className="w-3.5 h-3.5" /></button>
    </div>
  );
}

function InvoiceFiles({ inv, busy, onUpload, onDeleteFile }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {inv.files.map((f) => <FileChip key={f.token} file={f} label="Invoice" busy={busy} onDelete={onDeleteFile} />)}
      {!inv.files.length && inv.can_generate && (
        <a href={generatedUrl(inv)} target="_blank" rel="noreferrer"
           title="Made by the app, signed and stamped" className={`inline-flex items-center gap-1 ${CHIP} bg-blue-50 text-blue-700 hover:bg-blue-100`}>
          <HiDocumentText className="w-3.5 h-3.5" /> Invoice
        </a>
      )}
      <UploadButton label={inv.files.length || inv.can_generate ? 'Replace' : 'Add PDF'} disabled={busy} className={ADD}
                    title={inv.files.length ? 'The current file is kept, marked as replaced' : 'Upload the actual invoice'}
                    onFile={(f) => onUpload('invoice', inv.id, f)} />
      {inv.replaced_files.map((f) => (
        <span key={f.token} title="Replaced, do not send"><FileChip file={f} label="Old" tone="old" busy={busy} onDelete={onDeleteFile} /></span>
      ))}
    </div>
  );
}

function Site({ site, busy, onNewInvoice, onNewCheque, onEdit, onUpload, onDeleteFile, onDeleteInvoice, onDeleteReceipt }) {
  const { project, invoices, totals } = site;
  const latestNo = Math.max(0, ...invoices.filter((i) => i.can_generate).map((i) => Number(i.invoice_no)));
  const fileProps = { busy, onUpload, onDeleteFile };

  // Plain functions, not components: a component defined here would remount on
  // every render and drop a file picker that is open.
  const notes = (inv) => (
    <>
      {inv.vat_warning && (
        <p className="text-xs text-amber-700 flex items-start gap-1 mt-0.5"><HiExclamation className="w-3.5 h-3.5 mt-px shrink-0" />{inv.vat_warning}</p>
      )}
      {inv.note && <p className="text-xs text-slate-500 mt-0.5">{inv.note}</p>}
    </>
  );
  const actions = (inv) => (
    <span className="whitespace-nowrap">
      {inv.kind === 'recorded' && (
        <button onClick={() => onEdit(inv)} disabled={busy} title="Edit" aria-label={`Edit invoice ${inv.invoice_no}`}
                className="p-1.5 rounded text-slate-400 hover:text-blue-600"><HiPencil className="w-4 h-4" /></button>
      )}
      {(!inv.can_generate || Number(inv.invoice_no) === latestNo) && (
        <button onClick={() => onDeleteInvoice(inv)} disabled={busy} title="Delete" aria-label={`Delete invoice ${inv.invoice_no}`}
                className="p-1.5 rounded text-slate-400 hover:text-red-600"><HiTrash className="w-4 h-4" /></button>
      )}
    </span>
  );
  const payments = (inv) => (inv.receipts.length
    ? inv.receipts.map((r) => <Payment key={r.id} r={r} {...fileProps} onDeleteReceipt={onDeleteReceipt} />)
    : <span className="text-xs text-slate-400">No payment recorded</span>);
  const balanceColor = (v) => (v > 0.005 ? 'text-red-600' : v < -0.005 ? 'text-amber-600' : 'text-emerald-700');

  return (
    <Card>
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-800">{project.code} · {project.name}</h2>
          <p className="text-xs text-slate-500">Contract {money(project.contract_value)} ex VAT</p>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-1">
          {[['Invoiced', totals.invoiced], ['Received', totals.received], ['Owed', totals.owed]].map(([label, v]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className={`tabular-nums font-semibold ${label === 'Owed' ? balanceColor(v) : 'text-slate-800'}`}>{money(v)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <button onClick={onNewInvoice} className="btn-gradient-blue flex items-center gap-1.5"><HiPlus className="w-4 h-4" /> Add invoice</button>
          <button onClick={onNewCheque} className="btn-gradient-purple flex items-center gap-1.5"><HiPlus className="w-4 h-4" /> Record cheque</button>
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
            <tr>
              <th className="px-3 py-2 text-left">No.</th>
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-right">Amount with VAT</th>
              <th className="px-3 py-2 text-left">Invoice file</th>
              <th className="px-3 py-2 text-left">Cheques received</th>
              <th className="px-3 py-2 text-right">Balance</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (inv.kind === 'unused' ? (
              <tr key={inv.id} className="border-t border-slate-100 text-slate-400">
                <td className="px-3 py-2">{inv.invoice_no}</td>
                <td className="px-3 py-2" colSpan={6}>{inv.note || 'Number not used'}</td>
              </tr>
            ) : (
              <tr key={inv.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-2 font-semibold text-slate-800">{inv.invoice_no}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {dmy(inv.invoice_date)}
                  {inv.client_pc && <span className="block text-xs text-slate-500">{inv.client_pc}</span>}
                </td>
                <td className="px-3 py-2 text-right">
                  <span className="tabular-nums font-medium">{money(inv.payable)}</span>
                  <span className="block text-xs text-slate-400 tabular-nums">{money(inv.total_ex_vat)} + {money(inv.vat)}</span>
                </td>
                <td className="px-3 py-2 max-w-xs"><InvoiceFiles inv={inv} {...fileProps} />{notes(inv)}</td>
                <td className="px-3 py-2">{payments(inv)}</td>
                <td className={`px-3 py-2 text-right tabular-nums font-semibold ${balanceColor(inv.balance)}`}>{money(inv.balance)}</td>
                <td className="px-3 py-2 text-right">{actions(inv)}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>

      {/* Phone */}
      <ul className="md:hidden divide-y divide-slate-100">
        {invoices.map((inv) => (inv.kind === 'unused' ? (
          <li key={inv.id} className="px-4 py-2 text-sm text-slate-400">{inv.invoice_no} · {inv.note || 'Number not used'}</li>
        ) : (
          <li key={inv.id} className="px-4 py-3 text-sm space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-slate-800">No. {inv.invoice_no}</span>
              <span className="tabular-nums font-semibold">{money(inv.payable)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-slate-500">{dmy(inv.invoice_date)}{inv.client_pc && ` · ${inv.client_pc}`}</span>
              <span className={`tabular-nums font-medium ${balanceColor(inv.balance)}`}>Balance {money(inv.balance)}</span>
            </div>
            <div className="flex items-start justify-between gap-2"><InvoiceFiles inv={inv} {...fileProps} />{actions(inv)}</div>
            {payments(inv)}
            {notes(inv)}
          </li>
        )))}
      </ul>

      {!invoices.length && <p className="p-6 text-center text-sm text-slate-500">No invoices yet.</p>}

      {site.unallocated_receipts.length > 0 && (
        <div className="px-4 py-3 border-t border-slate-200 text-sm">
          <p className="text-xs font-medium text-slate-500 mb-1">Payments not linked to an invoice</p>
          {site.unallocated_receipts.map((r) => <Payment key={r.id} r={r} {...fileProps} onDeleteReceipt={onDeleteReceipt} />)}
        </div>
      )}
      <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-500 mr-1">Other site documents</span>
        {site.files.map((f) => <FileChip key={f.token} file={f} label={f.filename.replace(/\.\w+$/, '')} busy={busy} onDelete={onDeleteFile} />)}
        <UploadButton label="Add" title="Final bill, contract, certificates" disabled={busy} className={ADD}
                      onFile={(f) => onUpload('other', project.id, f)} />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function FileField({ label, file, onChange, hint }) {
  return (
    <div>
      <label className="input-label">{label}</label>
      <input type="file" accept={ACCEPT} onChange={(e) => onChange(e.target.files[0] || null)}
             className="block w-full text-sm text-slate-600 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700" />
      {!file && hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function Buttons({ saving, disabled, label, onClose, onSave }) {
  return (
    <div className="flex justify-end gap-2 mt-5">
      <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300">Cancel</button>
      <button onClick={onSave} disabled={saving || disabled} className="btn-gradient-blue disabled:opacity-50">
        {saving ? 'Saving…' : label}
      </button>
    </div>
  );
}

function RecordedModal({ site, invoice, onClose, onSave }) {
  const next = Math.max(0, ...site.invoices.map((i) => Number(i.invoice_no))) + 1;
  const [form, setForm] = useState(() => (invoice ? {
    ...invoice, cumulative_work: invoice.cumulative_work || '',
  } : {
    invoice_no: String(next).padStart(2, '0'), invoice_date: today(), ref_number: '', client_pc: '',
    total_ex_vat: '', vat: '', payable: '', cumulative_work: '', note: '',
  }));
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const field = (k, label, props = {}) => (
    <div>
      <label className="input-label" htmlFor={`rec-${k}`}>{label}</label>
      <input id={`rec-${k}`} value={form[k] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
             className="input-field" {...props} />
    </div>
  );
  const num = { type: 'number', step: '0.01' };
  return (
    <Modal title={invoice ? `Edit invoice ${invoice.invoice_no} — ${site.project.code}` : `Add invoice — ${site.project.code}`} onClose={onClose} wide>
      <p className="text-sm text-slate-600 mb-3">Type the figures exactly as they are on the invoice.</p>
      <div className="grid sm:grid-cols-3 gap-3">
        {field('invoice_no', 'Invoice no.')}
        {field('invoice_date', 'Invoice date', { type: 'date' })}
        {field('ref_number', 'Reference', { placeholder: 'NWEM/PC/29/2026' })}
        {field('total_ex_vat', 'Total before VAT', num)}
        {field('vat', 'VAT', { ...num, placeholder: `${site.project.vat_pct}% if left empty` })}
        {field('payable', 'Total with VAT', { ...num, placeholder: 'Added up if left empty' })}
        <div className="sm:col-span-3">{field('note', 'Note')}</div>
        <div className="sm:col-span-3">
          <FileField label="Invoice file (PDF or photo)" file={file} onChange={setFile}
                     hint={invoice?.files?.length ? 'Choose a file only to replace the current one.' : 'You can also add it later.'} />
        </div>
      </div>
      <ErrorLine text={err} />
      <Buttons saving={saving} label="Save invoice" onClose={onClose} onSave={async () => {
        setSaving(true); setErr('');
        try { await onSave(form, file); } catch (e) { setErr(e.message); setSaving(false); }
      }} />
    </Modal>
  );
}

// One cheque, shared out over the contractor's open invoices. Ticking an invoice
// fills in what is left of the cheque, up to that invoice's balance; the server
// refuses the save unless the parts add up to the cheque exactly.
function ChequeModal({ client, site, onClose, onSave }) {
  const [form, setForm] = useState({ receipt_date: today(), cheque_no: '', bank: '', amount: '', note: '' });
  const [parts, setParts] = useState({}); // 'projectId:invoiceId' -> amount text
  const [showPaid, setShowPaid] = useState(false);
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const sites = [site, ...client.sites.filter((s) => s !== site)];
  const rows = sites.flatMap((s) => [
    ...s.invoices.filter((i) => i.kind !== 'unused' && (showPaid || i.balance > 0.005))
      .map((i) => ({ key: `${s.project.id}:${i.id}`, label: `${s.project.code} · Invoice ${i.invoice_no}`, balance: i.balance })),
    { key: `${s.project.id}:`, label: `${s.project.code} · Not for a specific invoice`, balance: null },
  ]);
  const cents = (v) => Math.round(Number(v || 0) * 100);
  const left = cents(form.amount) - Object.values(parts).reduce((a, v) => a + cents(v), 0);
  const toggle = (row) => setParts((p) => {
    if (row.key in p) { const { [row.key]: _, ...rest } = p; return rest; }
    const fill = row.balance === null ? left : Math.min(left, cents(row.balance));
    return { ...p, [row.key]: fill > 0 ? (fill / 100).toFixed(2) : '' };
  });

  const submit = async () => {
    const data = {
      ...form,
      splits: Object.entries(parts).map(([key, amount]) => {
        const [project_id, invoice_id] = key.split(':');
        return { project_id: Number(project_id), invoice_id: invoice_id ? Number(invoice_id) : null, amount };
      }),
    };
    setSaving(true); setErr('');
    try {
      try {
        await onSave(data, file);
      } catch (e) {
        if (!e.needsConfirm) throw e;
        if (!window.confirm(`${e.message}\n\nSave it anyway?`)) { setSaving(false); return; }
        await onSave({ ...data, confirmed: true }, file);
      }
    } catch (e) { setErr(e.message); setSaving(false); }
  };

  return (
    <Modal title={`Record cheque from ${shortName(client.client)}`} onClose={onClose} wide>
      <div className="grid sm:grid-cols-2 gap-3">
        <div><label className="input-label" htmlFor="chq-no">Cheque no.</label>
          <input id="chq-no" value={form.cheque_no} onChange={set('cheque_no')} placeholder="Leave empty for a transfer" className="input-field" /></div>
        <div><label className="input-label" htmlFor="chq-amount">Cheque amount (AED)</label>
          <input id="chq-amount" type="number" step="0.01" value={form.amount} onChange={set('amount')} className="input-field" /></div>
        <div><label className="input-label" htmlFor="chq-date">Cheque date</label>
          <input id="chq-date" type="date" value={form.receipt_date} onChange={set('receipt_date')} className="input-field" /></div>
        <div><label className="input-label" htmlFor="chq-bank">Bank</label>
          <input id="chq-bank" value={form.bank} onChange={set('bank')} className="input-field" /></div>
      </div>

      <div className="flex items-center justify-between mt-4 mb-1">
        <span className="input-label mb-0">What does it pay?</span>
        <label className="text-xs text-slate-500 flex items-center gap-1.5">
          <input type="checkbox" checked={showPaid} onChange={(e) => setShowPaid(e.target.checked)} /> Show paid invoices too
        </label>
      </div>
      <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-3 px-3 py-1.5 text-sm">
            <label className="flex items-center gap-2 flex-1 min-w-0">
              <input type="checkbox" checked={row.key in parts} onChange={() => toggle(row)} />
              <span>{row.label}
                {row.balance !== null && <span className="block text-xs text-slate-400 tabular-nums">Balance {money(row.balance)}</span>}
              </span>
            </label>
            {row.key in parts && (
              <input type="number" step="0.01" value={parts[row.key]} aria-label={`Amount for ${row.label}`}
                     onChange={(e) => setParts((p) => ({ ...p, [row.key]: e.target.value }))} className="input-field !w-36 text-right" />
            )}
          </div>
        ))}
      </div>
      {cents(form.amount) > 0 && left !== 0 && (
        <p className="text-sm text-amber-700 mt-1.5">
          {left > 0 ? `${money(left / 100)} of the cheque is not shared out yet.` : `The shares are ${money(-left / 100)} more than the cheque.`}
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        <FileField label="Cheque copy (photo or PDF)" file={file} onChange={setFile} hint="You can also add it later." />
        <div><label className="input-label" htmlFor="chq-note">Note</label>
          <input id="chq-note" value={form.note} onChange={set('note')} className="input-field" /></div>
      </div>
      <ErrorLine text={err} />
      <Buttons saving={saving} disabled={!cents(form.amount) || left !== 0} label="Save cheque" onClose={onClose} onSave={submit} />
    </Modal>
  );
}
