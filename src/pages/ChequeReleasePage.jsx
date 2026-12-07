import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  HiCash, HiChevronLeft, HiChevronRight, HiClipboardCopy, HiRefresh, HiExclamation, HiCheckCircle, HiClock,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import useChequeRelease from '../hooks/useChequeRelease';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const money = (n) =>
  `AED ${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const releasedOn = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

// Read-only: shows the manager's setting. Only his link can change it.
function ReleasedBadge({ cheque }) {
  return (
    <div className="flex items-center gap-2 justify-end">
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full opacity-90
          ${cheque.released ? 'bg-emerald-500' : 'bg-slate-300'}`}
        title="Set by the manager from his link"
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow
          ${cheque.released ? 'translate-x-6' : 'translate-x-1'}`} />
      </span>
      <span className={`text-sm w-36 ${cheque.released ? 'text-emerald-700' : 'text-slate-500'}`}>
        {cheque.released
          ? `Released${cheque.releasedAt ? ` ${releasedOn(cheque.releasedAt)}` : ''}`
          : 'Not released'}
      </span>
    </div>
  );
}

function ChequeTable({ title, cheques, accent }) {
  const total = cheques.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 mb-6 overflow-hidden">
      <div className={`flex items-center justify-between px-4 py-3 border-b border-slate-200 ${accent}`}>
        <h2 className="font-semibold text-slate-800">{title}</h2>
        <span className="text-sm text-slate-600">{cheques.length} cheques · {money(total)}</span>
      </div>
      {cheques.length === 0 ? (
        <p className="px-4 py-6 text-sm text-slate-400">No cheques.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="text-left font-medium px-4 py-2">Cheque date</th>
              <th className="text-left font-medium px-4 py-2">Payee</th>
              <th className="text-left font-medium px-4 py-2">Cheque no</th>
              <th className="text-left font-medium px-4 py-2">BPV</th>
              <th className="text-right font-medium px-4 py-2">Amount</th>
              <th className="text-right font-medium px-4 py-2">Released (manager)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cheques.map((c) => (
              <tr key={`${c.kind}|${c.bpvNo}|${c.chequeNo}`} className={c.released ? 'bg-emerald-50/40' : ''}>
                <td className="px-4 py-2 whitespace-nowrap">{c.chequeDate}</td>
                <td className="px-4 py-2">
                  <div className="text-slate-800">{c.company || '—'}</div>
                  {c.description && <div className="text-xs text-slate-400 truncate max-w-xs">{c.description}</div>}
                </td>
                <td className="px-4 py-2">{c.chequeNo}</td>
                <td className="px-4 py-2 text-slate-500">{c.source === 'manual' ? 'Manual' : c.bpvNo}</td>
                <td className="px-4 py-2 text-right font-medium whitespace-nowrap">{money(c.amount)}</td>
                <td className="px-4 py-2"><ReleasedBadge cheque={c} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function ChequeReleasePage() {
  const { period, shiftMonth, data, loading, error, reload, managerLink, resetLink } = useChequeRelease();
  const [copied, setCopied] = useState(false);
  const [linkError, setLinkError] = useState(null);

  const copyLink = async () => {
    if (!managerLink) return;
    try {
      await navigator.clipboard.writeText(managerLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy the manager link:', managerLink);
    }
  };

  const onReset = async () => {
    if (!window.confirm('Make a new manager link? The old link will stop working immediately, and you will need to send him the new one.')) return;
    setLinkError(null);
    try {
      await resetLink();
    } catch (err) {
      setLinkError(err.message);
    }
  };

  const t = data?.totals;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <PageHeader
        title="Cheque Release"
        subtitle="This month's PDC and CDC cheques, and which ones have left the bank"
        icon={HiCash}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link to="/" className="inline-flex items-center text-slate-500 hover:text-slate-700">
            <HiChevronLeft className="w-4 h-4 mr-1" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/pdc" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium rounded-lg">PDC Tracker</Link>
            <Link to="/cdc" className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-lg">CDC Tracker</Link>
          </div>
        </div>

        {/* Manager link */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6">
          <p className="input-label">Manager link</p>
          <p className="text-sm text-slate-500 mb-3">
            Only the manager sets the Released switches, from this link. Send it to him only; it opens just this list.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input className="input-field flex-1 min-w-[16rem]" readOnly value={managerLink || 'Loading…'} onFocus={(e) => e.target.select()} />
            <button type="button" onClick={copyLink} disabled={!managerLink} className="btn-gradient-blue inline-flex items-center gap-2">
              <HiClipboardCopy className="w-4 h-4" />
              {copied ? 'Copied' : 'Copy link'}
            </button>
            <button type="button" onClick={onReset} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200">
              <HiRefresh className="w-4 h-4" />
              New link
            </button>
          </div>
          {linkError && <p className="text-sm text-red-600 mt-2">{linkError}</p>}
        </div>

        {/* Month + totals */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => shiftMonth(-1)} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Previous month">
                <HiChevronLeft className="w-5 h-5 text-slate-600" />
              </button>
              <h2 className="text-lg font-semibold text-slate-800 w-44 text-center">
                {MONTHS[period.month]} {period.year}
              </h2>
              <button type="button" onClick={() => shiftMonth(1)} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Next month">
                <HiChevronRight className="w-5 h-5 text-slate-600" />
              </button>
              <button type="button" onClick={reload} className="p-2 rounded-lg hover:bg-slate-100" title="Refresh">
                <HiRefresh className={`w-5 h-5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {t && (
              <div className="flex flex-wrap gap-6">
                <div>
                  <p className="text-xs text-slate-500 flex items-center gap-1"><HiCheckCircle className="text-emerald-500" />Released</p>
                  <p className="font-semibold text-emerald-700">{money(t.releasedAmount)}</p>
                  <p className="text-xs text-slate-400">{t.releasedCount} of {t.count} cheques</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 flex items-center gap-1"><HiClock className="text-amber-500" />Not released</p>
                  <p className="font-semibold text-amber-700">{money(t.pendingAmount)}</p>
                  <p className="text-xs text-slate-400">{t.pendingCount} cheques</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Month total</p>
                  <p className="font-semibold text-slate-800">{money(t.amount)}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-lg p-3 mb-6 text-sm">
            <HiExclamation className="w-5 h-5" /> {error}
          </div>
        )}

        {loading && !data ? (
          <p className="text-center text-slate-400 py-10">Loading…</p>
        ) : data && (
          <div className={loading ? 'opacity-60' : ''}>
            <ChequeTable title="PDC cheques" cheques={data.pdc} accent="bg-cyan-50" />
            <ChequeTable title="CDC cheques" cheques={data.cdc} accent="bg-rose-50" />
            <p className="text-xs text-slate-400">
              Cheques are placed in the month of their cheque date. CDCs added by hand on the CDC page
              are saved only in that browser, so they don't appear here.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
