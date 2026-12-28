import { Link } from 'react-router-dom';
import { ArrowRight, Bot, BookOpen, ShieldCheck, UsersRound, Sparkles, Gamepad2 } from 'lucide-react';
import { GAME_CATALOG } from '@boardconnect/shared';
import GameCard from '../components/GameCard.jsx';
import Button from '../components/Button.jsx';

const features = [
  { icon: <UsersRound />, title: 'Bring everyone together', text: 'Create a private room and invite people with one simple code.' },
  { icon: <Bot />, title: 'Play your way', text: 'Choose real players, bots, or a mix when each game supports it.' },
  { icon: <ShieldCheck />, title: 'Pick up where you left off', text: 'Your room and supported matches are saved to help you reconnect.' },
  { icon: <BookOpen />, title: 'Know the rules', text: 'Each game will have a clear guide with examples and board diagrams.' },
];

export default function HomePage() {
  return (
    <>
      <section className="hero-section">
        <div className="hero-grid page-container">
          <div className="hero-copy">
            <span className="hero-kicker"><Sparkles size={15} /> Your next game night starts here</span>
            <h1>Good games.<br /><span>Great company.</span></h1>
            <p className="hero-description">Bring your favourite board and card games online. Create a room, invite your people, and make every match a little more memorable.</p>
            <div className="hero-actions"><Button size="lg" onClick={() => { window.location.href = '/games'; }}>Explore games <ArrowRight size={17} /></Button><Link to="/how-to-play" className="hero-secondary-link">How BoardConnect works <ArrowRight size={15} /></Link></div>
            <div className="hero-social-proof"><div className="avatar-stack"><span>♟</span><span>🎲</span><span>🃏</span><span>🚢</span></div><span>Classic games, made for playing together.</span></div>
          </div>
          <div className="hero-visual" aria-label="BoardConnect collection of games">
            <div className="hero-glow" />
            <div className="floating-card floating-card-one"><span className="floating-card-icon">♟</span><span><b>Chess</b><small>Think ahead</small></span></div>
            <div className="floating-card floating-card-two"><span className="floating-card-icon">🎲</span><span><b>Ludo</b><small>Roll & play</small></span></div>
            <div className="hero-board">
              <div className="board-topline"><span className="board-live-dot" /> GAME NIGHT</div>
              <div className="board-grid">
                <span className="board-tile tile-coral">🃏</span><span className="board-tile tile-blue">♜</span><span className="board-tile tile-mint">🎟️</span>
                <span className="board-tile tile-gold">🎲</span><span className="board-tile tile-center"><Gamepad2 size={43} /></span><span className="board-tile tile-violet">⚫</span>
                <span className="board-tile tile-blue">🚢</span><span className="board-tile tile-mint">♟</span><span className="board-tile tile-coral">🪜</span>
              </div>
              <div className="board-bottomline"><span>8 GAMES</span><span>ONE PLACE</span><span>YOUR CREW</span></div>
            </div>
          </div>
        </div>
        <div className="hero-wave" />
      </section>

      <section className="section-block page-container" id="games">
        <div className="section-topline"><div><span className="eyebrow">THE COLLECTION</span><h2>Find your kind of fun.</h2><p>From quiet strategy to lively game nights, there’s a seat for everyone.</p></div><Link to="/games" className="text-link">See all games <ArrowRight size={16} /></Link></div>
        <div className="game-grid home-game-grid">{GAME_CATALOG.slice(0, 4).map((game) => <GameCard key={game.id} game={game} />)}</div>
      </section>

      <section className="feature-section"><div className="page-container"><div className="section-topline"><div><span className="eyebrow">MADE FOR GAME NIGHT</span><h2>All the little things,<br />thoughtfully handled.</h2><p>Less setup. More playing. A smoother experience from invite to final move.</p></div></div><div className="feature-grid">{features.map((feature) => <div className="feature-card" key={feature.title}><span className="feature-icon">{feature.icon}</span><h3>{feature.title}</h3><p>{feature.text}</p></div>)}</div></div></section>

      <section className="cta-section page-container"><div className="cta-panel"><div className="cta-decoration">✦</div><div><span className="eyebrow">YOUR TABLE IS WAITING</span><h2>Make room for one more.</h2><p>Create your free account and get your game night together.</p></div><Link to="/register" className="btn btn-light btn-lg">Join BoardConnect <ArrowRight size={17} /></Link></div></section>
    </>
  );
}
