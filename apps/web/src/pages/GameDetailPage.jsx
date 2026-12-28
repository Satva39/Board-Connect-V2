import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Users, Bot, LockKeyhole } from 'lucide-react';
import { GAME_CATALOG } from '@boardconnect/shared';
import Button from '../components/Button.jsx';

export default function GameDetailPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const game = GAME_CATALOG.find((item) => item.id === gameId);
  if (!game) return <div className="page-container page-section"><h1>Game not found</h1><Link to="/games">Back to games</Link></div>;
  return <div className="page-container page-section"><Link to="/games" className="back-link"><ArrowLeft size={16} /> All games</Link><div className="game-detail-layout"><div className={`game-detail-art art-${game.accent}`}><span>{game.icon}</span><small>BOARD CONNECT COLLECTION</small><div className="detail-art-orbit orbit-one" /><div className="detail-art-orbit orbit-two" /></div><div className="game-detail-copy"><span className="eyebrow">{game.category.toUpperCase()} GAME</span><h1>{game.name}</h1><p className="game-detail-description">{game.summary}</p><div className="detail-facts"><div><Users size={18} /><span><strong>{game.players.min === game.players.max ? game.players.max : `${game.players.min}–${game.players.max}`}</strong><small>Players</small></span></div><div><Bot size={18} /><span><strong>4 levels</strong><small>Bot difficulty planned</small></span></div><div><LockKeyhole size={18} /><span><strong>Saved rooms</strong><small>Reconnect support</small></span></div></div><div className="coming-soon-panel"><strong>Game module coming soon</strong><p>The shared BoardConnect platform is being prepared first. This game’s rules engine, bots and playable board will be added in its own implementation phase.</p></div><div className="detail-actions"><Button onClick={() => navigate(`/rooms/new?gameId=${game.id}`)}>Create a room <ArrowRight size={16} /></Button><Link to={`/how-to-play/${game.id}`} className="btn btn-secondary"><BookOpen size={16} /> Rulebook framework</Link></div></div></div></div>;
}
