import axios from 'axios';
import { API_BASE } from './apiBase';

// Material Requests (/material-requests): what site engineers sent from their
// /materials/<token> link on bpv-checkin. The office reviews them and downloads
// a plain material list PDF to send to suppliers for a quotation.
const API = `${API_BASE}/material-requests`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(err?.response?.data?.error || err?.message || fallback);
  }
};

// -> { requests: [...], counts: { new, sent, done, rejected } }
export const listMaterialRequests = (status) =>
  call(() => axios.get(API, { params: status ? { status } : {} }), 'Failed to load material requests');

// changes: { status?, officeNote?, lpoNumber?, items?: [{ id, qty }] } (a line left out of items is removed)
export const updateMaterialRequest = (id, changes) =>
  call(() => axios.put(`${API}/${id}`, changes), 'Failed to save the request');

export const deleteMaterialRequest = (id) =>
  call(() => axios.delete(`${API}/${id}`), 'Failed to delete the request');

// The plain list for suppliers: no letterhead, no prices. lineIds = the ticked lines.
export async function downloadMaterialListPdf(id, requestNo, lineIds) {
  try {
    const res = await axios.post(`${API}/${id}/pdf`, { lineIds }, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Material_List_${requestNo}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    let msg = 'Failed to make the PDF';
    try { msg = JSON.parse(await err.response.data.text()).error || msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
}

export const setMaterialRequestAccess = (employeeId, enabled) =>
  call(() => axios.post(`${API_BASE}/employees/${employeeId}/material-request`, { enabled }),
    'Could not change material request access');
