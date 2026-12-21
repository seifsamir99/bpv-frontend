import React, { useState, useRef, useEffect, useCallback } from 'react';
import { HiX, HiPaperAirplane, HiSparkles, HiRefresh, HiExternalLink, HiBookOpen, HiArrowsExpand } from 'react-icons/hi';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import MarkdownText from './MarkdownText';
import AssistantCheckBadge from './AssistantCheckBadge';

import { slowCall } from '../services/authApi';

// Newell Assistant: UAE accounting expert (backend: accounting_assistant.py).
// The launcher button and the panel can each be dragged anywhere on screen;
// positions, panel size and the conversation are kept in localStorage.
// What it knows lives in Supabase (assistant_knowledge), edited on /assistant-knowledge.

const QUICK_ACTIONS = [
  "Is VAT due on Sumer's advance payment?",
  'When is our next VAT return due?',
  'Gratuity for 3 years on AED 1,500 basic?',
  'Can we recover input VAT on staff meals?',
];

const WELCOME = {
  role: 'assistant',
  welcome: true,
  content: "Hi! I'm the Newell Assistant. Ask me anything about UAE accounting: VAT, Corporate Tax, e-invoicing, payroll and labour law, retention and payment certificates. I'll apply it to Newell.",
};

const BTN_SIZE = 56;
const MARGIN = 12;
const MIN_W = 320;
const MIN_H = 400;
const DEFAULT_W = 400;
const DEFAULT_H = 560;
const DRAG_THRESHOLD = 5;

const KEYS = {
  btn: 'newellAssistant.btnPos',
  panel: 'newellAssistant.panelPos',
  size: 'newellAssistant.panelSize',
  messages: 'newellAssistant.messages',
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled: positions just won't persist */
  }
}

function clamp(pos, w, h) {
  const maxX = Math.max(MARGIN, window.innerWidth - w - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - h - MARGIN);
  return {
    x: Math.min(Math.max(pos.x, MARGIN), maxX),
    y: Math.min(Math.max(pos.y, MARGIN), maxY),
  };
}

const defaultBtnPos = () => ({
  x: window.innerWidth - BTN_SIZE - 24,
  y: window.innerHeight - BTN_SIZE - 24,
});

const defaultPanelPos = (size) => ({
  x: window.innerWidth - size.w - 24,
  y: window.innerHeight - size.h - 24,
});

/**
 * Pointer-drag for an element positioned by {x, y}. Returns pointer handlers.
 * onClick fires only when the pointer moved less than DRAG_THRESHOLD, so a
 * draggable button still opens on a plain click.
 */
function useDrag({ pos, setPos, getSize, onDragEnd, onClick, skip }) {
  const drag = useRef(null);

  const onPointerDown = (e) => {
    if (e.button !== 0 || (skip && skip(e))) return;
    drag.current = { startX: e.clientX, startY: e.clientY, origin: pos, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.moved = true;
    const { w, h } = getSize();
    setPos(clamp({ x: d.origin.x + dx, y: d.origin.y + dy }, w, h));
  };

  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (d.moved) onDragEnd && onDragEnd();
    else onClick && onClick();
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}

export default function AIChatWidget() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => load(KEYS.messages, [WELCOME]));
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const [size, setSize] = useState(() => load(KEYS.size, { w: DEFAULT_W, h: DEFAULT_H }));
  const [btnPos, setBtnPos] = useState(() => clamp(load(KEYS.btn, null) || defaultBtnPos(), BTN_SIZE, BTN_SIZE));
  const [panelPos, setPanelPos] = useState(() => {
    const s = load(KEYS.size, { w: DEFAULT_W, h: DEFAULT_H });
    return clamp(load(KEYS.panel, null) || defaultPanelPos(s), s.w, s.h);
  });

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    save(KEYS.messages, messages.slice(-50));
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) inputRef.current.focus();
  }, [isOpen]);

  // Keep both inside the window when it shrinks.
  useEffect(() => {
    const onResize = () => {
      setBtnPos((p) => clamp(p, BTN_SIZE, BTN_SIZE));
      setPanelPos((p) => clamp(p, sizeRef.current.w, sizeRef.current.h));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Track the user's CSS resize of the panel and remember it.
  useEffect(() => {
    if (!isOpen || !panelRef.current) return undefined;
    const el = panelRef.current;
    let timer;
    const observer = new ResizeObserver(() => {
      const next = { w: el.offsetWidth, h: el.offsetHeight };
      setSize(next);
      clearTimeout(timer);
      timer = setTimeout(() => save(KEYS.size, next), 300);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [isOpen]);

  const open = useCallback(() => {
    setPanelPos((p) => clamp(p, sizeRef.current.w, sizeRef.current.h));
    setIsOpen(true);
  }, []);

  const btnDrag = useDrag({
    pos: btnPos,
    setPos: setBtnPos,
    getSize: () => ({ w: BTN_SIZE, h: BTN_SIZE }),
    onDragEnd: () => setBtnPos((p) => { save(KEYS.btn, p); return p; }),
    onClick: open,
  });

  const panelDrag = useDrag({
    pos: panelPos,
    setPos: setPanelPos,
    getSize: () => sizeRef.current,
    onDragEnd: () => setPanelPos((p) => { save(KEYS.panel, p); return p; }),
    skip: (e) => !!e.target.closest('button'),
  });

  const resetLayout = () => {
    const s = { w: DEFAULT_W, h: DEFAULT_H };
    setSize(s);
    setPanelPos(clamp(defaultPanelPos(s), s.w, s.h));
    setBtnPos(defaultBtnPos());
    [KEYS.btn, KEYS.panel, KEYS.size].forEach((k) => save(k, null));
  };

  const newChat = () => {
    if (loading) return;
    setMessages([WELCOME]);
  };

  const sendMessage = async (text) => {
    if (!text.trim() || loading) return;

    const history = messages.filter((m) => !m.welcome && !m.error).slice(-10)
      .map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);

    try {
      const { url, headers } = await slowCall('/chat');
      const res = await axios.post(url, { message: text, history }, { headers });
      if (res.data.success) {
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: res.data.response,
          sources: res.data.sources || [],
          check: res.data.check || null,
        }]);
      } else {
        setMessages((prev) => [...prev, {
          role: 'assistant',
          error: true,
          content: `Sorry, I encountered an error: ${res.data.error}`,
        }]);
      }
    } catch (err) {
      setMessages((prev) => [...prev, {
        role: 'assistant',
        error: true,
        content: `Sorry, I'm having trouble connecting. Error: ${err.message}`,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  // The full page is the same assistant; no floating copy on top of it.
  if (pathname === '/assistant') return null;

  if (!isOpen) {
    return (
      <button
        {...btnDrag}
        style={{ left: btnPos.x, top: btnPos.y, touchAction: 'none' }}
        className="fixed w-14 h-14 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full shadow-lg hover:shadow-xl transition-shadow flex items-center justify-center text-white z-50 cursor-grab active:cursor-grabbing select-none"
        title="Newell Assistant (drag to move)"
      >
        <HiSparkles className="w-6 h-6" />
      </button>
    );
  }

  return (
    <div
      ref={panelRef}
      style={{
        left: panelPos.x,
        top: panelPos.y,
        width: size.w,
        height: size.h,
        minWidth: MIN_W,
        minHeight: MIN_H,
        maxWidth: `calc(100vw - ${MARGIN * 2}px)`,
        maxHeight: `calc(100vh - ${MARGIN * 2}px)`,
        resize: 'both',
      }}
      className="fixed bg-white rounded-2xl shadow-2xl flex flex-col z-50 overflow-hidden border border-slate-200"
    >
      {/* Header: drag handle. Double-click resets position and size. */}
      <div
        {...panelDrag}
        onDoubleClick={(e) => { if (!e.target.closest('button')) resetLayout(); }}
        style={{ touchAction: 'none' }}
        className="bg-gradient-to-r from-purple-500 to-indigo-600 px-4 py-3 flex items-center justify-between cursor-grab active:cursor-grabbing select-none"
        title="Drag to move · double-click to reset"
      >
        <div className="flex items-center gap-2 text-white">
          <HiSparkles className="w-5 h-5" />
          <span className="font-semibold">Newell Assistant</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => { setIsOpen(false); navigate('/assistant'); }}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors text-white"
            title="Open the full page (saved chats, file uploads)"
          >
            <HiArrowsExpand className="w-5 h-5" />
          </button>
          <button
            onClick={() => navigate('/assistant-knowledge')}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors text-white"
            title="What I know (edit the knowledge base)"
          >
            <HiBookOpen className="w-5 h-5" />
          </button>
          <button
            onClick={newChat}
            disabled={loading}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors text-white disabled:opacity-50"
            title="New chat"
          >
            <HiRefresh className="w-5 h-5" />
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 hover:bg-white/20 rounded-lg transition-colors text-white"
            title="Close"
          >
            <HiX className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-br-md'
                  : 'bg-white text-slate-800 shadow-sm border border-slate-100 rounded-bl-md'
              }`}
            >
              {msg.role === 'user' || msg.error
                ? <p className="whitespace-pre-wrap">{msg.content}</p>
                : <MarkdownText text={msg.content} />}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-500 mb-1">Sources</div>
                  <ul className="space-y-0.5">
                    {msg.sources.map((s) => (
                      <li key={s.url}>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-indigo-600 hover:underline inline-flex items-start gap-1"
                        >
                          <HiExternalLink className="w-3 h-3 mt-0.5 shrink-0" />
                          <span className="break-all">{s.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {msg.role === 'assistant' && !msg.error && <AssistantCheckBadge check={msg.check} />}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-white rounded-2xl px-4 py-3 shadow-sm border border-slate-100 rounded-bl-md flex items-center gap-2">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
              </div>
              <span className="text-xs text-slate-500">Answering, then checking the facts…</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick questions */}
      {messages.length <= 1 && (
        <div className="px-4 py-2 border-t border-slate-100 bg-white">
          <div className="text-xs text-slate-500 mb-2">Try asking:</div>
          <div className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action}
                onClick={() => sendMessage(action)}
                disabled={loading}
                className="text-xs px-3 py-1.5 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 rounded-full text-slate-600 transition-colors disabled:opacity-50 text-left"
              >
                {action}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 bg-white">
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about VAT, Corporate Tax, payroll…"
            disabled={loading}
            className="input-field flex-1 !w-auto min-w-0 !rounded-full text-sm"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="p-2 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <HiPaperAirplane className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
}
