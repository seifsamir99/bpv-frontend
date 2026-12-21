import React, { useCallback, useEffect, useState } from 'react';
import { listPayslips, previewUrl, publishPayslips, unpublishPayslip } from '../services/payslipsApi';

// Payroll page > Payslips: publish the month's payslip to each person's own page.
// Until then they see nothing; afterwards what they saw stays as it was, even if
// payroll is edited. Uses the SAVED payroll. See directives/logins_and_staff_page.md.
const aed = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const STATUS = {
  new: () => 'Not published',
  published: (p) => `Published ${day(p.publishedAt)}`,
  changed: (p) => `Changed since published (they see ${aed(p.publishedNet)})`,
  'no-payroll': () => 'Not in the saved payroll of this month',
};

export default function PayslipsPanel({ year, month, monthLabel }) {
  const [people, setPeople] = useState(null);
  const [ticked, setTicked] = useState(new Set());
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await listPayslips(year, month);
      setPeople(list);
      // Ready to go: whoever has something new. A month with nothing paid is left for the office to decide.
      setTicked(new Set(list.filter((p) => ['new', 'changed'].includes(p.status) && p.net > 0).map((p) => p.employeeId)));
      setError(null);
    } catch (err) { setError(err.message); }
  }, [year, month]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, text) => {
    setBusy(true);
    setDone(null);
    try { await fn(); await load(); setDone(text); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const toggle = (id) => setTicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const remove = (p) => {
    if (window.confirm(`Remove the ${monthLabel} ${year} payslip from ${p.name}'s page?`)) {
      run(() => unpublishPayslip(year, month, p.employeeId), `Removed from ${p.name}'s page.`);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Ticked people will see their {monthLabel} {year} payslip on their own page. It uses the saved payroll, so save your changes first.
      </p>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {done && <p role="status" className="text-sm text-emerald-700">{done}</p>}
      {!people && !error && <p className="text-slate-500">Loading…</p>}
      {people && !people.length && <p className="text-slate-600">Nobody has a staff page yet. The owner adds people on the Logins page.</p>}
      {people && people.length > 0 && (
        <>
          <ul className="divide-y divide-slate-200 border-y border-slate-200">
            {people.map((p) => (
              <li key={p.employeeId} className="py-3 flex items-start gap-3">
                <input type="checkbox" id={`ps-${p.employeeId}`} className="mt-1 w-4 h-4" disabled={p.net === null}
                  checked={ticked.has(p.employeeId)} onChange={() => toggle(p.employeeId)} />
                <div className="flex-1 min-w-0">
                  <label htmlFor={`ps-${p.employeeId}`} className="flex justify-between gap-3 text-slate-900">
                    <span className="font-medium">{p.name}</span>
                    <span className="tabular-nums">{p.net === null ? '' : aed(p.net)}</span>
                  </label>
                  <p className={`text-sm ${p.status === 'changed' ? 'text-amber-700' : 'text-slate-500'}`}>{STATUS[p.status](p)}</p>
                  <p className="text-sm space-x-4 mt-0.5">
                    {p.net !== null && <a href={previewUrl(year, month, p.employeeId)} target="_blank" rel="noreferrer" className="text-slate-700 underline">Preview</a>}
                    {p.publishedAt && <button type="button" disabled={busy} onClick={() => remove(p)} className="text-rose-700 underline">Remove from page</button>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy || !ticked.size}
            onClick={() => run(() => publishPayslips(year, month, [...ticked]), `Published ${ticked.size} payslip${ticked.size === 1 ? '' : 's'}.`)}
            className="px-4 py-2.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-40">
            {busy ? 'Working…' : `Publish ${ticked.size || ''}`}
          </button>
        </>
      )}
    </div>
  );
}
