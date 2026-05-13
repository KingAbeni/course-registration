import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './StudentLayout.module.css';

const NAV = [
  { to: '/student/courses',      label: '📚 Browse Courses' },
  { to: '/student/registrations', label: '📋 My Registrations' },
  { to: '/student/timetable',    label: '🗓 Timetable' },
];

export default function StudentLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>UCRP</div>
        <p className={styles.userName}>{user?.name}</p>
        <p className={styles.userRole}>Student</p>

        <nav className={styles.nav}>
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `${styles.link} ${isActive ? styles.active : ''}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <button className={styles.logout} onClick={handleLogout}>
          Sign out
        </button>
      </aside>

      <main className={styles.main}>{children}</main>
    </div>
  );
}
