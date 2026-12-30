import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Copy, Crown, DoorOpen, Link2, ShieldAlert, Users, Trash2, Wifi } from 'lucide-react';
import { GAME_CATALOG } from '@boardconnect/shared';
import { apiRequest } from '../lib/api.js';
import { queryClient } from '../lib/queryClient.js';
import { useAuth } from '../hooks/useAuth.js';
import { useRoomSocket } from '../hooks/useRoomSocket.js';
import Button from '../components/Button.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useUiStore } from '../lib/uiStore.js';

export default function RoomPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const showToast = useUiStore((state) => state.showToast);
  const { data, isLoading, error } = useQuery({ queryKey: ['room', roomId], queryFn: () => apiRequest(`/rooms/${roomId}`), refetchInterval: 30000 });
  const socket = useRoomSocket(roomId, Boolean(user));
  const room = data?.room;
  const game = useMemo(() => GAME_CATALOG.find((item) => item.id === room?.gameId), [room?.gameId]);
  const isHost = room?.hostUserId === user?.id;

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['room', roomId] });
    const deleted = () => { setProblem('The host deleted this room for everyone.'); navigate('/dashboard', { replace: true }); };
    socket.on('room:member-presence', refresh);
    socket.on('room:changed', refresh);
    socket.on('room:member-left', refresh);
    const started = () => navigate(`/play/${roomId}`, { replace: true });
    socket.on('game:started', started);
    socket.on('room:deleted', deleted);
    return () => {
      socket.off('room:member-presence', refresh);
      socket.off('room:changed', refresh);
      socket.off('room:member-left', refresh);
      socket.off('game:started', started);
      socket.off('room:deleted', deleted);
    };
  }, [socket, roomId, navigate]);

  const leave = useMutation({ mutationFn: () => apiRequest(`/rooms/${roomId}/leave`, { method: 'POST', body: '{}' }), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['rooms'] }); navigate('/dashboard'); }, onError: (err) => setProblem(err.message) });
  const hide = useMutation({ mutationFn: () => apiRequest(`/rooms/${roomId}/my-list`, { method: 'DELETE' }), onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['rooms'] }); navigate('/dashboard'); }, onError: (err) => setProblem(err.message) });
  const deleteRoom = useMutation({ mutationFn: () => apiRequest(`/rooms/${roomId}/everyone`, { method: 'DELETE' }), onSuccess: ({ codeReusableAt }) => { showToast(`Room deleted. Its code is reserved until ${new Date(codeReusableAt).toLocaleString()}.`, 'success'); queryClient.invalidateQueries({ queryKey: ['rooms'] }); navigate('/dashboard'); }, onError: (err) => setProblem(err.message) });
  const start = useMutation({ mutationFn: () => apiRequest(`/rooms/${roomId}/start`, { method: 'POST', body: '{}' }), onSuccess: () => navigate(`/play/${roomId}`), onError: (err) => setProblem(err.message) });
  const extraTurnOnSix = room?.settings?.extraTurnOnSix === true;
  const updateExtraTurnRule = async (checked) => {
    try {
      await apiRequest(`/rooms/${roomId}/settings`, { method: 'PATCH', body: JSON.stringify({ settings: { ...room.settings, extraTurnOnSix: checked } }) });
      await queryClient.invalidateQueries({ queryKey: ['room', roomId] });
    } catch (error) { setProblem(error.message); }
  };
  const updateBusinessRoundLimit = async (roundLimit) => {
    try {
      await apiRequest(`/rooms/${roomId}/settings`, { method: 'PATCH', body: JSON.stringify({ settings: { roundLimit } }) });
      await queryClient.invalidateQueries({ queryKey: ['room', roomId] });
    } catch (error) { setProblem(error.message); }
  };

  const copyText = async (text, successText) => {
    try { await navigator.clipboard.writeText(text); setNotice(successText); showToast(successText, 'success'); }
    catch { setNotice('Clipboard access is unavailable in this browser. Copy the text manually.'); showToast('Clipboard access is unavailable.', 'error'); }
  };

  if (isLoading) return <div className="page-container page-section"><div className="loading-panel">Loading your room…</div></div>;
  if (error || !room) return <div className="page-container page-section"><Link to="/dashboard" className="back-link"><ArrowLeft size={16} /> Dashboard</Link><div className="error-panel"><ShieldAlert size={26} /><h2>Room unavailable</h2><p>{error?.message || 'This room may have been deleted or you may not have access.'}</p><Button onClick={() => navigate('/dashboard')}>Back to dashboard</Button></div></div>;

  return <div className="page-container page-section room-page"><Link to="/dashboard" className="back-link"><ArrowLeft size={16} /> Dashboard</Link><div className="room-hero"><div><span className="eyebrow">ROOM LOBBY</span><h1>{room.name}</h1><p>{game?.name || room.gameName} · {room.status === 'waiting' ? 'Waiting for players' : room.status === 'in_progress' ? 'Match in progress' : 'Match completed'}</p></div><span className={`room-status status-${room.status}`}>{room.status.replace('_', ' ')}</span></div>
    <div className="room-layout"><section className="room-main-panel"><div className="room-panel-heading"><div><h2>Players at the table</h2><p>{room.members.length} of {room.maxPlayers} seats occupied</p></div><span className="player-count"><Users size={16} /> {room.members.length}/{room.maxPlayers}</span></div><div className="player-slots">{Array.from({ length: room.maxPlayers }, (_, index) => {
      const member = room.members.find((item) => item.seatNumber === index + 1);
      return <div className={`player-slot ${member ? 'slot-filled' : ''}`} key={index}>{member ? <><span className={`player-avatar ${member.isBot ? 'bot-avatar' : ''}`}>{member.isBot ? '🤖' : member.displayName.slice(0, 1).toUpperCase()}</span><span className="player-slot-info"><strong>{member.displayName}{member.userId === user?.id ? ' (you)' : ''}</strong><small>{member.isBot ? `${member.botDifficulty} bot` : member.userId === room.hostUserId ? 'Room host' : 'Player'}</small></span>{member.userId === room.hostUserId ? <Crown size={17} className="host-crown" /> : <span className="seat-number">Seat {index + 1}</span>}</> : <><span className="empty-seat-plus">+</span><span className="empty-seat-label">Open seat</span><small>Seat {index + 1}</small></>}</div>;
    })}</div><div className="room-invite-box"><div className="invite-icon"><Link2 size={18} /></div><div className="invite-copy"><strong>Invite your friends</strong><p>Share the room code or send the invite link.</p></div><div className="invite-controls"><button className="room-code-display" onClick={() => copyText(room.code, 'Room code copied.')}>{room.code}<Copy size={14} /></button><Button size="sm" variant="secondary" onClick={() => copyText(`${window.location.origin}/join?code=${room.code}`, 'Invite link copied.')}>Copy invite link</Button></div></div></section>
      <aside className="room-side-panel"><div className="room-side-card"><span className="eyebrow">READY WHEN YOU ARE</span><div className={`room-game-badge art-${game?.accent || 'blue'}`}>{game?.icon || '🎮'}</div><h3>{game?.name || room.gameName}</h3><p>{room.mode === 'real_players' ? 'Real players only' : room.mode === 'mixed' ? 'Real players and bots' : 'Bot practice room'}{room.mode !== 'real_players' ? ` · ${room.botDifficulty} bots` : ''}</p>{isHost ? <Button block size="lg" onClick={() => start.mutate()} loading={start.isPending} disabled={room.status !== 'waiting'}>Start game <ArrowRight size={17} /></Button> : <div className="waiting-note"><Wifi size={17} /> Waiting for the host to start</div>}<p className="room-rule-note">{room.gameId === 'snake_ladders' ? 'The server validates every roll and saves the match automatically.' : room.gameId === 'business' ? 'The server controls every roll, payment, asset transfer and turn. The match saves automatically.' : 'The match will begin once its game module is available and all game rules are loaded.'}</p><Link to={`/how-to-play/${room.gameId}`} className="room-rule-link">Read the rulebook <ArrowRight size={14} /></Link></div>
        {room.gameId === 'snake_ladders' && isHost && room.status === 'waiting' ? <div className="room-actions-card snake-room-settings"><strong>Snake &amp; Ladders rules</strong><label className="snake-rule-toggle"><input type="checkbox" checked={extraTurnOnSix} onChange={(event) => updateExtraTurnRule(event.target.checked)} /><span>Extra turn on a six</span></label><small>Off by default. When enabled, one six gives a bonus roll (maximum 5 rolls in one turn).</small></div> : null}
        {room.gameId === 'business' && isHost && room.status === 'waiting' ? <div className="room-actions-card business-room-settings"><strong>Business match rules</strong><label className="field-label" htmlFor="business-room-round-limit">Full-round limit</label><select className="text-input" id="business-room-round-limit" value={room.settings?.roundLimit ?? 60} onChange={(event) => updateBusinessRoundLimit(Number(event.target.value))}><option value={30}>30 · Quick</option><option value={60}>60 · Standard</option><option value={90}>90 · Extended</option><option value={120}>120 · Long</option><option value={200}>200 · Marathon</option></select><small>Default: 60 rounds. The server ranks players by net worth when the limit is reached.</small></div> : null}
        <div className="room-actions-card"><strong>Room options</strong><button onClick={() => hide.mutate()} disabled={hide.isPending}><Trash2 size={16} /> Remove from my list</button><button onClick={() => leave.mutate()} disabled={leave.isPending}><DoorOpen size={16} /> Leave room</button>{isHost ? <button className="danger-action" onClick={() => setDeleteDialogOpen(true)} disabled={deleteRoom.isPending}><ShieldAlert size={16} /> Delete for everyone</button> : null}</div>
      </aside></div>{notice ? <div className="inline-notice">{notice}</div> : null}{problem ? <div className="form-alert">{problem}</div> : null}
      <ConfirmDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} title="Delete this room for everyone?" description="All participants will lose access to this room. Its six-character code will remain reserved for 48 hours before it can be used again." confirmLabel="Delete room" destructive loading={deleteRoom.isPending} onConfirm={() => deleteRoom.mutate()} />
    </div>;
}
