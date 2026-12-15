import axios from 'axios';
import { API_BASE } from './apiBase';

// Main Contractor Invoices (/client-invoices). Thin wrapper only: every total and
// balance comes from the server (client_invoices_service.py).
const API = `${API_BASE}/client-invoices`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data;
  } catch (err) {
    const e = new Error(err?.response?.data?.error || err?.message || fallback);
    e.needsConfirm = !!err?.response?.data?.needs_confirm;
    throw e;
  }
};

// Saves that can carry a file are multipart: the fields as JSON, plus the file.
const formOf = (data, file) => {
  const form = new FormData();
  form.append('data', JSON.stringify(data));
  if (file) form.append('file', file);
  return form;
};

export const listClients = async () =>
  (await call(() => axios.get(API), 'Failed to load invoices')).clients;

export const addInvoice = async (projectId, data, file) =>
  call(() => axios.post(`${API}/${projectId}/invoices`, formOf(data, file)), 'Failed to save invoice');

export const updateInvoice = async (projectId, invoiceId, data, file) =>
  call(() => axios.put(`${API}/${projectId}/invoices/${invoiceId}`, formOf(data, file)), 'Failed to save invoice');

export const recordPayment = async (data, file) =>
  call(() => axios.post(`${API}/payments`, formOf(data, file)), 'Failed to save cheque');

// kind: 'invoice' | 'replaced' (ownerId = invoice), 'cheque' (payment), 'other' (site)
export const addFile = async (kind, ownerId, file) => {
  const form = new FormData();
  form.append('kind', kind);
  form.append('owner_id', ownerId);
  form.append('file', file);
  return call(() => axios.post(`${API}/files`, form), 'Failed to upload file');
};

export const deleteFile = async (token) =>
  call(() => axios.delete(`${API}/files/${token}`), 'Failed to delete file');

export const fileUrl = (file) => `${API}/files/${file.token}`;

// The PDF the app prints itself, for invoices made from a client certificate.
export const generatedUrl = (invoice) => `${API_BASE}/projects/invoices/${invoice.id}/pdf?inline=1`;
