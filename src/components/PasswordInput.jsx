import React, { useState } from 'react';

export default function PasswordInput({ id, label, value, onChange, autoComplete, autoFocus }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="input-label">{label}</label>
        <button type="button" onClick={() => setShown(!shown)} className="text-sm text-slate-500 hover:text-slate-800">{shown ? 'Hide' : 'Show'}</button>
      </div>
      <input id={id} type={shown ? 'text' : 'password'} className="input-field" value={value} autoFocus={autoFocus}
        autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
