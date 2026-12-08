import { useCallback, useEffect, useState } from 'react';
import {
  listMaterialRequests, updateMaterialRequest, deleteMaterialRequest,
} from '../services/materialRequestsApi';

export default function useMaterialRequests() {
  const [status, setStatus] = useState('new'); // '' = all
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ new: 0, sent: 0, done: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listMaterialRequests(status);
      setRequests(data.requests);
      setCounts(data.counts);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  // The server returns the saved request. It stays in the list even if its
  // status no longer matches the filter, so it doesn't vanish while open;
  // the counts are re-read so the tabs stay right.
  const save = async (id, changes) => {
    const saved = await updateMaterialRequest(id, changes);
    setRequests((prev) => prev.map((r) => (r.id === id ? saved : r)));
    listMaterialRequests('new').then((d) => setCounts(d.counts)).catch(() => {});
    return saved;
  };

  const remove = async (id) => {
    await deleteMaterialRequest(id);
    setRequests((prev) => prev.filter((r) => r.id !== id));
    listMaterialRequests('new').then((d) => setCounts(d.counts)).catch(() => {});
  };

  return { status, setStatus, requests, counts, loading, error, reload: load, save, remove };
}
