import axios from 'axios';
import { API_BASE } from './apiBase';

// Cheque Writer (/cheque-writer): print a cheque and make its BPV in one step.
// Thin wrapper only: the BPV number, PDC/CDC, the amount in words and every
// position on the leaf come from the server (cheque_writer_service.py,
// cheque_pdf.py). See directives/cheque_writer.md.
const API = `${API_BASE}/cheques`;

const errOf = (err, fallback) =>
  err?.response?.data?.error || err?.message || fallback;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    const e = new Error(errOf(err, fallback));
    e.duplicate = Boolean(err?.response?.data?.duplicate);
    throw e;
  }
};

export const listBooks = () => call(() => axios.get(`${API}/books`), 'Failed to load cheque books');
export const updateBook = (id, data) => call(() => axios.put(`${API}/books/${id}`, data), 'Failed to save the layout');
export const listPrints = () => call(() => axios.get(`${API}/prints`), 'Failed to load printed cheques');
export const listPayees = () => call(() => axios.get(`${API}/payees`), 'Failed to load payees');
export const listDescriptions = () => call(() => axios.get(`${API}/descriptions`), 'Failed to load descriptions');
export const listSavedPayees = () => call(() => axios.get(`${API}/saved-payees`), 'Failed to load saved payees');
export const savePayee = (payee) => call(() => axios.post(`${API}/saved-payees`, payee), 'Failed to save the payee');
export const deletePayee = (id) => call(() => axios.delete(`${API}/saved-payees/${id}`), 'Failed to remove the payee');
export const amountWords = async (amount) =>
  (await call(() => axios.get(`${API}/words`, { params: { amount } }), 'Failed to read the amount')).words;
export const printCheque = (cheque) => call(() => axios.post(`${API}/prints`, cheque), 'Failed to print the cheque');
export const voidPrint = (id) => call(() => axios.post(`${API}/prints/${id}/void`), 'Failed to void the cheque');

// A PDF error comes back as JSON inside the blob; read it out so the message shows.
const pdfBlob = async (fn, fallback) => {
  try {
    const res = await fn();
    return new Blob([res.data], { type: 'application/pdf' });
  } catch (err) {
    let msg = fallback;
    try { msg = JSON.parse(await err.response.data.text()).error || fallback; } catch { /* keep fallback */ }
    throw new Error(msg);
  }
};

// The BPV voucher a cheque made, as the BPV page prints it.
export const bpvPdf = (bpvNo) =>
  pdfBlob(() => axios.get(`${API_BASE}/bpv/${encodeURIComponent(bpvNo)}/pdf`, { responseType: 'blob' }), 'Failed to make the BPV PDF');
export const printPdf = (id) =>
  pdfBlob(() => axios.get(`${API}/prints/${id}/pdf`, { responseType: 'blob' }), 'Failed to make the cheque PDF');

export const testPrintPdf = (bookId, draft) =>
  pdfBlob(() => axios.post(`${API}/books/${bookId}/test-print`, draft, { responseType: 'blob' }),
    'Failed to make the test print');

// The tab must be opened inside the click, or the browser blocks it as a pop-up;
// the PDF is put into it once it arrives.
export const openPdfTab = () => window.open('', '_blank');
export const showPdf = (tab, blob) => {
  const url = URL.createObjectURL(blob);
  if (tab && !tab.closed) tab.location.href = url;
  else window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
