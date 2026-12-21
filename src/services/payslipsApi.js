import axios from 'axios';
import { API_BASE } from './apiBase';

// Payslips published from the Payroll page to each person's own page
// (bpv-checkin /my). month is 0-indexed, like the rest of payroll.
const API = `${API_BASE}/payslips`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(err?.response?.data?.error || err?.message || fallback);
  }
};

// -> [{ employeeId, name, status: new | published | changed | no-payroll, net, publishedNet, publishedAt }]
export const listPayslips = (year, month) =>
  call(() => axios.get(API, { params: { year, month } }), 'Could not load the payslips');
export const publishPayslips = (year, month, employeeIds) =>
  call(() => axios.post(`${API}/publish`, { year, month, employeeIds }), 'Could not publish');
export const unpublishPayslip = (year, month, employeeId) =>
  call(() => axios.post(`${API}/unpublish`, { year, month, employeeId }), 'Could not remove it');
export const previewUrl = (year, month, employeeId) =>
  `${API}/${encodeURIComponent(employeeId)}/preview?year=${year}&month=${month}&inline=1`;
