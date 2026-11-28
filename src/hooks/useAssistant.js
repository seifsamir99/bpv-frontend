import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  listConversations, createConversation, getConversation, renameConversation,
  deleteConversation, uploadFile, sendMessage,
} from '../services/assistantApi';

// State for /assistant. The open chat lives in the URL (?c=<id>) so a reload
// or a shared link reopens it. While an answer streams, `pending` holds the
// live status line and draft text; the saved answer replaces it at the end.
export const MAX_FILES = 5;

let tempKey = 0;

export default function useAssistant() {
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c') ? Number(params.get('c')) : null;

  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [attachments, setAttachments] = useState([]); // {key, name, status: uploading|ready|failed, file?, error?}
  const [pending, setPending] = useState(null);       // {conversationId, status, text}
  const [error, setError] = useState(null);

  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const skipLoadRef = useRef(null); // a chat we just created: nothing to load

  const reloadList = useCallback(async () => {
    try {
      setConversations(await listConversations());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { reloadList(); }, [reloadList]);

  useEffect(() => {
    // A chat we just created (on first attach/send) keeps its attachments and
    // optimistic message; switching to any other chat starts clean.
    if (activeId && skipLoadRef.current === activeId) { skipLoadRef.current = null; return; }
    setAttachments([]);
    if (!activeId) { setMessages([]); return; }
    let cancelled = false;
    setLoadingChat(true);
    getConversation(activeId)
      .then((data) => { if (!cancelled) { setMessages(data.messages || []); setError(null); } })
      .catch((err) => { if (!cancelled) { setMessages([]); setError(err.message); } })
      .finally(() => { if (!cancelled) setLoadingChat(false); });
    return () => { cancelled = true; };
  }, [activeId]);

  const open = useCallback((id) => {
    setError(null);
    setParams(id ? { c: String(id) } : {});
  }, [setParams]);

  const newChat = useCallback(() => open(null), [open]);

  // Chats are created on the first attach or send, so empty ones don't pile up.
  const ensureConversation = useCallback(async (title) => {
    if (activeRef.current) return activeRef.current;
    const conv = await createConversation(title);
    setConversations((list) => [conv, ...list]);
    skipLoadRef.current = conv.id;
    activeRef.current = conv.id;
    setParams({ c: String(conv.id) });
    return conv.id;
  }, [setParams]);

  const attach = useCallback(async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setError(null);
    const room = MAX_FILES - attachments.filter((a) => a.status !== 'failed').length;
    if (files.length > room) {
      setError(`You can attach up to ${MAX_FILES} files to one question.`);
      files.splice(Math.max(room, 0));
    }
    if (!files.length) return;
    let cid;
    try {
      cid = await ensureConversation();
    } catch (err) {
      setError(err.message);
      return;
    }
    await Promise.all(files.map(async (f) => {
      const key = `f${++tempKey}`;
      setAttachments((list) => [...list, { key, name: f.name, status: 'uploading' }]);
      try {
        const meta = await uploadFile(cid, f);
        setAttachments((list) => list.map((a) => (a.key === key ? { ...a, status: 'ready', file: meta, name: meta.filename } : a)));
      } catch (err) {
        setAttachments((list) => list.map((a) => (a.key === key ? { ...a, status: 'failed', error: err.message } : a)));
      }
    }));
  }, [attachments, ensureConversation]);

  const removeAttachment = useCallback((key) => {
    setAttachments((list) => list.filter((a) => a.key !== key));
  }, []);

  const busy = !!pending;
  const uploading = attachments.some((a) => a.status === 'uploading');

  // Returns true when the question was sent (so the composer can clear).
  const send = useCallback(async (text) => {
    const content = text.trim();
    const ready = attachments.filter((a) => a.status === 'ready');
    if (busy || uploading || (!content && !ready.length)) return false;
    setError(null);
    let cid;
    try {
      cid = await ensureConversation(content);
    } catch (err) {
      setError(err.message);
      return false;
    }
    const tempId = `temp${++tempKey}`;
    const here = () => activeRef.current === cid;
    setMessages((list) => [...list, { id: tempId, role: 'user', content, files: ready.map((a) => a.file) }]);
    setAttachments([]);
    setPending({ conversationId: cid, status: 'Sending…', text: '' });

    let finished = false;
    try {
      await sendMessage(cid, { content, fileIds: ready.map((a) => a.file.id) }, (ev) => {
        if (ev.type === 'user') {
          if (here()) setMessages((list) => list.map((m) => (m.id === tempId ? ev.message : m)));
        } else if (ev.type === 'status') {
          setPending((p) => p && { ...p, status: ev.text });
        } else if (ev.type === 'delta') {
          setPending((p) => p && { ...p, text: p.text + ev.text });
        } else if (ev.type === 'reset') {
          setPending((p) => p && { ...p, text: '' });
        } else if (ev.type === 'final' || ev.type === 'error') {
          finished = true;
          if (here() && ev.message) setMessages((list) => [...list, ev.message]);
          if (ev.type === 'error' && !ev.message) setError(ev.error);
        }
      });
      if (!finished && here()) {
        setError('The connection dropped before the answer finished. Reopen this chat in a minute: it is still saved when it completes.');
      }
    } catch (err) {
      if (here()) {
        setMessages((list) => list.filter((m) => m.id !== tempId));
        setAttachments(ready);
        setError(err.message);
      }
      setPending(null);
      return false;
    }
    setPending(null);
    reloadList();
    return true;
  }, [attachments, busy, uploading, ensureConversation, reloadList]);

  const rename = useCallback(async (id, title) => {
    const conv = await renameConversation(id, title);
    setConversations((list) => list.map((c) => (c.id === id ? conv : c)));
  }, []);

  const remove = useCallback(async (id) => {
    await deleteConversation(id);
    setConversations((list) => list.filter((c) => c.id !== id));
    if (activeRef.current === id) open(null);
  }, [open]);

  return {
    conversations, activeId, messages, loadingChat, attachments, pending, error, busy, uploading,
    open, newChat, attach, removeAttachment, send, rename, remove, setError,
  };
}
