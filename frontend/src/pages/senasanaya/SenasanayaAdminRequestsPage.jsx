import { useEffect, useMemo, useState } from 'react';
import { listSenasanayaDeleteRequests, approveDeleteRequest, rejectDeleteRequest } from '../../api/senasanaya';
import { SenasanayaAdminNav } from '../../components/senasanaya/SenasanayaAdminNav';
import './SenasanayaAdminRequestsPage.css';

const TYPE_OPTIONS = [
  { value: 'all', label: 'සියලුම වර්ග' },
  { value: 'monastery_info', label: 'සේනාසනය / විහාරස්ථානය පිළිබඳ තොරතුරු' },
  { value: 'advisor', label: 'අනුශාසක ස්වාමීන් වහන්සේලා' },
  { value: 'resident', label: 'නේවාසික ස්වාමීන් වහන්සේලාගේ තොරතුරු' },
];

function RequestCard({ request, onHandled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleApprove() {
    if (!window.confirm(`"${request.monastery_name}" සේනාසනයේ "${request.target_label}" වාර්තාව ස්ථිරවම මැකීම තහවුරු කරන්න.`)) return;
    setBusy(true);
    setError(null);
    try {
      await approveDeleteRequest(request.id);
      onHandled();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!window.confirm('මෙම මැකීමේ ඉල්ලීම දත්ත නොමකා ඉවත් කිරීම ස්ථිර කරන්න.')) return;
    setBusy(true);
    setError(null);
    try {
      await rejectDeleteRequest(request.id);
      onHandled();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="senasanaya-admin-requests__card">
      <div className="senasanaya-admin-requests__card-header">
        <div>
          <h3>{request.monastery_name}</h3>
          <span className="senasanaya-admin-requests__type-badge">{request.target_type_label}</span>
          <p className="senasanaya-admin-requests__meta">ඉල්ලීම යොමු කළ වේලාව: {new Date(request.requested_at).toLocaleString('si-LK')}</p>
        </div>
        <div className="senasanaya-admin-requests__actions">
          <button type="button" className="senasanaya-admin-requests__approve-btn" onClick={handleApprove} disabled={busy}>
            අනුමත කර දත්ත මකන්න
          </button>
          <button type="button" className="senasanaya-admin-requests__reject-btn" onClick={handleReject} disabled={busy}>
            ප්‍රතික්ෂේප කරන්න
          </button>
        </div>
      </div>
      <div className="senasanaya-admin-requests__card-body">
        <div>
          <div className="senasanaya-admin-requests__label">මැකීමට ඉල්ලා ඇති වාර්තාව</div>
          <div className="senasanaya-admin-requests__value">{request.target_label}</div>
        </div>
        <div>
          <div className="senasanaya-admin-requests__label">සේනාසනය විසින් සඳහන් කළ හේතුව</div>
          <div className="senasanaya-admin-requests__value">{request.reason}</div>
        </div>
      </div>
      {error ? <p className="senasanaya-admin-requests__error">{error}</p> : null}
    </div>
  );
}

export function SenasanayaAdminRequestsPage() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  function reload() {
    return listSenasanayaDeleteRequests()
      .then((d) => setRequests(d.requests))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    reload();
  }, []);

  const filtered = useMemo(() => {
    if (!requests) return [];
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (typeFilter !== 'all' && r.target_type !== typeFilter) return false;
      if (q && !`${r.monastery_name} ${r.target_label} ${r.reason}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requests, search, typeFilter]);

  if (error && !requests) return <p className="senasanaya-admin-requests__error">{error}</p>;
  if (!requests) return null;

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-admin-requests">
        <h1>සේනාසන වලින් ලැබී ඇති දත්ත මැකීමේ ඉල්ලීම්</h1>
        <p className="senasanaya-admin-requests__count">
          මුළු පොරොත්තු ඉල්ලීම්: {requests.length} | පෙන්වන සංඛ්‍යාව: {filtered.length}
        </p>

        <div className="senasanaya-admin-requests__filters">
          <input
            placeholder="සේනාසනයේ නම, වාර්තාවේ නම හෝ හේතුව සොයන්න..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="senasanaya-admin-requests__empty">දැනට සේනාසන වලින් ලැබී ඇති දත්ත මැකීමේ ඉල්ලීම් නොමැත.</p>
        ) : (
          filtered.map((r) => <RequestCard key={r.id} request={r} onHandled={reload} />)
        )}
      </div>
    </>
  );
}
