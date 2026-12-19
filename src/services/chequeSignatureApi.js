import axios from 'axios';
import { API_BASE } from './apiBase';

// Cheque signatures (/cheque-signatures): which cheques the manager hasn't
// signed yet. Built on the server (cheque_signature_service.py); a cheque
// is keyed { kind, bpvNo, chequeNo } (manual PDCs: bpvNo 'manual:<id>').
const API = `${API_BASE}/cheque-signature`;

const call = async (fn, fallback) => {
  try {
    const res = await fn();
    if (!res.data.success) throw new Error(res.data.error || fallback);
    return res.data.data;
  } catch (err) {
    throw new Error(err?.response?.data?.error || err?.message || fallback);
  }
};

export const getUnsigned = () =>
  call(() => axios.get(`${API}/unsigned`), 'Failed to load unsigned cheques');

// cheques: [{ kind, bpvNo, chequeNo }]
export const setSigned = (cheques, signed) =>
  call(() => axios.put(API, {
    items: cheques.map(({ kind, bpvNo, chequeNo }) => ({ kind, bpvNo, chequeNo })),
    signed,
  }), 'Failed to save');

export const chequeKey = (c) => `${c.kind}|${c.bpvNo}|${c.chequeNo}`;

// The key a PDC/CDC tracker row would have on the server.
export const rowKey = (kind, row) =>
  chequeKey({
    kind,
    bpvNo: row.source === 'manual' ? `manual:${String(row.id).replace(/^manual-/, '')}` : row.bpvNo,
    chequeNo: row.chequeNo,
  });
