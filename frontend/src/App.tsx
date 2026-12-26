import { createHashRouter, Navigate, RouterProvider } from 'react-router-dom';
import { ErrorState } from './components/ErrorState';
import { AppShell } from './components/AppShell';
import { AppSkeleton, EditorSkeleton } from './components/Skeleton';
import { AdminDocumentsPage } from './pages/AdminDocumentsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { LoginPage } from './pages/LoginPage';
import { MeContext, signOut, useAppDispatch, useAppSelector } from './store';
import { errorMessage, useMeQuery, type ApiError } from './store/api';

// Hash routes work on static hosting without rewrite rules.
const router = createHashRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <DashboardPage key="owned" list="owned" /> },
      { path: '/shared', element: <DashboardPage key="shared" list="shared" /> },
      { path: '/admin/users', element: <AdminUsersPage /> },
      { path: '/admin/documents', element: <AdminDocumentsPage /> },
    ],
  },
  { path: '/documents/:id', element: <EditorPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);

export function App() {
  const dispatch = useAppDispatch();
  const { token, ended } = useAppSelector((state) => state.session);
  const { data, error, isFetching, refetch } = useMeQuery(undefined, { skip: !token && !ended });

  if (!token && !(ended && data)) {
    return <LoginPage notice={ended ? 'Your session has ended. Please sign in again.' : ''} />;
  }
  if (!data) {
    if (isFetching || !error) return location.hash.startsWith('#/documents/') ? <EditorSkeleton /> : <AppSkeleton />;
    if ((error as ApiError).status === 403) return <LoginPage notice={errorMessage(error)} />;
    return (
      <ErrorState title="Ajaia Docs could not load" message={errorMessage(error)} onRetry={refetch}>
        <button type="button" className="btn" onClick={() => dispatch(signOut())}>Sign out</button>
      </ErrorState>
    );
  }
  return (
    <MeContext value={data}>
      {/* Stays mounted when a session ends, so unsaved edits are still there after signing in again. */}
      <div inert={ended}><RouterProvider key={data.user.id} router={router} /></div>
      {ended && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <LoginPage notice="Your session has ended. Sign in again to continue where you left off." />
        </div>
      )}
    </MeContext>
  );
}
