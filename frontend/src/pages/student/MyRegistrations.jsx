import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Student.module.css';

const STATUS_STYLE = {
  pending:  styles.badgePending,
  approved: styles.badgeApproved,
  rejected: styles.badgeRejected,
  dropped:  styles.badgeDropped,
};

const formatTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
};

export default function MyRegistrations() {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading]             = useState(true);
  const [dropping, setDropping]           = useState(null);
  const [toast, setToast]                 = useState(null);
  const [filter, setFilter]               = useState('all');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchRegistrations = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/registrations/my');
      setRegistrations(data.registrations);
    } catch {
      showToast('Failed to load registrations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRegistrations(); }, []);

  const handleDrop = async (id, courseName) => {
    if (!window.confirm(`Drop "${courseName}"? You will lose your seat.`)) return;
    setDropping(id);
    try {
      await api.patch(`/registrations/${id}/drop`);
      showToast(`"${courseName}" dropped successfully`);
      fetchRegistrations();
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to drop course', 'error');
    } finally {
      setDropping(null);
    }
  };

  const isOpen  = (reg) => reg.status === 'pending' || reg.status === 'approved';
  const canDrop = (reg) =>
    isOpen(reg) && !(reg.status === 'approved' && reg.offering_status === 'completed');

  const visible = filter === 'all'
    ? registrations
    : registrations.filter((r) => r.status === filter);

  return (
    <div>
      <h1 className={styles.pageTitle}>My Registrations</h1>

      {toast && (
        <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>
      )}

      {/* Status filter tabs */}
      <div className={styles.tabs}>
        {['all','pending','approved','rejected','dropped'].map((s) => (
          <button
            key={s}
            className={`${styles.tab} ${filter === s ? styles.tabActive : ''}`}
            onClick={() => setFilter(s)}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
            <span className={styles.tabCount}>
              {s === 'all'
                ? registrations.length
                : registrations.filter((r) => r.status === s).length}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className={styles.empty}>Loading…</p>
      ) : visible.length === 0 ? (
        <p className={styles.empty}>No registrations found.</p>
      ) : (
        <div className={styles.regList}>
          {visible.map((reg) => (
            <div key={reg.id} className={styles.regCard}>
              <div className={styles.regTop}>
                <div>
                  <span className={styles.courseCode}>{reg.code}</span>
                  <span className={styles.courseName}> {reg.name}</span>
                  <span className={styles.credits}> · {reg.credits} cr</span>
                </div>
                <div className={styles.regBadges}>
                  {isOpen(reg) && reg.offering_status !== 'active' && (
                    <span className={`${styles.badge} ${reg.offering_status === 'cancelled' ? styles.badgeRejected : styles.badgeDropped}`}>
                      Class {reg.offering_status}
                    </span>
                  )}
                  <span className={`${styles.badge} ${STATUS_STYLE[reg.status]}`}>
                    {reg.status}
                  </span>
                </div>
              </div>

              <div className={styles.regMeta}>
                <span>{reg.semester} {reg.academic_year}</span>
                {reg.faculty && <span>· {reg.faculty}</span>}
              </div>

              {reg.schedules?.length > 0 && (
                <ul className={styles.scheduleList}>
                  {reg.schedules.map((s, i) => (
                    <li key={i}>
                      {s.day} {formatTime(s.start_time)}–{formatTime(s.end_time)}
                      {s.room && ` · ${s.room}`}
                    </li>
                  ))}
                </ul>
              )}

              {reg.status === 'rejected' && reg.rejection_reason && (
                <p className={styles.regNote}>Reason: {reg.rejection_reason}</p>
              )}

              {canDrop(reg) && (
                <button
                  className={styles.dropBtn}
                  disabled={dropping === reg.id}
                  onClick={() => handleDrop(reg.id, reg.name)}
                >
                  {dropping === reg.id ? 'Dropping…' : 'Drop Course'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
