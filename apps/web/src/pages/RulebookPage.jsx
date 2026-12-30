import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Image as ImageIcon, Scale, Trophy, Users } from 'lucide-react';
import { GAME_CATALOG } from '@boardconnect/shared';
import SnakeLaddersRulebook from '../features/games/snake_ladders/SnakeLaddersRulebook.jsx';
import BusinessRulebook from '../features/games/business/BusinessRulebook.jsx';

const chapters = [
  { icon: <Users />, title: '1. Game setup', text: 'Player count, components, board layout, starting positions and preparation before the first turn.' },
  { icon: <Scale />, title: '2. Turn sequence and legal actions', text: 'What a player may do on their turn, how actions are validated and what happens when a move is not legal.' },
  { icon: <BookOpen />, title: '3. Special rules and edge cases', text: 'Special pieces, action cards, captures, draws, skipped turns, tie-breaks and other game-specific situations.' },
  { icon: <Trophy />, title: '4. Winning and scoring', text: 'How a match ends, how winners are determined and how ties or incomplete matches are handled.' },
  { icon: <ImageIcon />, title: '5. Visual examples', text: 'Original board diagrams and illustrated examples will be added with the dedicated game module.' },
];

export default function RulebookPage() {
  const { gameId } = useParams();
  const game = GAME_CATALOG.find((item) => item.id === gameId);
  if (gameId === 'snake_ladders' && game) return <SnakeLaddersRulebook game={game} />;
  if (gameId === 'business' && game) return <BusinessRulebook game={game} />;
  if (!game) return <div className="page-container page-section"><h1>Guide not found</h1><Link to="/how-to-play">All guides</Link></div>;
  return <div className="page-container page-section rulebook-page"><Link to="/how-to-play" className="back-link"><ArrowLeft size={16} /> All guides</Link><div className={`rulebook-header art-${game.accent}`}><span className="rulebook-header-emoji">{game.icon}</span><div><span className="eyebrow">BOARD CONNECT RULEBOOK</span><h1>{game.name}</h1><p>{game.players.min === game.players.max ? `${game.players.max} players` : `${game.players.min}–${game.players.max} players`} · {game.category}</p></div><span className="guide-status">Content pending</span></div><div className="rulebook-content"><div className="rulebook-notice"><BookOpen size={20} /><div><strong>Game-specific rules are being prepared</strong><p>This is the shared rulebook structure. The dedicated {game.name} implementation will replace these placeholders with the complete, tested rules, examples and original diagrams. No unverified rules are presented as official instructions.</p></div></div><div className="rulebook-chapters">{chapters.map((chapter) => <article className="rulebook-chapter" key={chapter.title}><span className="chapter-icon">{chapter.icon}</span><div><h2>{chapter.title}</h2><p>{chapter.text}</p><span className="chapter-pending"><CheckCircle2 size={14} /> To be completed during game integration</span></div></article>)}</div></div></div>;
}
