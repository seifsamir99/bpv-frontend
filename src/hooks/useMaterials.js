import { useCallback, useEffect, useState } from 'react';
import { listMaterials, addMaterial, updateMaterial, syncMaterials } from '../services/materialsApi';

export default function useMaterials() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [showRemoved, setShowRemoved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listMaterials(showRemoved);
      setItems(data.items);
      setCategories(data.categories);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [showRemoved]);

  useEffect(() => { load(); }, [load]);

  // Server returns the saved item; swap it in (or drop it if it was just removed
  // and removed items are hidden).
  const save = async (id, changes) => {
    const item = await updateMaterial(id, changes);
    setItems((prev) => prev
      .map((i) => (i.id === id ? item : i))
      .filter((i) => showRemoved || i.active));
    return item;
  };

  const add = async (item) => {
    const created = await addMaterial(item);
    setItems((prev) => [...prev, created]);
    return created;
  };

  const sync = async () => {
    const result = await syncMaterials();
    await load();
    return result;
  };

  return { items, categories, showRemoved, setShowRemoved, loading, error, reload: load, save, add, sync };
}
