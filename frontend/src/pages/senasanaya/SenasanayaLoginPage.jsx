import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { monasteryLogin, adminLogin, listMonasteryNames } from '../../api/senasanaya';
import { SenasanayaAnnouncementsBanner } from '../../components/senasanaya/SenasanayaAnnouncementsBanner';
import './SenasanayaLoginPage.css';

// Two separate login forms under one tab switch (the prototype's own
// loginForm/adminLoginForm split) — a monastery logs in by its registered
// name, an admin by a username; kept as two distinct fields/endpoints
// rather than one combined identifier like the main site's admin login,
// since there's no existing single-field precedent to follow here and the
// prototype's own UI already drew this as two tabs.
//
// Deliberately NOT reading useSenasanayaSession here, same reasoning as
// the main site's AdminLoginPage — this page sits outside
// SenasanayaSessionProvider so navigating into the protected tree mounts
// that provider fresh rather than racing a stale pre-login session value.
export function SenasanayaLoginPage() {
  const [tab, setTab] = useState('monastery');
  const [monasteryNames, setMonasteryNames] = useState([]);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  // Prototype's usernameSelect: a dropdown of registered monastery names
  // rather than free text, so a monastery can't mistype its own
  // registered name into something that just fails to match.
  useEffect(() => {
    listMonasteryNames()
      .then((d) => setMonasteryNames([...d.names].sort((a, b) => a.localeCompare(b, 'si'))))
      .catch(() => {});
  }, []);

  function routeAfterLogin(type, result) {
    if (result?.mustChangePassword) {
      navigate('/senasanaya/change-password');
    } else if (type === 'monastery') {
      navigate('/senasanaya/dashboard');
    } else {
      navigate('/senasanaya/admin');
    }
  }

  async function handleMonasterySubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await monasteryLogin(name, password);
      routeAfterLogin('monastery', result);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await adminLogin(username, adminPassword);
      routeAfterLogin('admin', result);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function switchTab(next) {
    setTab(next);
    setError(null);
  }

  return (
    <div className="senasanaya-login">
      <div className="senasanaya-login__glow" aria-hidden="true" />
      <p className="senasanaya-login__title">රෝහණ පාර්ශවයේ වනවාස සංඝසභාව</p>

      <div className="senasanaya-login__tabs">
        <button
          type="button"
          className={`senasanaya-login__tab${tab === 'monastery' ? ' senasanaya-login__tab--active' : ''}`}
          onClick={() => switchTab('monastery')}
        >
          සේනාසනය
        </button>
        <button
          type="button"
          className={`senasanaya-login__tab${tab === 'admin' ? ' senasanaya-login__tab--active' : ''}`}
          onClick={() => switchTab('admin')}
        >
          පරිපාලක
        </button>
      </div>

      {tab === 'monastery' ? (
        <form className="senasanaya-login__form" onSubmit={handleMonasterySubmit}>
          <h1>සේනාසන පිවිසුම</h1>
          <label>
            සේනාසනයේ නම
            <select value={name} onChange={(e) => setName(e.target.value)} required autoFocus>
              <option value="" disabled>
                -- සේනාසනය තෝරන්න --
              </option>
              {monasteryNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            මුරපදය
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error ? <p className="senasanaya-login__error">{error}</p> : null}
          <button type="submit" disabled={submitting}>
            {submitting ? 'පිවිසෙමින්...' : 'පිවිසෙන්න'}
          </button>
        </form>
      ) : (
        <form className="senasanaya-login__form" onSubmit={handleAdminSubmit}>
          <h1>පරිපාලක පිවිසුම</h1>
          <label>
            පරිශීලක නාමය
            <input value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
          </label>
          <label>
            මුරපදය
            <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} required />
          </label>
          {error ? <p className="senasanaya-login__error">{error}</p> : null}
          <button type="submit" disabled={submitting}>
            {submitting ? 'පිවිසෙමින්...' : 'පිවිසෙන්න'}
          </button>
        </form>
      )}

      <SenasanayaAnnouncementsBanner />
    </div>
  );
}
