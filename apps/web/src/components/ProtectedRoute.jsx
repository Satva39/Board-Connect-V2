import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export default function ProtectedRoute({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <div className="page-loading"><span className="loader-dot" />Checking your session…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}
