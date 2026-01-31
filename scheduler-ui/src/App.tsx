import { Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { attachLogoutInterceptor } from "./api/axios";
import { App as AntdApp } from "antd";
import ProtectedRoute from "./ProtectedRoute";

const AppRoutes = () => {
  const { token, logout } = useAuth();

  useEffect(() => {
    attachLogoutInterceptor(logout);
  }, [logout]);

  return (
    <Routes>
      {/* Default redirect */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Protected Dashboard */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />

      {/* Public Routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
    </Routes>
  );
};

const App = () => (
  <AntdApp>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </AntdApp>
);

export default App;
