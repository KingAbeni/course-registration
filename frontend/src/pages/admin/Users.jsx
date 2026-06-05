import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import styles from './Admin.module.css';

const ROLES = ['student','faculty','advisor','admin'];

export default function Users() {
  const [users,    setUsers]    = useState([]);
  const [depts,    setDepts]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [roleF,    setRoleF]    = useState('');
  const [activeF,  setActiveF]  = useState('');
  const [toast,    setToast]    = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form,     setForm]     = useState({ name:'', email:'', password:'', role:'student' });
  const [saving,   setSaving]   = useState(false);
  const [acting,   setActing]   = useState(null);

  const showToast = (msg, type='success') => { setToast({msg,type}); setTimeout(()=>setToast(null),4000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search)     params.search    = search;
      if (roleF)      params.role      = roleF;
      if (activeF !== '') params.is_active = activeF;
      const [{ data }, { data: dData }] = await Promise.all([
        api.get('/admin/users', { params }),
        api.get('/admin/departments'),
      ]);
      setUsers(data.users);
      setDepts(dData.departments);
    } catch { showToast('Failed to load users','error'); }
    finally { setLoading(false); }
  }, [search, roleF, activeF]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/admin/users', form);
      showToast('User created');
      setShowForm(false);
      setForm({ name:'', email:'', password:'', role:'student' });
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setSaving(false); }
  };

  const handleRoleChange = async (id, role) => {
    setActing(id);
    try {
      await api.put(`/admin/users/${id}`, { role });
      showToast('Role updated');
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setActing(null); }
  };

  const handleDeptChange = async (id, department_id) => {
    setActing(id);
    try {
      await api.patch(`/admin/users/${id}/department`, {
        department_id: department_id ? Number(department_id) : null,
      });
      showToast('Department updated');
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setActing(null); }
  };

  const handleToggleActive = async (id, isActive) => {
    setActing(id);
    try {
      await api.patch(`/admin/users/${id}/${isActive ? 'deactivate' : 'reactivate'}`);
      showToast(isActive ? 'User deactivated' : 'User reactivated');
      load();
    } catch (err) { showToast(err.response?.data?.error||'Failed','error'); }
    finally { setActing(null); }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>User Management</h1>
        <button className={styles.btnPrimary} onClick={()=>setShowForm(f=>!f)}>
          {showForm ? 'Cancel' : '+ New User'}
        </button>
      </div>

      {toast && <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>}

      {showForm && (
        <form className={styles.formCard} onSubmit={handleCreate}>
          <h3 className={styles.formTitle}>Create New User</h3>
          <div className={styles.formRow}>
            <div className={styles.field}>
              <label className={styles.label}>Name</label>
              <input className={styles.input} value={form.name} required
                onChange={e=>setForm(f=>({...f,name:e.target.value}))} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Email</label>
              <input className={styles.input} type="email" value={form.email} required
                onChange={e=>setForm(f=>({...f,email:e.target.value}))} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Password</label>
              <input className={styles.input} type="password" value={form.password} required minLength={6}
                onChange={e=>setForm(f=>({...f,password:e.target.value}))} />
            </div>
            <div className={styles.field} style={{maxWidth:'140px'}}>
              <label className={styles.label}>Role</label>
              <select className={styles.input} value={form.role}
                onChange={e=>setForm(f=>({...f,role:e.target.value}))}>
                {ROLES.map(r=><option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <button className={styles.btnPrimary} type="submit" disabled={saving}>
            {saving?'Creating…':'Create User'}
          </button>
        </form>
      )}

      {/* Filters */}
      <div className={styles.filters}>
        <input className={styles.searchInput} placeholder="Search name or email…"
          value={search} onChange={e=>setSearch(e.target.value)} />
        <select className={styles.select} value={roleF} onChange={e=>setRoleF(e.target.value)}>
          <option value="">All Roles</option>
          {ROLES.map(r=><option key={r}>{r}</option>)}
        </select>
        <select className={styles.select} value={activeF} onChange={e=>setActiveF(e.target.value)}>
          <option value="">All Status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {loading ? <p className={styles.empty}>Loading…</p> :
       users.length === 0 ? <p className={styles.empty}>No users found.</p> : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Department</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} className={!u.is_active ? styles.inactiveRow : ''}>
                <td className={styles.userName2}>{u.name}</td>
                <td className={styles.emailCell}>{u.email}</td>
                <td>
                  <select className={styles.roleSelect} value={u.role}
                    disabled={acting===u.id}
                    onChange={e=>handleRoleChange(u.id, e.target.value)}>
                    {ROLES.map(r=><option key={r}>{r}</option>)}
                  </select>
                </td>
                <td>
                  <select
                    className={styles.roleSelect}
                    style={{ minWidth: '160px' }}
                    value={u.department_id || ''}
                    disabled={acting === u.id}
                    onChange={e => handleDeptChange(u.id, e.target.value)}
                  >
                    <option value="">— None —</option>
                    {depts.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.faculty_name ? `${d.faculty_name} › ` : ''}{d.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className={`${styles.badge} ${u.is_active?styles.badgeActive:styles.badgeInactive}`}>
                    {u.is_active?'Active':'Inactive'}
                  </span>
                </td>
                <td>
                  <button
                    className={u.is_active ? styles.deactivateBtn : styles.activateBtn}
                    disabled={acting===u.id}
                    onClick={()=>handleToggleActive(u.id, u.is_active)}>
                    {acting===u.id ? '…' : u.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
