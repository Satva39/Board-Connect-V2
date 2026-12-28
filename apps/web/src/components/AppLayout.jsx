import { Outlet } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import ToastViewport from './ToastViewport.jsx';

export default function AppLayout() {
  return <div className="app-shell"><Navbar /><main className="main-content"><Outlet /></main><ToastViewport /><footer className="site-footer"><div className="page-container footer-inner"><span>© {new Date().getFullYear()} BoardConnect</span><span>Good games. Great company.</span></div></footer></div>;
}
