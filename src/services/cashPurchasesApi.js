import axios from 'axios';
import { API_BASE } from './apiBase';

// Cash Purchases (/cash-purchases): the invoices the cash buyer (Ahmed)
// photographs on his bpv-checkin /cash/<token> link, and the money they were
// paid from (BPV cheques the office ticked + cash he recorded).
// See directives/cash_purchases.md.
const API = `${API_BASE}/cash-purchases`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(err?.response?.data?.error || err?.message || fallback);
  }
};

// -> [{ id, name, designation, enabled, token, unchecked }]
export const listBuyers = () => call(() => axios.get(`${API}/buyers`), 'Failed to load');

export const uncheckedCount = () => call(() => axios.get(`${API}/unchecked-count`), 'Failed to load');

// -> { employee, totals: {given, spent, withHim}, sources: [...], invoices: [...] }
export const getOverview = (employeeId) => call(() => axios.get(`${API}/${employeeId}`), 'Failed to load');

export const updateInvoice = (id, changes) =>
  call(() => axios.put(`${API}/invoices/${id}`, changes), 'Failed to save the invoice');

export const deleteInvoice = (id) => call(() => axios.delete(`${API}/invoices/${id}`), 'Failed to delete the invoice');

export const rereadInvoice = (id) =>
  call(() => axios.post(`${API}/invoices/${id}/reread`), 'Failed to start reading the invoice');

const toForm = (fields, files) => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v ?? ''));
  [...(files || [])].forEach((f) => form.append('photos', f, f.name));
  return form;
};

// Office types in an invoice (photo optional): fields { total, sourceId, site, note, supplier, invoiceNo }
export const addInvoice = (employeeId, fields, files) =>
  call(() => axios.post(`${API}/${employeeId}/invoices`, toForm(fields, files)), 'Failed to add the invoice');

export const addPhotos = (invoiceId, files) =>
  call(() => axios.post(`${API}/invoices/${invoiceId}/photos`, toForm({}, files)), 'Failed to add the photo');

export const addCash = (employeeId, body) =>
  call(() => axios.post(`${API}/${employeeId}/cash`, body), 'Failed to add the cash');

// BPV cheques to tick as this person's money. q = a cheque or BPV number (any payee).
export const bpvCandidates = (employeeId, q) =>
  call(() => axios.get(`${API}/${employeeId}/bpv-candidates`, { params: q ? { q } : {} }), 'Failed to load BPV cheques');

export const addCheque = (employeeId, body) =>
  call(() => axios.post(`${API}/${employeeId}/cheques`, body), 'Failed to add the cheque');

export const updateSource = (id, changes) =>
  call(() => axios.put(`${API}/sources/${id}`, changes), 'Failed to save');

export const deleteSource = (id) => call(() => axios.delete(`${API}/sources/${id}`), 'Failed to delete');

export const photoUrl = (photoId, thumb = false) => `${API}/photos/${photoId}${thumb ? '?thumb=1' : ''}`;

export async function downloadExport(employeeId, kind, from, to) {
  try {
    const res = await axios.get(`${API}/${employeeId}/export.${kind}`, { params: { from, to }, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = kind === 'xlsx' ? `Cash_Invoices_${from}_to_${to}.xlsx` : `Cash_Invoice_Photos_${from}_to_${to}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    let msg = 'Download failed';
    try { msg = JSON.parse(await err.response.data.text()).error || msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
}

export const setCashPurchaseAccess = (employeeId, enabled) =>
  call(() => axios.post(`${API_BASE}/employees/${employeeId}/cash-purchase`, { enabled }),
    'Could not change cash purchase access');
