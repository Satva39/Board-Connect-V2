import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Gamepad2, Menu, X, UserRound, LogOut, LayoutGrid } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import Button from './Button.jsx';

const navItems = [
  { to: '/games', label: 'Games' },
  { to: '/how-to-play', label: 'How to play' },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => { await logout.mutateAsync(); setOpen(false); navigate('/'); };

  return (
    <header className="site-header">
      <div className="nav-inner page-container">
        <Link className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-mark"><Gamepad2 size={22} strokeWidth={2.2} /></span>
          <span>board<span className="brand-accent">connect</span></span>
        </Link>
        <nav className={`nav-links ${open ? 'nav-open' : ''}`}>
          {navItems.map((item) => <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{item.label}</NavLink>)}
          {user ? <>
            <NavLink to="/dashboard" className="nav-link mobile-only" onClick={() => setOpen(false)}>Dashboard</NavLink>
            <button type="button" className="nav-link mobile-only nav-logout" onClick={() => { setOpen(false); handleLogout(); }}>Sign out</button>
          </> : <>
            <NavLink to="/login" className="nav-link mobile-only" onClick={() => setOpen(false)}>Log in</NavLink>
            <NavLink to="/register" className="nav-link mobile-only" onClick={() => setOpen(false)}>Create account</NavLink>
          </>}
        </nav>
        <div className="nav-actions">
          {isLoading ? <span className="nav-skeleton" /> : user ? (
            <>
              <Button variant="ghost" size="sm" className="desktop-only" onClick={() => navigate('/dashboard')}><LayoutGrid size={16} /> Dashboard</Button>
              <div className="user-menu">
                <button className="user-pill" onClick={() => navigate('/profile')}><span className="avatar-small">{user.username?.slice(0, 1)?.toUpperCase() || <UserRound size={15} />}</span><span>{user.username}</span></button>
                <button className="icon-button logout-button" onClick={handleLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
              </div>
            </>
          ) : <><Link to="/login" className="nav-login">Log in</Link><Button size="sm" onClick={() => navigate('/register')}>Create account</Button></>}
        </div>
        <button className="mobile-menu icon-button" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((value) => !value)}>{open ? <X /> : <Menu />}</button>
      </div>
    </header>
  );
}
