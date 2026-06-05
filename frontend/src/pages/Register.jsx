import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import styles from './Auth.module.css';

const ROLE_HOME = {
  student: '/student/courses',
  faculty: '/faculty/courses',
  advisor: '/advisor/approvals',
  admin:   '/admin/dashboard',
};

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '', email: '', password: '', role: 'student',
    school_faculty_id: '', department_id: '',
  });
  const [error, setError]             = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading]         = useState(false);

  const [schoolFaculties, setSchoolFaculties] = useState([]);
  const [departments, setDepartments]         = useState([]);

  // Load school faculties once on mount (no auth required)
  useEffect(() => {
    api.get('/public/school-faculties')
      .then(r => setSchoolFaculties(r.data.faculties))
      .catch(() => {});
  }, []);

  // When school faculty changes, load its departments
  useEffect(() => {
    if (!form.school_faculty_id) { setDepartments([]); return; }
    api.get('/public/departments', { params: { schoolFacultyId: form.school_faculty_id } })
      .then(r => setDepartments(r.data.departments))
      .catch(() => setDepartments([]));
    setForm(f => ({ ...f, department_id: '' }));
  }, [form.school_faculty_id]);

  const handleChange = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }));
    setFieldErrors(fe => ({ ...fe, [e.target.name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setLoading(true);
    try {
      const payload = {
        name: form.name, email: form.email, password: form.password, role: form.role,
        ...(form.department_id ? { department_id: Number(form.department_id) } : {}),
      };
      const { data } = await api.post('/auth/register', payload);
      login(data.user, data.token);
      navigate(ROLE_HOME[data.user.role] || '/');
    } catch (err) {
      const res = err.response?.data;
      if (res?.errors) {
        const mapped = {};
        res.errors.forEach(e => { mapped[e.path] = e.msg; });
        setFieldErrors(mapped);
      } else {
        setError(res?.error || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.title}>UCRP</h1>
        <p className={styles.subtitle}>Create your account</p>

        <form onSubmit={handleSubmit} className={styles.form}>
          {error && <p className={styles.error}>{error}</p>}

          <label className={styles.label}>Full Name</label>
          <input
            className={`${styles.input} ${fieldErrors.name ? styles.inputError : ''}`}
            type="text" name="name" value={form.name}
            onChange={handleChange} placeholder="Alice Mensah" required autoFocus
          />
          {fieldErrors.name && <span className={styles.fieldError}>{fieldErrors.name}</span>}

          <label className={styles.label}>Email</label>
          <input
            className={`${styles.input} ${fieldErrors.email ? styles.inputError : ''}`}
            type="email" name="email" value={form.email}
            onChange={handleChange} placeholder="you@university.edu" required
          />
          {fieldErrors.email && <span className={styles.fieldError}>{fieldErrors.email}</span>}

          <label className={styles.label}>Password</label>
          <input
            className={`${styles.input} ${fieldErrors.password ? styles.inputError : ''}`}
            type="password" name="password" value={form.password}
            onChange={handleChange} placeholder="Min. 6 characters" required
          />
          {fieldErrors.password && <span className={styles.fieldError}>{fieldErrors.password}</span>}

          <label className={styles.label}>Role</label>
          <select className={styles.input} name="role" value={form.role} onChange={handleChange}>
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="advisor">Advisor</option>
            <option value="admin">Admin</option>
          </select>

          <label className={styles.label}>Faculty / School</label>
          <select
            className={styles.input}
            name="school_faculty_id"
            value={form.school_faculty_id}
            onChange={handleChange}
          >
            <option value="">— Select faculty —</option>
            {schoolFaculties.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>

          <label className={styles.label}>Department</label>
          <select
            className={styles.input}
            name="department_id"
            value={form.department_id}
            onChange={handleChange}
            disabled={!form.school_faculty_id || departments.length === 0}
          >
            <option value="">— Select department —</option>
            {departments.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <button className={styles.btn} type="submit" disabled={loading}>
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <p className={styles.switchText}>
          Already have an account?{' '}
          <Link to="/login" className={styles.link}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
