import React from 'react';
import { useAuth } from '../hooks/useAuth';
import LoginPage from '../pages/LoginPage';

// Nothing of BPV Manager is shown until the person is logged in. This is only
// the screen: the server refuses every office call without a login by itself.
// While the switch is off (user not required), the app opens as before.
export default function AuthGate({ children, role }) {
  const { loading, user, required, error, expired, reload } = useAuth();
  if (loading && !user) return <div className="min-h-screen bg-slate-50" />;
  if (error && !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
        <div>
          <p className="text-slate-700">{error}</p>
          <button type="button" onClick={reload} className="mt-3 underline text-slate-900">Try again</button>
        </div>
      </div>
    );
  }
  if (!user && (required || role)) return <LoginPage />;
  if (role && user.role !== role) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-700">Only the owner can open this page.</div>;
  }
  return <>{children}{expired && !role && <LoginPage over />}</>;
}
