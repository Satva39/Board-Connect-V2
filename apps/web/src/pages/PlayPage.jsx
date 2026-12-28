import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Save, Wifi } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import GameStage from '../components/GameStage.jsx';
import { getGameView } from '../features/games/registry.js';
import { useAuth } from '../hooks/useAuth.js';
import { useRoomSocket } from '../hooks/useRoomSocket.js';

export default function PlayPage() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({ queryKey: ['room', roomId], queryFn: () => apiRequest(`/rooms/${roomId}`) });
  const socket = useRoomSocket(roomId, true);
  const [socketConnected, setSocketConnected] = useState(false);


  useEffect(() => {
    if (!socket) return undefined;
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    setSocketConnected(Boolean(socket.connected));
    return () => { socket.off('connect', onConnect); socket.off('disconnect', onDisconnect); };
  }, [socket]);


  if (isLoading) return <div className="page-container page-section">Loading saved match…</div>;
  if (error || !data?.room) return <div className="page-container page-section"><p>{error?.message || 'Match not found.'}</p><Link to="/dashboard">Back to dashboard</Link></div>;
  const { room } = data;
  const match = data.match;
  const GameView = getGameView(room.gameId);
  return <div className="page-container page-section play-page"><Link to={`/rooms/${roomId}`} className="back-link"><ArrowLeft size={16} /> Room lobby</Link><div className="play-heading"><div><span className="eyebrow">{room.status === 'completed' ? 'MATCH COMPLETE' : 'MATCH IN PROGRESS'}</span><h1>{room.name}</h1><p>{room.gameName} · {room.members.length} players</p></div><span className="saved-pill"><Save size={15} /> Saved automatically</span></div>
    {GameView ? <GameView room={room} initialMatch={match} user={user} socket={socket} connected={socketConnected} /> : <><GameStage gameName={room.gameName} /><div className="play-status-panel"><span><Wifi size={17} /> Reconnection is supported</span><span>{match ? `Saved version ${match.state_version} · ${new Date(match.updated_at).toLocaleString()}` : 'No playable state yet'}</span></div><div className="game-not-ready"><strong>This game module has not been added yet.</strong><p>Your shared room and persistence layer are ready. This screen will load the dedicated Phaser board once its game-specific implementation is merged.</p><Link to={`/how-to-play/${room.gameId}`}>View the rulebook framework →</Link></div></>}
  </div>;
}
