import React, { useEffect, useState } from 'react';
import ChequePreview from './ChequePreview';
import { updateBook, testPrintPdf, openPdfTab, showPdf } from '../services/chequeWriterApi';

// Lining a book's layout up with its real leaf: print the test sheet on plain
// paper, hold it over a leaf against the light, move the fields, repeat.
// All numbers are mm from the leaf's top-left corner; y is the text's baseline.

const FIELDS = [
  ['date', 'Date'],
  ['payee', 'Pay to'],
  ['words1', 'Amount in words, line 1'],
  ['words2', 'Amount in words, line 2'],
  ['amount', 'Amount in figures'],
  ['acPayee', 'Not negotiable / A/C payee crossing (left end of the lower line)'],
  ['bearer', 'XXXXXXX over "or the Bearer"'],
];
const OPTIONAL = { bearer: 'Print it' };
const HAS_WIDTH = ['payee', 'words1', 'words2'];

const Num = ({ label, value, onChange, step = 0.5 }) => (
  <label className="block">
    <span className="text-xs text-slate-500">{label}</span>
    <input type="number" step={step} value={value ?? ''} onChange={(e) => onChange(e.target.value)}
      className="input-field text-sm py-1.5" />
  </label>
);

export default function ChequeLayoutEditor({ book, onSaved }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (book) {
      setDraft({ layout: structuredClone(book.layout), offsetX: book.offsetX, offsetY: book.offsetY,
        nextChequeNo: book.nextChequeNo });
      setMsg(null);
      setErr(null);
    }
  }, [book]);

  if (!book || !draft) return null;
  const L = draft.layout;

  const setTop = (key, value) => setDraft(d => ({ ...d, layout: { ...d.layout, [key]: value } }));
  const setField = (f, key, value) =>
    setDraft(d => ({ ...d, layout: { ...d.layout, [f]: { ...d.layout[f], [key]: value } } }));
  const asNumbers = (layout) => {
    const out = { ...layout, width: Number(layout.width), height: Number(layout.height) };
    FIELDS.forEach(([f]) => {
      out[f] = Object.fromEntries(Object.entries(layout[f] || {}).map(([k, v]) =>
        [k, k === 'style' || k === 'show' ? v : Number(v)]));
    });
    return out;
  };
  const payload = () => ({ layout: asNumbers(L), offsetX: Number(draft.offsetX) || 0, offsetY: Number(draft.offsetY) || 0 });

  const test = async () => {
    const tab = openPdfTab();
    setBusy(true); setErr(null);
    try {
      showPdf(tab, await testPrintPdf(book.id, { ...payload(), guides: true }));
    } catch (e) {
      if (tab) tab.close();
      setErr(e.message);
    } finally { setBusy(false); }
  };

  const save = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const saved = await updateBook(book.id, { ...payload(), nextChequeNo: draft.nextChequeNo });
      onSaved(saved);
      setMsg('Saved. Cheques printed from now on use this layout.');
    } catch (e) {
      setErr(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
        <li>Measure the leaf with a ruler and type its width and height.</li>
        <li>Test print on plain paper (Scale: Default or Actual size / 100%, never Fit to page).</li>
        <li>Hold the sheet over a real leaf against the light; move each field until it sits on its line. If everything is off by the same amount, change the printer nudge instead.</li>
        <li>Save, then print one real cheque to check.</li>
      </ol>

      <ChequePreview layout={asNumbers(L)} payee="Sample Supplier Trading L.L.C" amount={128450.75}
        chequeDate={new Date().toISOString().slice(0, 10)} acPayee guides
        words="One Hundred And Twenty-Eight Thousand Four Hundred And Fifty And Seventy-Five Fils Only" />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Num label="Leaf width (mm)" value={L.width} onChange={(v) => setTop('width', v)} />
        <Num label="Leaf height (mm)" value={L.height} onChange={(v) => setTop('height', v)} />
        <Num label="Printer nudge right (mm)" value={draft.offsetX} onChange={(v) => setDraft(d => ({ ...d, offsetX: v }))} />
        <Num label="Printer nudge down (mm)" value={draft.offsetY} onChange={(v) => setDraft(d => ({ ...d, offsetY: v }))} />
        <label className="block col-span-2">
          <span className="text-xs text-slate-500">How the printer takes the leaf</span>
          <select value={L.page || 'a4-center'} onChange={(e) => setTop('page', e.target.value)} className="input-field text-sm py-1.5">
            <option value="cheque">Page is the leaf size (custom paper size)</option>
            <option value="a4-upright-left">Standing up, bank-name end goes in first</option>
            <option value="a4-upright-right">Standing up, date end goes in first (Newell's HP)</option>
            <option value="a4-center">Lying flat, long side first, in the centre</option>
            <option value="a4-left">Lying flat, long side first, against the left edge</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-slate-500">Next cheque no.</span>
          <input type="text" value={draft.nextChequeNo} onChange={(e) => setDraft(d => ({ ...d, nextChequeNo: e.target.value }))}
            className="input-field text-sm py-1.5" />
        </label>
        <label className="block">
          <span className="text-xs text-slate-500">Words start with</span>
          <input type="text" value={L.wordsPrefix || ''} placeholder="(nothing)" onChange={(e) => setTop('wordsPrefix', e.target.value)}
            className="input-field text-sm py-1.5" />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={L.stars !== false} onChange={(e) => setTop('stars', e.target.checked)} />
        Put ** around the payee, the amount in words and the figures
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={L.bold !== false} onChange={(e) => setTop('bold', e.target.checked)} />
        Bold letters
      </label>

      <div className="border-t border-slate-200 divide-y divide-slate-100">
        {FIELDS.map(([f, label]) => (
          <div key={f} className="py-3 grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
            <div className="col-span-2 md:col-span-1 text-sm font-medium text-slate-700">
              {label}
              {OPTIONAL[f] && (
                <label className="flex items-center gap-1.5 mt-1 text-xs font-normal text-slate-500">
                  <input type="checkbox" checked={!!L[f]?.show}
                    onChange={(e) => setField(f, 'show', e.target.checked)} />
                  {OPTIONAL[f]}
                </label>
              )}
            </div>
            <Num label="From left" value={L[f].x} onChange={(v) => setField(f, 'x', v)} />
            <Num label="From top" value={L[f].y} onChange={(v) => setField(f, 'y', v)} />
            <Num label="Text size" value={L[f].size} onChange={(v) => setField(f, 'size', v)} />
            {f === 'acPayee' && (
              <Num label="Slope (degrees)" value={L.acPayee.angle ?? 35} onChange={(v) => setField('acPayee', 'angle', v)} step={0.5} />
            )}
            {HAS_WIDTH.includes(f) && (
              <Num label="Line length" value={L[f].width} onChange={(v) => setField(f, 'width', v)} step={1} />
            )}
            {f === 'date' && (
              <>
                <label className="block">
                  <span className="text-xs text-slate-500">Style</span>
                  <select value={L.date.style} onChange={(e) => setField('date', 'style', e.target.value)} className="input-field text-sm py-1.5">
                    <option value="boxes">One digit per box</option>
                    <option value="text">DD/MM/YYYY</option>
                  </select>
                </label>
                {L.date.style === 'boxes' && (
                  <>
                    <Num label="Box width" value={L.date.pitch} onChange={(v) => setField('date', 'pitch', v)} step={0.1} />
                    <Num label="Gap after DD, MM" value={L.date.groupGap} onChange={(v) => setField('date', 'groupGap', v)} step={0.1} />
                  </>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {err && <p className="text-sm text-red-700 bg-red-50 rounded-lg p-3">{err}</p>}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={test} disabled={busy}
          className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          Test print on plain paper
        </button>
        <button type="button" onClick={save} disabled={busy} className="btn-gradient-blue disabled:opacity-50">
          {busy ? 'Working…' : `Save ${book.bank} layout`}
        </button>
      </div>
    </div>
  );
}
