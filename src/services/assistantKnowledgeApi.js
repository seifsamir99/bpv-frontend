import axios from 'axios';
import { API_BASE } from './apiBase';

// The Newell Assistant's own knowledge base (/assistant-knowledge).
// Thin wrapper over /api/assistant-knowledge (assistant_knowledge_service.py).
const API = `${API_BASE}/assistant-knowledge`;

const errOf = (err, fallback) =>
  err?.response?.data?.error || err?.message || fallback;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data;
  } catch (err) {
    throw new Error(errOf(err, fallback));
  }
};

export const listKnowledge = async () =>
  call(() => axios.get(API), 'Failed to load the knowledge base');

export const createKnowledge = async (entry) =>
  (await call(() => axios.post(API, entry), 'Failed to add the entry')).entry;

export const updateKnowledge = async (id, entry) =>
  (await call(() => axios.put(`${API}/${id}`, entry), 'Failed to save the entry')).entry;

export const deleteKnowledge = async (id) =>
  call(() => axios.delete(`${API}/${id}`), 'Failed to delete the entry');

// Self-update (assistant_updater.py): status, "Check now", undo one change.
const UPDATES = `${API_BASE}/assistant/updates`;

export const getUpdates = async () =>
  call(() => axios.get(UPDATES), 'Failed to load the update history');

export const runUpdate = async () =>
  call(() => axios.post(`${UPDATES}/run`), 'Failed to start the update');

export const undoChange = async (changeId) =>
  call(() => axios.post(`${UPDATES}/changes/${changeId}/undo`), 'Failed to undo the change');
