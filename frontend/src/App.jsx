import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import StudentLayout from './components/StudentLayout';
import Courses from './pages/student/Courses';
import MyRegistrations from './pages/student/MyRegistrations';
import Timetable from './pages/student/Timetable';
import FacultyLayout from './components/FacultyLayout';
import MyCourses from './pages/faculty/MyCourses';
import MyOfferings from './pages/faculty/MyOfferings';
import AdvisorLayout from './components/AdvisorLayout';
import PendingApprovals from './pages/advisor/PendingApprovals';
import MyStudents from './pages/advisor/MyStudents';
import AdminLayout from './components/AdminLayout';
import AdminDashboard from './pages/admin/Dashboard';
import AdminUsers from './pages/admin/Users';
import AdminAssignments from './pages/admin/Assignments';
import AdminStructure from './pages/admin/Structure';

const Placeholder = ({ label }) => (
  <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
    <h2>{label}</h2>
    <p>Coming in the next sprint.</p>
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

        {/* Student — UCRP-6, 7, 8, 9 */}
        <Route path="/student" element={
          <ProtectedRoute roles={['student']}>
            <StudentLayout><Outlet /></StudentLayout>
          </ProtectedRoute>
        }>
          <Route index         element={<Navigate to="courses" replace />} />
          <Route path="courses"       element={<Courses />} />
          <Route path="registrations" element={<MyRegistrations />} />
          <Route path="timetable"     element={<Timetable />} />
        </Route>

        {/* Faculty — UCRP-10, 11, 12, 17, 18 */}
        <Route path="/faculty" element={
          <ProtectedRoute roles={['faculty','admin']}>
            <FacultyLayout><Outlet /></FacultyLayout>
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="courses" replace />} />
          <Route path="courses"      element={<MyCourses />} />
          <Route path="open-courses" element={<MyOfferings />} />
        </Route>

        {/* Advisor — UCRP-13, 14 */}
        <Route path="/advisor" element={
          <ProtectedRoute roles={['advisor']}>
            <AdvisorLayout><Outlet /></AdvisorLayout>
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="approvals" replace />} />
          <Route path="approvals" element={<PendingApprovals />} />
          <Route path="students"  element={<MyStudents />} />
        </Route>

        {/* Admin — UCRP-15, 16 */}
        <Route path="/admin" element={
          <ProtectedRoute roles={['admin']}>
            <AdminLayout><Outlet /></AdminLayout>
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard"   element={<AdminDashboard />} />
          <Route path="users"       element={<AdminUsers />} />
          <Route path="assignments" element={<AdminAssignments />} />
          <Route path="structure"   element={<AdminStructure />} />
        </Route>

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
