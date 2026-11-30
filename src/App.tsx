import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import AppShell from './components/AppShell';
import Landing from './pages/Landing';
import { AuthSplitRoute, ForgotPassword, ResetPassword, VerifyEmail } from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectWorkspace from './pages/ProjectWorkspace';
import ScriptStudio from './pages/ScriptStudio';
import DnaAnalyzer from './pages/DnaAnalyzer';
import ReferenceStudio from './pages/ReferenceStudio';
import CreateStudio from './pages/CreateStudio';
import EditStudio from './pages/EditStudio';
import VideoStudio from './pages/VideoStudio';
import Library from './pages/Library';
import RenderQueue from './pages/RenderQueue';
import Settings from './pages/Settings';
import Admin from './pages/Admin';
import Templates from './pages/Templates';
import { useAuth } from './lib/auth';
import { Button, ButtonLink, Card, EmptyState, Skeleton } from './components/ui';
import { Icon } from './components/Icons';

const LegacyClaudeShell = lazy(() =>
  import('./claude-shell/ClaudeCodeShell').then((m) => ({ default: m.ClaudeCodeShell })),
);

function RequireAuth({ children, admin }: { children: React.ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="w-full max-w-md space-y-3 px-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/signin" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
  if (admin && user.role !== 'admin') {
    return (
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <Card className="mx-auto mt-10 max-w-md">
          <EmptyState
            headingLevel="h1"
            icon={<Icon.lock size={18} />}
            title="Admin access required"
            description="This area is restricted server-side. Your account does not hold the admin role."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={() => history.back()}>Go back</Button>
                <ButtonLink to="/legacy-ui" variant="primary">Back to workspace</ButtonLink>
              </div>
            }
          />
        </Card>
      </main>
    );
  }
  return <>{children}</>;
}

function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}

function LegacyProjectRedirect() {
  const { projectId } = useParams();
  const location = useLocation();
  const target = projectId ? `/app/studios/projects/${encodeURIComponent(projectId)}` : '/app/studios/projects';
  return <Navigate to={`${target}${location.search}${location.hash}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/code" element={<Navigate to="/legacy-ui" replace />} />
      <Route path="/classic" element={<Navigate to="/" replace />} />
      <Route element={<AuthSplitRoute />}>
        <Route path="/signin" element={null} />
        <Route path="/signup" element={null} />
      </Route>
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route
        path="/legacy-ui"
        element={
          <RequireAuth>
            <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-bg text-sm text-muted">Loading legacy workspace…</div>}>
              <LegacyClaudeShell />
            </Suspense>
          </RequireAuth>
        }
      />

      {/* One authenticated application shell: chat is the default creative entry point. */}
      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/legacy-ui" replace />} />
        <Route path="code" element={<Navigate to="/legacy-ui" replace />} />

        {/* Backward-compatible paths redirect to the canonical studio routes. */}
        {/* legacy aliases */}
        <Route path="dashboard" element={<LegacyRedirect to="/app/studios/dashboard" />} />
        <Route path="projects" element={<LegacyRedirect to="/app/studios/projects" />} />
        <Route path="projects/:projectId" element={<LegacyProjectRedirect />} />
        <Route path="script" element={<LegacyRedirect to="/app/studios/script" />} />
        <Route path="dna" element={<LegacyRedirect to="/app/studios/dna" />} />
        <Route path="references" element={<LegacyRedirect to="/app/studios/references" />} />
        <Route path="video" element={<LegacyRedirect to="/app/studios/video" />} />
        <Route path="library" element={<LegacyRedirect to="/app/studios/library" />} />
        <Route path="templates" element={<LegacyRedirect to="/app/studios/templates" />} />
        <Route path="queue" element={<LegacyRedirect to="/app/studios/queue" />} />
        <Route path="settings" element={<LegacyRedirect to="/app/studios/settings" />} />
        <Route path="admin" element={<LegacyRedirect to="/app/studios/admin" />} />

        <Route path="studios" element={<Outlet />}>
          <Route index element={<Navigate to="/app/studios/projects" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:projectId" element={<ProjectWorkspace />} />
          <Route path="script" element={<ScriptStudio />} />
          <Route path="dna" element={<DnaAnalyzer />} />
          <Route path="references" element={<ReferenceStudio />} />
          <Route path="create" element={<CreateStudio />} />
          <Route path="edit" element={<EditStudio />} />
          <Route path="video" element={<VideoStudio />} />
          <Route path="library" element={<Library />} />
          <Route path="templates" element={<Templates />} />
          <Route path="queue" element={<RenderQueue />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={<RequireAuth admin><Admin /></RequireAuth>} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <main id="main-content" tabIndex={-1} className="flex min-h-screen items-center justify-center bg-bg px-6 focus:outline-none">
            <Card className="max-w-md">
              <EmptyState
                headingLevel="h1"
                icon={<Icon.search size={18} />}
                title="Page not found"
                description="That route does not exist."
                action={<ButtonLink to="/legacy-ui" variant="primary">Back to workspace</ButtonLink>}
              />
            </Card>
          </main>
        }
      />
    </Routes>
  );
}
