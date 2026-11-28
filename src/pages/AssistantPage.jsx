import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  HiArrowLeft, HiBookOpen, HiChatAlt2, HiDocumentText, HiDownload, HiPaperAirplane, HiPaperClip, HiPencil,
  HiPhotograph, HiPlus, HiSearch, HiSparkles, HiTable, HiTrash, HiX, HiExclamationCircle,
} from 'react-icons/hi';
import MarkdownText from '../components/MarkdownText';
import AssistantCheckBadge from '../components/AssistantCheckBadge';
import useAssistant, { MAX_FILES } from '../hooks/useAssistant';
import { fileUrl } from '../services/assistantApi';

// /assistant: the Newell Assistant as a full page (ChatGPT-style). Saved chats
// on the left, the conversation in the middle, files attach by clip, drop or
// paste. Every answer is self-checked before it is final (assistant_engine.py).

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.xlsx,.xls,.csv,.txt,.docx';

const SUGGESTIONS = [
  'Is VAT due on an advance payment from Sumer, and how much?',
  'How much input VAT did we log in January to March, and are any invoices not at 5%?',
  'What do we owe our suppliers, and what is overdue more than 120 days?',
  "Is October's labour payroll compliant with the Labour Law on overtime?",
  'Is this a valid tax invoice? (attach it)',
  'Draft a letter to Sumer asking them to release the retention held on our payment certificates',
];

function fileIcon(name = '') {
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return HiPhotograph;
  if (/\.(xlsx|xls|csv)$/i.test(name)) return HiTable;
  return HiDocumentText;
}

function FileChip({ file, light }) {
  const Icon = fileIcon(file.filename);
  return (
    <a
      href={fileUrl(file.id)}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 max-w-[16rem] text-xs rounded-lg px-2 py-1 ${
        light ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
      }`}
      title={`Open ${file.filename}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="truncate">{file.filename}</span>
    </a>
  );
}

// Word + PDF files the assistant drafted with this answer (assistant_documents.py).
// They carry no signature or stamp: those are added by hand after printing.
function DocumentFiles({ files }) {
  if (!files?.length) return null;
  return (
    <div className="mt-3 pt-2 border-t border-slate-100">
      <div className="text-xs font-semibold text-slate-500 mb-1.5">Documents (not signed or stamped)</div>
      <div className="flex flex-wrap gap-2">
        {files.map((f) => {
          const pdf = /\.pdf$/i.test(f.filename);
          return (
            <a
              key={f.id}
              href={fileUrl(f.id, !pdf)}
              target={pdf ? '_blank' : undefined}
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 max-w-full text-xs rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 px-2.5 py-1.5 hover:bg-indigo-100"
              title={pdf ? `Open ${f.filename}` : `Download ${f.filename}`}
            >
              {pdf ? <HiDocumentText className="w-4 h-4 shrink-0" /> : <HiDownload className="w-4 h-4 shrink-0" />}
              <span className="font-semibold">{pdf ? 'PDF' : 'Word'}</span>
              <span className="truncate">{f.filename.replace(/\.(pdf|docx)$/i, '')}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

function Sources({ sources }) {
  if (!sources?.length) return null;
  return (
    <div className="mt-3 pt-2 border-t border-slate-100 text-xs">
      <div className="font-semibold text-slate-500 mb-1">Sources</div>
      <ol className="list-decimal pl-4 space-y-0.5">
        {sources.map((s) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline break-all">
              {s.title || s.url}
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Message({ msg }) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] bg-gradient-to-br from-purple-500 to-indigo-600 text-white rounded-2xl rounded-br-md px-4 py-2.5 shadow-sm">
          {msg.files?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {msg.files.map((f) => <FileChip key={f.id} file={f} light />)}
            </div>
          )}
          {msg.content && <div className="whitespace-pre-wrap text-sm">{msg.content}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white">
        <HiSparkles className="w-4 h-4" />
      </div>
      <div className={`flex-1 min-w-0 bg-white border rounded-2xl rounded-tl-md px-4 py-3 shadow-sm text-sm text-slate-800 ${
        msg.error ? 'border-red-200' : 'border-slate-200'
      }`}>
        {msg.error
          ? <div className="text-red-600 flex items-center gap-1.5"><HiExclamationCircle className="w-4 h-4" />{msg.content}</div>
          : <MarkdownText text={msg.content} />}
        {!msg.error && <DocumentFiles files={msg.files} />}
        <Sources sources={msg.sources} />
        {!msg.error && <AssistantCheckBadge check={msg.check} />}
      </div>
    </div>
  );
}

function PendingAnswer({ pending }) {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white">
        <HiSparkles className="w-4 h-4 animate-pulse" />
      </div>
      <div className="flex-1 min-w-0 bg-white border border-slate-200 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm text-sm text-slate-800">
        <div className="flex items-center gap-2 text-xs text-indigo-600 mb-1">
          <span className="w-3 h-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="truncate">{pending.status}</span>
        </div>
        {pending.text && <div className="opacity-90"><MarkdownText text={pending.text} /></div>}
      </div>
    </div>
  );
}

function ConversationItem({ conv, active, onOpen, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(conv.title);

  const save = async () => {
    setEditing(false);
    if (title.trim() && title.trim() !== conv.title) {
      try { await onRename(conv.id, title.trim()); } catch { setTitle(conv.title); }
    } else {
      setTitle(conv.title);
    }
  };

  if (editing) {
    return (
      <input
        autoFocus
        className="input-field !py-1.5 text-sm"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') { setTitle(conv.title); setEditing(false); }
        }}
      />
    );
  }
  return (
    <div
      className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 cursor-pointer text-sm ${
        active ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-100'
      }`}
      onClick={() => onOpen(conv.id)}
    >
      <HiChatAlt2 className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-500' : 'text-slate-400'}`} />
      <span className="flex-1 truncate" title={conv.title}>{conv.title}</span>
      <button
        onClick={(e) => { e.stopPropagation(); setTitle(conv.title); setEditing(true); }}
        className="p-1 rounded opacity-0 group-hover:opacity-100 text-slate-400 hover:text-indigo-600"
        title="Rename"
      >
        <HiPencil className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(conv); }}
        className="p-1 rounded opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600"
        title="Delete"
      >
        <HiTrash className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function AssistantPage() {
  const {
    conversations, activeId, messages, loadingChat, attachments, pending, error, busy, uploading,
    open, newChat, attach, removeAttachment, send, rename, remove, setError,
  } = useAssistant();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInputRef = useRef(null);
  const textRef = useRef(null);
  const endRef = useRef(null);

  const showPending = pending && pending.conversationId === activeId;
  const canSend = !busy && !uploading && (input.trim() || attachments.some((a) => a.status === 'ready'));

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? conversations.filter((c) => c.title.toLowerCase().includes(term)) : conversations;
  }, [conversations, search]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, pending?.text, pending?.status]);

  useEffect(() => { textRef.current?.focus(); }, [activeId]);

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [input]);

  const submit = async (text = input) => {
    const previous = text;
    setInput('');
    const sent = await send(text);
    if (!sent) setInput(previous);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) submit();
    }
  };

  const onDelete = async (conv) => {
    if (!window.confirm(`Delete "${conv.title}" and its files? This can't be undone.`)) return;
    try { await remove(conv.id); } catch (err) { setError(err.message); }
  };

  const dropHandlers = {
    onDragEnter: (e) => { if (e.dataTransfer.types.includes('Files')) { dragDepth.current += 1; setDragging(true); } },
    onDragOver: (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); },
    onDragLeave: () => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); },
    onDrop: (e) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (e.dataTransfer.files?.length) attach(e.dataTransfer.files);
    },
  };

  const onPaste = (e) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length) { e.preventDefault(); attach(files); }
  };

  return (
    <div className="h-screen flex bg-slate-50 overflow-hidden">
      {/* Sidebar: saved chats */}
      <aside className="w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500" />
        <div className="p-3 flex items-center gap-2 border-b border-slate-100">
          <Link to="/" className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100" title="Back to Dashboard">
            <HiArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
              <HiSparkles className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-800 text-sm">Newell Assistant</div>
              <div className="text-[11px] text-slate-500 truncate">UAE accounting, checked answers</div>
            </div>
          </div>
        </div>
        <div className="p-3 space-y-2">
          <button onClick={newChat} className="btn-gradient-blue w-full flex items-center justify-center gap-2">
            <HiPlus className="w-4 h-4" /> New chat
          </button>
          <div className="relative">
            <HiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="input-field !pl-9 !py-1.5 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats"
            />
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {filtered.length === 0 && (
            <div className="text-xs text-slate-400 text-center py-6">{search ? 'No chats match.' : 'No saved chats yet.'}</div>
          )}
          {filtered.map((c) => (
            <ConversationItem
              key={c.id}
              conv={c}
              active={c.id === activeId}
              onOpen={open}
              onRename={rename}
              onDelete={onDelete}
            />
          ))}
        </nav>
        <Link
          to="/assistant-knowledge"
          className="m-3 mt-0 flex items-center gap-2 text-xs text-slate-600 hover:text-indigo-700 rounded-lg px-2 py-2 hover:bg-indigo-50"
        >
          <HiBookOpen className="w-4 h-4" /> What the assistant knows
        </Link>
      </aside>

      {/* Conversation */}
      <main className="flex-1 min-w-0 flex flex-col relative" {...dropHandlers}>
        {dragging && (
          <div className="absolute inset-0 z-20 bg-indigo-50/90 border-2 border-dashed border-indigo-400 rounded-xl m-3 flex items-center justify-center text-indigo-700 font-medium pointer-events-none">
            Drop files to attach (PDF, image, Excel, CSV, Word)
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
            {loadingChat ? (
              <div className="text-center text-slate-400 py-16">Loading…</div>
            ) : messages.length === 0 && !showPending ? (
              <div className="text-center pt-12">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg">
                  <HiSparkles className="w-8 h-8 text-white" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-slate-800">What do you need to know?</h2>
                <p className="mt-1 text-sm text-slate-500 max-w-lg mx-auto">
                  UAE VAT, Corporate Tax, e-invoicing, labour law and payroll, applied to Newell, from the official
                  laws, decisions and FTA guides. Attach invoices, statements, contracts or spreadsheets.
                  Every answer is checked before you see it.
                </p>
                <div className="mt-6 grid sm:grid-cols-2 gap-2 text-left">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => (s.includes('(attach it)') ? setInput(s.replace(' (attach it)', '')) : submit(s))}
                      className="text-sm text-slate-700 bg-white border border-slate-200 rounded-xl px-3 py-2.5 hover:border-indigo-300 hover:bg-indigo-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m) => <Message key={m.id} msg={m} />)}
                {showPending && <PendingAnswer pending={pending} />}
              </>
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="border-t border-slate-200 bg-white">
          <div className="max-w-3xl mx-auto px-4 py-3">
            {error && (
              <div className="mb-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-start gap-2">
                <HiExclamationCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span className="flex-1">{error}</span>
                <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600"><HiX className="w-4 h-4" /></button>
              </div>
            )}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {attachments.map((a) => {
                  const Icon = fileIcon(a.name);
                  return (
                    <span
                      key={a.key}
                      className={`inline-flex items-center gap-1.5 max-w-[18rem] text-xs rounded-lg px-2 py-1 border ${
                        a.status === 'failed' ? 'bg-red-50 border-red-200 text-red-700'
                          : a.status === 'uploading' ? 'bg-slate-50 border-slate-200 text-slate-500'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                      }`}
                      title={a.error || a.name}
                    >
                      {a.status === 'uploading'
                        ? <span className="w-3 h-3 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                        : <Icon className="w-4 h-4 shrink-0" />}
                      <span className="truncate">{a.status === 'failed' ? `${a.name}: ${a.error}` : a.name}</span>
                      <button onClick={() => removeAttachment(a.key)} className="opacity-60 hover:opacity-100" title="Remove">
                        <HiX className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-2 py-1.5 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={attachments.filter((a) => a.status !== 'failed').length >= MAX_FILES}
                className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white disabled:opacity-40"
                title={`Attach files (up to ${MAX_FILES}): PDF, image, Excel, CSV, Word`}
              >
                <HiPaperClip className="w-5 h-5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => { attach(e.target.files); e.target.value = ''; }}
              />
              <textarea
                ref={textRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                placeholder="Ask anything about UAE accounting, tax or payroll…"
                className="flex-1 resize-none bg-transparent outline-none text-sm py-2 max-h-[220px]"
              />
              <button
                onClick={() => submit()}
                disabled={!canSend}
                className="p-2 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white disabled:opacity-40"
                title={busy ? 'Answering…' : uploading ? 'Waiting for uploads…' : 'Send (Enter)'}
              >
                <HiPaperAirplane className="w-5 h-5 rotate-90" />
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 text-center">
              Enter to send, Shift+Enter for a new line. The assistant reads and drafts only; it never changes your books.
              Confirm filings with a registered tax agent.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
