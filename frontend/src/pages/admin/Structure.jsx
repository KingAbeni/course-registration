import { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './Admin.module.css';

export default function Structure() {
  const [faculties, setFaculties]   = useState([]);
  const [depts,     setDepts]       = useState([]);
  const [loading,   setLoading]     = useState(true);
  const [toast,     setToast]       = useState(null);

  // Faculty form
  const [fForm,     setFForm]       = useState({ name: '', code: '' });
  const [fEditing,  setFEditing]    = useState(null);
  const [fSaving,   setFSaving]     = useState(false);
  const [showFForm, setShowFForm]   = useState(false);

  // Department form
  const [dForm,     setDForm]       = useState({ name: '', code: '', school_faculty_id: '' });
  const [dEditing,  setDEditing]    = useState(null);
  const [dSaving,   setDSaving]     = useState(false);
  const [showDForm, setShowDForm]   = useState(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [f, d] = await Promise.all([
        api.get('/admin/school-faculties'),
        api.get('/admin/departments'),
      ]);
      setFaculties(f.data.faculties);
      setDepts(d.data.departments);
    } catch { showToast('Failed to load', 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  // ── Faculty actions ──────────────────────────────────────────────────────────
  const openFCreate = () => { setFEditing(null); setFForm({ name: '', code: '' }); setShowFForm(true); };
  const openFEdit   = (f) => { setFEditing(f.id); setFForm({ name: f.name, code: f.code }); setShowFForm(true); };
  const cancelF     = () => { setShowFForm(false); setFEditing(null); };

  const submitFaculty = async (e) => {
    e.preventDefault(); setFSaving(true);
    try {
      if (fEditing) {
        await api.put(`/admin/school-faculties/${fEditing}`, fForm);
        showToast('Faculty updated');
      } else {
        await api.post('/admin/school-faculties', fForm);
        showToast('Faculty created');
      }
      cancelF(); load();
    } catch (err) { showToast(err.response?.data?.error || 'Failed', 'error'); }
    finally { setFSaving(false); }
  };

  const deleteFaculty = async (id) => {
    if (!window.confirm('Delete this faculty? All linked departments must be removed first.')) return;
    try {
      await api.delete(`/admin/school-faculties/${id}`);
      showToast('Faculty deleted');
      load();
    } catch (err) { showToast(err.response?.data?.error || 'Failed', 'error'); }
  };

  // ── Department actions ───────────────────────────────────────────────────────
  const openDCreate = () => { setDEditing(null); setDForm({ name: '', code: '', school_faculty_id: '' }); setShowDForm(true); };
  const openDEdit   = (d) => { setDEditing(d.id); setDForm({ name: d.name, code: d.code, school_faculty_id: d.school_faculty_id }); setShowDForm(true); };
  const cancelD     = () => { setShowDForm(false); setDEditing(null); };

  const submitDept = async (e) => {
    e.preventDefault(); setDSaving(true);
    try {
      if (dEditing) {
        await api.put(`/admin/departments/${dEditing}`, dForm);
        showToast('Department updated');
      } else {
        await api.post('/admin/departments', dForm);
        showToast('Department created');
      }
      cancelD(); load();
    } catch (err) { showToast(err.response?.data?.error || 'Failed', 'error'); }
    finally { setDSaving(false); }
  };

  const deleteDept = async (id) => {
    if (!window.confirm('Delete this department?')) return;
    try {
      await api.delete(`/admin/departments/${id}`);
      showToast('Department deleted');
      load();
    } catch (err) { showToast(err.response?.data?.error || 'Failed', 'error'); }
  };

  if (loading) return <p className={styles.empty}>Loading…</p>;

  return (
    <div>
      <h1 className={styles.pageTitle} style={{ marginBottom: '2rem' }}>Faculties &amp; Departments</h1>

      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      {/* ── School Faculties ────────────────────────────────────────────────── */}
      <div className={styles.panel} style={{ marginBottom: '2rem' }}>
        <div className={styles.pageHeader} style={{ marginBottom: '1rem' }}>
          <h2 className={styles.panelTitle} style={{ margin: 0 }}>School Faculties</h2>
          <button className={styles.btnPrimary} onClick={showFForm ? cancelF : openFCreate}>
            {showFForm && !fEditing ? 'Cancel' : '+ New Faculty'}
          </button>
        </div>

        {showFForm && (
          <form className={styles.formCard} onSubmit={submitFaculty} style={{ marginBottom: '1rem' }}>
            <h3 className={styles.formTitle}>{fEditing ? 'Edit Faculty' : 'New Faculty'}</h3>
            <div className={styles.formRow}>
              <div className={styles.field} style={{ flex: 3 }}>
                <label className={styles.label} htmlFor="faculty-name">Name</label>
                <input id="faculty-name" className={styles.input} value={fForm.name} required
                  placeholder="Faculty of Engineering"
                  onChange={e => setFForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className={styles.field} style={{ maxWidth: '120px' }}>
                <label className={styles.label} htmlFor="faculty-code">Code</label>
                <input id="faculty-code" className={styles.input} value={fForm.code} required
                  placeholder="ENG"
                  onChange={e => setFForm(f => ({ ...f, code: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '.5rem' }}>
              <button className={styles.btnPrimary} type="submit" disabled={fSaving}>
                {fSaving ? 'Saving…' : fEditing ? 'Update' : 'Create'}
              </button>
              <button type="button" className={styles.deactivateBtn} onClick={cancelF}>Cancel</button>
            </div>
          </form>
        )}

        {faculties.length === 0 ? (
          <p className={styles.empty}>No faculties yet.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr><th>Name</th><th>Code</th><th>Departments</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {faculties.map(f => (
                <tr key={f.id}>
                  <td className={styles.userName2}>{f.name}</td>
                  <td><span className={styles.code}>{f.code}</span></td>
                  <td>{f.department_count}</td>
                  <td style={{ display: 'flex', gap: '.4rem' }}>
                    <button className={styles.activateBtn} onClick={() => openFEdit(f)}>Edit</button>
                    <button className={styles.deactivateBtn} onClick={() => deleteFaculty(f.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Departments ─────────────────────────────────────────────────────── */}
      <div className={styles.panel}>
        <div className={styles.pageHeader} style={{ marginBottom: '1rem' }}>
          <h2 className={styles.panelTitle} style={{ margin: 0 }}>Departments</h2>
          <button className={styles.btnPrimary} onClick={showDForm ? cancelD : openDCreate}>
            {showDForm && !dEditing ? 'Cancel' : '+ New Department'}
          </button>
        </div>

        {showDForm && (
          <form className={styles.formCard} onSubmit={submitDept} style={{ marginBottom: '1rem' }}>
            <h3 className={styles.formTitle}>{dEditing ? 'Edit Department' : 'New Department'}</h3>
            <div className={styles.formRow}>
              <div className={styles.field} style={{ flex: 2 }}>
                <label className={styles.label} htmlFor="dept-faculty">Faculty *</label>
                <select id="dept-faculty" className={styles.input} value={dForm.school_faculty_id} required
                  onChange={e => setDForm(d => ({ ...d, school_faculty_id: e.target.value }))}>
                  <option value="">— Select faculty —</option>
                  {faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div className={styles.field} style={{ flex: 3 }}>
                <label className={styles.label} htmlFor="dept-name">Department Name</label>
                <input id="dept-name" className={styles.input} value={dForm.name} required
                  placeholder="Computer Science"
                  onChange={e => setDForm(d => ({ ...d, name: e.target.value }))} />
              </div>
              <div className={styles.field} style={{ maxWidth: '120px' }}>
                <label className={styles.label} htmlFor="dept-code">Code</label>
                <input id="dept-code" className={styles.input} value={dForm.code} required
                  placeholder="CS"
                  onChange={e => setDForm(d => ({ ...d, code: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '.5rem' }}>
              <button className={styles.btnPrimary} type="submit" disabled={dSaving}>
                {dSaving ? 'Saving…' : dEditing ? 'Update' : 'Create'}
              </button>
              <button type="button" className={styles.deactivateBtn} onClick={cancelD}>Cancel</button>
            </div>
          </form>
        )}

        {depts.length === 0 ? (
          <p className={styles.empty}>No departments yet.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr><th>Faculty</th><th>Department</th><th>Code</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {depts.map(d => (
                <tr key={d.id}>
                  <td className={styles.emailCell}>{d.faculty_name || '—'}</td>
                  <td className={styles.userName2}>{d.name}</td>
                  <td><span className={styles.code}>{d.code}</span></td>
                  <td style={{ display: 'flex', gap: '.4rem' }}>
                    <button className={styles.activateBtn} onClick={() => openDEdit(d)}>Edit</button>
                    <button className={styles.deactivateBtn} onClick={() => deleteDept(d.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
