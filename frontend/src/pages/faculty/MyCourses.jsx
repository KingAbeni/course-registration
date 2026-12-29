import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import ExpandableHeader from '../../components/ExpandableHeader';
import styles from './Faculty.module.css';

export default function MyCourses() {
  const { user } = useAuth();

  const [tab, setTab]               = useState('mine');   // 'mine' | 'dept' | 'all'
  const [courses, setCourses]       = useState([]);
  const [deptCourses, setDeptCourses] = useState([]);
  const [catalog, setCatalog]       = useState([]);
  const [depts, setDepts]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [expanded, setExpanded]     = useState(null);
  const [toast, setToast]           = useState(null);
  const [showForm, setShowForm]     = useState(false);
  const [form, setForm]             = useState({ code:'', name:'', description:'', credits:3, department_id:'' });
  const [saving, setSaving]         = useState(false);
  const [prereqSelect, setPrereqSelect] = useState({});

  const showToast = (msg, type='success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const requests = [
        api.get('/faculty/courses'),
        api.get('/faculty/catalog'),
        api.get('/courses/departments'),
      ];
      if (user?.department_id) requests.push(api.get('/faculty/department-courses'));

      const results = await Promise.all(requests);
      setCourses(results[0].data.courses);
      setCatalog(results[1].data.courses);
      setDepts(results[2].data.departments);
      if (user?.department_id) setDeptCourses(results[3].data.courses);
    } catch {
      showToast('Failed to load', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user?.department_id]);

  const handleCreate = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/faculty/courses', { ...form, credits: Number(form.credits) });
      showToast('Course created');
      setShowForm(false);
      setForm({ code:'', name:'', description:'', credits:3, department_id:'' });
      load();
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to create course', 'error');
    } finally { setSaving(false); }
  };

  const handleAddPrereq = async (courseId) => {
    const prereqId = prereqSelect[courseId];
    if (!prereqId) return;
    try {
      await api.post(`/faculty/courses/${courseId}/prerequisites`, { prerequisite_id: Number(prereqId) });
      showToast('Prerequisite added');
      setPrereqSelect(p => ({ ...p, [courseId]: '' }));
      load();
    } catch (err) { showToast(err.response?.data?.error || 'Failed', 'error'); }
  };

  const handleRemovePrereq = async (courseId, prereqId) => {
    try {
      await api.delete(`/faculty/courses/${courseId}/prerequisites/${prereqId}`);
      showToast('Prerequisite removed');
      load();
    } catch { showToast('Failed to remove', 'error'); }
  };

  // A function and not a component: a component defined in here would be a new one on
  // every render, and the field or button being used would lose the keyboard focus
  const renderCourse = (c, canManage) => (
    <div key={c.id} className={styles.card}>
      <ExpandableHeader className={styles.cardTop} open={expanded === c.id}
        onToggle={() => setExpanded(expanded === c.id ? null : c.id)}>
        <div>
          <span className={styles.code}>{c.code}</span>
          <span className={styles.name}> {c.name}</span>
          <span className={styles.meta}> · {c.credits} cr{c.department ? ` · ${c.department}` : ''}</span>
          {tab === 'dept' && !canManage && <span className={styles.badge} style={{marginLeft:'0.5rem',background:'#e0e7ff',color:'#4338ca'}}>dept</span>}
        </div>
        <div className={styles.cardRight}>
          <span className={styles.badge}>{c.offering_count} offering{c.offering_count != 1 ? 's' : ''}</span>
          <span className={styles.chevron} aria-hidden="true">{expanded === c.id ? '▲' : '▼'}</span>
        </div>
      </ExpandableHeader>

      {expanded === c.id && (
        <div className={styles.cardBody}>
          {c.description && <p className={styles.desc}>{c.description}</p>}

          <h4 className={styles.sectionLabel}>Prerequisites</h4>
          <div className={styles.prereqList}>
            {c.prerequisites.length === 0
              ? <span className={styles.none}>None</span>
              : c.prerequisites.map(p => (
                  <span key={p.id} className={styles.prereqTag}>
                    {p.code} — {p.name}
                    {canManage && (
                      <button className={styles.removeBtn} aria-label={`Remove prerequisite ${p.code}`}
                        onClick={() => handleRemovePrereq(c.id, p.id)}>×</button>
                    )}
                  </span>
                ))
            }
          </div>

          {canManage && (
            <div className={styles.prereqAdd}>
              <select className={styles.input} style={{ flex: 1 }}
                aria-label={`Add a prerequisite to ${c.code}`}
                value={prereqSelect[c.id] || ''}
                onChange={e => setPrereqSelect(p => ({ ...p, [c.id]: e.target.value }))}>
                <option value="">Add prerequisite…</option>
                {catalog
                  .filter(x => x.id !== c.id && !c.prerequisites.find(p => p.id === x.id))
                  .map(x => <option key={x.id} value={x.id}>{x.code} — {x.name}</option>)}
              </select>
              <button className={styles.btnSecondary}
                onClick={() => handleAddPrereq(c.id)}
                disabled={!prereqSelect[c.id]}>Add</button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const listToShow = tab === 'mine' ? courses : tab === 'dept' ? deptCourses : catalog;
  const hasDeptTab = !!user?.department_id;

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Courses</h1>
        {tab === 'mine' && (
          <button className={styles.btnPrimary} onClick={() => setShowForm(f => !f)}>
            {showForm ? 'Cancel' : '+ New Course'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${tab === 'mine' ? styles.tabActive : ''}`}
          onClick={() => { setTab('mine'); setExpanded(null); }}
        >My Courses</button>
        {hasDeptTab && (
          <button
            className={`${styles.tab} ${tab === 'dept' ? styles.tabActive : ''}`}
            onClick={() => { setTab('dept'); setExpanded(null); }}
          >Department Courses</button>
        )}
        <button
          className={`${styles.tab} ${tab === 'all' ? styles.tabActive : ''}`}
          onClick={() => { setTab('all'); setExpanded(null); }}
        >All Courses</button>
      </div>

      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      {/* Create course form (only on My Courses tab) */}
      {tab === 'mine' && showForm && (
        <form className={styles.formCard} onSubmit={handleCreate}>
          <h3 className={styles.formTitle}>New Course</h3>
          <div className={styles.formRow}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="course-code">Code</label>
              <input id="course-code" className={styles.input} placeholder="CS101" value={form.code}
                onChange={e => setForm(f => ({ ...f, code: e.target.value }))} required />
            </div>
            <div className={styles.field} style={{ flex: 2 }}>
              <label className={styles.label} htmlFor="course-name">Name</label>
              <input id="course-name" className={styles.input} placeholder="Introduction to Computer Science" value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div className={styles.field} style={{ width: '80px' }}>
              <label className={styles.label} htmlFor="course-credits">Credits</label>
              <input id="course-credits" className={styles.input} type="number" min={1} max={6} value={form.credits}
                onChange={e => setForm(f => ({ ...f, credits: e.target.value }))} required />
            </div>
          </div>
          <div className={styles.formRow}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="course-department">Department *</label>
              <select id="course-department" className={styles.input} value={form.department_id}
                onChange={e => setForm(f => ({ ...f, department_id: e.target.value }))}
                required>
                <option value="">— Select department —</option>
                {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className={styles.field} style={{ flex: 2 }}>
              <label className={styles.label} htmlFor="course-description">Description</label>
              <input id="course-description" className={styles.input} placeholder="Optional description" value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <button className={styles.btnPrimary} type="submit" disabled={saving}>
            {saving ? 'Creating…' : 'Create Course'}
          </button>
        </form>
      )}

      {loading ? (
        <p className={styles.empty}>Loading…</p>
      ) : listToShow.length === 0 ? (
        <p className={styles.empty}>
          {tab === 'mine' ? 'No courses yet. Create your first one.'
           : tab === 'dept' ? 'No courses found for your department.'
           : 'No courses in the catalog yet.'}
        </p>
      ) : (
        <div className={styles.list}>
          {listToShow.map(c => renderCourse(c, tab === 'mine' || c.created_by === user?.id))}
        </div>
      )}
    </div>
  );
}
