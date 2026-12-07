import axios from 'axios';
import { API_BASE } from './apiBase';

// Cheque Release tracker (/cheque-release): the office's read-only view of the
// month's PDC + CDC cheques and the manager's "released" switches. The list is
// built on the server (cheque_release_service.py); the switches can only be
// flipped from the manager's link on bpv-checkin.
const API = `${API_BASE}/cheque-release`;

const errOf = (err, fallback) =>
  err?.response?.data?.error || err?.message || fallback;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(errOf(err, fallback));
  }
};

// month is 0-11, like the rest of the API
export const getMonth = (year, month) =>
  call(() => axios.get(API, { params: { year, month } }), 'Failed to load cheques');

export const getManagerLinkToken = async () =>
  (await call(() => axios.get(`${API}/link`), 'Failed to load the manager link')).token;

export const resetManagerLinkToken = async () =>
  (await call(() => axios.post(`${API}/link/reset`), 'Failed to reset the manager link')).token;
