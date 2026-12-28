import { Link } from 'react-router-dom';
import { ArrowLeft, Gamepad2 } from 'lucide-react';

export default function NotFoundPage() {
  return <div className="not-found"><span className="not-found-icon"><Gamepad2 size={36} /></span><span className="eyebrow">404 · WRONG TURN</span><h1>This page wandered off.</h1><p>Let’s get you back to the games.</p><Link to="/" className="btn btn-primary"><ArrowLeft size={16} /> Back to home</Link></div>;
}
