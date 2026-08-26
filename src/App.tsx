import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ControlProvider } from './contexts/ControlContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import LoginPage          from './pages/LoginPage';
import SignupPage         from './pages/SignupPage';
import TwoFactorVerifyPage from './pages/TwoFactorVerifyPage';
import DashboardPage      from './pages/DashboardPage';
import NewControlPage     from './pages/NewControlPage';
import MyProtocolsPage    from './pages/MyProtocolsPage';
import AdminPage          from './pages/AdminPage';
import SettingsPage       from './pages/SettingsPage';
import PrivacyPage        from './pages/PrivacyPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ControlProvider>
          <HashRouter>
            <Routes>
              {/* Public routes */}
              <Route path="/login"        element={<LoginPage />} />
              <Route path="/signup"       element={<SignupPage />} />
              <Route path="/totp-verify"  element={<TwoFactorVerifyPage />} />
              <Route path="/datenschutz"  element={<PrivacyPage />} />

              {/* Protected routes wrapped in Layout */}
              <Route path="/" element={
                <ProtectedRoute>
                  <Layout>
                    <Routes>
                      <Route index element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                  </Layout>
                </ProtectedRoute>
              } />

              <Route path="/dashboard" element={
                <ProtectedRoute>
                  <Layout><DashboardPage /></Layout>
                </ProtectedRoute>
              } />

              <Route path="/protokolle" element={
                <ProtectedRoute>
                  <Layout><MyProtocolsPage /></Layout>
                </ProtectedRoute>
              } />

              <Route path="/kontrolle/neu" element={
                <ProtectedRoute>
                  <NewControlPage />
                </ProtectedRoute>
              } />

              <Route path="/admin" element={
                <ProtectedRoute adminOnly>
                  <Layout><AdminPage /></Layout>
                </ProtectedRoute>
              } />

              <Route path="/settings" element={
                <ProtectedRoute>
                  <Layout><SettingsPage /></Layout>
                </ProtectedRoute>
              } />

              {/* Catch-all */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </HashRouter>
        </ControlProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
