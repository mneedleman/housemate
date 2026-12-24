import * as Sentry from '@sentry/react';
import { Route, Routes } from 'react-router';
import { ToastContainer } from 'react-toastify';
import AuthPage from './components/auth/AuthPage';
import AuthProvider from './components/auth/AuthProvider';
import AccountPage from './components/account/AccountPage';
import AuthedRoute from './components/auth/AuthedRoute';
import BotCheckPage from './components/auth/BotCheckPage';
import ForgotPasswordPage from './components/auth/ForgotPasswordPage';
import ResetPasswordPage from './components/auth/ResetPasswordPage';
import VerifyEmailPage from './components/auth/VerifyEmailPage';
import DashboardPage from './components/dashboard/DashboardPage';
import NotFoundPage from './components/errors/NotFoundPage';
import HouseholdsPage from './components/households/HouseholdsPage';
import InvitePage from './components/invitations/InvitePage';
import KidDetailPage from './components/kids/KidDetailPage';
import KidModePage from './components/kids/KidModePage';
import KidModeRoute from './components/kids/KidModeRoute';
import KidsPage from './components/kids/KidsPage';
import LandingPage from './components/landing/LandingPage';
import LeftoversPage from './components/leftovers/LeftoversPage';
import CareSheetPage from './components/pets/CareSheetPage';
import PetDetailPage from './components/pets/PetDetailPage';
import PetsPage from './components/pets/PetsPage';
import RecoveryBinPage from './components/recoveryBin/RecoveryBinPage';
import StatsPage from './components/stats/StatsPage';
import ShoppingPage from './components/shopping/ShoppingPage';
import TimelinePage from './components/timeline/TimelinePage';

// Lets Sentry name traces by route pattern (see instrument.ts)
const SentryRoutes = Sentry.wrapReactRouterRouting(Routes)

const prefersDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches

const App = () => {
  return (
    <AuthProvider>
      <SentryRoutes>
        {/* The public landing page, signed in or out */}
        <Route index element={<LandingPage />} />
        <Route path={'/dashboard'} element={<AuthedRoute><DashboardPage /></AuthedRoute>} />
        <Route path={'/timeline'} element={<AuthedRoute><TimelinePage /></AuthedRoute>} />
        <Route path={'/login'} element={<AuthPage to={'/dashboard'} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* Only the bot check, for the mobile app's WebView */}
        <Route path="/bot-check" element={<BotCheckPage />} />
        {/* Emailed account links; work signed in or out */}
        <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        {/* Emailed invitation links; works signed in or out */}
        <Route path="/invite/:token" element={<InvitePage />} />
        {/* Care sheet links sent to pet sitters; work signed in or out */}
        <Route path="/care/:token" element={<CareSheetPage />} />
        <Route path={'/leftovers'} element={<AuthedRoute><LeftoversPage /></AuthedRoute>} />
        <Route path={'/pets'} element={<AuthedRoute><PetsPage /></AuthedRoute>} />
        <Route path={'/pets/:id'} element={<AuthedRoute><PetDetailPage /></AuthedRoute>} />
        <Route path={'/kids'} element={<AuthedRoute><KidsPage /></AuthedRoute>} />
        <Route path={'/kids/:id'} element={<AuthedRoute><KidDetailPage /></AuthedRoute>} />
        {/* A kid's own screen, on a parent's device: no menus around it */}
        <Route path={'/kids/:id/tasks'} element={<KidModeRoute><KidModePage /></KidModeRoute>} />
        <Route path={'/households'} element={<AuthedRoute><HouseholdsPage /></AuthedRoute>} />
        <Route path={'/shopping'} element={<AuthedRoute><ShoppingPage /></AuthedRoute>} />
        <Route path={'/stats'} element={<AuthedRoute><StatsPage /></AuthedRoute>} />
        <Route path={'/recovery-bin'} element={<AuthedRoute><RecoveryBinPage /></AuthedRoute>} />
        <Route path={'/account'} element={<AuthedRoute><AccountPage /></AuthedRoute>} />
        {/* Caddy answers any path not listed above with a 404 (deploy/Caddyfile, from appRoutes in
            vite.config.ts), and this page */}
        <Route path="*" element={<NotFoundPage />} />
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
