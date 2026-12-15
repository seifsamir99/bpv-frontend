import { useCallback, useEffect, useState } from 'react';
import * as api from '../services/clientInvoicesApi';
import * as projectsApi from '../services/projectsApi';

// /client-invoices state: every contractor with its sites, invoices, payments and
// files. Each action re-reads the list, so no balance is ever worked out here.
export function useClientInvoices() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setClients(await api.listClients());
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // Errors are re-thrown so the form that caused them can show them.
  const act = async (fn) => {
    const result = await fn();
    await reload();
    return result;
  };

  return {
    clients, loading, error, reload,
    addInvoice: (projectId, data, file) => act(() => api.addInvoice(projectId, data, file)),
    updateInvoice: (projectId, id, data, file) => act(() => api.updateInvoice(projectId, id, data, file)),
    recordPayment: (data, file) => act(() => api.recordPayment(data, file)),
    addFile: (kind, ownerId, file) => act(() => api.addFile(kind, ownerId, file)),
    deleteFile: (token) => act(() => api.deleteFile(token)),
    // Shared with /projects
    previewInvoice: projectsApi.previewInvoice,
    issueInvoice: (projectId, data) => act(() => projectsApi.saveInvoice(projectId, data)),
    deleteInvoice: (id) => act(() => projectsApi.deleteInvoice(id)),
    deleteReceipt: (id) => act(() => projectsApi.deleteReceipt(id)),
  };
}
