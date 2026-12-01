import { lazy, Suspense, useEffect } from 'react';
import { useAppStore } from './state/useAppStore';
import { TopNav } from './components/layout/TopNav';
import { AuthGuard } from './components/auth/AuthGuard';
import { LandingPage } from './pages/LandingPage';
import { DownloadPage } from './pages/DownloadPage';

// Workspace pages are loaded on demand so the public pages stay light on phones.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage })));
const GeneratorStudioPage = lazy(() => import('./pages/GeneratorStudioPage').then((m) => ({ default: m.GeneratorStudioPage })));
const EditorPage = lazy(() => import('./pages/EditorPage').then((m) => ({ default: m.EditorPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ShareViewPage = lazy(() => import('./pages/ShareViewPage').then((m) => ({ default: m.ShareViewPage })));

function PageLoading() {
  return (
    <div className="flex-1 min-h-[50vh] flex items-center justify-center" role="status" aria-live="polite">
      <div className="w-10 h-10 border-4 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

const PAGE_TITLES: Record<string, string> = {
  landing: 'Vellum Studio — Free pubmat, presentation & poster maker',
  download: 'Download the Android app — Vellum Studio',
  templates: 'Templates — Vellum Studio',
  create: 'Generate a design — Vellum Studio',
  dashboard: 'Workspace — Vellum Studio',
  editor: 'Editor — Vellum Studio',
  profile: 'Profile — Vellum Studio',
  admin: 'Admin — Vellum Studio',
  share: 'Shared design — Vellum Studio',
};

export default function App() {
  const { route, initAuth } = useAppStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    document.title = PAGE_TITLES[route.page] || PAGE_TITLES.landing;
  }, [route.page]);

  // Public pages render their own chrome.
  if (route.page === 'landing') return <LandingPage />;
  if (route.page === 'download') return <DownloadPage />;
  if (route.page === 'share')
    return (
      <Suspense fallback={<PageLoading />}>
        <ShareViewPage token={route.token} />
      </Suspense>
    );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNav />
      <Suspense fallback={<PageLoading />}>
      {route.page === 'templates' && <TemplatesPage />}
      {route.page === 'dashboard' && (
        <AuthGuard>
          <DashboardPage />
        </AuthGuard>
      )}
      {route.page === 'create' && (
        <AuthGuard>
          <GeneratorStudioPage />
        </AuthGuard>
      )}
      {route.page === 'editor' && (
        <AuthGuard>
          <EditorPage presentationId={route.id} />
        </AuthGuard>
      )}
      {route.page === 'profile' && (
        <AuthGuard>
          <ProfilePage />
        </AuthGuard>
      )}
      {route.page === 'admin' && (
        <AuthGuard>
          <AdminPage />
        </AuthGuard>
      )}
      </Suspense>
    </div>
  );
}
