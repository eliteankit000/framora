import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/AppShell';
import Landing from './pages/Landing';
import { SignIn, SignUp } from './pages/Auth';
import Dashboard from './pages/Dashboard';
import ChatWorkspace from './pages/ChatWorkspace';
import Projects from './pages/Projects';
import ProjectWorkspace from './pages/ProjectWorkspace';
import ScriptStudio from './pages/ScriptStudio';
import DnaAnalyzer from './pages/DnaAnalyzer';
import ReferenceStudio from './pages/ReferenceStudio';
import VideoStudio from './pages/VideoStudio';
import Library from './pages/Library';
import RenderQueue from './pages/RenderQueue';
import Settings from './pages/Settings';
import Admin from './pages/Admin';
import Templates from './pages/Templates';
import { useAuth } from './lib/auth';
import { Button, Card, EmptyState, Skeleton } from './components/ui';
import { Icon } from './components/Icons';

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
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  if (admin && user.role !== 'admin') {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <EmptyState icon={<Icon.lock size={18} />} title="Admin access required" description="This area is restricted server-side. Your account does not hold the admin role." action={<Button onClick={() => history.back()}>Go back</Button>} />
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/code" element={<Navigate to="/app/chat" replace />} />
      <Route path="/classic" element={<Navigate to="/" replace />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />

      {/* One authenticated application shell: chat is the default creative entry point. */}
      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/app/chat" replace />} />
        <Route path="chat" element={<ChatWorkspace />} />
        <Route path="code" element={<Navigate to="/app/chat" replace />} />

        {/* Backward-compatible paths redirect to the canonical studio routes. */}
        <Route path="dashboard" element={<Navigate to="/app/studios/dashboard" replace />} />
        <Route path="projects" element={<Navigate to="/app/studios/projects" replace />} />
        <Route path="projects/:projectId" element={<ProjectWorkspace />} />
        <Route path="script" element={<Navigate to="/app/studios/script" replace />} />
        <Route path="dna" element={<Navigate to="/app/studios/dna" replace />} />
        <Route path="references" element={<Navigate to="/app/studios/references" replace />} />
        <Route path="video" element={<Navigate to="/app/studios/video" replace />} />
        <Route path="library" element={<Navigate to="/app/studios/library" replace />} />
        <Route path="templates" element={<Navigate to="/app/studios/templates" replace />} />
        <Route path="queue" element={<Navigate to="/app/studios/queue" replace />} />
        <Route path="settings" element={<Navigate to="/app/studios/settings" replace />} />
        <Route path="admin" element={<Navigate to="/app/studios/admin" replace />} />

        <Route path="studios" element={<Outlet />}>
          <Route index element={<Navigate to="/app/studios/projects" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:projectId" element={<ProjectWorkspace />} />
          <Route path="script" element={<ScriptStudio />} />
          <Route path="dna" element={<DnaAnalyzer />} />
          <Route path="references" element={<ReferenceStudio />} />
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
          <div className="flex min-h-screen items-center justify-center bg-bg px-6">
            <Card className="max-w-md">
              <EmptyState icon={<Icon.search size={18} />} title="Page not found" description="That route does not exist." action={<a href="/app"><Button variant="primary">Back to workspace</Button></a>} />
            </Card>
          </div>
        }
      />
    </Routes>
  );
}
