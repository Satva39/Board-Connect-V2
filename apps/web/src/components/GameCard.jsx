import { Link } from 'react-router-dom';
import { ArrowUpRight, Users } from 'lucide-react';
import clsx from 'clsx';

export default function GameCard({ game, compact = false }) {
  return (
    <Link to={`/games/${game.id}`} className={clsx('game-card', compact && 'game-card-compact')}>
      <div className={`game-card-art art-${game.accent}`}>
        <span className="game-card-emoji" aria-hidden="true">{game.icon}</span>
        <span className={`coming-soon-tag ${game.availability === 'available' ? 'game-ready-tag' : ''}`}>{game.availability === 'available' ? 'Playable' : 'Coming soon'}</span>
        <span className="game-card-arrow"><ArrowUpRight size={18} /></span>
      </div>
      <div className="game-card-body">
        <div className="game-card-heading"><h3>{game.name}</h3><span className="game-category">{game.category}</span></div>
        <p>{game.summary}</p>
        <div className="game-card-meta"><span><Users size={14} /> {game.players.min === game.players.max ? `${game.players.max} players` : `${game.players.min}–${game.players.max} players`}</span><span className="learn-more">Explore game <ArrowUpRight size={14} /></span></div>
      </div>
    </Link>
  );
}
