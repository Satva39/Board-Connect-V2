import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { KeyRound, ArrowLeft } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '../lib/api.js';
import Button from '../components/Button.jsx';

export default function JoinRoomPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [code, setCode] = useState((params.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
  const [error, setError] = useState('');
  const join = useMutation({ mutationFn: () => apiRequest('/rooms/join', { method: 'POST', body: JSON.stringify({ code }) }), onSuccess: ({ room }) => navigate(`/rooms/${room.id}`), onError: (err) => setError(err.message) });
  return <div className="page-container page-section narrow-page"><Link to="/dashboard" className="back-link"><ArrowLeft size={16} /> Dashboard</Link><div className="join-page-card"><span className="join-large-icon"><KeyRound size={26} /></span><span className="eyebrow">JOIN YOUR FRIENDS</span><h1>Enter the room code.</h1><p>Ask the room host for the six-character invite code.</p><form onSubmit={(event) => { event.preventDefault(); setError(''); join.mutate(); }}><input className="room-code-large" aria-label="Room code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="A B C 1 2 3" maxLength={6} autoFocus /><Button block size="lg" loading={join.isPending} disabled={code.length !== 6}>Join room →</Button>{error ? <span className="field-error">{error}</span> : null}</form></div></div>;
}
