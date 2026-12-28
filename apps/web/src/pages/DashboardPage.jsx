import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Plus, Users, Gamepad2, Trophy, Clock3, KeyRound } from 'lucide-react';
import { GAME_CATALOG } from '@boardconnect/shared';
import { apiRequest } from '../lib/api.js';
import { queryClient } from '../lib/queryClient.js';
import { useAuth } from '../hooks/useAuth.js';
import Button from '../components/Button.jsx';
import SectionHeading from '../components/SectionHeading.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const { data, isLoading, error } = useQuery({ queryKey: ['rooms'], queryFn: () => apiRequest('/rooms') });
  const joinRoom = useMutation({
    mutationFn: () => apiRequest('/rooms/join', { method: 'POST', body: JSON.stringify({ code: code.trim().toUpperCase() }) }),
    onSuccess: ({ room }) => { queryClient.invalidateQueries({ queryKey: ['rooms'] }); navigate(`/rooms/${room.id}`); },
    onError: (err) => setJoinError(err.message),
  });
  const rooms = data?.rooms || [];

  return <div className="page-container page-section">
    <div className="dashboard-welcome"><div><span className="eyebrow">YOUR GAME SPACE</span><h1>Hey, {user?.username || 'player'} <span className="wave-emoji">✦</span></h1><p>Ready to bring everyone together?</p></div><Button onClick={() => navigate('/games')}><Plus size={17} /> Start a game</Button></div>
    <div className="stats-row"><div className="stat-card"><span className="stat-icon stat-icon-purple"><Gamepad2 /></span><div><strong>{GAME_CATALOG.length}</strong><span>Games in the collection</span></div></div><div className="stat-card"><span className="stat-icon stat-icon-mint"><Users /></span><div><strong>{rooms.length}</strong><span>Your active rooms</span></div></div><div className="stat-card"><span className="stat-icon stat-icon-gold"><Trophy /></span><div><strong>0</strong><span>Matches completed</span></div></div></div>
    <div className="dashboard-columns">
      <section className="dashboard-main"><SectionHeading eyebrow="YOUR ROOMS" title="Pick up where you left off" description="Your rooms stay here so you can jump back in." action={<Link to="/games" className="text-link">Browse games <ArrowRight size={15} /></Link>} />
        {isLoading ? <div className="loading-panel">Loading your rooms…</div> : error ? <div className="form-alert">{error.message}</div> : rooms.length ? <div className="room-list">{rooms.map((room) => {
          const game = GAME_CATALOG.find((item) => item.id === room.game_id);
          return <Link className="room-list-item" to={`/rooms/${room.id}`} key={room.id}><span className={`room-list-icon art-${game?.accent || 'blue'}`}>{game?.icon || '🎮'}</span><span className="room-list-info"><strong>{room.name}</strong><small>{game?.name || room.game_id} · {room.active_players} players · Code {room.code}</small></span><span className={`room-status status-${room.status}`}>{room.status === 'waiting' ? 'Waiting' : room.status === 'in_progress' ? 'In game' : 'Completed'}</span><ArrowRight className="room-list-arrow" size={17} /></Link>;
        })}</div> : <EmptyState title="Your table is still empty" description="Create a room for your next game night, or join a friend with their room code." action={<Button onClick={() => navigate('/games')}>Explore games <ArrowRight size={16} /></Button>} />}
      </section>
      <aside className="dashboard-aside"><div className="join-card"><span className="aside-icon"><KeyRound size={19} /></span><h3>Have a room code?</h3><p>Enter your friend’s six-character code to join their room.</p><form onSubmit={(event) => { event.preventDefault(); setJoinError(''); joinRoom.mutate(); }}><input aria-label="Room code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="AB12CD" maxLength={6} className="room-code-input" /><Button type="submit" block loading={joinRoom.isPending} disabled={code.length !== 6}>Join room</Button></form>{joinError ? <span className="field-error">{joinError}</span> : null}</div><div className="dashboard-tip"><span className="eyebrow">A QUICK TIP</span><div className="tip-heading"><Clock3 size={18} /><strong>Need to step away?</strong></div><p>Your room membership remains saved if your connection drops. Open your dashboard and rejoin when you’re ready.</p></div></aside>
    </div>
    <section className="dashboard-game-picks"><SectionHeading eyebrow="FIND YOUR NEXT GAME" title="Something for everyone" description="Pick a game to learn more and prepare a room." /><div className="mini-game-grid">{GAME_CATALOG.slice(0, 4).map((game) => <Link to={`/games/${game.id}`} className="mini-game" key={game.id}><span className={`mini-game-icon art-${game.accent}`}>{game.icon}</span><span><strong>{game.name}</strong><small>{game.players.min === game.players.max ? `${game.players.max} players` : `${game.players.min}–${game.players.max} players`}</small></span><ArrowRight size={15} /></Link>)}</div></section>
  </div>;
}
