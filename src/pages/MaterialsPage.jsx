import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';

// ~2,900 items once the old LPO sheet was imported: draw a page at a time so
// typing in the search box stays instant.
const PAGE = 300;
import {
  HiCube, HiSearch, HiPlus, HiRefresh, HiPencil, HiCheck, HiX, HiTrash, HiReply, HiExclamation,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import useMaterials from '../hooks/useMaterials';

const money = (n) =>
  n == null ? '—' : `AED ${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const shortDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const CATEGORY_STYLE = {
  HVAC: 'bg-sky-100 text-sky-800',
  Electrical: 'bg-amber-100 text-amber-800',
  'Plumbing & Drainage': 'bg-teal-100 text-teal-800',
  'Fire Fighting': 'bg-red-100 text-red-800',
  'Fixings & Consumables': 'bg-violet-100 text-violet-800',
  Other: 'bg-slate-100 text-slate-700',
};

// Every word typed must appear somewhere in the name, unit or supplier.
const matches = (item, words) => {
  if (!words.length) return true;
  const hay = `${item.name} ${item.unit} ${item.lastSupplier || ''}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

function AddItem({ categories, onAdd, onClose }) {
  const [form, setForm] = useState({ name: '', unit: 'Nos', category: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onAdd({ ...form, category: form.category || undefined });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_8rem_14rem_auto] gap-3 items-end">
        <div>
          <label className="input-label">Item</label>
          <input className="input-field" autoFocus value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. UPVC PIPE 110MM 5.8M" />
        </div>
        <div>
          <label className="input-label">Unit</label>
          <input className="input-field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
        </div>
        <div>
          <label className="input-label">Category</label>
          <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="">Guess from the name</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !form.name.trim()} className="btn-gradient-blue">Add</button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200">Cancel</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
    </form>
  );
}

function MaterialRow({ item, categories, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: item.name, unit: item.unit });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (changes) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(item.id, changes);
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = () => {
    setDraft({ name: item.name, unit: item.unit });
    setEditing(true);
  };

  return (
    <tr className={`${item.active ? '' : 'bg-slate-50 text-slate-400'} ${busy ? 'opacity-60' : ''}`}>
      <td className="px-4 py-2">
        {editing ? (
          <input className="input-field" value={draft.name} autoFocus
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') run(draft); if (e.key === 'Escape') setEditing(false); }} />
        ) : (
          <div>
            <span className={item.active ? 'text-slate-800' : 'line-through'}>{item.name}</span>
            {item.manual && <span className="ml-2 text-xs text-slate-400">added by hand</span>}
          </div>
        )}
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </td>
      <td className="px-4 py-2 w-28">
        {editing ? (
          <input className="input-field" value={draft.unit}
            onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') run(draft); if (e.key === 'Escape') setEditing(false); }} />
        ) : item.unit}
      </td>
      <td className="px-4 py-2 w-52">
        <select
          className={`text-xs font-medium rounded-full px-2 py-1 border-0 cursor-pointer ${CATEGORY_STYLE[item.category] || CATEGORY_STYLE.Other}`}
          value={item.category}
          disabled={busy || !item.active}
          onChange={(e) => run({ category: e.target.value })}
          title="Change category"
        >
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </td>
      <td className="px-4 py-2 text-right whitespace-nowrap">{money(item.lastPrice)}</td>
      <td className="px-4 py-2 text-slate-600">{item.lastSupplier || '—'}</td>
      <td className="px-4 py-2 whitespace-nowrap">
        {item.lastLpoNumber ? (
          <>
            <div className="text-slate-700">{item.lastLpoNumber}</div>
            <div className="text-xs text-slate-400">{shortDate(item.lastLpoDate)}</div>
          </>
        ) : '—'}
      </td>
      <td className="px-4 py-2 text-center">{item.timesOrdered ? `×${item.timesOrdered}` : '—'}</td>
      <td className="px-4 py-2 whitespace-nowrap text-right">
        {editing ? (
          <>
            <button type="button" onClick={() => run(draft)} className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600" title="Save"><HiCheck className="w-5 h-5" /></button>
            <button type="button" onClick={() => setEditing(false)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Cancel"><HiX className="w-5 h-5" /></button>
          </>
        ) : item.active ? (
          <>
            <button type="button" onClick={startEdit} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Edit name / unit"><HiPencil className="w-4 h-4" /></button>
            <button type="button" onClick={() => run({ active: false })} className="p-1.5 rounded hover:bg-red-50 text-red-500" title="Remove from the library"><HiTrash className="w-4 h-4" /></button>
          </>
        ) : (
          <button type="button" onClick={() => run({ active: true })} className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100">
            <HiReply className="w-3.5 h-3.5" /> Restore
          </button>
        )}
      </td>
    </tr>
  );
}

// The office's catalogue of every material from the LPOs. Later, site engineers
// will pick from this list when they request materials (prices stay here).
export default function MaterialsPage() {
  const { items, categories, showRemoved, setShowRemoved, loading, error, save, add, sync } = useMaterials();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [adding, setAdding] = useState(false);
  const [syncMsg, setSyncMsg] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const [limit, setLimit] = useState(PAGE);
  const deferredSearch = useDeferredValue(search);
  const words = useMemo(() => deferredSearch.toLowerCase().split(/\s+/).filter(Boolean), [deferredSearch]);
  useEffect(() => { setLimit(PAGE); }, [deferredSearch, category]);
  const searched = useMemo(() => items.filter((i) => matches(i, words)), [items, words]);
  const counts = useMemo(() => {
    const c = {};
    searched.forEach((i) => { c[i.category] = (c[i.category] || 0) + 1; });
    return c;
  }, [searched]);
  const shown = category === 'All' ? searched : searched.filter((i) => i.category === category);

  const onSync = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const r = await sync();
      setSyncMsg(r.added ? `${r.added} new item${r.added === 1 ? '' : 's'} added from LPOs.` : 'Up to date with every LPO.');
    } catch (err) {
      setSyncMsg(err.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <PageHeader
        title="Materials Library"
        subtitle="Every material from your LPOs, kept up to date with each new LPO"
        icon={HiCube}
        onAction={() => setAdding(true)}
        actionLabel="Add item"
        actionIcon={HiPlus}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {adding && <AddItem categories={categories} onAdd={add} onClose={() => setAdding(false)} />}

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[16rem]">
              <HiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
              {/* input-field's own px-3 wins over a pl-10 class, so the icon gap is set inline */}
              <input className="input-field" style={{ paddingLeft: '2.5rem' }}
                placeholder="Search materials (e.g. UPVC 110, damper 200)"
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
              <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />
              Show removed
            </label>
            <button type="button" onClick={onSync} disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200"
              title="Every LPO save already does this; use it if something looks missing">
              <HiRefresh className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              Refresh from LPOs
            </button>
          </div>
          {syncMsg && <p className="text-sm text-slate-500 mt-2">{syncMsg}</p>}

          <div className="flex flex-wrap gap-2 mt-4">
            {['All', ...categories].map((c) => {
              const n = c === 'All' ? searched.length : (counts[c] || 0);
              return (
                <button key={c} type="button" onClick={() => setCategory(c)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors
                    ${category === c ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  {c} <span className={category === c ? 'text-slate-300' : 'text-slate-400'}>{n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-lg p-3 mb-4 text-sm">
            <HiExclamation className="w-5 h-5" /> {error}
          </div>
        )}

        {loading && !items.length ? (
          <p className="text-center text-slate-400 py-10">Loading…</p>
        ) : (
          <div className={`bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="text-left font-medium px-4 py-2">Item</th>
                  <th className="text-left font-medium px-4 py-2">Unit</th>
                  <th className="text-left font-medium px-4 py-2">Category</th>
                  <th className="text-right font-medium px-4 py-2">Last price</th>
                  <th className="text-left font-medium px-4 py-2">Supplier</th>
                  <th className="text-left font-medium px-4 py-2">Last LPO</th>
                  <th className="text-center font-medium px-4 py-2">Ordered</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.slice(0, limit).map((item) => (
                  <MaterialRow key={item.id} item={item} categories={categories} onSave={save} />
                ))}
              </tbody>
            </table>
            {shown.length > limit && (
              <div className="text-center py-4 border-t border-slate-100">
                <button type="button" onClick={() => setLimit(limit + PAGE)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200">
                  Show {Math.min(PAGE, shown.length - limit)} more ({shown.length - limit} not shown)
                </button>
              </div>
            )}
            {shown.length === 0 && (
              <p className="text-center text-slate-400 py-10">
                {items.length ? 'No items match.' : 'The library is empty.'}
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-slate-400 mt-3">
          {shown.length} of {items.length} items{shown.length > limit ? `, first ${limit} shown (search to narrow down)` : ''}. Prices are the last rate on an LPO, ex-VAT, and are for the office only.
          Renaming an item or changing its category is kept when new LPOs come in.
        </p>
      </main>
    </div>
  );
}
