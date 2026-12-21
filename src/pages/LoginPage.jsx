import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import PasswordInput from '../components/PasswordInput';

// The login screen. With `over`, it sits on top of the page the person was
// working on (their login ran out); the work behind it is untouched.
export default function LoginPage({ over = false }) {
  const { login, user } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const form = (
    <form onSubmit={submit} className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">{over ? 'Log in again' : 'Newell BPV Manager'}</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {over ? 'Your login ended. What you were doing is still here and continues after you log in.' : 'Log in with your own name and password.'}
        </p>
      </div>
      <div>
        <label htmlFor="login-name" className="input-label">Login name</label>
        <input id="login-name" className="input-field" value={username} autoComplete="username" autoCapitalize="none"
          spellCheck={false} autoFocus={!username} onChange={(e) => setUsername(e.target.value)} />
      </div>
      <PasswordInput id="login-password" label="Password" value={password} onChange={setPassword}
        autoComplete="current-password" autoFocus={!!username} />
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || !username.trim() || !password}
        className="w-full py-2.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-40">
        {busy ? 'Logging in…' : 'Log in'}
      </button>
      <p className="text-sm text-slate-500">Forgot it? Ask the owner for a new link.</p>
    </form>
  );

  return over ? (
    <div role="dialog" aria-modal="true" aria-label="Log in again"
      className="fixed inset-0 z-[20000] bg-slate-900/50 flex items-center justify-center p-4">{form}</div>
  ) : (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">{form}</div>
  );
}
