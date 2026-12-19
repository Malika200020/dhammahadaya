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

// Phase 7: resolved requests (APPROVED/REJECTED) are kept, not deleted,
// so this status filter also makes this page double as the request
// history — defaulting to PENDING matches what an admin usually wants
// to act on first.
const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'අනුමැතිය බලාපොරොත්තුවෙන්' },
  { value: 'APPROVED', label: 'අනුමත කළා' },
  { value: 'REJECTED', label: 'ප්‍රතික්ෂේප කළා' },
  { value: 'all', label: 'සියල්ල' },
];

const STATUS_BADGE = {
  PENDING: { label: 'අනුමැතිය බලාපොරොත්තුවෙන්', className: 'senasanaya-admin-requests__status-badge--pending' },
  APPROVED: { label: 'අනුමත කළා', className: 'senasanaya-admin-requests__status-badge--approved' },
  REJECTED: { label: 'ප්‍රතික්ෂේප කළා', className: 'senasanaya-admin-requests__status-badge--rejected' },
};

function RequestCard({ request, onHandled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isEdit = request.request_kind === 'EDIT';
  const isPending = request.status === 'PENDING';

  async function handleApprove() {
    const confirmMsg = isEdit
      ? `"${request.monastery_name}" සේනාසනයට "${request.target_label}" වාර්තාව සංස්කරණය කිරීමට අවසර දීම තහවුරු කරන්න.`
      : `"${request.monastery_name}" සේනාසනයේ "${request.target_label}" වාර්තාව ස්ථිරවම මැකීම තහවුරු කරන්න.`;
    if (!window.confirm(confirmMsg)) return;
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
    if (!window.confirm('මෙම ඉල්ලීම දත්ත වෙනස් නොකර ඉවත් කිරීම ස්ථිර කරන්න.')) return;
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

  const statusBadge = STATUS_BADGE[request.status];

  return (
    <div className={`senasanaya-admin-requests__card ${isPending ? '' : 'senasanaya-admin-requests__card--resolved'}`}>
      <div className="senasanaya-admin-requests__card-header">
        <div>
          <h3>{request.monastery_name}</h3>
          <span className="senasanaya-admin-requests__type-badge">{request.target_type_label}</span>
          <span className={`senasanaya-admin-requests__kind-badge ${isEdit ? 'senasanaya-admin-requests__kind-badge--edit' : ''}`}>
            {isEdit ? 'සංස්කරණ (Edit) ඉල්ලීම' : 'මැකීමේ (Delete) ඉල්ලීම'}
          </span>
          {statusBadge ? <span className={`senasanaya-admin-requests__status-badge ${statusBadge.className}`}>{statusBadge.label}</span> : null}
          <p className="senasanaya-admin-requests__meta">
            ඉල්ලූ දිනය: {new Date(request.requested_at).toLocaleString('si-LK')}
            {request.resolved_at ? ` • විසඳූ දිනය: ${new Date(request.resolved_at).toLocaleString('si-LK')}` : ''}
          </p>
        </div>
        {isPending ? (
          <div className="senasanaya-admin-requests__actions">
            <button
              type="button"
              className={`senasanaya-admin-requests__approve-btn ${isEdit ? 'senasanaya-admin-requests__approve-btn--edit' : ''}`}
              onClick={handleApprove}
              disabled={busy}
            >
              {isEdit ? 'සංස්කරණයට අනුමත කරන්න' : 'අනුමත කර දත්ත මකන්න'}
            </button>
            <button type="button" className="senasanaya-admin-requests__reject-btn" onClick={handleReject} disabled={busy}>
              ප්‍රතික්ෂේප කරන්න
            </button>
          </div>
        ) : null}
      </div>
      <div className="senasanaya-admin-requests__card-body">
        <div>
          <div className="senasanaya-admin-requests__label">{isEdit ? 'සංස්කරණයට ඉල්ලා ඇති වාර්තාව' : 'මැකීමට ඉල්ලා ඇති වාර්තාව'}</div>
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
  const [statusFilter, setStatusFilter] = useState('PENDING');

  function reload() {
    return listSenasanayaDeleteRequests()
      .then((d) => setRequests(d.requests))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    reload();
  }, []);

  const pendingCount = useMemo(() => (requests ? requests.filter((r) => r.status === 'PENDING').length : 0), [requests]);

  const filtered = useMemo(() => {
    if (!requests) return [];
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (typeFilter !== 'all' && r.target_type !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q && !`${r.monastery_name} ${r.target_label} ${r.reason}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requests, search, typeFilter, statusFilter]);

  if (error && !requests) return <p className="senasanaya-admin-requests__error">{error}</p>;
  if (!requests) return null;

  return (
    <>
      <SenasanayaAdminNav />
      <div className="senasanaya-admin-requests">
        <h1>සේනාසන වලින් ලැබී ඇති සංස්කරණ (Edit) සහ මැකීමේ (Delete) ඉල්ලීම්</h1>
        <p className="senasanaya-admin-requests__count">
          අනුමැතිය බලාපොරොත්තුවෙන්: {pendingCount} | මුළු ඉල්ලීම්: {requests.length} | පෙන්වන සංඛ්‍යාව: {filtered.length}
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
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="senasanaya-admin-requests__empty">ගැලපෙන ඉල්ලීම් නොමැත.</p>
        ) : (
          filtered.map((r) => <RequestCard key={r.id} request={r} onHandled={reload} />)
        )}
      </div>
    </>
  );
}
