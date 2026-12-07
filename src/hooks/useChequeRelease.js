import { useCallback, useEffect, useState } from 'react';
import { getMonth, getManagerLinkToken, resetManagerLinkToken } from '../services/chequeReleaseApi';

const CHECKIN_BASE_URL = import.meta.env.VITE_CHECKIN_BASE_URL || 'http://localhost:3010';

export default function useChequeRelease() {
  const now = new Date();
  const [period, setPeriod] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [token, setToken] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getMonth(period.year, period.month));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [period.year, period.month]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    getManagerLinkToken().then(setToken).catch((err) => setError(err.message));
  }, []);

  const shiftMonth = (delta) => {
    setPeriod(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const resetLink = async () => {
    setToken(await resetManagerLinkToken());
  };

  // /c/ is bpv-checkin's short form of /cheques/
  const managerLink = token ? `${CHECKIN_BASE_URL}/c/${token}` : '';

  return { period, setPeriod, shiftMonth, data, loading, error, reload: load, managerLink, resetLink };
}
