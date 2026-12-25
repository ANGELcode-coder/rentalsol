import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { LoadingState } from './components/Ui';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './i18n/LanguageContext';

const HomePage = lazy(() => import('./pages/HomePage'));
const PropertiesPage = lazy(() => import('./pages/PropertiesPage'));
const PropertyDetailPage = lazy(() => import('./pages/PropertyDetailPage'));
const ServicesPage = lazy(() => import('./pages/ServicesPages').then((mod) => ({ default: mod.ServicesPage })));
const ServiceDetailPage = lazy(() => import('./pages/ServicesPages').then((mod) => ({ default: mod.ServiceDetailPage })));
const ConciergePage = lazy(() => import('./pages/ConciergePage'));
const JobsPage = lazy(() => import('./pages/JobsPages').then((mod) => ({ default: mod.JobsPage })));
const JobDetailPage = lazy(() => import('./pages/JobsPages').then((mod) => ({ default: mod.JobDetailPage })));
const LoginPage = lazy(() => import('./pages/AuthPages').then((mod) => ({ default: mod.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((mod) => ({ default: mod.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((mod) => ({ default: mod.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then((mod) => ({ default: mod.ResetPasswordPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const PaymentReceiptPage = lazy(() => import('./pages/PaymentReceiptPage'));

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Suspense fallback={<LoadingState />}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/properties" element={<PropertiesPage />} />
                <Route path="/properties/:id" element={<PropertyDetailPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/services/:id" element={<ServiceDetailPage />} />
                <Route path="/concierge" element={<ConciergePage />} />
                <Route path="/jobs" element={<JobsPage />} />
                <Route path="/jobs/:id" element={<JobDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/checkout"
                  element={
                    <ProtectedRoute>
                      <CheckoutPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/payments/:ref"
                  element={
                    <ProtectedRoute>
                      <PaymentReceiptPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
