import axios from 'axios';
import { API_BASE, API_DIRECT } from './apiBase';

// Logins for BPV Manager and the owner's /users page.
// See directives/logins_and_staff_page.md.
const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    const out = new Error(err?.response?.data?.error || (err?.response ? fallback : 'Could not reach the server. Check your internet and try again.'));
    out.status = err?.response?.status;
    throw out;
  }
};

// -> { user: { id, username, name, role } | null, required }
export const getSession = () => call(() => axios.get(`${API_BASE}/auth/session`), 'Could not load');

export const login = (username, password) =>
  call(() => axios.post(`${API_BASE}/auth/login`, { username, password, app: 'office' }), 'Could not log in');

export const logout = () => axios.post(`${API_BASE}/auth/logout`).catch(() => {});

// One-time links: /set-password/<token>
export const getSetup = (token) => call(() => axios.get(`${API_BASE}/auth/setup/${token}`), 'Could not open the link');
export const finishSetup = (token, password) =>
  call(() => axios.post(`${API_BASE}/auth/setup/${token}`, { password }), 'Could not save the password');

// --- /users (owner) ---
export const listUsers = () => call(() => axios.get(`${API_BASE}/users`), 'Could not load the logins');
// -> { user, setupToken }
export const createUser = (body) => call(() => axios.post(`${API_BASE}/users`, body), 'Could not add the login');
export const updateUser = (id, body) => call(() => axios.put(`${API_BASE}/users/${id}`, body), 'Could not save');
// Ends the old password and every logged-in device. -> { setupToken }
export const newLink = (id) => call(() => axios.post(`${API_BASE}/users/${id}/link`), 'Could not make a new link');

// Some AI answers take longer than the 120 seconds this site's address waits for,
// so those calls go straight to the server with a one-time ticket.
// -> { url, headers } for fetch or axios. path e.g. '/lpo-gen/extract'
// (the server accepts tickets only on the routes listed in api.py _SLOW_ROUTES).
export async function slowCall(path) {
  if (API_DIRECT === API_BASE) return { url: `${API_BASE}${path}`, headers: {} };
  const { ticket } = (await axios.post(`${API_BASE}/auth/ticket`)).data.data;
  return { url: `${API_DIRECT}${path}`, headers: ticket ? { 'X-Ticket': ticket } : {} };
}
