/**
 * Everything the dashboard's "Needs attention" panel shows, worked out from
 * endpoints that already exist. The only thing it writes is a dismissal.
 *
 * Each alert: { id, group, module, severity, title, detail, link, amount? }
 *   group    'signatures' | 'requests' | 'cheques' | 'data' | 'system'
 *   module   the dashboard card it badges: 'cheque-signatures' | 'material-requests' | 'cash-purchases' | 'delivery-orders' | 'pdc' | 'accounts' | 'time-log' | 'assistant-knowledge'
 *   severity 'red' (act today) | 'amber' (coming up / take a look) | 'info' (good to know, nothing to do)
 *   members  what the alert is about, for dismissing (see below)
 *   badge    'red' colours the card's number red without making the line itself urgent
 *   seenKey  clears by itself once the office opens the page (see cashPurchaseAlerts)
 *
 * Dismissing: the user can hide an alert they don't care about. What is
 * stored is the alert's id and its members, on the server
 * (/api/dashboard/dismissed, table dashboard_dismissed_alerts), so every
 * device hides the same alerts.
 * A dismissed alert stays hidden while every one of its current members was
 * there when it was dismissed; anything new brings it back. So a cheque
 * whose date or amount is edited comes back, and the "older cheques"
 * summary comes back when a new cheque joins it, but not when one leaves.
 *
 * The checks run side by side with Promise.allSettled, so one that fails
 * turns into its own "Couldn't check" line instead of blanking the others.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API_BASE } from '../services/apiBase';
import { bpvApi } from '../services/api';
import { timeEntriesApi } from '../services/timeEntriesApi';
import { buildPdcList } from '../utils/pdcList';
import { parseChequeDate, isUnrepresentable } from '../utils/chequeDate';
import { getUnsigned } from '../services/chequeSignatureApi';

export const PDC_WINDOW_DAYS = 10; // amber: due in the next 10 days
const PDC_OVERDUE_DAYS = 30;     // red: due today or overdue up to a month; older ones are summarised
const MISSING_CHECKOUT_DAYS = 7; // look this far back for a check-in with no check-out
const UPDATER_GRACE_DAYS = 2;    // the assistant self-update may run this late before it is flagged

const CASH_POLL_MS = 60 * 1000;   // how often an open dashboard looks for new cash purchases
const MAX_SEEN = 200;            // newest cash records marked seen at once (the server caps a list)

const DAY_MS = 24 * 60 * 60 * 1000;

// Local midnight, so "days until" counts calendar days, not 24h blocks.
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (from, to) => Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);

const fmtDate = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
export const fmtAED = (n) => new Intl.NumberFormat('en-AE', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(n || 0);

const isReleased = (pdc) => pdc.status === 'Released';

// --- Cheques ---------------------------------------------------------------

export function pdcAlerts(pdcs, today) {
  const alerts = [];
  const old = [];

  pdcs.forEach((pdc) => {
    const released = isReleased(pdc);
    const date = parseChequeDate(pdc.chequeDate);
    if (!date || Number.isNaN(date.getTime())) return; // reported under data errors
    const days = daysBetween(today, date);

    if (days > PDC_WINDOW_DAYS) return;
    // A released cheque still shows until its date passes: the money hasn't
    // left the bank yet. After that it is done with.
    if (released && days < 0) return;
    if (days < -PDC_OVERDUE_DAYS) { old.push(pdc); return; }

    const when = days === 0 ? 'due today'
      : days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue`
      : `in ${days} day${days === 1 ? '' : 's'}`;

    alerts.push({
      id: `pdc-${pdc.chequeNo}`,
      group: 'cheques',
      module: released ? null : 'pdc', // nothing left to do, so it isn't counted on the PDC card
      severity: released ? 'info' : days <= 0 ? 'red' : 'amber',
      title: `Cheque ${pdc.chequeNo}${pdc.company ? ` · ${pdc.company}` : ''}`,
      detail: `AED ${fmtAED(pdc.amount)} · ${fmtDate(date)} · ${when}${released ? ' · Released' : ''}`,
      link: '/pdc',
      amount: pdc.amount || 0,
      // Released is part of it, so a dismissed released cheque comes back if it is set to Not Released.
      members: [`${pdc.chequeNo}|${pdc.chequeDate}|${pdc.amount}${released ? '|Released' : ''}`],
      sortKey: days,
    });
  });

  alerts.sort((a, b) => a.sortKey - b.sortKey);

  if (old.length) {
    const total = old.reduce((s, p) => s + (p.amount || 0), 0);
    alerts.push({
      id: 'pdc-old',
      group: 'cheques',
      module: 'pdc',
      severity: 'amber',
      title: `${old.length} older cheque${old.length === 1 ? '' : 's'} still Not Released`,
      detail: `Dated more than ${PDC_OVERDUE_DAYS} days ago · AED ${fmtAED(total)} · mark them Released on the PDC Tracker if they were paid`,
      link: '/pdc',
      count: old.length,
      members: old.map(p => String(p.chequeNo)),
      sortKey: Infinity,
    });
  }
  return alerts;
}

// --- Cheques the manager hasn't signed yet -------------------------------------

// Every unsigned cheque, every day, until it is ticked on /cheque-signatures.
// Not dismissible: the whole point is that it can't be forgotten (a supplier
// once came to collect a cheque nobody had handed over for signing).
export async function unsignedChequeAlerts() {
  const cheques = await getUnsigned();
  return cheques.map((c) => {
    const date = parseChequeDate(c.chequeDate);
    const dated = date && !Number.isNaN(date.getTime()) ? fmtDate(date) : c.chequeDate;
    return {
      id: `sign-${c.kind}-${c.bpvNo}-${c.chequeNo}`,
      group: 'signatures',
      module: 'cheque-signatures',
      severity: 'red',
      title: `Cheque ${c.chequeNo}${c.company ? ` · ${c.company}` : ''}`,
      detail: `AED ${fmtAED(c.amount)} · ${c.source === 'manual' ? 'manual PDC' : `BPV ${c.bpvNo}`} · dated ${dated} · get it signed before the supplier collects it`,
      link: '/cheque-signatures',
      dismissible: false,
    };
  });
}

// --- Data errors -----------------------------------------------------------

// A cheque number with a date nothing can read is dropped from every PDC/CDC
// month view without a word, so the cheque just goes missing.
export function unreadableChequeDateAlerts(vouchers) {
  const bad = [];
  vouchers.forEach((v) => {
    (v.lineItems || []).forEach((item) => {
      if (!item.chequeNo) return;
      const raw = item.chequeDate;
      // A blank date is not flagged: security cheques (e.g. 1184/1185 held
      // by Sumer) are deliberately undated. Only a date someone typed and
      // nothing can read is an error.
      if (!raw || !String(raw).trim()) return;
      if (isUnrepresentable(raw)) bad.push({ bpvNo: v.bpvNo, chequeNo: item.chequeNo, raw });
    });
  });
  // One row per cheque, so each can be dismissed on its own.
  return bad.map(b => ({
    id: `data-chqdate-${b.bpvNo}-${b.chequeNo}`,
    group: 'data',
    module: 'accounts',
    severity: 'amber',
    title: `BPV #${b.bpvNo}, cheque ${b.chequeNo}: date "${b.raw}" can't be read`,
    detail: "This cheque doesn't show in any PDC/CDC month until the date is fixed on the BPV",
    link: '/bpv',
    members: [String(b.raw)],
  }));
}

export async function missingCheckoutAlerts(today) {
  const months = [[today.getFullYear(), today.getMonth() + 1]];
  const back = new Date(today.getTime() - MISSING_CHECKOUT_DAYS * DAY_MS);
  if (back.getMonth() !== today.getMonth()) {
    months.push([back.getFullYear(), back.getMonth() + 1]);
  }

  const responses = await Promise.all(months.map(([y, m]) => timeEntriesApi.getAll(y, m)));
  const entries = responses.flatMap(r => (r && r.data) || []);

  return entries
    .filter((e) => {
      if (!e.checkInAt || e.checkOutAt || e.status) return false;
      const [y, m, d] = e.entryDate.split('-').map(Number);
      const days = daysBetween(new Date(y, m - 1, d), today);
      return days >= 1 && days <= MISSING_CHECKOUT_DAYS; // today isn't over yet
    })
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
    .map((e) => {
      const [y, m, d] = e.entryDate.split('-').map(Number);
      const checkIn = new Date(e.checkInAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      return {
        id: `checkout-${e.id}`,
        group: 'data',
        module: 'time-log',
        severity: 'amber',
        title: `${e.name}: no check-out`,
        detail: `${fmtDate(new Date(y, m - 1, d))} · checked in ${checkIn} · add the check-out with the pencil on Time Log`,
        link: '/time-log',
        members: [String(e.checkInAt)],
      };
    });
}

// --- Material requests -------------------------------------------------------

// One line per request a site engineer sent that the office hasn't handled
// yet (status New). It leaves by itself once the status changes.
export async function materialRequestAlerts() {
  const res = await axios.get(`${API_BASE}/material-requests`, { params: { status: 'new' } });
  const requests = (res.data && res.data.data && res.data.data.requests) || [];
  return requests.map(r => ({
    id: `mr-${r.requestNo}`,
    group: 'requests',
    module: 'material-requests',
    severity: 'amber',
    title: `${r.requestNo} from ${r.engineerName}: ${r.items.length} item${r.items.length === 1 ? '' : 's'} for ${r.site}`,
    detail: `Sent ${fmtDate(new Date(r.createdAt))}${r.note ? ` · "${r.note}"` : ''}`,
    link: '/material-requests',
    members: [r.requestNo],
  }));
}

// --- Delivery orders -----------------------------------------------------------

// Delivery notes (from the engineers or a scan) nobody has checked yet: until
// they are, they don't count as delivered. Members are their ids, so a
// dismissed line comes back with a new one.
export async function deliveryOrderAlerts() {
  const res = await axios.get(`${API_BASE}/delivery-orders/unchecked`);
  const { ids = [], newest, suppliers = [] } = (res.data && res.data.data) || {};
  if (!ids.length) return [];
  const names = suppliers.slice(0, 3).join(', ') + (suppliers.length > 3 ? '…' : '');
  return [{
    id: 'delivery-orders',
    group: 'requests',
    module: 'delivery-orders',
    severity: 'amber',
    title: `${ids.length} delivery order${ids.length === 1 ? '' : 's'} to check`,
    detail: `${names ? `${names} · ` : ''}newest added ${fmtDate(new Date(newest))}`,
    link: '/delivery-orders',
    members: ids.map(String),
    count: ids.length,
  }];
}

// --- Cash purchases ----------------------------------------------------------

// What the buyer sent that the office hasn't dealt with: one line for purchases
// not ticked Checked yet (members are their ids, so a dismissed line comes back
// with a new one), and one per cash amount he recorded at site. Cash has no
// Checked tick, so it counts as new until /cash-purchases is opened, which
// calls markCashSeen(). Both feed the red number on the Cash Purchases card.
const cashSeenKey = (employeeId) => `cash-in-${employeeId}`;

export async function cashPurchaseAlerts() {
  const res = await axios.get(`${API_BASE}/cash-purchases/buyers`);
  const buyers = (res.data && res.data.data) || [];
  const perBuyer = await Promise.all(buyers.map(async (b) => {
    const ov = await axios.get(`${API_BASE}/cash-purchases/${b.id}`);
    const { invoices = [], sources = [] } = (ov.data && ov.data.data) || {};
    const out = [];

    const open = invoices.filter(i => !i.checked);
    if (open.length) {
      const total = open.reduce((s, i) => s + Number(i.amount || 0), 0);
      out.push({
        id: `cash-${b.id}`,
        group: 'requests',
        module: 'cash-purchases',
        severity: 'amber',
        badge: 'red',
        title: `${b.name}: ${open.length} invoice${open.length === 1 ? '' : 's'} to check`,
        detail: `AED ${fmtAED(total)} · newest ${fmtDate(new Date(open[0].createdAt))}`,
        link: '/cash-purchases',
        members: open.map(i => String(i.id)),
        count: open.length,
      });
    }

    sources.filter(s => s.kind === 'cash' && s.addedBy === 'employee').forEach((s) => {
      out.push({
        id: `cash-in-${b.id}-${s.id}`,
        seenKey: cashSeenKey(b.id),
        group: 'requests',
        module: 'cash-purchases',
        severity: 'amber',
        badge: 'red',
        title: `${b.name} received AED ${fmtAED(Number(s.amount))} cash${s.givenBy ? ` from ${s.givenBy}` : ''}`,
        detail: `${s.date ? `${fmtDate(new Date(`${s.date}T00:00:00`))} · ` : ''}recorded on the phone · clears when you open Cash Purchases`,
        link: '/cash-purchases',
        members: [String(s.id)],
      });
    });
    return out;
  }));
  return perBuyer.flat();
}

// Called by /cash-purchases once it has shown the buyer's cash.
export async function markCashSeen(employeeId, sources) {
  const ids = sources.filter(s => s.kind === 'cash' && s.addedBy === 'employee').map(s => String(s.id));
  if (!ids.length) return;
  await axios.post(DISMISSED_URL, { alertId: cashSeenKey(employeeId), members: ids.slice(-MAX_SEEN) });
}

// --- System ----------------------------------------------------------------

export async function assistantUpdaterAlerts(today) {
  const res = await axios.get(`${API_BASE}/assistant/updates`);
  const s = res.data || {};
  const alerts = [];
  const lastFinished = (s.runs || []).find(r => r.status !== 'running');

  if (lastFinished && lastFinished.status !== 'done') {
    alerts.push({
      id: `sys-updater-failed-${lastFinished.id}`,
      group: 'system',
      module: 'assistant-knowledge',
      severity: 'red',
      title: 'Newell Assistant self-update failed',
      detail: `${fmtDate(new Date(lastFinished.startedAt))}${lastFinished.error ? ` · ${lastFinished.error}` : ''}`,
      link: '/assistant-knowledge',
      members: [String(lastFinished.id)],
    });
  }

  if (!s.running && s.nextDue) {
    const late = daysBetween(new Date(s.nextDue), today);
    if (late > UPDATER_GRACE_DAYS) {
      alerts.push({
        id: 'sys-updater-late',
        group: 'system',
        module: 'assistant-knowledge',
        severity: 'amber',
        title: `Newell Assistant self-update is ${late} days late`,
        detail: `It was due ${fmtDate(new Date(s.nextDue))}. Open Assistant Knowledge and press "Check now"`,
        link: '/assistant-knowledge',
        members: [String(s.nextDue)],
      });
    }
  }
  return alerts;
}

const checkFailed = (name) => ({
  id: `sys-check-${name}`,
  group: 'system',
  module: null,
  severity: 'amber',
  title: `Couldn't check ${name}`,
  detail: 'The server answered with an error. Refresh to try again.',
  link: null,
  dismissible: false,
});

// --- Dismissed alerts (on the server, shared by every device) --------------

const DISMISSED_URL = `${API_BASE}/dashboard/dismissed`;

// Before 2026-12-05 dismissals lived in this browser's localStorage. Any
// left there are sent to the server once, then the local copy is dropped.
const LEGACY_KEY = 'dashboardDismissedAlerts';

async function uploadLegacyDismissals() {
  let legacy;
  try {
    legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
  } catch {
    legacy = null;
  }
  if (!legacy || typeof legacy !== 'object' || Array.isArray(legacy)) {
    localStorage.removeItem(LEGACY_KEY);
    return;
  }
  await Promise.all(Object.entries(legacy).map(([alertId, members]) => (
    axios.post(DISMISSED_URL, { alertId, members: Array.isArray(members) ? members.map(String) : [] })
  )));
  localStorage.removeItem(LEGACY_KEY); // only once every one has been saved
}

async function fetchDismissed() {
  try {
    await uploadLegacyDismissals();
  } catch (e) {
    console.warn('Could not move old dismissals to the server (will retry next visit):', e);
  }
  const res = await axios.get(DISMISSED_URL);
  return (res.data && res.data.data) || {};
}

export const canDismiss = (alert) => alert.dismissible !== false;

// What a dismissal is stored under: normally the alert's own id.
const keyOf = (alert) => alert.seenKey || alert.id;

export function isDismissed(alert, map) {
  if (!canDismiss(alert)) return false;
  const stored = map[keyOf(alert)];
  if (!stored) return false;
  const seen = new Set(stored);
  return (alert.members || []).every(m => seen.has(m));
}

// --- Hook ------------------------------------------------------------------

export function useDashboardAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState(null);
  const [dismissedMap, setDismissedMap] = useState({});

  const refresh = useCallback(async () => {
    setLoading(true);
    const today = startOfDay(new Date());

    try {
      await axios.get(`${API_BASE}/health`, { timeout: 15000 });
    } catch {
      setAlerts([{
        id: 'sys-backend-down',
        group: 'system',
        module: null,
        severity: 'red',
        title: "Can't reach the server",
        detail: 'Nothing in the app can load or save right now. If this lasts more than a few minutes, the backend on Railway needs a look.',
        link: null,
        dismissible: false,
      }]);
      setCheckedAt(new Date());
      setLoading(false);
      return;
    }

    // One voucher fetch feeds both the cheque and the cheque-date checks.
    const bpvPromise = bpvApi.getAll();

    const [signatures, requests, deliveries, cash, cheques, chequeDates, checkouts, updater, dismissals] = await Promise.allSettled([
      unsignedChequeAlerts(),
      materialRequestAlerts(),
      deliveryOrderAlerts(),
      cashPurchaseAlerts(),
      bpvPromise.then(bpv => buildPdcList(bpv)).then(({ pdcs }) => pdcAlerts(pdcs, today)),
      bpvPromise.then(bpv => unreadableChequeDateAlerts(bpv.data || [])),
      missingCheckoutAlerts(today),
      assistantUpdaterAlerts(today),
      fetchDismissed(),
    ]);

    const take = (result, name) => (
      result.status === 'fulfilled' ? result.value : [checkFailed(name)]
    );

    // If dismissals can't be read, show everything rather than guess.
    if (dismissals.status === 'fulfilled') setDismissedMap(dismissals.value);
    setAlerts([
      ...take(signatures, 'cheque signatures'),
      ...take(requests, 'material requests'),
      ...take(deliveries, 'delivery orders'),
      ...take(cash, 'cash purchases'),
      ...take(cheques, 'PDC cheques'),
      ...take(chequeDates, 'cheque dates'),
      ...take(checkouts, 'Time Log'),
      ...take(updater, 'the Assistant self-update'),
      ...(dismissals.status === 'fulfilled' ? [] : [checkFailed('dismissed alerts')]),
    ]);
    setCheckedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // The buyer sends things all day while this page sits open, so look for new
  // ones every minute and whenever the tab is looked at again. Only this one
  // check: it is light, and the panel doesn't flash. A failed look is skipped.
  useEffect(() => {
    let alive = true;
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const [cash, saved] = await Promise.all([cashPurchaseAlerts(), axios.get(DISMISSED_URL)]);
        if (!alive) return;
        const map = (saved.data && saved.data.data) || {};
        const seen = Object.fromEntries(cash.filter(a => a.seenKey && map[a.seenKey]).map(a => [a.seenKey, map[a.seenKey]]));
        setDismissedMap(prev => ({ ...prev, ...seen }));
        setAlerts((prev) => {
          if (prev.some(a => a.id === 'sys-backend-down')) return prev;
          const rest = prev.filter(a => a.module !== 'cash-purchases' && a.id !== 'sys-check-cash purchases');
          return [...rest, ...cash];
        });
      } catch { /* next look will do */ }
    };
    const timer = setInterval(look, CASH_POLL_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);

  // Both change the panel straight away, then save; if the save fails the
  // change is undone and the user told, so the panel never shows a state
  // the other devices don't have.
  const dismiss = useCallback(async (alert) => {
    if (!canDismiss(alert)) return;
    const members = alert.members || [];
    let before;
    setDismissedMap((prev) => {
      before = prev;
      // Keep members seen before as well (the server does the same union),
      // so a summary that briefly shrank and grew back stays dismissed.
      const merged = Array.from(new Set([...(prev[keyOf(alert)] || []), ...members]));
      return { ...prev, [keyOf(alert)]: merged };
    });
    try {
      const res = await axios.post(DISMISSED_URL, { alertId: keyOf(alert), members });
      const saved = res.data && res.data.data;
      if (saved) setDismissedMap(prev => ({ ...prev, ...saved }));
    } catch (e) {
      setDismissedMap(before);
      window.alert("Couldn't dismiss that alert: the server didn't save it. Please try again.");
    }
  }, []);

  const restore = useCallback(async (alert) => {
    let before;
    setDismissedMap((prev) => {
      before = prev;
      const next = { ...prev };
      delete next[alert.id];
      return next;
    });
    try {
      await axios.delete(`${DISMISSED_URL}/${encodeURIComponent(alert.id)}`);
    } catch (e) {
      setDismissedMap(before);
      window.alert("Couldn't restore that alert: the server didn't save it. Please try again.");
    }
  }, []);

  const visible = useMemo(() => alerts.filter(a => !isDismissed(a, dismissedMap)), [alerts, dismissedMap]);
  const dismissed = useMemo(() => alerts.filter(a => !a.seenKey && isDismissed(a, dismissedMap)), [alerts, dismissedMap]);

  // Badge per dashboard card: how many alerts still showing, and the worst severity.
  const countsByModule = useMemo(() => {
    const out = {};
    visible.forEach((a) => {
      if (!a.module) return;
      const cur = out[a.module] || { count: 0, severity: 'amber' };
      cur.count += a.count || 1;
      if (a.severity === 'red' || a.badge === 'red') cur.severity = 'red';
      out[a.module] = cur;
    });
    return out;
  }, [visible]);

  return { alerts: visible, dismissed, dismiss, restore, loading, checkedAt, refresh, countsByModule };
}

export default useDashboardAlerts;
