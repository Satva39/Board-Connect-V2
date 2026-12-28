import { useAuth } from '../hooks/useAuth.js';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Mail, UserRound } from 'lucide-react';

export default function ProfilePage() {
  const { user } = useAuth();
  return <div className="page-container page-section narrow-page"><Link to="/dashboard" className="back-link"><ArrowLeft size={16} /> Dashboard</Link><div className="profile-card"><span className="eyebrow">PLAYER PROFILE</span><div className="profile-avatar">{user?.username?.slice(0, 1)?.toUpperCase() || 'P'}</div><h1>{user?.username}</h1><p className="profile-subtitle">Your BoardConnect account</p><div className="profile-detail"><UserRound size={18} /><span><small>Username</small><strong>{user?.username}</strong></span></div><div className="profile-detail"><Mail size={18} /><span><small>Email address</small><strong>{user?.email}</strong></span></div><div className="profile-detail"><CalendarDays size={18} /><span><small>Member since</small><strong>{user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</strong></span></div><p className="profile-note">More player statistics, achievements and profile settings will be added as game modules are integrated.</p></div></div>;
}
