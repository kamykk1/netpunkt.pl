import React, { Suspense, lazy } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { SectionGuard } from './lib/SectionGuard';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import LoginPage from '@/pages/Login';
import BackendStatusBanner from '@/components/BackendStatusBanner';
import CookieConsentBanner from '@/components/CookieConsentBanner.jsx';
import { ModeratorRoute } from '@/lib/ModeratorRoute';

const GamePublicLanding = lazy(() => import('@/pages/GamePublicLanding.jsx'));

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

// Pages that should only be accessible when logged in
const AUTH_REQUIRED_PAGES = new Set([
  'Dashboard', 'Profile', 'EarnAds', 'Payments', 'PointsHistory',
  'Missions', 'BattlePass', 'Referrals', 'Shop', 'Cashback', 'CashbackStore',
  'AdminPanel', 'AdminBanners', 'AdminAchievements',
  'AdvertiserPanel', 'AdvertiserSubscriptions', 'AdViewer',
  'RewardsCatalog', 'PartnerShop', 'PaidShop',
]);

const MODERATOR_ONLY_PAGES = new Set([
  'AdminPanel',
  'AdminBanners',
  'AdminAchievements',
]);

function isModerator(user) {
  return user?.role === 'admin' || user?.is_moderator === true;
}

const PageLoadFallback = () => (
  <div className="flex min-h-[40vh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-500/30 border-t-purple-500" />
  </div>
);

const LayoutWrapper = ({ children, currentPageName }) => {
  // LandingPage manages its own layout (custom header/footer)
  if (currentPageName === 'LandingPage') return <>{children}</>;
  return Layout ? <Layout currentPageName={currentPageName}>{children}</Layout> : <>{children}</>;
};

const AppRoutes = () => {
  const { isLoadingAuth, isAuthenticated, user } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0a0a0f]">
        <div className="w-8 h-8 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/Dashboard" replace /> : <LoginPage />} />
      <Route path="/Login" element={<Navigate to="/login" replace />} />
      {/* Main route: LandingPage for guests, redirect to Dashboard for logged-in users */}
      <Route path="/" element={
        isAuthenticated
          ? <Navigate to="/Dashboard" replace />
          : (
            <LayoutWrapper currentPageName={mainPageKey}>
              <Suspense fallback={<PageLoadFallback />}>
                <MainPage />
              </Suspense>
            </LayoutWrapper>
          )
      } />
      <Route
        path="/Gra/:gameKey"
        element={(
          <LayoutWrapper currentPageName="GameRulesHub">
            <Suspense fallback={<PageLoadFallback />}>
              <GamePublicLanding />
            </Suspense>
          </LayoutWrapper>
        )}
      />
      {Object.entries(Pages).map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path}`}
          element={(() => {
            if (AUTH_REQUIRED_PAGES.has(path) && !isAuthenticated) {
              return <Navigate to="/login" replace />;
            }
            if (MODERATOR_ONLY_PAGES.has(path) && !isModerator(user)) {
              return <Navigate to="/Dashboard" replace />;
            }
            const page = (
              <LayoutWrapper currentPageName={path}>
                <SectionGuard pageName={path}>
                  <Suspense fallback={<PageLoadFallback />}>
                    <Page />
                  </Suspense>
                </SectionGuard>
              </LayoutWrapper>
            );
            if (MODERATOR_ONLY_PAGES.has(path)) {
              return <ModeratorRoute>{page}</ModeratorRoute>;
            }
            return page;
          })()}
        />
      ))}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <BackendStatusBanner />
          <NavigationTracker />
          <AppRoutes />
          <CookieConsentBanner />
        </Router>
        <Toaster />
        <SonnerToaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
