import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSession, login as apiLogin, logout as apiLogout } from '../services/authApi';
import { installLoginWatch, loginDone, onLoginNeeded } from '../services/loginWatch';

installLoginWatch();

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, required: true, error: null });
  const [expired, setExpired] = useState(false);     // a call was refused: show the login box over the page

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { user, required } = await getSession();
      setState({ loading: false, user, required, error: null });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => onLoginNeeded(() => setExpired(true)), []);

  const signedIn = useCallback((user) => {
    setState((s) => ({ ...s, user, error: null }));
    setExpired(false);
    loginDone();
  }, []);

  const value = useMemo(() => ({
    ...state,
    expired,
    reload,
    signedIn,
    login: async (username, password) => signedIn((await apiLogin(username, password)).user),
    // A full reload, so nothing from the last person stays in memory.
    logout: async () => { await apiLogout(); window.location.assign('/'); },
  }), [state, expired, reload, signedIn]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
