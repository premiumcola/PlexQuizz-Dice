// Who is signed in to this app (a Plex account, checked by the backend). Shared through context so
// the nav, the stats and the settings agree after a login or logout.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authLogout, authMe } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, setup: false, loading: true });

  const refresh = useCallback(() => authMe()
    .then((r) => setState({ user: r.user, setup: r.setup, loading: false }))
    .catch(() => setState((s) => ({ ...s, loading: false }))), []);
  useEffect(() => { refresh(); }, [refresh]);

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
