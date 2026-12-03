import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import LoadingSpinner from './components/common/LoadingSpinner';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import CasesPage from './pages/cases/CasesPage';
import CaseDetailPage from './pages/cases/CaseDetailPage';
import HearingsPage from './pages/hearings/HearingsPage';
import LawyersPage from './pages/lawyers/LawyersPage';
import JudgesPage from './pages/judges/JudgesPage';
import DocumentsPage from './pages/documents/DocumentsPage';
import CaseTrackingPage from './pages/tracking/CaseTrackingPage';
import UsersPage from './pages/users/UsersPage';
import { ROLES } from './lib/constants';

function TrackingRouteWrapper() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return <LoadingSpinner fullScreen label="Loading case tracking portal..." />;
  }
  if (isAuthenticated) {
    return <AppLayout />;
  }
  return <CaseTrackingPage />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth & Citizen Case Tracking Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Case Tracking works both publicly and inside authenticated layout */}
            <Route path="/track" element={<TrackingRouteWrapper />}>
              <Route index element={<CaseTrackingPage />} />
            </Route>

            {/* Protected Judiciary & Portal Routes */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/cases" element={<CasesPage />} />
              <Route path="/cases/:id" element={<CaseDetailPage />} />
              <Route path="/hearings" element={<HearingsPage />} />
              <Route path="/lawyers" element={<LawyersPage />} />
              <Route path="/judges" element={<JudgesPage />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route
                path="/users"
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Default & Fallback Routes */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
