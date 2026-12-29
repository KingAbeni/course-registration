import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

// Where each role lands after signing in
export const ROLE_HOME = {
  student: '/student/courses',
  faculty: '/faculty/courses',
  advisor: '/advisor/approvals',
  admin:   '/admin/dashboard',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const login = (userData, token) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  useEffect(() => {
    const stored = localStorage.getItem('user');
    const token  = localStorage.getItem('token');
    if (stored) setUser(JSON.parse(stored));
    setLoading(false);
    if (!stored || !token) return;

    // An admin may have changed this account since the last visit, so fetch it
    // again. Ignore the answer if someone signed in or out in the meantime.
    const sameSession = () => localStorage.getItem('token') === token;
    api.get('/auth/me', { skipAuthRedirect: true })
      .then(({ data }) => { if (sameSession()) login(data.user, token); })
      .catch((err) => { if (err.response?.status === 401 && sameSession()) logout(); });
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
