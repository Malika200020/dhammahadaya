import { useContext } from 'react';
import { SenasanayaSessionContext } from '../components/senasanaya/SenasanayaSessionProvider';

// session: undefined while checking, null when unauthenticated,
// {type: 'monastery'|'admin', ...} when signed in — see GET /me in
// senasanaya-auth.js for the exact shape per type.
export function useSenasanayaSession() {
  const ctx = useContext(SenasanayaSessionContext);
  if (!ctx) throw new Error('useSenasanayaSession must be used within a SenasanayaSessionProvider');
  return ctx;
}
