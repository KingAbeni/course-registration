import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './AdvisorLayout.module.css';

const NAV = [
  { to: '/advisor/approvals', label: '✅ Pending Approvals' },
  { to: '/advisor/students',  label: '👥 My Students' },
];

export default function AdvisorLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>UCRP</div>
        <p className={styles.userName}>{user?.name}</p>
        <p className={styles.userRole}>Advisor</p>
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
