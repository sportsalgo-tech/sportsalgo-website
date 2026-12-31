import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';

import { LoginPage } from '@/pages/auth/LoginPage';
import { UnauthorizedPage } from '@/pages/auth/UnauthorizedPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { BookingsPage } from '@/pages/bookings/BookingsPage';
import { EventsPage } from '@/pages/events/EventsPage';
import { EnquiriesPage } from '@/pages/enquiries/EnquiriesPage';
import { CalendarPage } from '@/pages/calendar/CalendarPage';
import { PaymentsPage } from '@/pages/payments/PaymentsPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { EmailTemplatesPage } from '@/pages/settings/EmailTemplatesPage';
import { PricingPage } from '@/pages/pricing/PricingPage';
import { VideosPage } from '@/pages/videos/VideosPage';
import { LiveStreamsPage } from '@/pages/live/LiveStreamsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-dark-bg text-white">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-red border-t-transparent" />
        <span className="font-mono text-xs text-typography-muted">
          Verifying administrator session...
        </span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route path="/videos" element={<VideosPage />} />
        <Route path="/live" element={<LiveStreamsPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/enquiries" element={<EnquiriesPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/email-templates" element={<EmailTemplatesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
