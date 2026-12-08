import axios from 'axios';
import { API_BASE } from './apiBase';

// Materials Library (/materials): every material from the LPOs, categorised.
// Built and kept in step on the server (materials_service.py); every LPO save
// adds new items and refreshes the last price.
const API = `${API_BASE}/materials`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(err?.response?.data?.error || err?.message || fallback);
  }
};

export const listMaterials = (includeRemoved) =>
  call(() => axios.get(API, { params: includeRemoved ? { include_removed: 1 } : {} }),
    'Failed to load the materials library');

export const addMaterial = (item) =>
  call(() => axios.post(API, item), 'Failed to add the item');

export const updateMaterial = (id, changes) =>
  call(() => axios.put(`${API}/${id}`, changes), 'Failed to save the item');

export const syncMaterials = () =>
  call(() => axios.post(`${API}/sync`), 'Failed to refresh from LPOs');
