import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { finishSetup, getSetup } from '../services/authApi';
import { useAuth } from '../hooks/useAuth';
import PasswordInput from '../components/PasswordInput';

// /set-password/<token>: a person opens their one-time link and chooses their
// own password. The link stops working once it is used, or after 72 hours.
export default function SetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { signedIn } = useAuth();
  const [who, setWho] = useState(null);
  const [dead, setDead] = useState(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getSetup(token).then(setWho).catch((e) => setDead(e.message)); }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (password !== again) { setError('The two passwords are not the same.'); return; }
    setBusy(true);
    setError(null);
    try {
      const { user } = await finishSetup(token, password);
      signedIn(user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        {dead && <><h1 className="text-lg font-semibold text-slate-900">This link does not work</h1><p className="text-slate-600">{dead}</p></>}
        {!dead && !who && <p className="text-slate-500">Loading…</p>}
        {who && (
          <>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Welcome, {who.name}</h1>
              <p className="text-sm text-slate-600 mt-1">Your login name is <b>{who.username}</b>. Choose a password of at least 8 characters.</p>
            </div>
            <input type="text" name="username" autoComplete="username" value={who.username} readOnly className="hidden" />
            <PasswordInput id="new-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
            <PasswordInput id="new-password-2" label="The same password again" value={again} onChange={setAgain} autoComplete="new-password" />
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <button type="submit" disabled={busy || !password || !again}
              className="w-full py-2.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-40">
              {busy ? 'Saving…' : 'Save and log in'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
