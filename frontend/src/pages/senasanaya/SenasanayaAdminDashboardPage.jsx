import { useCallback, useEffect, useState } from 'react';
import {
  listSenasanayaMonasteries,
  createSenasanayaMonastery,
  resetMonasteryPassword,
  renameSenasanayaMonastery,
  deleteSenasanayaMonastery,
  listSenasanayaAdmins,
  createSenasanayaAdmin,
  resetSenasanayaAdminPassword,
  deleteSenasanayaAdmin,
} from '../../api/senasanaya';
import { useSenasanayaSession } from '../../hooks/useSenasanayaSession';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import './SenasanayaAdminDashboardPage.css';

// Phase 11: 'directory_admin' is the new "Authorized Admin" tier —
// directory-management only, blocked server-side (senasanaya-admin.js's
// blockDirectoryAdmin) from reports/requests/announcements/admin-note.
const ADMIN_ROLE_LABELS = {
  root_super_admin: 'මූල පරිපාලක',
  super_admin: 'පරිපාලක',
  directory_admin: 'බලයලත් පරිපාලක',
};

// Account management only (create/reset-password/delete monasteries and,
// root-only, other admins). The aggregate "all monasteries'
// info/advisors/residents" report tabs from the prototype live on their
// own page (SenasanayaAdminReportsPage), reachable via SenasanayaAdminNav.
export function SenasanayaAdminDashboardPage() {
  const { session } = useSenasanayaSession();
  const isRoot = session?.role === 'root_super_admin';

  const [monasteries, setMonasteries] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [error, setError] = useState(null);

  const [newMonasteryName, setNewMonasteryName] = useState('');
  const [newMonasteryPassword, setNewMonasteryPassword] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('super_admin');

  const load = useCallback(() => {
    setError(null);
    listSenasanayaMonasteries()
      .then((d) => setMonasteries(d.monasteries))
      .catch((err) => setError(err.message));
    listSenasanayaAdmins()
      .then((d) => setAdmins(d.admins))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreateMonastery(e) {
    e.preventDefault();
    try {
      await createSenasanayaMonastery(newMonasteryName, newMonasteryPassword);
      setNewMonasteryName('');
      setNewMonasteryPassword('');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResetMonasteryPassword(id) {
    const newPassword = window.prompt('නව තාවකාලික මුරපදය (අවම අකුරු 8):');
    if (!newPassword) return;
    try {
      await resetMonasteryPassword(id, newPassword);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRenameMonastery(id, currentName) {
    const newName = window.prompt('නව නම ඇතුළත් කරන්න:', currentName);
    if (!newName || !newName.trim() || newName.trim() === currentName) return;
    try {
      await renameSenasanayaMonastery(id, newName.trim());
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteMonastery(id, name) {
    if (!window.confirm(`"${name}" සේනාසනය සම්පූර්ණයෙන්ම ඉවත් කරන්නද?`)) return;
    try {
      await deleteSenasanayaMonastery(id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateAdmin(e) {
    e.preventDefault();
    try {
      await createSenasanayaAdmin(newAdminUsername, newAdminPassword, newAdminRole);
      setNewAdminUsername('');
      setNewAdminPassword('');
      setNewAdminRole('super_admin');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResetAdminPassword(id) {
    const newPassword = window.prompt('නව තාවකාලික මුරපදය (අවම අකුරු 8):');
    if (!newPassword) return;
    try {
      await resetSenasanayaAdminPassword(id, newPassword);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAdmin(id, username) {
    if (!window.confirm(`"${username}" පරිපාලකයා ඉවත් කරන්නද?`)) return;
    try {
      await deleteSenasanayaAdmin(id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-admin-dashboard">
      <h1>රෝහණ පාර්ශවයේ වනවාස සංඝසභාව — පරිපාලනය</h1>
      {error ? <p className="senasanaya-admin-dashboard__error">{error}</p> : null}

      <section className="senasanaya-admin-dashboard__section">
        <h2>සේනාසන</h2>
        <form className="senasanaya-admin-dashboard__add-form" onSubmit={handleCreateMonastery}>
          <input
            placeholder="නව සේනාසනයේ නම"
            value={newMonasteryName}
            onChange={(e) => setNewMonasteryName(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="ආරම්භක මුරපදය"
            value={newMonasteryPassword}
            onChange={(e) => setNewMonasteryPassword(e.target.value)}
            required
            minLength={8}
          />
          <button type="submit">එක් කරන්න</button>
        </form>
        <table className="senasanaya-admin-dashboard__table">
          <thead>
            <tr>
              <th>නම</th>
              <th>තත්ත්වය</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {monasteries.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.must_change_password ? 'මුරපදය වෙනස් කළ යුතුයි' : 'සක්‍රීයයි'}</td>
                <td className="senasanaya-admin-dashboard__actions">
                  <button type="button" onClick={() => handleRenameMonastery(m.id, m.name)}>
                    නම වෙනස් කරන්න
                  </button>
                  <button type="button" onClick={() => handleResetMonasteryPassword(m.id)}>
                    මුරපදය යළි පිහිටුවන්න
                  </button>
                  <button type="button" onClick={() => handleDeleteMonastery(m.id, m.name)}>
                    ඉවත් කරන්න
                  </button>
                </td>
              </tr>
            ))}
            {monasteries.length === 0 ? (
              <tr>
                <td colSpan={3}>සේනාසන නැත.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {isRoot ? (
        <section className="senasanaya-admin-dashboard__section">
          <h2>පරිපාලකයන්</h2>
          <form className="senasanaya-admin-dashboard__add-form" onSubmit={handleCreateAdmin}>
            <input
              placeholder="නව පරිශීලක නාමය"
              value={newAdminUsername}
              onChange={(e) => setNewAdminUsername(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="ආරම්භක මුරපදය"
              value={newAdminPassword}
              onChange={(e) => setNewAdminPassword(e.target.value)}
              required
              minLength={8}
            />
            <select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value)}>
              <option value="super_admin">පරිපාලක (සියල්ල)</option>
              <option value="directory_admin">බලයලත් පරිපාලක (සේනාසන ලැයිස්තුව පමණක්)</option>
            </select>
            <button type="submit">එක් කරන්න</button>
          </form>
          <table className="senasanaya-admin-dashboard__table">
            <thead>
              <tr>
                <th>පරිශීලක නාමය</th>
                <th>භූමිකාව</th>
                <th>තත්ත්වය</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td>{a.username}</td>
                  <td>{ADMIN_ROLE_LABELS[a.role] || a.role}</td>
                  <td>{a.must_change_password ? 'මුරපදය වෙනස් කළ යුතුයි' : 'සක්‍රීයයි'}</td>
                  <td className="senasanaya-admin-dashboard__actions">
                    {a.role === 'root_super_admin' ? (
                      <span>—</span>
                    ) : (
                      <>
                        <button type="button" onClick={() => handleResetAdminPassword(a.id)}>
                          මුරපදය යළි පිහිටුවන්න
                        </button>
                        <button type="button" onClick={() => handleDeleteAdmin(a.id, a.username)}>
                          ඉවත් කරන්න
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {admins.length === 0 ? (
                <tr>
                  <td colSpan={4}>පරිපාලකයන් නැත.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>
      ) : null}
      </div>
    </>
  );
}
