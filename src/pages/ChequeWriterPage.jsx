import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiCreditCard, HiExclamation, HiCheckCircle, HiRefresh } from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import AutocompleteInput from '../components/AutocompleteInput';
import ChequePreview from '../components/ChequePreview';
import ChequeLayoutEditor from '../components/ChequeLayoutEditor';
import { useChequeWriter } from '../hooks/useChequeWriter';
import {
  amountWords, printCheque, printPdf, voidPrint, openPdfTab, showPdf, savePayee, deletePayee,
} from '../services/chequeWriterApi';
import { siteOptions } from '../constants/sites';
import { printVoucher } from '../utils/printVoucher';
import { bpvApi } from '../services/api';

// Type a cheque once: it prints on the leaf and becomes its own BPV (PDC or
// CDC by its date), tagged with what it was for. The signature is never
// printed; the cheque shows as "Not signed" on /cheque-signatures until the
// office ticks it. See directives/cheque_writer.md.

const PURPOSES = [
  ['supplier', 'Supplier payment'],
  ['salary', 'Salary'],
  ['loan', 'Loan / advance'],
  ['cash', 'Cash / petty cash'],
];
const purposeLabel = Object.fromEntries(PURPOSES);
// What a cheque can be tagged to a site for: the money spent on a site.
const SITE_PURPOSES = ['supplier', 'cash'];

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money = (n) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

const emptyForm = (book) => ({
  bookId: book?.id || '',
  chequeNo: book?.nextChequeNo || '',
  payee: '',
  amount: '',
  chequeDate: todayIso(),
  kind: '',
  purpose: 'supplier',
  projectCode: '',
  description: '',
  acPayee: true,
});

export default function ChequeWriterPage() {
  const { books, prints, payees, savedPayees, descriptions, reloadPayees, projects, loading, error, setError, reload, replaceBook } = useChequeWriter();
  const [tab, setTab] = useState('write');
  const [form, setForm] = useState(emptyForm(null));
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [layoutBookId, setLayoutBookId] = useState(null);

  const activeBooks = books.filter(b => b.active);
  const book = books.find(b => b.id === Number(form.bookId));

  // First load: start on the first book (Mashreq) with its next leaf.
  useEffect(() => {
    if (!form.bookId && activeBooks.length) setForm(emptyForm(activeBooks[0]));
    if (!layoutBookId && books.length) setLayoutBookId(books[0].id);
  }, [books]); // eslint-disable-line react-hooks/exhaustive-deps

  // The words exactly as the server will print them.
  useEffect(() => {
    const amt = Number(form.amount);
    if (!amt || amt <= 0) { setWords(''); return undefined; }
    const t = setTimeout(() => {
      amountWords(amt).then(w => setWords((book?.layout?.wordsPrefix ? `${book.layout.wordsPrefix} ` : '') + w))
        .catch(() => setWords(''));
    }, 250);
    return () => clearTimeout(t);
  }, [form.amount, book]);

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const savedOf = (name) => savedPayees.find(p => p.name.trim().toLowerCase() === String(name || '').trim().toLowerCase());
  // Picking (or typing) a saved payee fills in what it's for, its site and the crossing.
  const setPayee = (name) => {
    const saved = savedOf(name);
    setForm(f => (saved
      ? { ...f, payee: name, purpose: saved.purpose, projectCode: saved.projectCode || '', acPayee: saved.acPayee,
        description: f.description.trim() ? f.description : (saved.description || '') }
      : { ...f, payee: name }));
  };
  const [payeeNote, setPayeeNote] = useState('');
  const doSavePayee = async () => {
    if (!form.payee.trim()) return;
    try {
      const p = await savePayee({ name: form.payee, purpose: form.purpose,
        projectCode: SITE_PURPOSES.includes(form.purpose) ? form.projectCode : '', acPayee: form.acPayee,
        description: form.description });
      setPayeeNote(`Saved: ${p.name}`);
      reloadPayees();
    } catch (e) { setError(e.message); }
  };
  const removePayee = async (p) => {
    if (!window.confirm(`Remove ${p.name} from the saved payees? Cheques already printed stay as they are.`)) return;
    try { await deletePayee(p.id); reloadPayees(); } catch (e) { setError(e.message); }
  };
  const pickBook = (id) => {
    const b = books.find(x => x.id === Number(id));
    setForm(f => ({ ...f, bookId: b.id, chequeNo: b.nextChequeNo }));
  };

  const autoKind = form.chequeDate > todayIso() ? 'PDC' : 'CDC';
  const kind = form.kind || autoKind;
  const ready = book && form.chequeNo.trim() && form.payee.trim() && Number(form.amount) > 0 && form.chequeDate;

  const doPrint = async () => {
    if (!ready) return;
    const pdfTab = openPdfTab();
    setBusy(true); setError(null); setDone(null);
    const payload = { ...form, amount: Number(form.amount), kind: form.kind || undefined,
      projectCode: SITE_PURPOSES.includes(form.purpose) ? form.projectCode : '' };
    let printed;
    try {
      try {
        printed = await printCheque(payload);
      } catch (e) {
        if (!e.duplicate || !window.confirm(e.message)) throw e;
        printed = await printCheque({ ...payload, confirmDuplicate: true });
      }
    } catch (e) {
      if (pdfTab) pdfTab.close();
      setError(e.message);
      setBusy(false);
      return;
    }
    try {
      showPdf(pdfTab, await printPdf(printed.id));
      setDone({ ...printed, pdfFailed: false });
    } catch (e) {
      if (pdfTab) pdfTab.close();
      setDone({ ...printed, pdfFailed: true });
    }
    await reload();
    reloadPayees();
    setForm(f => ({ ...emptyForm(book), bookId: f.bookId, chequeNo: printed.chequeNo ? nextNo(printed.chequeNo) : '' }));
    setBusy(false);
  };

  // The voucher in the same design as the print icon on /bpv.
  const printBpv = async (bpvNo) => {
    try {
      const res = await bpvApi.getOne(bpvNo);
      const voucher = res?.data || res;
      if (!voucher?.lineItems) throw new Error(`BPV ${bpvNo} was not found`);
      printVoucher(voucher);
    } catch (e) { setError(e.message); }
  };

  const reprint = async (p) => {
    const pdfTab = openPdfTab();
    try { showPdf(pdfTab, await printPdf(p.id)); } catch (e) { if (pdfTab) pdfTab.close(); setError(e.message); }
  };

  const doVoid = async (p) => {
    if (!window.confirm(`Void cheque ${p.chequeNo} to ${p.payee}? Its line comes off BPV ${p.bpvNo}. `
      + 'The leaf number stays used.')) return;
    try { await voidPrint(p.id); await reload(); } catch (e) { setError(e.message); }
  };

  const copyToForm = (p) => {
    const b = books.find(x => x.id === p.bookId);
    setForm({ ...emptyForm(b), payee: p.payee, amount: String(p.amount), purpose: p.purpose,
      projectCode: p.projectCode, description: p.description, acPayee: p.acPayee });
    setTab('write');
  };

  const layoutBook = useMemo(() => books.find(b => b.id === layoutBookId), [books, layoutBookId]);

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader title="Cheque Writer" subtitle="Print a cheque and save its BPV in one step" icon={HiCreditCard} />

      <main className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex gap-1 border-b border-slate-200">
            {[['write', 'Write cheque'], ['history', `Printed cheques (${prints.length})`], ['payees', `Saved payees (${savedPayees.length})`], ['layouts', 'Cheque layouts']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)}
                className={`px-4 py-2 text-sm -mb-px border-b-2 ${tab === k ? 'border-blue-600 text-slate-900 font-medium' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link to="/bpv" className="text-slate-500 hover:text-slate-700">BPV Manager</Link>
            <button type="button" onClick={reload} className="p-2 rounded-lg hover:bg-slate-100" title="Refresh">
              <HiRefresh className={`w-5 h-5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-lg p-3 mb-5 text-sm">
            <HiExclamation className="w-5 h-5 shrink-0" /> {error}
          </div>
        )}

        {tab === 'write' && (
          <div className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="input-label">Cheque book</label>
                  <select value={form.bookId} onChange={(e) => pickBook(e.target.value)} className="input-field">
                    {activeBooks.map(b => <option key={b.id} value={b.id}>{b.label || b.bank}</option>)}
                  </select>
                </div>
                <div>
                  <label className="input-label">Cheque no.</label>
                  <input type="text" value={form.chequeNo} onChange={(e) => set('chequeNo', e.target.value)}
                    placeholder="As printed on the leaf" className="input-field" />
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <label className="input-label">Pay to</label>
                  {form.payee.trim() && (
                    <button type="button" onClick={doSavePayee} className="text-xs text-blue-600 hover:text-blue-800">
                      {savedOf(form.payee) ? 'Update saved payee' : 'Save payee'}
                    </button>
                  )}
                </div>
                <AutocompleteInput value={form.payee} onChange={(v) => { setPayee(v); setPayeeNote(''); }} suggestions={payees}
                  placeholder="Start typing: saved payees come first" className="input-field" />
                {payeeNote ? (
                  <p className="text-xs text-green-700 mt-1">{payeeNote}</p>
                ) : savedOf(form.payee) && (
                  <p className="text-xs text-slate-400 mt-1">Saved payee: what it's for, the site and the crossing were filled in.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="input-label">Amount (AED)</label>
                  <input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => set('amount', e.target.value)}
                    placeholder="0.00" className="input-field" />
                </div>
                <div>
                  <label className="input-label">Cheque date</label>
                  <input type="date" value={form.chequeDate} onChange={(e) => set('chequeDate', e.target.value)} className="input-field" />
                </div>
              </div>
              {words && <p className="text-sm text-slate-600 -mt-2">{words}</p>}

              <div>
                <label className="input-label">Type</label>
                <div className="flex gap-2 text-sm">
                  {[['', `Auto (${autoKind})`], ['PDC', 'PDC'], ['CDC', 'CDC']].map(([k, label]) => (
                    <button key={k || 'auto'} type="button" onClick={() => set('kind', k)}
                      className={`px-3 py-1.5 rounded-lg border ${form.kind === k ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-1">Dated after today is a PDC, today or earlier a CDC.</p>
              </div>

              <div>
                <label className="input-label">What is it for</label>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {PURPOSES.map(([k, label]) => (
                    <button key={k} type="button" onClick={() => setForm(f => ({ ...f, purpose: k, acPayee: k !== 'cash' }))}
                      className={`px-3 py-1.5 rounded-lg border text-left ${form.purpose === k ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {SITE_PURPOSES.includes(form.purpose) && (
                <div>
                  <label className="input-label">Project (site)</label>
                  <select value={form.projectCode} onChange={(e) => set('projectCode', e.target.value)} className="input-field">
                    <option value="">Not a project cost</option>
                    {siteOptions(projects, form.projectCode).map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="input-label">Description on the BPV</label>
                <AutocompleteInput multiline value={form.description} onChange={(v) => set('description', v)}
                  suggestions={[...new Set([savedOf(form.payee)?.description, ...descriptions].filter(Boolean))]}
                  placeholder={`${purposeLabel[form.purpose]} - ${form.payee || 'payee'}`} className="input-field" />
                <p className="text-xs text-slate-400 mt-1">Write freely; the box grows. Click in it to pick a recent description and change it.</p>
              </div>

              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" className="mt-0.5" checked={form.acPayee} onChange={(e) => set('acPayee', e.target.checked)} />
                <span>
                  Not negotiable, A/C payee only
                  <span className="block text-xs text-slate-400">Printed across the top-left corner. Leave it off on a cash cheque, or it can't be cashed.</span>
                </span>
              </label>
            </div>

            <div className="lg:col-span-3 space-y-4">
              <ChequePreview layout={book?.layout} payee={form.payee} amount={form.amount}
                chequeDate={form.chequeDate} words={words} acPayee={form.acPayee} />

              <div className="bg-white rounded-xl border border-slate-200 p-4 text-sm text-slate-600 space-y-1">
                <div>Saves as a new BPV: <span className="text-slate-900 font-medium">{kind}</span>
                  {' · '}{purposeLabel[form.purpose]}{form.projectCode && SITE_PURPOSES.includes(form.purpose) ? ` · ${form.projectCode}` : ''}</div>
                <div>Print at Actual size (100%). The signature is not printed; the cheque shows as Not signed until the manager signs it.</div>
              </div>

              <div className="flex justify-end">
                <button type="button" onClick={doPrint} disabled={!ready || busy} className="btn-gradient-blue disabled:opacity-50">
                  {busy ? 'Printing…' : ready ? `Print cheque ${form.chequeNo} · AED ${money(form.amount)}` : 'Print cheque'}
                </button>
              </div>

              {done && (
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm">
                  <HiCheckCircle className="inline w-4 h-4 text-emerald-600 mr-1 -mt-0.5" />
                  Cheque {done.chequeNo} to {done.payee} saved as BPV {done.bpvNo} ({done.kind}).
                  {done.pdfFailed && (
                    <span className="text-red-700"> The PDF did not open: reprint it from Printed cheques.</span>
                  )}
                  <div className="mt-2 flex gap-4">
                    <button type="button" onClick={() => printBpv(done.bpvNo)} className="text-blue-600 hover:text-blue-800">Print BPV {done.bpvNo}</button>
                    <Link to={`/bpv?open=${encodeURIComponent(done.bpvNo)}`} className="text-slate-600 hover:text-slate-900">Open BPV {done.bpvNo}</Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            {prints.length === 0 ? (
              <p className="px-4 py-8 text-center text-slate-400">No cheque printed from here yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {['Printed', 'Book', 'Cheque no', 'BPV', 'Payee', 'For', 'Cheque date', 'Amount', ''].map((h, i) => (
                      <th key={i} className={`font-medium px-4 py-2 whitespace-nowrap ${h === 'Amount' ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prints.map(p => (
                    <tr key={p.id} className={p.status === 'void' ? 'text-slate-400' : ''}>
                      <td className="px-4 py-2 whitespace-nowrap">{showDate(p.printedAt.slice(0, 10))}</td>
                      <td className="px-4 py-2">{p.bank}</td>
                      <td className="px-4 py-2 font-medium">{p.chequeNo}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{p.status === 'void' ? 'Void' : `${p.bpvNo} · ${p.kind}`}</td>
                      <td className="px-4 py-2 min-w-[16rem]">{p.payee}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{purposeLabel[p.purpose]}{p.projectCode ? ` · ${p.projectCode}` : ''}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{showDate(p.chequeDate)}</td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">{money(p.amount)}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-right space-x-3">
                        {p.status !== 'void' && (
                          <>
                            <button type="button" onClick={() => reprint(p)} className="text-blue-600 hover:text-blue-800">Reprint</button>
                            <button type="button" onClick={() => printBpv(p.bpvNo)} className="text-blue-600 hover:text-blue-800">Print BPV</button>
                            <Link to={`/bpv?open=${encodeURIComponent(p.bpvNo)}`} className="text-slate-600 hover:text-slate-900">Open BPV</Link>
                            <button type="button" onClick={() => doVoid(p)} className="text-red-600 hover:text-red-800">Void</button>
                          </>
                        )}
                        <button type="button" onClick={() => copyToForm(p)} className="text-slate-600 hover:text-slate-900">Use again</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'payees' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            {savedPayees.length === 0 ? (
              <p className="px-4 py-8 text-center text-slate-400">
                No saved payees yet. Every printed cheque saves its payee, or use Save payee on the form.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {['Payee', 'For', 'Site', 'Description', 'Crossing', 'Cheques', 'Last cheque', ''].map((h, i) => (
                      <th key={i} className="font-medium px-4 py-2 text-left whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {savedPayees.map(p => (
                    <tr key={p.id}>
                      <td className="px-4 py-2 font-medium min-w-[16rem]">{p.name}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{purposeLabel[p.purpose]}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{p.projectCode || '-'}</td>
                      <td className="px-4 py-2 max-w-xs truncate" title={p.description}>{p.description || '-'}</td>
                      <td className="px-4 py-2">{p.acPayee ? 'A/C payee only' : 'None'}</td>
                      <td className="px-4 py-2">{p.timesUsed}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{p.lastUsed ? showDate(p.lastUsed.slice(0, 10)) : '-'}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-right space-x-3">
                        <button type="button" onClick={() => { setForm(f => ({ ...f, payee: p.name, purpose: p.purpose, projectCode: p.projectCode || '', acPayee: p.acPayee, description: p.description || f.description })); setTab('write'); }}
                          className="text-blue-600 hover:text-blue-800">Write a cheque</button>
                        <button type="button" onClick={() => removePayee(p)} className="text-red-600 hover:text-red-800">Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'layouts' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex gap-2">
              {books.map(b => (
                <button key={b.id} type="button" onClick={() => setLayoutBookId(b.id)}
                  className={`px-3 py-1.5 rounded-lg border text-sm ${layoutBookId === b.id ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                  {b.label || b.bank}
                </button>
              ))}
            </div>
            <ChequeLayoutEditor book={layoutBook} onSaved={(b) => { replaceBook(b); if (b.id === Number(form.bookId)) set('chequeNo', b.nextChequeNo); }} />
          </div>
        )}
      </main>
    </div>
  );
}

function nextNo(no) {
  const s = String(no || '').trim();
  if (!/^\d+$/.test(s)) return '';
  return String(Number(s) + 1).padStart(s.length, '0');
}
