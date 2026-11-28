import axios from 'axios';
import { API_BASE } from './apiBase';

// The /assistant chat page. Thin wrapper over /api/assistant/* (api.py,
// assistant_chat_service.py). Answers stream as Server-Sent Events.
const API = `${API_BASE}/assistant`;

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

export const listConversations = async () =>
  (await call(() => axios.get(`${API}/conversations`), 'Failed to load chats')).conversations;

export const createConversation = async (title) =>
  (await call(() => axios.post(`${API}/conversations`, { title }), 'Failed to start a chat')).conversation;

export const getConversation = async (id) =>
  call(() => axios.get(`${API}/conversations/${id}`), 'Failed to open the chat');

export const renameConversation = async (id, title) =>
  (await call(() => axios.patch(`${API}/conversations/${id}`, { title }), 'Failed to rename')).conversation;

export const deleteConversation = async (id) =>
  call(() => axios.delete(`${API}/conversations/${id}`), 'Failed to delete the chat');

export const fileUrl = (id, download = false) =>
  `${API}/files/${id}${download ? '?download=1' : ''}`;

// Excel is turned into CSV text here (one block per sheet) so the assistant can
// read it; the original workbook is uploaded too, for download.
async function excelToText(file) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return wb.SheetNames
    .map((name) => `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(wb.Sheets[name], { blankrows: false })}`)
    .join('\n\n');
}

export const uploadFile = async (conversationId, file) => {
  const form = new FormData();
  form.append('file', file);
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    try {
      form.append('text_content', await excelToText(file));
    } catch {
      throw new Error(`Couldn't read ${file.name}. Try saving it as CSV.`);
    }
  }
  return (await call(
    () => axios.post(`${API}/conversations/${conversationId}/files`, form),
    `Failed to upload ${file.name}`,
  )).file;
};

// POST a question and read the event stream. onEvent gets each parsed event:
// user | status | delta | reset | final | error (see api.py assistant_send_message).
export async function sendMessage(conversationId, { content, fileIds }, onEvent) {
  const res = await fetch(`${API}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, file_ids: fileIds }),
  });
  if (!res.ok || !res.body) {
    let message = `Request failed (${res.status})`;
    try { message = (await res.json()).error || message; } catch { /* not JSON */ }
    throw new Error(message);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf('\n\n')) !== -1) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
      if (data) onEvent(JSON.parse(data));
    }
  }
}
