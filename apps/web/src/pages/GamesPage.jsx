import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { motion } from 'motion/react';
import { GAME_CATALOG } from '@boardconnect/shared';
import GameCard from '../components/GameCard.jsx';

const categories = ['All games', 'Classic', 'Strategy', 'Party', 'Cards'];
export default function GamesPage() {
  const [category, setCategory] = useState('All games');
  const [search, setSearch] = useState('');
  const games = useMemo(() => GAME_CATALOG.filter((game) => (category === 'All games' || game.category === category) && `${game.name} ${game.summary}`.toLowerCase().includes(search.toLowerCase())), [category, search]);
  return <div className="page-container page-section"><div className="page-heading"><span className="eyebrow">THE GAME LIBRARY</span><h1>Choose your next favourite.</h1><p>Explore the collection, find the right game for your group, and get a room ready.</p></div><div className="library-toolbar"><div className="category-tabs">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={category === item ? 'category-tab selected' : 'category-tab'}>{item}</button>)}</div><label className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a game…" /></label></div><div className="game-grid">{games.map((game, index) => <motion.div key={game.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.18) }}><GameCard game={game} /></motion.div>)}</div>{!games.length ? <div className="no-results">No games match that search. Try another name or category.</div> : null}</div>;
}
