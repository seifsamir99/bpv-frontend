import axios from 'axios';
import { API_BASE } from './apiBase';

// Delivery Orders (/delivery-orders): suppliers' signed delivery notes, uploaded
// here or photographed by site engineers on bpv-checkin /do/<token>, and compared
// with the LPO they deliver. See directives/delivery_orders.md.
const API = `${API_BASE}/delivery-orders`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    const out = new Error(err?.response?.data?.error || err?.message || fallback);
    out.needsConfirm = !!err?.response?.data?.needsConfirm;
    throw out;
  }
};

// -> { orders: [...], sites: [...], lpos: [{ number, supplier, date }] }
export const listOrders = () => call(() => axios.get(API), 'Failed to load the delivery orders');

// -> [{ lpoNumber, supplier, closed, complete, items: [{ ordered, delivered, waiting, toCome, extra }], unmatched, orders }]
export const listByLpo = () => call(() => axios.get(`${API}/by-lpo`), 'Failed to load the LPOs');

export const uploadScan = (files) => {
  const form = new FormData();
  [...files].forEach((f) => form.append('files', f, f.name));
  return call(() => axios.post(`${API}/upload`, form, { timeout: 180000 }), 'Failed to upload the scan');
};

// What an LPO ordered, with a certain match or a suggestion per item. Saves nothing.
export const matchLines = (lpoNumber, lines) =>
  call(() => axios.post(`${API}/match`, { lpoNumber, lines }), 'Failed to read the LPO');

// { checked: true } marks it checked; a second copy of a checked one throws with needsConfirm.
export const updateOrder = (id, changes) =>
  call(() => axios.put(`${API}/${id}`, changes), 'Failed to save the delivery order');

export const deleteOrder = (id) => call(() => axios.delete(`${API}/${id}`), 'Failed to delete the delivery order');

export const rereadOrder = (id) => call(() => axios.post(`${API}/${id}/reread`), 'Failed to start reading it');

export const setLpoClosed = (lpoNumber, closed) =>
  call(() => axios.put(`${API}/lpo-closed`, { lpoNumber, closed }), 'Failed to save');

export const pageUrl = (pageId, thumb = false) => `${API}/pages/${pageId}${thumb ? '?thumb=1' : ''}`;

export const setDeliveryOrderAccess = (employeeId, enabled) =>
  call(() => axios.post(`${API_BASE}/employees/${employeeId}/delivery-order`, { enabled }),
    'Could not change delivery order access');
