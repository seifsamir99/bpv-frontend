import { useCallback, useEffect, useState } from 'react';
import { listBooks, listPrints, listPayees, listSavedPayees, listDescriptions } from '../services/chequeWriterApi';
import { listProjects } from '../services/projectsApi';

// Cheque books, the printed-cheques history, payee suggestions and projects for
// /cheque-writer. Every figure that matters comes from the server.
export function useChequeWriter() {
  const [books, setBooks] = useState([]);
  const [prints, setPrints] = useState([]);
  const [payees, setPayees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [savedPayees, setSavedPayees] = useState([]);
  const [descriptions, setDescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [b, p] = await Promise.all([listBooks(), listPrints()]);
      setBooks(b);
      setPrints(p);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Saved payees + the Pay-to suggestions (saved names first); re-read after every
  // print or save, since a print saves its payee.
  const reloadPayees = useCallback(() => {
    listPayees().then(setPayees).catch(() => setPayees([]));
    listSavedPayees().then(setSavedPayees).catch(() => setSavedPayees([]));
    listDescriptions().then(setDescriptions).catch(() => setDescriptions([]));
  }, []);

  useEffect(() => {
    reload();
    reloadPayees();
    listProjects().then(setProjects).catch(() => setProjects([]));
  }, [reload, reloadPayees]);

  const replaceBook = (book) => setBooks(prev => prev.map(b => (b.id === book.id ? book : b)));

  return { books, prints, payees, savedPayees, descriptions, reloadPayees, projects, loading, error, setError, reload, replaceBook };
}
