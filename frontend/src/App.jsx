import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

// Dashboards added per epic — placeholders for now
const Placeholder = ({ label }) => (
  <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
    <h2>{label}</h2>
    <p>This dashboard is coming in the next sprint.</p>
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public */}
        <Route path="/login"           element={<Login />} />
        <Route path="/register"        element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password"  element={<ResetPassword />} />

        {/* Student — UCRP-6..9 */}
        <Route path="/student/*" element={
          <ProtectedRoute roles={['student']}>
            <Placeholder label="Student Dashboard" />
          </ProtectedRoute>
        } />

        {/* Faculty — UCRP-10..12 */}
        <Route path="/faculty/*" element={
          <ProtectedRoute roles={['faculty']}>
            <Placeholder label="Faculty Dashboard" />
          </ProtectedRoute>
        } />

        {/* Advisor — UCRP-13..14 */}
        <Route path="/advisor/*" element={
          <ProtectedRoute roles={['advisor']}>
            <Placeholder label="Advisor Dashboard" />
          </ProtectedRoute>
        } />

        {/* Admin — UCRP-15..16 */}
        <Route path="/admin/*" element={
          <ProtectedRoute roles={['admin']}>
            <Placeholder label="Admin Dashboard" />
          </ProtectedRoute>
        } />

        <Route path="/unauthorized" element={
          <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
            <h2>403 — Access Denied</h2>
            <p>You do not have permission to view this page.</p>
          </div>
        } />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  );
}
