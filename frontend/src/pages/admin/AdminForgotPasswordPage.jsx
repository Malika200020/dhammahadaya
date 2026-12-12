import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { forgotPassword, resetForgottenPassword } from '../../api/admin';
import './AdminLoginPage.css';

// Super-admin self-service password recovery (client request, 2026-12) —
// reuses the same visual shell as AdminLoginPage (its .admin-login*
// classes) since this is really a variant of that same screen, just two
// steps instead of one. See admin-auth.js's /forgot-password and
// /forgot-password/verify for the backend side.
export function AdminForgotPasswordPage() {
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'done'
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleRequestSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await forgotPassword(email);
      setStep('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await resetForgottenPassword(code, newPassword);
      setStep('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'done') {
    return (
      <div className="admin-login">
        <div className="admin-login__glow" aria-hidden="true" />
        <img src="/images/Damma-Senasanaya-Logo.png" alt="Dhammahadaya Senasanaya" className="admin-login__logo" />
        <div className="admin-login__form">
          <h1>Password changed</h1>
          <p className="admin-login__hint">You can now sign in with your new password.</p>
          <button type="button" onClick={() => navigate('/admin/login')}>
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  if (step === 'reset') {
    return (
      <div className="admin-login">
        <div className="admin-login__glow" aria-hidden="true" />
        <img src="/images/Damma-Senasanaya-Logo.png" alt="Dhammahadaya Senasanaya" className="admin-login__logo" />
        <form className="admin-login__form" onSubmit={handleResetSubmit}>
          <h1>Reset your password</h1>
          <p className="admin-login__hint">
            If that email has a super-admin account, we sent a 6-digit code to it. Enter it below with your new
            password.
          </p>
          <label>
            Code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              autoFocus
              inputMode="numeric"
              maxLength={6}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
            />
          </label>
          {error ? <p className="admin-login__error">{error}</p> : null}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Resetting...' : 'Reset password'}
          </button>
          <Link to="/admin/login" className="admin-login__forgot-link">
            Back to sign in
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-login">
      <div className="admin-login__glow" aria-hidden="true" />
      <img src="/images/Damma-Senasanaya-Logo.png" alt="Dhammahadaya Senasanaya" className="admin-login__logo" />
      <form className="admin-login__form" onSubmit={handleRequestSubmit}>
        <h1>Forgot password</h1>
        <p className="admin-login__hint">Enter the email on your super-admin account and we'll send a reset code.</p>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        {error ? <p className="admin-login__error">{error}</p> : null}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Sending...' : 'Send reset code'}
        </button>
        <Link to="/admin/login" className="admin-login__forgot-link">
          Back to sign in
        </Link>
      </form>
    </div>
  );
}
