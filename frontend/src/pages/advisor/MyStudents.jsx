import { useState, useEffect } from 'react';
import api from '../../services/api';
import ExpandableHeader from '../../components/ExpandableHeader';
import styles from './Advisor.module.css';

const fmtDate = d => new Date(d).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
const STATUS_STYLE = { pending:'badgePending', approved:'badgeApproved', rejected:'badgeRejected', dropped:'badgeDropped' };

export default function MyStudents() {
  const [students,  setStudents]  = useState([]);
  const [search,    setSearch]    = useState('');
  const [loading,   setLoading]   = useState(true);
  const [expanded,  setExpanded]  = useState(null);
  const [history,   setHistory]   = useState({});
  const [histLoad,  setHistLoad]  = useState(null);
  const [toast,     setToast]     = useState(null);

  const showToast = (msg, type='success') => { setToast({msg,type}); setTimeout(()=>setToast(null),4000); };

  const load = async (q = search) => {
    setLoading(true);
    try {
      const { data } = await api.get('/advisor/students', { params: q ? { search: q } : {} });
      setStudents(data.students);
    } catch { showToast('Failed to load','error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setTimeout(() => load(search), 300); return () => clearTimeout(t); }, [search]);

  const toggleStudent = async (studentId) => {
    if (expanded === studentId) return setExpanded(null);
    setExpanded(studentId);
    if (history[studentId]) return;
    setHistLoad(studentId);
    try {
      const { data } = await api.get(`/advisor/students/${studentId}/history`);
      setHistory(h => ({ ...h, [studentId]: data.history }));
    } catch { showToast('Failed to load history','error'); }
    finally { setHistLoad(null); }
  };

  const handleUnassign = async (studentId, name) => {
    if (!window.confirm(`Unassign "${name}" from your list?`)) return;
    try {
      await api.delete(`/advisor/students/${studentId}`);
      showToast(`${name} unassigned`);
      setExpanded(null);
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
  };

  return (
    <div>
      <h1 className={styles.pageTitle}>My Students</h1>
      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      <input className={styles.searchInput} placeholder="Search by name or email…" aria-label="Search by name or email"
        value={search} onChange={e=>setSearch(e.target.value)} />

      {loading ? <p className={styles.empty}>Loading…</p> :
       students.length === 0 ? <p className={styles.empty}>No students assigned yet. Ask your admin to assign students.</p> : (
        <div className={styles.list}>
          {students.map(s => (
            <div key={s.id} className={styles.card}>
              <ExpandableHeader className={styles.cardTop} open={expanded===s.id}
                onToggle={()=>toggleStudent(s.id)}>
                <div>
                  <p className={styles.studentName}>{s.name}</p>
                  <p className={styles.studentEmail}>{s.email}</p>
                </div>
                <div className={styles.cardRight}>
                  <span className={styles.statPill}>{s.pending_count} pending</span>
                  <span className={styles.statPill}>{s.approved_count} approved</span>
                  <span className={styles.chevron} aria-hidden="true">{expanded===s.id?'▲':'▼'}</span>
                </div>
              </ExpandableHeader>

              {expanded === s.id && (
                <div className={styles.cardBody}>
                  {histLoad === s.id ? (
                    <p className={styles.empty}>Loading history…</p>
                  ) : !history[s.id] || history[s.id].length === 0 ? (
                    <p className={styles.empty}>No registration history.</p>
                  ) : (
                    <table className={styles.table}>
                      <thead>
                        <tr><th>Course</th><th>Semester</th><th>Status</th><th>Date</th></tr>
                      </thead>
                      <tbody>
                        {history[s.id].map(r => (
                          <tr key={r.id}>
                            <td><span className={styles.code}>{r.code}</span> {r.course_name}</td>
                            <td>{r.semester} {r.academic_year}</td>
                            <td><span className={`${styles.badge} ${styles[STATUS_STYLE[r.status]]}`}>{r.status}</span></td>
                            <td>{fmtDate(r.registered_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <button className={styles.unassignBtn} onClick={()=>handleUnassign(s.id, s.name)}>
                    Unassign student
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
