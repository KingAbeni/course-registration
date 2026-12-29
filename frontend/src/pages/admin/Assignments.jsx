import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Admin.module.css';

export default function Assignments() {
  const [advisors,    setAdvisors]    = useState([]);
  const [unassigned,  setUnassigned]  = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [form,        setForm]        = useState({ advisor_id:'', student_id:'' });
  const [saving,      setSaving]      = useState(false);
  const [toast,       setToast]       = useState(null);

  const showToast = (msg, type='success') => { setToast({msg,type}); setTimeout(()=>setToast(null),4000); };

  const load = async () => {
    setLoading(true);
    try {
      const [a, u] = await Promise.all([
        api.get('/admin/advisors'),
        api.get('/admin/students/unassigned'),
      ]);
      setAdvisors(a.data.advisors);
      setUnassigned(u.data.students);
    } catch { showToast('Failed to load','error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleAssign = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/admin/assignments', {
        advisor_id: Number(form.advisor_id),
        student_id: Number(form.student_id),
      });
      showToast('Student assigned to advisor');
      setForm({ advisor_id:'', student_id:'' });
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <h1 className={styles.pageTitle}>Advisor Assignments</h1>
      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      {/* Assign form */}
      <form className={styles.formCard} onSubmit={handleAssign}>
        <h3 className={styles.formTitle}>Assign Student to Advisor</h3>
        {unassigned.length === 0 && !loading && (
          <p className={styles.info}>All students are already assigned to an advisor.</p>
        )}
        <div className={styles.formRow}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="advisor">Advisor</label>
            <select id="advisor" className={styles.input} value={form.advisor_id} required
              onChange={e=>setForm(f=>({...f,advisor_id:e.target.value}))}>
              <option value="">Select advisor…</option>
              {advisors.map(a=>(
                <option key={a.id} value={a.id}>{a.name} ({a.student_count} students)</option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="student">Unassigned Student</label>
            <select id="student" className={styles.input} value={form.student_id} required
              onChange={e=>setForm(f=>({...f,student_id:e.target.value}))}>
              <option value="">Select student…</option>
              {unassigned.map(s=>(
                <option key={s.id} value={s.id}>{s.name} — {s.email}</option>
              ))}
            </select>
          </div>
        </div>
        <button className={styles.btnPrimary} type="submit"
          disabled={saving || unassigned.length === 0}>
          {saving ? 'Assigning…' : 'Assign'}
        </button>
      </form>

      {/* Advisors overview */}
      {loading ? <p className={styles.empty}>Loading…</p> :
       advisors.length === 0 ? <p className={styles.empty}>No advisors registered yet.</p> : (
        <div className={styles.panel}>
          <h2 className={styles.panelTitle}>Advisors Overview</h2>
          <table className={styles.table}>
            <thead><tr><th>Advisor</th><th>Email</th><th>Students Assigned</th></tr></thead>
            <tbody>
              {advisors.map(a=>(
                <tr key={a.id}>
                  <td className={styles.userName2}>{a.name}</td>
                  <td className={styles.emailCell}>{a.email}</td>
                  <td>{a.student_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
