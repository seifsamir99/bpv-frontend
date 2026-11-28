import React, { useMemo, useState } from 'react';
import {
  HiBookOpen, HiPencil, HiTrash, HiEye, HiEyeOff, HiSearch, HiChevronDown, HiChevronRight, HiExclamation, HiSparkles,
} from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import SlideOutPanel from '../components/SlideOutPanel';
import MarkdownText from '../components/MarkdownText';
import useAssistantKnowledge from '../hooks/useAssistantKnowledge';
import useAssistantUpdates from '../hooks/useAssistantUpdates';
import AssistantUpdatesPanel from '../components/AssistantUpdatesPanel';

// /assistant-knowledge: the Newell Assistant's own knowledge base (Supabase
// table assistant_knowledge). Whatever is active here is what the assistant
// reads on its next question; hidden entries are kept but not used.

const STALE_DAYS = 90;

const todayIso = () => new Date().toISOString().slice(0, 10);

function daysSince(iso) {
  if (!iso) return Infinity;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

const EMPTY = { topic: '', title: '', body: '', sources: '', lastVerified: todayIso() };

function EntryEditor({ initial, topics, onSave, onCancel }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <label className="input-label">Topic</label>
        <input
          className="input-field"
          list="knowledge-topics"
          value={form.topic}
          onChange={set('topic')}
          placeholder="e.g. VAT, Newell Profile, or a new topic"
          required
        />
        <datalist id="knowledge-topics">
          {topics.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>
      <div>
        <label className="input-label">Title</label>
        <input className="input-field" value={form.title} onChange={set('title')} placeholder="e.g. Tax invoices" required />
      </div>
      <div>
        <label className="input-label">What the assistant should know</label>
        <textarea
          className="input-field font-mono text-xs leading-relaxed"
          rows={16}
          value={form.body}
          onChange={set('body')}
          placeholder="Write the rule or fact. Markdown works: - bullets, **bold**, | tables |"
          required
        />
        <p className="text-xs text-slate-500 mt-1">
          Write it like a note to a new accountant. Include the law or decision number where you know it.
        </p>
      </div>
      <div>
        <label className="input-label">Sources (optional)</label>
        <input className="input-field" value={form.sources} onChange={set('sources')} placeholder="e.g. FTA VAT guide VATGRE1; Cabinet Decision 129/2025" />
      </div>
      <div>
        <label className="input-label">Last verified</label>
        <div className="flex items-center gap-2">
          <input type="date" className="input-field !w-auto" value={form.lastVerified || ''} onChange={set('lastVerified')} />
          <button type="button" className="text-xs text-indigo-600 hover:underline" onClick={() => setForm((f) => ({ ...f, lastVerified: todayIso() }))}>
            Today
          </button>
        </div>
      </div>
      {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
        <button type="submit" disabled={saving} className="btn-gradient-blue disabled:opacity-50">
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

function EntryCard({ entry, onEdit, onDelete, onToggle }) {
  const [open, setOpen] = useState(false);
  const age = daysSince(entry.lastVerified);
  const stale = age > STALE_DAYS;

  return (
    <div className={`bg-white rounded-xl border ${entry.active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-60'} shadow-sm`}>
      <div className="flex items-start gap-2 px-4 py-3">
        <button onClick={() => setOpen((o) => !o)} className="flex-1 flex items-start gap-2 text-left min-w-0">
          {open ? <HiChevronDown className="w-5 h-5 mt-0.5 text-slate-400 shrink-0" /> : <HiChevronRight className="w-5 h-5 mt-0.5 text-slate-400 shrink-0" />}
          <div className="min-w-0">
            <div className="font-medium text-slate-800">{entry.title}</div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
              <span className={stale ? 'text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 inline-flex items-center gap-1' : 'text-slate-500'}>
                {stale && <HiExclamation className="w-3 h-3" />}
                {entry.lastVerified ? `Verified ${entry.lastVerified}` : 'Never verified'}
                {stale && ' · re-check'}
              </span>
              {!entry.active && <span className="text-slate-500 bg-slate-100 rounded px-1.5">Hidden from assistant</span>}
              {entry.updatedBy === 'assistant' && (
                <span className="text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 inline-flex items-center gap-1" title="Last changed by the assistant's self-update. See Keeping up to date above.">
                  <HiSparkles className="w-3 h-3" /> Updated by the assistant
                </span>
              )}
            </div>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={() => onEdit(entry)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600" title="Edit">
            <HiPencil className="w-4 h-4" />
          </button>
          <button onClick={() => onToggle(entry)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" title={entry.active ? 'Hide from assistant' : 'Use again'}>
            {entry.active ? <HiEyeOff className="w-4 h-4" /> : <HiEye className="w-4 h-4" />}
          </button>
          <button onClick={() => onDelete(entry)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600" title="Delete">
            <HiTrash className="w-4 h-4" />
          </button>
        </div>
      </div>
      {open && (
        <div className="px-4 pb-4 pl-11 text-sm text-slate-700">
          <MarkdownText text={entry.body} />
          {entry.sources && <div className="mt-2 text-xs text-slate-500"><span className="font-semibold">Sources:</span> {entry.sources}</div>}
        </div>
      )}
    </div>
  );
}

export default function AssistantKnowledgePage() {
  const { entries, topics, loading, error, save, remove, setActive, reload } = useAssistantKnowledge();
  const updates = useAssistantUpdates(reload);
  const [topic, setTopic] = useState('All');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | entry (with or without id)
  const [actionError, setActionError] = useState(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return entries.filter((e) =>
      (topic === 'All' || e.topic === topic) &&
      (!term || `${e.title}\n${e.body}\n${e.sources}`.toLowerCase().includes(term)));
  }, [entries, topic, search]);

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach((e) => {
      if (!map.has(e.topic)) map.set(e.topic, []);
      map.get(e.topic).push(e);
    });
    return [...map.entries()];
  }, [filtered]);

  const counts = useMemo(() => {
    const c = {};
    entries.forEach((e) => { c[e.topic] = (c[e.topic] || 0) + 1; });
    return c;
  }, [entries]);

  const staleCount = entries.filter((e) => e.active && daysSince(e.lastVerified) > STALE_DAYS).length;

  const run = async (fn) => {
    setActionError(null);
    try { await fn(); } catch (err) { setActionError(err.message); }
  };

  const handleSave = async (form) => {
    await save(form);
    setEditing(null);
  };

  const handleDelete = (entry) => {
    if (!window.confirm(`Delete "${entry.title}"? The assistant will stop knowing this. (Use Hide instead to keep it.)`)) return;
    run(() => remove(entry.id));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <PageHeader
        title="Assistant Knowledge"
        subtitle="What the Newell Assistant knows. Edits apply to its next answer."
        icon={HiBookOpen}
        onAction={() => setEditing({ ...EMPTY, topic: topic === 'All' ? '' : topic })}
        actionLabel="Add Entry"
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        <AssistantUpdatesPanel updates={updates} />

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="relative">
            <HiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the knowledge base, e.g. retention, gratuity, penalty"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {['All', ...topics].map((t) => (
              <button
                key={t}
                onClick={() => setTopic(t)}
                className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
                  topic === t ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-indigo-100 hover:text-indigo-700'
                }`}
              >
                {t} <span className="opacity-70">{t === 'All' ? entries.length : counts[t]}</span>
              </button>
            ))}
          </div>
          {staleCount > 0 && (
            <div className="text-xs text-amber-700 flex items-center gap-1">
              <HiExclamation className="w-4 h-4" />
              {staleCount} {staleCount === 1 ? 'entry was' : 'entries were'} last verified more than {STALE_DAYS} days ago. The assistant re-checks them against the official texts on its next update.
            </div>
          )}
        </div>

        {(error || actionError) && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error || actionError}</div>
        )}

        {loading && entries.length === 0 ? (
          <div className="text-center text-slate-500 py-12">Loading…</div>
        ) : grouped.length === 0 ? (
          <div className="text-center text-slate-500 py-12">Nothing matches.</div>
        ) : (
          grouped.map(([name, items]) => (
            <section key={name} className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wide px-1">{name}</h2>
              {items.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  onEdit={setEditing}
                  onDelete={handleDelete}
                  onToggle={(e) => run(() => setActive(e.id, !e.active))}
                />
              ))}
            </section>
          ))
        )}
      </main>

      <SlideOutPanel
        isOpen={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit entry' : 'Add entry'}
      >
        {editing && (
          <EntryEditor
            key={editing.id || 'new'}
            initial={{ ...EMPTY, ...editing, lastVerified: editing.lastVerified || '' }}
            topics={topics}
            onSave={handleSave}
            onCancel={() => setEditing(null)}
          />
        )}
      </SlideOutPanel>
    </div>
  );
}
