import { useCallback, useEffect, useRef, useState } from 'react';
import { listBuyers, getOverview } from '../services/cashPurchasesApi';
import { markCashSeen } from './useDashboardAlerts';

// The office's Cash Purchases page: the people with a cash-purchase link, and
// for the chosen one, his money sources (with what's left) and his invoices.
// While any invoice is still being read by the AI, it refreshes every few
// seconds so the supplier / VAT figures appear by themselves.
export default function useCashPurchases() {
  const [buyers, setBuyers] = useState([]);
  const [employeeId, setEmployeeId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const timer = useRef(null);

  const loadBuyers = useCallback(async () => {
    try {
      const list = await listBuyers();
      setBuyers(list);
      setEmployeeId((cur) => cur || (list[0] ? String(list[0].id) : ''));
      if (!list.length) setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!employeeId) return;
    if (!quiet) setLoading(true);
    try {
      setData(await getOverview(employeeId));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => { loadBuyers(); }, [loadBuyers]);
  useEffect(() => { setData(null); load(); }, [load]);

  // Cash he recorded counts as new on the Dashboard card until it is shown here.
  // If saving that fails, the number just stays until the next visit.
  useEffect(() => {
    if (data) markCashSeen(data.employee.id, data.sources).catch(() => {});
  }, [data]);

  const pending = data?.invoices?.some((i) => i.aiStatus === 'pending');
  useEffect(() => {
    clearTimeout(timer.current);
    if (pending) timer.current = setTimeout(() => load(true), 5000);
    return () => clearTimeout(timer.current);
  }, [pending, data, load]);

  return {
    buyers, employeeId, setEmployeeId, data, loading, error, setError,
    reload: () => { load(true); loadBuyers(); },
  };
}
