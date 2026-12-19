import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiPencilAlt, HiChevronLeft, HiRefresh, HiExclamation, HiCheckCircle } from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import { getUnsigned, setSigned, chequeKey } from '../services/chequeSignatureApi';

// Every cheque the manager hasn't signed yet. The office ticks the batch he
// just signed. Everything here also shows on the Dashboard until it's ticked.
// See directives/cheque_signatures.md.

const money = (n) =>
  `AED ${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ChequeSignaturesPage() {
  const [cheques, setCheques] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [lastBatch, setLastBatch] = useState(null); // the cheques just marked signed, for Undo

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getUnsigned();
      setCheques(list);
      setSelected(prev => new Set([...prev].filter(k => list.some(c => chequeKey(c) === k))));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggle = (key) => setSelected(prev => {
    const next = new Set(prev);
    next.has(key) ? next.delete(key) : next.add(key);
    return next;
  });

  const allSelected = cheques.length > 0 && cheques.every(c => selected.has(chequeKey(c)));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(cheques.map(chequeKey)));

  const chosen = useMemo(() => cheques.filter(c => selected.has(chequeKey(c))), [cheques, selected]);
  const total = cheques.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const chosenTotal = chosen.reduce((s, c) => s + (Number(c.amount) || 0), 0);

  const markSigned = async () => {
    if (!chosen.length) return;
    setSaving(true);
    setError(null);
    try {
      await setSigned(chosen, true);
      setLastBatch(chosen);
      setSelected(new Set());
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const undo = async () => {
    if (!lastBatch) return;
    setSaving(true);
    setError(null);
    try {
      await setSigned(lastBatch, false);
      setLastBatch(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <PageHeader
        title="Cheque Signatures"
        subtitle="Cheques the manager hasn't signed yet"
        icon={HiPencilAlt}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link to="/" className="inline-flex items-center text-slate-500 hover:text-slate-700">
            <HiChevronLeft className="w-4 h-4 mr-1" />
            Back to Dashboard
          </Link>
          <button type="button" onClick={load} className="p-2 rounded-lg hover:bg-slate-100" title="Refresh">
            <HiRefresh className={`w-5 h-5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {lastBatch && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 text-sm">
            <span className="text-slate-700">
              <HiCheckCircle className="inline w-4 h-4 text-emerald-600 mr-1 -mt-0.5" />
              Marked {lastBatch.length} cheque{lastBatch.length === 1 ? '' : 's'} signed
              ({lastBatch.map(c => c.chequeNo).join(', ')})
            </span>
            <button type="button" onClick={undo} disabled={saving} className="text-blue-600 hover:text-blue-800 font-medium">
              Undo
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-lg p-3 mb-6 text-sm">
            <HiExclamation className="w-5 h-5" /> {error}
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
            <div>
              <h2 className="font-semibold text-slate-800">Not signed yet</h2>
              <p className="text-sm text-slate-500">{cheques.length} cheque{cheques.length === 1 ? '' : 's'} · {money(total)}</p>
            </div>
            <button
              type="button"
              onClick={markSigned}
              disabled={!chosen.length || saving}
              className="btn-gradient-blue disabled:opacity-50"
            >
              {saving ? 'Saving…' : chosen.length
                ? `Mark ${chosen.length} signed · ${money(chosenTotal)}`
                : 'Mark signed'}
            </button>
          </div>

          {loading && !cheques.length ? (
            <p className="px-4 py-8 text-center text-slate-400">Loading…</p>
          ) : cheques.length === 0 ? (
            <p className="px-4 py-8 text-center text-emerald-700">
              <HiCheckCircle className="inline w-5 h-5 mr-1 -mt-0.5" />
              Every cheque is signed.
            </p>
          ) : (
            <table className={`w-full text-sm ${loading ? 'opacity-60' : ''}`}>
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2 w-10">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all" />
                  </th>
                  <th className="text-left font-medium px-4 py-2">Payee</th>
                  <th className="text-left font-medium px-4 py-2">Cheque no</th>
                  <th className="text-left font-medium px-4 py-2">BPV</th>
                  <th className="text-left font-medium px-4 py-2">Type</th>
                  <th className="text-left font-medium px-4 py-2">Cheque date</th>
                  <th className="text-right font-medium px-4 py-2">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cheques.map((c) => {
                  const key = chequeKey(c);
                  return (
                    <tr
                      key={key}
                      onClick={() => toggle(key)}
                      className={`cursor-pointer ${selected.has(key) ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2 text-center">
                        <input type="checkbox" checked={selected.has(key)} onChange={() => toggle(key)}
                          onClick={(e) => e.stopPropagation()} aria-label={`Select cheque ${c.chequeNo}`} />
                      </td>
                      <td className="px-4 py-2">
                        <div className="text-slate-800">{c.company || '-'}</div>
                        {c.description && <div className="text-xs text-slate-400 truncate max-w-xs">{c.description}</div>}
                      </td>
                      <td className="px-4 py-2 font-medium">{c.chequeNo}</td>
                      <td className="px-4 py-2 text-slate-500">{c.source === 'manual' ? 'Manual' : c.bpvNo}</td>
                      <td className="px-4 py-2 text-slate-500">{c.kind}</td>
                      <td className="px-4 py-2 whitespace-nowrap">{c.chequeDate}</td>
                      <td className="px-4 py-2 text-right font-medium whitespace-nowrap">{money(c.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <p className="text-xs text-slate-400 mt-4">
          A cheque that is Released (PDC), Cleared (CDC) or released on the manager's link counts as signed by itself.
          Cheques dated before 19 Dec 2026 were counted as signed when this page started.
        </p>
      </main>
    </div>
  );
}
