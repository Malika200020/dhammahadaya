import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { senasanayaChangePassword } from '../../api/senasanaya';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';
import './SenasanayaLoginPage.css';

// Forced first-login (or post-reset) password change — one endpoint
// (senasanaya-auth.js's /change-password) handles both a monastery and
// an admin session, so this one page covers both rather than needing two
// near-identical copies. Reachable by either session type (unlike
// RequireSenasanayaAuth's other guarded routes, which are type-specific),
// so it checks only that *some* session exists, not which kind.
export function SenasanayaChangePasswordPage() {
  const { session, loading, refresh } = useSenasanayaSession();
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  if (loading) return null;
  if (!session) return <Navigate to="/senasanaya/login" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await senasanayaChangePassword(newPassword);
      await refresh();
      navigate(session?.type === 'admin' ? '/senasanaya/admin' : '/senasanaya/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="senasanaya-login">
      <div className="senasanaya-login__glow" aria-hidden="true" />
      <form className="senasanaya-login__form" onSubmit={handleSubmit}>
        <h1>මුරපදය වෙනස් කරන්න</h1>
        <p className="senasanaya-login__hint">ඉදිරියට යාමට පෙර ඔබේ මුරපදය වෙනස් කළ යුතුයි.</p>
        <label>
          නව මුරපදය
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
            autoFocus
          />
        </label>
        {error ? <p className="senasanaya-login__error">{error}</p> : null}
        <button type="submit" disabled={submitting}>
          {submitting ? 'සුරකිමින්...' : 'මුරපදය වෙනස් කරන්න'}
        </button>
      </form>
    </div>
  );
}
