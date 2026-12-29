import { useState, useEffect } from 'react';
import api from '../../services/api';
import ExpandableHeader from '../../components/ExpandableHeader';
import styles from './Faculty.module.css';

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const errorText = err => {
  const d = err.response?.data;
  return d?.conflicts ? `Conflict: ${d.conflicts[0]}` : d?.error||'Failed';
};
const fmtTime = t => { if(!t) return ''; const [h,m]=t.split(':'); const hr=Number(h); return `${hr%12||12}:${m} ${hr<12?'AM':'PM'}`; };

export default function MyOfferings() {
  const [offerings, setOfferings] = useState([]);
  const [courses, setCourses]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [expanded, setExpanded]   = useState(null);
  const [toast, setToast]         = useState(null);
  const [showForm, setShowForm]   = useState(false);
  const [form, setForm]           = useState({ course_id:'', semester:'Fall', academic_year: new Date().getFullYear(), max_enrollment:30 });
  const [saving, setSaving]       = useState(false);
  const [schedForm, setSchedForm] = useState({});
  const [addingSched, setAddingSched] = useState(null);
  const [editCap, setEditCap]     = useState({});

  const showToast = (msg, type='success') => { setToast({msg,type}); setTimeout(()=>setToast(null),4000); };

  const load = async () => {
    setLoading(true);
    try {
      const [o, c] = await Promise.all([
        api.get('/faculty/offerings'),
        api.get('/faculty/courses'),
      ]);
      setOfferings(o.data.offerings);
      setCourses(c.data.courses);
    } catch { showToast('Failed to load','error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleCreateOffering = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/faculty/offerings', {
        ...form, course_id: Number(form.course_id),
        academic_year: Number(form.academic_year),
        max_enrollment: Number(form.max_enrollment),
      });
      showToast('Offering created');
      setShowForm(false);
      setForm({ course_id:'', semester:'Fall', academic_year: new Date().getFullYear(), max_enrollment:30 });
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setSaving(false); }
  };

  const handleUpdateCap = async (offeringId) => {
    const cap = editCap[offeringId];
    if (!cap) return;
    try {
      await api.put(`/faculty/offerings/${offeringId}`, { max_enrollment: Number(cap) });
      showToast('Capacity updated');
      setEditCap(p=>({...p,[offeringId]:''}));
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
  };

  // The server refuses a time at which enrolled students have another class. The teacher
  // can go ahead anyway. Resolves to false if they don't.
  const saveClassTime = async (send) => {
    try { await send({}); }
    catch (err) {
      if (!err.response?.data?.clashing_students) throw err;
      if (!window.confirm(`${err.response.data.error}. Save it anyway?`)) return false;
      await send({ allow_clashes: true });
    }
    return true;
  };

  const handleStatusChange = async (o, status) => {
    if (status==='cancelled' && o.current_enrollment>0
        && !window.confirm(`Cancel ${o.code}? Its students will be told by email.`)) return;
    try {
      const saved = await saveClassTime(extra => api.put(`/faculty/offerings/${o.id}`, { status, ...extra }));
      if (!saved) return;
      showToast(`Status set to ${status}`);
      load();
    } catch (err) { showToast(errorText(err),'error'); }
  };

  const handleAddSchedule = async (offeringId) => {
    const s = schedForm[offeringId] || {};
    if (!s.day_of_week || !s.start_time || !s.end_time) return showToast('Fill all schedule fields','error');
    setAddingSched(offeringId);
    try {
      const saved = await saveClassTime(extra => api.post(`/faculty/offerings/${offeringId}/schedules`, { ...s, ...extra }));
      if (!saved) return;
      showToast('Schedule added');
      setSchedForm(p=>({...p,[offeringId]:{}}));
      load();
    } catch (err) { showToast(errorText(err),'error'); }
    finally { setAddingSched(null); }
  };

  const handleDeleteSchedule = async (offeringId, scheduleId) => {
    try {
      await api.delete(`/faculty/offerings/${offeringId}/schedules/${scheduleId}`);
      showToast('Schedule removed');
      load();
    } catch { showToast('Failed','error'); }
  };

  const sf = (offeringId, field, value) =>
    setSchedForm(p=>({...p,[offeringId]:{...(p[offeringId]||{}), [field]:value}}));

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Open Courses</h1>
        <button className={styles.btnPrimary} onClick={()=>setShowForm(f=>!f)} disabled={courses.length===0}>
          {showForm ? 'Cancel' : '+ Open New Course'}
        </button>
      </div>
      {courses.length===0 && !loading && <p className={styles.info}>Create a course first before opening it for registration.</p>}

      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      {showForm && (
        <form className={styles.formCard} onSubmit={handleCreateOffering}>
          <h3 className={styles.formTitle}>Open Course for Registration</h3>
          <div className={styles.formRow}>
            <div className={styles.field} style={{flex:2}}>
              <label className={styles.label} htmlFor="offering-course">Course</label>
              <select id="offering-course" className={styles.input} value={form.course_id} required
                onChange={e=>setForm(f=>({...f,course_id:e.target.value}))}>
                <option value="">Select course…</option>
                {courses.map(c=><option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="offering-semester">Semester</label>
              <select id="offering-semester" className={styles.input} value={form.semester}
                onChange={e=>setForm(f=>({...f,semester:e.target.value}))}>
                {['Fall','Spring','Summer'].map(s=><option key={s}>{s}</option>)}
              </select>
            </div>
            <div className={styles.field} style={{width:'100px'}}>
              <label className={styles.label} htmlFor="offering-year">Year</label>
              <input id="offering-year" className={styles.input} type="number" min={2020} max={2100} value={form.academic_year}
                onChange={e=>setForm(f=>({...f,academic_year:e.target.value}))} required />
            </div>
            <div className={styles.field} style={{width:'90px'}}>
              <label className={styles.label} htmlFor="offering-capacity">Capacity</label>
              <input id="offering-capacity" className={styles.input} type="number" min={1} value={form.max_enrollment}
                onChange={e=>setForm(f=>({...f,max_enrollment:e.target.value}))} required />
            </div>
          </div>
          <button className={styles.btnPrimary} type="submit" disabled={saving}>
            {saving ? 'Creating…' : 'Create Offering'}
          </button>
        </form>
      )}

      {loading ? <p className={styles.empty}>Loading…</p> :
       offerings.length===0 ? <p className={styles.empty}>No offerings yet.</p> : (
        <div className={styles.list}>
          {offerings.map(o=>(
            <div key={o.id} className={styles.card}>
              <ExpandableHeader className={styles.cardTop} open={expanded===o.id}
                onToggle={()=>setExpanded(expanded===o.id?null:o.id)}>
                <div>
                  <span className={styles.code}>{o.code}</span>
                  <span className={styles.name}> {o.name}</span>
                  <span className={styles.meta}> · {o.semester} {o.academic_year}</span>
                </div>
                <div className={styles.cardRight}>
                  <span className={`${styles.statusBadge} ${styles['s_'+o.status]}`}>{o.status}</span>
                  <span className={styles.capInfo}>{o.current_enrollment}/{o.max_enrollment}</span>
                  <span className={styles.chevron} aria-hidden="true">{expanded===o.id?'▲':'▼'}</span>
                </div>
              </ExpandableHeader>

              {expanded===o.id && (
                <div className={styles.cardBody}>

                  {/* Enrollment capacity (UCRP-11) */}
                  <div className={styles.sectionRow}>
                    <h4 className={styles.sectionLabel}>Enrollment Capacity</h4>
                    <div className={styles.capRow}>
                      <span className={styles.capStat}>
                        {o.current_enrollment} enrolled / {o.max_enrollment} max
                        ({o.max_enrollment - o.current_enrollment} spots left)
                      </span>
                      <input className={styles.inputSm} type="number" min={o.current_enrollment||1}
                        placeholder="New max" aria-label="New maximum enrollment" value={editCap[o.id]||''}
                        onChange={e=>setEditCap(p=>({...p,[o.id]:e.target.value}))} />
                      <button className={styles.btnSecondary}
                        onClick={()=>handleUpdateCap(o.id)} disabled={!editCap[o.id]}>Update</button>
                    </div>
                  </div>

                  {/* Status */}
                  <div className={styles.sectionRow}>
                    <h4 className={styles.sectionLabel}>Status</h4>
                    <div className={styles.statusRow}>
                      {['active','cancelled','completed'].map(s=>(
                        <button key={s}
                          className={`${styles.statusBtn} ${o.status===s?styles.statusBtnActive:''}`}
                          onClick={()=>handleStatusChange(o,s)} disabled={o.status===s}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Schedules (UCRP-17, 18) */}
                  <h4 className={styles.sectionLabel}>Schedule Slots</h4>
                  {o.schedules.length===0
                    ? <p className={styles.none}>No schedule slots yet.</p>
                    : <ul className={styles.schedList}>
                        {o.schedules.map(s=>(
                          <li key={s.id} className={styles.schedItem}>
                            <span>{s.day} &nbsp; {fmtTime(s.start_time)}–{fmtTime(s.end_time)}{s.room?` · ${s.room}`:''}</span>
                            <button className={styles.removeBtn}
                              onClick={()=>handleDeleteSchedule(o.id,s.id)}>Remove</button>
                          </li>
                        ))}
                      </ul>
                  }

                  <div className={styles.schedFormRow}>
                    <select className={styles.inputSm} aria-label="Day"
                      value={schedForm[o.id]?.day_of_week||''}
                      onChange={e=>sf(o.id,'day_of_week',e.target.value)}>
                      <option value="">Day…</option>
                      {DAYS.map(d=><option key={d}>{d}</option>)}
                    </select>
                    <input className={styles.inputSm} type="time" aria-label="Start time"
                      value={schedForm[o.id]?.start_time||''}
                      onChange={e=>sf(o.id,'start_time',e.target.value)} />
                    <input className={styles.inputSm} type="time" aria-label="End time"
                      value={schedForm[o.id]?.end_time||''}
                      onChange={e=>sf(o.id,'end_time',e.target.value)} />
                    <input className={styles.inputSm} placeholder="Room (opt.)" aria-label="Room" maxLength={50}
                      value={schedForm[o.id]?.room||''}
                      onChange={e=>sf(o.id,'room',e.target.value)} />
                    <button className={styles.btnSecondary}
                      onClick={()=>handleAddSchedule(o.id)}
                      disabled={addingSched===o.id}>
                      {addingSched===o.id?'Adding…':'Add Slot'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
