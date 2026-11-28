import React, { useState } from 'react';
import { HiCheckCircle, HiExclamation, HiPencilAlt, HiChevronDown, HiChevronRight } from 'react-icons/hi';

// The result of the Newell Assistant's self-check, shown under each answer.
// check = {status: checked|corrected|flagged|not_checked, confirmed, changes[]}
// (assistant_engine.py). Corrections are always visible, never silent.

const STYLES = {
  checked: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  corrected: 'text-amber-800 bg-amber-50 border-amber-200',
  flagged: 'text-red-700 bg-red-50 border-red-200',
  not_checked: 'text-slate-500 bg-slate-50 border-slate-200',
};

const isUrl = (s) => /^https?:\/\//i.test(s || '');

function Change({ change }) {
  const wrong = change.verdict === 'wrong';
  return (
    <li className="space-y-0.5">
      <div>
        <span className="font-semibold">{wrong ? 'Was wrong: ' : 'Not confirmed: '}</span>
        <span className="line-through decoration-1 opacity-80">{change.claim}</span>
      </div>
      {wrong && change.correction && (
        <div><span className="font-semibold">Corrected to: </span>{change.correction}</div>
      )}
      {!wrong && change.evidence && <div className="opacity-80">{change.evidence}</div>}
      {change.source && (
        <div className="opacity-80">
          Source:{' '}
          {isUrl(change.source)
            ? <a href={change.source} target="_blank" rel="noreferrer" className="underline break-all">{change.source}</a>
            : change.source}
        </div>
      )}
    </li>
  );
}

export default function AssistantCheckBadge({ check }) {
  const [open, setOpen] = useState(false);
  if (!check) return null;
  const { status = 'not_checked', confirmed = 0, changes = [] } = check;

  let icon = HiExclamation;
  let label = 'Not checked';
  if (status === 'checked') {
    icon = HiCheckCircle;
    label = confirmed ? `Checked: ${confirmed} ${confirmed === 1 ? 'fact' : 'facts'} confirmed` : 'Checked';
  } else if (status === 'corrected') {
    icon = HiPencilAlt;
    label = `Corrected after checking (${changes.length} ${changes.length === 1 ? 'change' : 'changes'})`;
  } else if (status === 'flagged') {
    label = `The check found ${changes.length} ${changes.length === 1 ? 'problem' : 'problems'}. Treat this answer with care`;
  }
  const Icon = icon;
  const expandable = changes.length > 0;

  return (
    <div className={`mt-2 rounded-lg border text-xs ${STYLES[status] || STYLES.not_checked}`}>
      <button
        type="button"
        onClick={() => expandable && setOpen((o) => !o)}
        className={`w-full flex items-center gap-1.5 px-2 py-1 text-left ${expandable ? 'cursor-pointer' : 'cursor-default'}`}
        title={status === 'not_checked' ? 'The self-check did not run for this answer' : undefined}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="font-medium">{label}</span>
        {expandable && (open ? <HiChevronDown className="w-4 h-4 ml-auto" /> : <HiChevronRight className="w-4 h-4 ml-auto" />)}
      </button>
      {open && expandable && (
        <ul className="px-3 pb-2 pt-1 space-y-2 border-t border-current/10">
          {changes.map((c, i) => <Change key={i} change={c} />)}
          {status === 'corrected' && confirmed > 0 && (
            <li className="opacity-80">{confirmed} other {confirmed === 1 ? 'fact was' : 'facts were'} confirmed.</li>
          )}
        </ul>
      )}
    </div>
  );
}
