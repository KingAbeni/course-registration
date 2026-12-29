import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import styles from './Student.module.css';

const DAYS_ORDER = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

const formatTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
};

export default function Courses() {
  const [courses, setCourses]         = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch]           = useState('');
  const [deptId, setDeptId]           = useState('');
  const [semester, setSemester]       = useState('');
  const [loading, setLoading]         = useState(true);
  const [registering, setRegistering] = useState(null);
  const [myStatus, setMyStatus]       = useState({}); // offering id → 'pending' or 'approved'
  const [toast, setToast]             = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search)   params.search       = search;
      if (deptId)   params.departmentId = deptId;
      if (semester) params.semester     = semester;
      const { data } = await api.get('/courses', { params });
      setCourses(data.courses);
    } catch {
      showToast('Failed to load courses', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, deptId, semester]);

  // If this fails, the Register buttons stay and the server refuses a second request
  const fetchMyStatus = () =>
    api.get('/registrations/my')
      .then(({ data }) => setMyStatus(Object.fromEntries(
        data.registrations
          .filter((r) => r.status === 'pending' || r.status === 'approved')
          .map((r) => [r.offering_id, r.status])
      )))
      .catch(() => {});

  useEffect(() => {
    api.get('/courses/departments')
      .then(({ data }) => setDepartments(data.departments))
      .catch(() => {});
    fetchMyStatus();
  }, []);

  useEffect(() => {
    const t = setTimeout(fetchCourses, 300);
    return () => clearTimeout(t);
  }, [fetchCourses]);

  const handleRegister = async (offeringId) => {
    setRegistering(offeringId);
    try {
      const { data } = await api.post('/registrations', { offering_id: offeringId });
      showToast(data.message);
      fetchCourses();
      fetchMyStatus();
    } catch (err) {
      const d = err.response?.data;
      const msg = d?.missing
        ? `Take these courses in an earlier semester first: ${d.missing.join(', ')}`
        : d?.conflicts
        ? `Schedule conflict: ${d.conflicts.join(', ')}`
        : d?.error || 'Registration failed';
      showToast(msg, 'error');
    } finally {
      setRegistering(null);
    }
  };

  return (
    <div>
      <h1 className={styles.pageTitle}>Browse Courses</h1>

      {toast && (
        <div className={`${styles.toast} ${styles[toast.type]}`}>{toast.msg}</div>
      )}

      {/* Filters */}
      <div className={styles.filters}>
        <input
          className={styles.searchInput}
          placeholder="Search by name or code…"
          aria-label="Search by name or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className={styles.select} aria-label="Department"
          value={deptId} onChange={(e) => setDeptId(e.target.value)}>
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select className={styles.select} aria-label="Semester"
          value={semester} onChange={(e) => setSemester(e.target.value)}>
          <option value="">All Semesters</option>
          <option value="Fall">Fall</option>
          <option value="Spring">Spring</option>
          <option value="Summer">Summer</option>
        </select>
      </div>

      {loading ? (
        <p className={styles.empty}>Loading courses…</p>
      ) : courses.length === 0 ? (
        <p className={styles.empty}>No courses found.</p>
      ) : (
        <div className={styles.cardGrid}>
          {courses.map((course) => (
            <div key={course.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <span className={styles.courseCode}>{course.code}</span>
                <span className={styles.credits}>{course.credits} cr</span>
              </div>
              <h2 className={styles.courseName}>{course.name}</h2>
              {course.department && (
                <p className={styles.dept}>{course.department}</p>
              )}
              {course.description && (
                <p className={styles.desc}>{course.description}</p>
              )}
              {course.prerequisites.length > 0 && (
                <p className={styles.dept}>
                  Prerequisites: {course.prerequisites.map((p) => `${p.code} — ${p.name}`).join(', ')}
                </p>
              )}

              {course.offerings.length === 0 ? (
                <p className={styles.noOfferings}>No active offerings this semester</p>
              ) : (
                course.offerings.map((off) => (
                  <div key={off.id} className={styles.offering}>
                    <div className={styles.offeringMeta}>
                      <span>{off.semester} {off.academic_year}</span>
                      {off.faculty && <span>· {off.faculty}</span>}
                      <span className={off.spots_left > 0 ? styles.spotsAvail : styles.spotsFull}>
                        {off.spots_left > 0 ? `${off.spots_left} spots left` : 'Full'}
                      </span>
                    </div>

                    {off.schedules?.length > 0 && (
                      <ul className={styles.scheduleList}>
                        {[...off.schedules]
                          .sort((a, b) => DAYS_ORDER.indexOf(a.day) - DAYS_ORDER.indexOf(b.day))
                          .map((s, i) => (
                            <li key={i}>
                              {s.day} {formatTime(s.start_time)}–{formatTime(s.end_time)}
                              {s.room && ` · ${s.room}`}
                            </li>
                          ))}
                      </ul>
                    )}

                    {myStatus[off.id] ? (
                      <span className={`${styles.badge} ${myStatus[off.id] === 'approved' ? styles.badgeApproved : styles.badgePending}`}>
                        {myStatus[off.id] === 'approved' ? 'Registered' : 'Waiting for approval'}
                      </span>
                    ) : (
                      <button
                        className={styles.registerBtn}
                        disabled={off.spots_left <= 0 || registering === off.id}
                        onClick={() => handleRegister(off.id)}
                      >
                        {registering === off.id ? 'Registering…' : 'Register'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
