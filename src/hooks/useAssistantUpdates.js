import { useState, useEffect, useCallback, useRef } from 'react';
import { getUpdates, runUpdate, undoChange } from '../services/assistantKnowledgeApi';

// The Newell Assistant's self-update history (assistant_updater.py): runs,
// the changes it made to the knowledge base, "Check now" and undo. While a
// run is going it polls, and tells the page to reload the entries when done.
const POLL_MS = 10000;

export default function useAssistantUpdates(onKnowledgeChanged) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [starting, setStarting] = useState(false);
  const wasRunning = useRef(false);
  const changedRef = useRef(onKnowledgeChanged);
  changedRef.current = onKnowledgeChanged;

  const reload = useCallback(async () => {
    try {
      const d = await getUpdates();
      setData(d);
      setError(null);
      if (wasRunning.current && !d.running) changedRef.current?.();
      wasRunning.current = d.running;
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    if (!data?.running) return undefined;
    const t = setInterval(reload, POLL_MS);
    return () => clearInterval(t);
  }, [data?.running, reload]);

  const checkNow = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      await runUpdate();
      wasRunning.current = true;
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }, [reload]);

  const undo = useCallback(async (changeId) => {
    await undoChange(changeId);
    await reload();
    changedRef.current?.();
  }, [reload]);

  return { data, error, starting, reload, checkNow, undo };
}
