import { createContext, useCallback, useEffect, useState } from 'react';
import { getSenasanayaSession, senasanayaLogout } from '../../api/senasanaya';

export const SenasanayaSessionContext = createContext(undefined);

// Same shape/reasoning as AdminSessionProvider — one shared session state
// for this whole separate area, so the route guard and any page showing
// "logged in as ..." always agree after a login/logout instead of each
// holding its own stale copy.
export function SenasanayaSessionProvider({ children }) {
  const [session, setSession] = useState(undefined);

  const refresh = useCallback(() => {
    return getSenasanayaSession()
      .then(setSession)
      .catch(() => setSession(null));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await senasanayaLogout();
    setSession(null);
  }, []);

  return (
    <SenasanayaSessionContext.Provider value={{ session, loading: session === undefined, refresh, logout }}>
      {children}
    </SenasanayaSessionContext.Provider>
  );
}
