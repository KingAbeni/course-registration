import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './AdminLayout.module.css';

const NAV = [
  { to: '/admin/dashboard',  label: '📊 Dashboard' },
  { to: '/admin/users',      label: '👤 Users' },
  { to: '/admin/structure',  label: '🏛️ Faculties & Depts' },
  { to: '/admin/assignments', label: '🔗 Assignments' },
];

export default function AdminLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>UCRP</div>
        <p className={styles.userName}>{user?.name}</p>
        <p className={styles.userRole}>Admin</p>
        <nav className={styles.nav}>
          {NAV.map(({ to, label }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <button className={styles.logout} onClick={() => { logout(); navigate('/login'); }}>
          Sign out
        </button>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
