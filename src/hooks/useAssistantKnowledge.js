import { useState, useEffect, useCallback } from 'react';
import {
  listKnowledge, createKnowledge, updateKnowledge, deleteKnowledge,
} from '../services/assistantKnowledgeApi';

// State for /assistant-knowledge. The server owns ordering; after every write
// we reload so the list always matches what the assistant reads.
export default function useAssistantKnowledge() {
  const [entries, setEntries] = useState([]);
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listKnowledge();
      setEntries(data.entries || []);
      setTopics(data.topics || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const save = useCallback(async (entry) => {
    const saved = entry.id
      ? await updateKnowledge(entry.id, entry)
      : await createKnowledge(entry);
    await reload();
    return saved;
  }, [reload]);

  const remove = useCallback(async (id) => {
    await deleteKnowledge(id);
    await reload();
  }, [reload]);

  const setActive = useCallback(async (id, active) => {
    await updateKnowledge(id, { active });
    await reload();
  }, [reload]);

  return { entries, topics, loading, error, reload, save, remove, setActive };
}
