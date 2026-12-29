import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Advisor.module.css';

const fmtTime = t => { if (!t) return ''; const [h,m]=t.split(':'); const hr=Number(h); return `${hr%12||12}:${m}${hr<12?'am':'pm'}`; };
const fmtDate = d => new Date(d).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });

export default function PendingApprovals() {
  const [approvals, setApprovals] = useState([]);
  const [history,   setHistory]   = useState([]);
  const [tab,       setTab]       = useState('pending');
  const [loading,   setLoading]   = useState(true);
  const [acting,    setActing]    = useState(null);
  const [rejectForm, setRejectForm] = useState({});
  const [toast,     setToast]     = useState(null);

  const showToast = (msg, type='success') => { setToast({msg,type}); setTimeout(()=>setToast(null),4000); };

  const load = async () => {
    setLoading(true);
    try {
      const [p, a] = await Promise.all([
        api.get('/advisor/approvals/pending'),
        api.get('/advisor/approvals/all'),
      ]);
      setApprovals(p.data.approvals);
      setHistory(a.data.approvals);
    } catch { showToast('Failed to load','error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleApprove = async (id, studentName, courseName) => {
    setActing(id);
    try {
      await api.patch(`/advisor/approvals/${id}/approve`);
      showToast(`✅ Approved ${studentName} for ${courseName}`);
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setActing(null); }
  };

  const handleReject = async (id, studentName, courseName) => {
    setActing(id);
    try {
      await api.patch(`/advisor/approvals/${id}/reject`, { reason: rejectForm[id] || '' });
      showToast(`❌ Rejected ${studentName} for ${courseName}`);
      setRejectForm(f => ({ ...f, [id]: '' }));
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setActing(null); }
  };

  const STATUS_STYLE = { pending:'badgePending', approved:'badgeApproved', rejected:'badgeRejected', dropped:'badgeDropped' };

  return (
    <div>
      <h1 className={styles.pageTitle}>Enrollment Approvals</h1>
      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      <div className={styles.tabs}>
        <button className={`${styles.tab} ${tab==='pending'?styles.tabActive:''}`} onClick={()=>setTab('pending')}>
          Pending <span className={styles.tabCount}>{approvals.length}</span>
        </button>
        <button className={`${styles.tab} ${tab==='history'?styles.tabActive:''}`} onClick={()=>setTab('history')}>
          All History <span className={styles.tabCount}>{history.length}</span>
        </button>
      </div>

      {loading ? <p className={styles.empty}>Loading…</p> : tab === 'pending' ? (
        approvals.length === 0
          ? <p className={styles.empty}>No pending approvals — all caught up!</p>
          : <div className={styles.list}>
              {approvals.map(a => (
                <div key={a.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <div>
                      <p className={styles.studentName}>{a.student_name}</p>
                      <p className={styles.studentEmail}>{a.student_email}</p>
                    </div>
                    <span className={styles.regDate}>{fmtDate(a.registered_at)}</span>
                  </div>

                  <div className={styles.courseBlock}>
                    <span className={styles.code}>{a.code}</span>
                    <span className={styles.courseName}> {a.course_name}</span>
                    <span className={styles.meta}> · {a.semester} {a.academic_year}</span>
                    {a.faculty && <span className={styles.meta}> · {a.faculty}</span>}
                  </div>

                  {a.offering_status !== 'active' && (
                    <p className={styles.closedNote}>
                      This class is {a.offering_status}, so the request can only be rejected.
                    </p>
                  )}

                  {a.schedules?.length > 0 && (
                    <ul className={styles.schedList}>
                      {a.schedules.map((s,i) => (
                        <li key={i}>{s.day} {fmtTime(s.start_time)}–{fmtTime(s.end_time)}{s.room?` · ${s.room}`:''}</li>
                      ))}
                    </ul>
                  )}

                  <div className={styles.rejectRow}>
                    <input className={styles.rejectInput} placeholder="Rejection reason (optional)" maxLength={500}
                      aria-label={`Rejection reason for ${a.student_name}, ${a.code}`}
                      value={rejectForm[a.id]||''}
                      onChange={e=>setRejectForm(f=>({...f,[a.id]:e.target.value}))} />
                  </div>

                  <div className={styles.actionRow}>
                    {a.offering_status === 'active' && (
                      <button className={styles.approveBtn} disabled={acting===a.id}
                        onClick={()=>handleApprove(a.id, a.student_name, a.course_name)}>
                        {acting===a.id ? '…' : 'Approve'}
                      </button>
                    )}
                    <button className={styles.rejectBtn} disabled={acting===a.id}
                      onClick={()=>handleReject(a.id, a.student_name, a.course_name)}>
                      {acting===a.id ? '…' : 'Reject'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
      ) : (
        history.length === 0
          ? <p className={styles.empty}>No history yet.</p>
          : <table className={styles.table}>
              <thead>
                <tr>
                  <th>Student</th><th>Course</th><th>Semester</th><th>Status</th><th>Date</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id}>
                    <td>{h.student_name}</td>
                    <td><span className={styles.code}>{h.code}</span> {h.course_name}</td>
                    <td>{h.semester} {h.academic_year}</td>
                    <td>
                      <span className={`${styles.badge} ${styles[STATUS_STYLE[h.status]]}`}>{h.status}</span>
                      {h.status === 'rejected' && h.rejection_reason && <p className={styles.reason}>{h.rejection_reason}</p>}
                    </td>
                    <td>{fmtDate(h.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
      )}
    </div>
  );
}
