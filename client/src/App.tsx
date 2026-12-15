import * as Sentry from '@sentry/react';
import { Navigate, Route, Routes } from 'react-router';
import { ToastContainer } from 'react-toastify';
import AuthPage from './components/auth/AuthPage';
import AuthProvider from './components/auth/AuthProvider';
import AccountPage from './components/account/AccountPage';
import AuthedRoute from './components/auth/AuthedRoute';
import ForgotPasswordPage from './components/auth/ForgotPasswordPage';
import ResetPasswordPage from './components/auth/ResetPasswordPage';
import VerifyEmailPage from './components/auth/VerifyEmailPage';
import DashboardPage from './components/dashboard/DashboardPage';
import HouseholdsPage from './components/households/HouseholdsPage';
import InvitePage from './components/invitations/InvitePage';
import LeftoversPage from './components/leftovers/LeftoversPage';
import CareSheetPage from './components/pets/CareSheetPage';
import PetDetailPage from './components/pets/PetDetailPage';
import PetsPage from './components/pets/PetsPage';
import RecoveryBinPage from './components/recoveryBin/RecoveryBinPage';
import StatsPage from './components/stats/StatsPage';
import ShoppingPage from './components/shopping/ShoppingPage';
import TestApi from './components/TestApi';
import TimelinePage from './components/timeline/TimelinePage';

// Lets Sentry name traces by route pattern (see instrument.ts)
const SentryRoutes = Sentry.wrapReactRouterRouting(Routes)

const prefersDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches

const App = () => {
  return (
    <AuthProvider>
      <SentryRoutes>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path={'/dashboard'} element={<AuthedRoute><DashboardPage /></AuthedRoute>} />
        <Route path={'/timeline'} element={<AuthedRoute><TimelinePage /></AuthedRoute>} />
        <Route path={'/login'} element={<AuthPage to={'/dashboard'} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* Emailed account links; work signed in or out */}
        <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        {/* Emailed invitation links; works signed in or out */}
        <Route path="/invite/:token" element={<InvitePage />} />
        {/* Care sheet links sent to pet sitters; work signed in or out */}
        <Route path="/care/:token" element={<CareSheetPage />} />
        <Route path={'/testApi'} element={<AuthedRoute><TestApi /></AuthedRoute>} />
        <Route path={'/leftovers'} element={<AuthedRoute><LeftoversPage /></AuthedRoute>} />
        <Route path={'/pets'} element={<AuthedRoute><PetsPage /></AuthedRoute>} />
        <Route path={'/pets/:id'} element={<AuthedRoute><PetDetailPage /></AuthedRoute>} />
        <Route path={'/households'} element={<AuthedRoute><HouseholdsPage /></AuthedRoute>} />
        <Route path={'/shopping'} element={<AuthedRoute><ShoppingPage /></AuthedRoute>} />
        <Route path={'/stats'} element={<AuthedRoute><StatsPage /></AuthedRoute>} />
        <Route path={'/recovery-bin'} element={<AuthedRoute><RecoveryBinPage /></AuthedRoute>} />
        <Route path={'/account'} element={<AuthedRoute><AccountPage /></AuthedRoute>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </SentryRoutes>
      <ToastContainer
        position="top-center"
        autoClose={2500}
        hideProgressBar
        newestOnTop
        closeButton={false}
        theme={prefersDark ? 'dark' : 'light'}
      />
    </AuthProvider>
  );
}

export default App;
