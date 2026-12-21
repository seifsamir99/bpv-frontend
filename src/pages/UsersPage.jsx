import React, { useCallback, useEffect, useState } from 'react';
import { HiCheck, HiLockClosed } from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
import AuthGate from '../components/AuthGate';
import { useAuth } from '../hooks/useAuth';
import { useEmployees } from '../hooks/useEmployees';
import { createUser, listUsers, newLink, updateUser } from '../services/authApi';

// Owner only: who can log in. Office people open BPV Manager; staff people open
// only their own page (salary, payslips, delivery orders, invoices) on the phone
// site. Each person chooses their own password from a one-time link.
const STAFF_SITE = import.meta.env.VITE_CHECKIN_BASE_URL || 'http://localhost:3010';
const linkFor = (role, token) => (role === 'staff'
  ? `${STAFF_SITE}/my/set-password/${token}` : `${window.location.origin}/set-password/${token}`);
const messageFor = (user, link) => (user.role === 'staff'
  ? `Your Newell page: open this link, choose a password, then log in with the name "${user.username}". You will find your payslips and can send delivery orders and invoices there. The link is only for you and works once.\n${link}`
  : `Your BPV Manager login: open this link and choose a password. Your login name is "${user.username}". The link is only for you and works once.\n${link}`);
const when = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function CopyButton({ text, children }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <button type="button" onClick={copy} className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5">
      {done && <HiCheck className="w-4 h-4 text-emerald-600" />}{done ? 'Copied' : children}
    </button>
  );
}

function AddLogin({ taken, onAdded }) {
  const { employees } = useEmployees();
  const [form, setForm] = useState({ role: 'office', name: '', username: '', employeeId: '', language: 'en' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const staff = form.role === 'staff';
  const suggest = (name) => name.trim().toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, '');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onAdded(await createUser(form));
      setForm({ role: form.role, name: '', username: '', employeeId: '', language: 'en' });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <h2 className="font-semibold text-slate-900">Add a login</h2>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {[['office', 'Office: opens BPV Manager'], ['staff', 'Staff: opens only their own page']].map(([v, l]) => (
          <label key={v} className="flex items-center gap-2 text-slate-800">
            <input type="radio" name="role" checked={form.role === v} onChange={() => set({ role: v })} />{l}
          </label>
        ))}
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        {staff ? (
          <div>
            <label htmlFor="u-emp" className="input-label">Employee</label>
            <select id="u-emp" className="input-field" value={form.employeeId} onChange={(e) => {
              const emp = employees.find((x) => String(x.employeeId) === e.target.value);
              set({ employeeId: e.target.value, name: emp?.name?.trim() || '', username: suggest(emp?.name || '') });
            }}>
              <option value="">Choose…</option>
              {employees.filter((x) => !taken.has(String(x.employeeId))).map((x) => (
                <option key={x.employeeId} value={x.employeeId}>{x.name}</option>
              ))}
            </select>
          </div>
        ) : null}
        <div>
          <label htmlFor="u-name" className="input-label">Name</label>
          <input id="u-name" className="input-field" value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            onBlur={() => { if (!form.username) set({ username: suggest(form.name) }); }} />
        </div>
        <div>
          <label htmlFor="u-login" className="input-label">Login name</label>
          <input id="u-login" className="input-field" value={form.username} autoCapitalize="none" spellCheck={false}
            onChange={(e) => set({ username: e.target.value })} />
        </div>
        {staff && (
          <div>
            <label htmlFor="u-lang" className="input-label">Page language</label>
            <select id="u-lang" className="input-field" value={form.language} onChange={(e) => set({ language: e.target.value })}>
              <option value="en">English</option><option value="ar">Arabic</option>
            </select>
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || !form.username || !form.name || (staff && !form.employeeId)}
        className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-40">
        {busy ? 'Adding…' : 'Add and get the link'}
      </button>
    </form>
  );
}

function Row({ u, me, onLink, onChange }) {
  const state = !u.active ? 'Switched off'
    : u.ready ? (u.lastLoginAt ? `Last login ${when(u.lastLoginAt)}` : 'Ready')
      : u.linkOpen ? 'Has not opened the link yet' : 'Link expired: make a new one';
  return (
    <li className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex-1 min-w-[12rem]">
        <p className={u.active ? 'text-slate-900 font-medium' : 'text-slate-400 font-medium'}>
          {u.name}{u.role === 'owner' && <span className="font-normal text-slate-500"> · owner</span>}
        </p>
        <p className="text-sm text-slate-500">{u.username} · <span className={!u.active || u.ready ? '' : 'text-amber-700'}>{state}</span></p>
      </div>
      {u.role === 'staff' && u.active && (
        <select aria-label={`Page language for ${u.name}`} className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm" value={u.language}
          onChange={(e) => onChange(u, { language: e.target.value })}>
          <option value="en">English</option><option value="ar">Arabic</option>
        </select>
      )}
      {u.active && (
        <button type="button" onClick={() => onLink(u)} className="text-sm text-slate-700 underline">
          {u.ready ? 'Reset password' : 'New link'}
        </button>
      )}
      {u.id !== me && (
        <button type="button" onClick={() => onChange(u, { active: !u.active })}
          className={`text-sm underline ${u.active ? 'text-rose-700' : 'text-slate-700'}`}>{u.active ? 'Switch off' : 'Switch on'}</button>
      )}
    </li>
  );
}

function Users() {
  const { user, required } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [fresh, setFresh] = useState(null);           // { user, link } just made: shown once

  const load = useCallback(async () => {
    try { setUsers(await listUsers()); setError(null); } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const show = (u, token) => { setFresh({ user: u, link: linkFor(u.role, token) }); window.scrollTo(0, 0); load(); };
  const onLink = async (u) => {
    const own = u.id === user.id;
    if (u.ready && !window.confirm(own
      ? 'Reset your own password?\n\nYou will be logged out everywhere. Copy the new link before you leave this page, or you cannot get back in.'
      : `Reset the password of ${u.name}?\n\nThe old password stops working and they are logged out on every device.`)) return;
    try { show(u, (await newLink(u.id)).setupToken); } catch (err) { setError(err.message); }
  };
  const onChange = async (u, body) => {
    if (body.active === false && !window.confirm(`Switch off ${u.name}?\n\nThey are logged out now and cannot log in again until you switch them on.`)) return;
    try { await updateUser(u.id, body); load(); } catch (err) { setError(err.message); }
  };

  const office = (users || []).filter((u) => u.role !== 'staff');
  const staff = (users || []).filter((u) => u.role === 'staff');
  const taken = new Set(staff.map((u) => String(u.employeeId)));

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader title="Logins" subtitle="Who can open BPV Manager, and who has their own page" icon={HiLockClosed} />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-28">
        {!required && (
          <p className="text-slate-700 border-l-2 border-amber-500 pl-3">
            BPV Manager still opens without a login. It will be closed once everyone in the office can log in.
          </p>
        )}
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        {fresh && (
          <section className="bg-white border border-slate-300 rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-slate-900">Link for {fresh.user.name}</h2>
            <p className="text-sm text-slate-600">Send it to them only. It works once, for 72 hours, and is not shown again after you leave this page.</p>
            <p className="text-sm text-slate-800 break-all border-y border-slate-200 py-2">{fresh.link}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={messageFor(fresh.user, fresh.link)}>Copy message with the link</CopyButton>
              <CopyButton text={fresh.link}>Copy only the link</CopyButton>
              <button type="button" onClick={() => setFresh(null)} className="px-3 py-2 text-sm text-slate-600 underline">Done</button>
            </div>
          </section>
        )}
        {users && [['Office', office, 'They see all of BPV Manager. Only the owner sees this page.'],
          ['Staff pages', staff, 'They see only their own payslips, delivery orders and invoices.']].map(([title, list, hint]) => (
          <section key={title} className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <p className="text-sm text-slate-500">{hint}</p>
            {list.length ? <ul className="divide-y divide-slate-200 mt-2">
              {list.map((u) => <Row key={u.id} u={u} me={user.id} onLink={onLink} onChange={onChange} />)}
            </ul> : <p className="text-slate-500 mt-3">Nobody yet.</p>}
          </section>
        ))}
        {!users && !error && <p className="text-slate-500">Loading…</p>}
        {users && <AddLogin taken={taken} onAdded={({ user: u, setupToken }) => show(u, setupToken)} />}
      </main>
    </div>
  );
}

export default function UsersPage() {
  return <AuthGate role="owner"><Users /></AuthGate>;
}
