import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { HiBell, HiInbox, HiCreditCard, HiExclamation, HiServer, HiCheckCircle, HiRefresh, HiChevronRight, HiX, HiEyeOff, HiReply, HiPencilAlt } from 'react-icons/hi';
import { fmtAED, canDismiss, PDC_WINDOW_DAYS } from '../hooks/useDashboardAlerts';

const GROUPS = [
  { id: 'signatures', title: 'Not signed yet', icon: HiPencilAlt },
  { id: 'requests', title: 'Requests to handle', icon: HiInbox },
  { id: 'cheques', title: 'Cheques due', icon: HiCreditCard },
  { id: 'data', title: 'Data errors', icon: HiExclamation },
  { id: 'system', title: 'System', icon: HiServer },
];

const COLLAPSE_AFTER = 6;

const DOT = {
  red: 'bg-red-500',
  amber: 'bg-amber-400',
  info: 'bg-slate-300',
};

// The dismiss button sits beside the link, not inside it, so clicking it
// never opens the page.
function AlertRow({ alert, onDismiss }) {
  const body = (
    <div className="flex items-start gap-3 px-4 py-2.5">
      <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${DOT[alert.severity]}`} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${alert.severity === 'red' ? 'text-red-700' : 'text-slate-800'}`}>
          {alert.title}
        </p>
        <p className="text-xs text-slate-500 break-words">{alert.detail}</p>
      </div>
      {alert.link && <HiChevronRight className="mt-1 w-4 h-4 text-slate-300 group-hover:text-slate-500 flex-shrink-0" />}
    </div>
  );

  return (
    <li className="flex items-stretch hover:bg-slate-50 transition-colors">
      {alert.link
        ? <Link to={alert.link} className="group block flex-1 min-w-0">{body}</Link>
        : <div className="flex-1 min-w-0">{body}</div>}
      {canDismiss(alert) && (
        <button
          onClick={() => onDismiss(alert)}
          title="Dismiss: not important"
          className="px-3 text-slate-300 hover:text-slate-600"
        >
          <HiX className="w-4 h-4" />
        </button>
      )}
    </li>
  );
}

function DismissedRow({ alert, onRestore }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-slate-300" />
      <p className="flex-1 min-w-0 text-sm text-slate-400 truncate" title={alert.detail}>{alert.title}</p>
      <button
        onClick={() => onRestore(alert)}
        className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 flex-shrink-0"
      >
        <HiReply className="w-3.5 h-3.5" /> Restore
      </button>
    </li>
  );
}

function AlertGroup({ group, alerts, onDismiss }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = group.icon;
  const shown = expanded ? alerts : alerts.slice(0, COLLAPSE_AFTER);
  const reds = alerts.filter(a => a.severity === 'red').length;

  // The cheque header carries the money due soon (overdue + the next PDC_WINDOW_DAYS, released or not).
  const dueTotal = group.id === 'cheques'
    ? alerts.reduce((s, a) => s + (a.amount || 0), 0)
    : 0;

  return (
    <div>
      <div className="flex items-center gap-2 px-4 pt-3 pb-1">
        <Icon className="w-4 h-4 text-slate-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{group.title}</h3>
        {reds > 0 && (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">{reds} urgent</span>
        )}
        {dueTotal > 0 && (
          <span className="ml-auto text-xs text-slate-500">AED <span className="font-semibold text-slate-700">{fmtAED(dueTotal)}</span> due</span>
        )}
      </div>
      <ul className="divide-y divide-slate-100">
        {shown.map(a => <AlertRow key={a.id} alert={a} onDismiss={onDismiss} />)}
      </ul>
      {alerts.length > COLLAPSE_AFTER && (
        <button
          onClick={() => setExpanded(e => !e)}
          className="px-4 py-2 text-xs font-medium text-blue-600 hover:text-blue-800"
        >
          {expanded ? 'Show less' : `Show all (${alerts.length})`}
        </button>
      )}
    </div>
  );
}

export default function AlertsPanel({ alerts, dismissed = [], loading, checkedAt, onRefresh, onDismiss, onRestore }) {
  const [showDismissed, setShowDismissed] = useState(false);
  const total = alerts.length;
  const reds = alerts.filter(a => a.severity === 'red').length;

  return (
    <section className="mb-10 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${reds ? 'bg-red-100' : total ? 'bg-amber-100' : 'bg-emerald-100'}`}>
          <HiBell className={`w-5 h-5 ${reds ? 'text-red-600' : total ? 'text-amber-600' : 'text-emerald-600'}`} />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-slate-700">Needs attention</h2>
          {checkedAt && !loading && (
            <p className="text-xs text-slate-400">
              Checked {checkedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          title="Check again"
          className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <HiRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="px-4 py-4 space-y-2 animate-pulse">
          <div className="h-3 bg-slate-100 rounded w-2/3" />
          <div className="h-3 bg-slate-100 rounded w-1/2" />
        </div>
      ) : total === 0 ? (
        <div className="flex items-center gap-2 px-4 py-4 text-sm text-emerald-700">
          <HiCheckCircle className="w-5 h-5" />
          {dismissed.length
            ? "All clear: nothing left that you haven't dismissed."
            : `All clear: no cheques due in the next ${PDC_WINDOW_DAYS} days and nothing broken.`}
        </div>
      ) : (
        <div className="pb-2 divide-y divide-slate-100">
          {GROUPS.map((g) => {
            const items = alerts.filter(a => a.group === g.id);
            return items.length ? <AlertGroup key={g.id} group={g} alerts={items} onDismiss={onDismiss} /> : null;
          })}
        </div>
      )}

      {!loading && dismissed.length > 0 && (
        <div className="border-t border-slate-100">
          <button
            onClick={() => setShowDismissed(v => !v)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-600"
          >
            <HiEyeOff className="w-3.5 h-3.5" />
            {showDismissed ? 'Hide dismissed' : `Show dismissed (${dismissed.length})`}
          </button>
          {showDismissed && (
            <ul className="pb-2 divide-y divide-slate-50">
              {dismissed.map(a => <DismissedRow key={a.id} alert={a} onRestore={onRestore} />)}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
