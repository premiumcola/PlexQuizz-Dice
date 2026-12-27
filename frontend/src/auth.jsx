// Who is signed in to this app (a Plex account, checked by the backend). Shared through context so
// the nav, the stats and the settings agree after a login or logout.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authLogout, authMe } from './api';

const AuthContext = createContext(null);
const RETRY_DELAY = 3000;

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, setup: false, loading: true });

  const refresh = useCallback(() => authMe()
    .then((r) => setState({ user: r.user, setup: r.setup, loading: false })), []);
  // No answer (offline, container restarting) is not "signed out": stay loading and ask again.
  useEffect(() => {
    let timer;
    let alive = true;
    const attempt = () => refresh().catch(() => { if (alive) timer = setTimeout(attempt, RETRY_DELAY); });
    attempt();
    return () => { alive = false; clearTimeout(timer); };
  }, [refresh]);

  const setUser = useCallback((user) => setState((s) => ({ ...s, user })), []);
  const logout = useCallback(() => authLogout().then(() => setUser(null)).catch(() => {}), [setUser]);

  const value = useMemo(() => ({
    ...state,
    canManage: state.setup || Boolean(state.user?.is_admin),
    setUser,
    logout,
    refresh,
  }), [state, setUser, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
