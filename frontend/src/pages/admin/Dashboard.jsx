import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Admin.module.css';

const fmtDate = d => new Date(d).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
const STATUS_STYLE = { pending:'badgePending', approved:'badgeApproved', rejected:'badgeRejected', dropped:'badgeDropped' };

export default function Dashboard() {
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/admin/stats')
      .then(({ data }) => setStats(data.stats))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className={styles.empty}>Loading dashboard…</p>;
  if (!stats)  return <p className={styles.empty}>Failed to load stats.</p>;

  const totalUsers = stats.users.reduce((s, u) => s + Number(u.count), 0);
  const totalRegs  = stats.registrations.reduce((s, r) => s + Number(r.count), 0);
  const pending    = stats.registrations.find(r => r.status === 'pending')?.count || 0;

  return (
    <div>
      <h1 className={styles.pageTitle}>Dashboard</h1>

      {/* Summary cards */}
      <div className={styles.statGrid}>
        <div className={styles.statCard}>
          <p className={styles.statNum}>{totalUsers}</p>
          <p className={styles.statLabel}>Total Users</p>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statNum}>{totalRegs}</p>
          <p className={styles.statLabel}>Total Registrations</p>
        </div>
        <div className={`${styles.statCard} ${Number(pending)>0?styles.statCardAlert:''}`}>
          <p className={styles.statNum}>{pending}</p>
          <p className={styles.statLabel}>Pending Approvals</p>
        </div>
        <div className={styles.statCard}>
          <p className={styles.statNum}>{stats.top_courses.length}</p>
          <p className={styles.statLabel}>Active Course Offerings</p>
        </div>
      </div>

      <div className={styles.twoCol}>
        {/* Users by role */}
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Users by Role</h2>
          <table className={styles.table}>
            <thead><tr><th>Role</th><th>Total</th><th>Active</th></tr></thead>
            <tbody>
              {stats.users.map(u => (
                <tr key={u.role}>
                  <td className={styles.roleCell}>{u.role}</td>
                  <td>{u.count}</td>
                  <td>{u.active}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Registrations by status */}
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Registrations by Status</h2>
          <table className={styles.table}>
            <thead><tr><th>Status</th><th>Count</th></tr></thead>
            <tbody>
              {stats.registrations.map(r => (
                <tr key={r.status}>
                  <td><span className={`${styles.badge} ${styles[STATUS_STYLE[r.status]]}`}>{r.status}</span></td>
                  <td>{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top courses */}
      {stats.top_courses.length > 0 && (
        <div className={styles.panel} style={{marginTop:'1rem'}}>
          <h2 className={styles.panelTitle}>Most Enrolled Courses</h2>
          <table className={styles.table}>
            <thead><tr><th>Code</th><th>Course</th><th>Semester</th><th>Enrolled</th><th>Capacity</th></tr></thead>
            <tbody>
              {stats.top_courses.map((c,i) => (
                <tr key={i}>
                  <td className={styles.code}>{c.code}</td>
                  <td>{c.name}</td>
                  <td>{c.semester} {c.academic_year}</td>
                  <td>{c.current_enrollment}</td>
                  <td>
                    <div className={styles.barWrap}>
                      <div className={styles.bar}
                        style={{width:`${Math.round(c.current_enrollment/c.max_enrollment*100)}%`}} />
                      <span>{c.max_enrollment}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Recent activity */}
      {stats.recent_activity.length > 0 && (
        <div className={styles.panel} style={{marginTop:'1rem'}}>
          <h2 className={styles.panelTitle}>Recent Registration Activity</h2>
          <table className={styles.table}>
            <thead><tr><th>Student</th><th>Course</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {stats.recent_activity.map(r => (
                <tr key={r.id}>
                  <td>{r.student}</td>
                  <td><span className={styles.code}>{r.code}</span> {r.course}</td>
                  <td><span className={`${styles.badge} ${styles[STATUS_STYLE[r.status]]}`}>{r.status}</span></td>
                  <td>{fmtDate(r.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
