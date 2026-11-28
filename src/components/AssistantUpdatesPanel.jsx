import React, { useState } from 'react';
import {
  HiRefresh, HiCheckCircle, HiPencilAlt, HiPlusCircle, HiExclamation, HiChevronDown, HiChevronRight, HiReply,
} from 'react-icons/hi';
import MarkdownText from './MarkdownText';

// "Keeping up to date" on /assistant-knowledge: the assistant's self-update
// (assistant_updater.py). Shows when it last checked the official sites, what
// was new, and every change it made to the knowledge base, each with Undo.

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

const ACTIONS = {
  update: { label: 'Updated', icon: HiPencilAlt, cls: 'text-amber-800 bg-amber-50 border-amber-200' },
  create: { label: 'Added', icon: HiPlusCircle, cls: 'text-indigo-800 bg-indigo-50 border-indigo-200' },
  verify: { label: 'Re-verified', icon: HiCheckCircle, cls: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
};

function RunSummary({ run }) {
  const [open, setOpen] = useState(false);
  if (!run) return <p className="text-xs text-slate-500">No check has run yet.</p>;
  const s = run.summary || {};
  const docs = [...(s.new || []).map((d) => ({ ...d, kind: 'New' })), ...(s.changed || []).map((d) => ({ ...d, kind: 'Changed' }))];
  const parts = [
    `${(s.new || []).length} new`,
    `${(s.changed || []).length} changed`,
    `${(s.removed || []).length} withdrawn documents`,
    `${s.knowledge_changes || 0} knowledge ${s.knowledge_changes === 1 ? 'change' : 'changes'}`,
    `${s.verified || 0} re-verified`,
  ];
  return (
    <div className="text-xs text-slate-600">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 hover:text-indigo-700">
        {open ? <HiChevronDown className="w-4 h-4" /> : <HiChevronRight className="w-4 h-4" />}
        <span>
          Last check {fmtDate(run.startedAt)}
          {run.status === 'running' && ' (running now)'}
          {run.status === 'failed' && ' (failed)'}
          {run.status === 'done' && `: ${parts.join(', ')}`}
        </span>
      </button>
      {open && (
        <div className="pl-5 pt-1 space-y-1">
          {run.error && <div className="text-red-600">{run.error}</div>}
          {docs.length === 0 && run.status === 'done' && <div>No new or changed official documents.</div>}
          {docs.map((d) => (
            <div key={`${d.kind}${d.url}`}>
              <span className="font-medium">{d.kind}:</span>{' '}
              <a href={d.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{d.title}</a>
              {d.issued && <span className="text-slate-400"> · issued {d.issued}</span>}
            </div>
          ))}
          {(s.notes || []).map((n) => <div key={n} className="text-slate-500">{n}</div>)}
          {(s.failed || []).length > 0 && (
            <div className="text-slate-500">{s.failed.length} could not be read (e.g. scanned files).</div>
          )}
        </div>
      )}
    </div>
  );
}

function Change({ change, onUndo }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const a = ACTIONS[change.action] || ACTIONS.update;
  const Icon = a.icon;
  const title = change.after?.title || change.before?.title || 'Entry';
  const undone = !!change.undoneAt;

  const undo = async () => {
    const what = change.action === 'create' ? 'remove this new entry' : 'put the entry back as it was';
    if (!window.confirm(`Undo this change? This will ${what}.`)) return;
    setBusy(true);
    setErr(null);
    try { await onUndo(change.id); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <li className={`border rounded-lg px-3 py-2 ${undone ? 'opacity-50' : ''}`}>
      <div className="flex items-start gap-2">
        <span className={`inline-flex items-center gap-1 text-[11px] font-medium border rounded px-1.5 py-0.5 shrink-0 ${a.cls}`}>
          <Icon className="w-3.5 h-3.5" /> {a.label}
        </span>
        <button onClick={() => setOpen((o) => !o)} className="flex-1 text-left min-w-0">
          <div className="text-sm font-medium text-slate-800 truncate">{title}</div>
          <div className="text-xs text-slate-500">
            {fmtDate(change.createdAt)}{change.reason && ` · ${change.reason}`}
          </div>
        </button>
        {undone ? (
          <span className="text-xs text-slate-500 shrink-0">Undone</span>
        ) : (
          <button
            onClick={undo}
            disabled={busy}
            className="text-xs text-slate-600 hover:text-red-600 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
            title="Undo this change"
          >
            <HiReply className="w-3.5 h-3.5" /> Undo
          </button>
        )}
      </div>
      {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
      {open && (
        <div className="mt-2 space-y-2 text-xs text-slate-700">
          {change.sourceUrl && (
            <div>
              <span className="font-semibold">Source: </span>
              <a href={change.sourceUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline break-all">
                {change.sourceTitle || change.sourceUrl}
              </a>
            </div>
          )}
          {change.quote && (
            <blockquote className="border-l-4 border-slate-300 bg-slate-50 pl-2 py-1 italic">“{change.quote}”</blockquote>
          )}
          {change.action !== 'verify' && (
            <div className="grid md:grid-cols-2 gap-2">
              {change.before && (
                <div className="border rounded p-2 bg-red-50/40">
                  <div className="font-semibold text-slate-500 mb-1">Before</div>
                  <MarkdownText text={change.before.body} />
                </div>
              )}
              <div className="border rounded p-2 bg-emerald-50/40">
                <div className="font-semibold text-slate-500 mb-1">{change.before ? 'After' : 'New entry'}</div>
                <MarkdownText text={change.after?.body} />
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export default function AssistantUpdatesPanel({ updates }) {
  const { data, error, starting, checkNow, undo } = updates;
  const [showAll, setShowAll] = useState(false);
  if (!data && !error) return null;
  const running = data?.running;
  const changes = data?.changes || [];
  const shown = showAll ? changes : changes.slice(0, 5);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Keeping up to date</h2>
          <p className="text-xs text-slate-500">
            Every {data?.everyDays || 14} days the assistant checks tax.gov.ae and MoHRE for new laws, decisions and guides,
            reads them against what it knows, and updates itself. It also re-checks anything verified over 90 days ago.
            {data?.library && ` Library: ${data.library.documents} official documents.`}
            {data?.nextDue && ` Next check: ${fmtDate(data.nextDue)}.`}
          </p>
        </div>
        <button
          onClick={checkNow}
          disabled={running || starting}
          className="btn-gradient-blue text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
          title="Check the official sites now"
        >
          <HiRefresh className={`w-4 h-4 ${running || starting ? 'animate-spin' : ''}`} />
          {running ? 'Checking… (a few minutes)' : 'Check now'}
        </button>
      </div>

      {error && (
        <div className="text-xs text-red-600 flex items-center gap-1"><HiExclamation className="w-4 h-4" />{error}</div>
      )}
      {data && <RunSummary run={data.runs?.[0]} />}
      {data?.reviewQueue > 0 && (
        <p className="text-xs text-slate-500">{data.reviewQueue} new documents are waiting to be read on the next check.</p>
      )}

      {changes.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-1">Changes the assistant made</div>
          <ul className="space-y-1.5">
            {shown.map((c) => <Change key={c.id} change={c} onUndo={undo} />)}
          </ul>
          {changes.length > 5 && (
            <button onClick={() => setShowAll((s) => !s)} className="text-xs text-indigo-600 hover:underline mt-1">
              {showAll ? 'Show fewer' : `Show all ${changes.length}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
