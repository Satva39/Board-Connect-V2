import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, Trophy, Users } from 'lucide-react';
import { BOARD_LINKS } from './boardView.js';

function Diagram() {
  const numbers = Array.from({ length: 10 }, (_, index) => Array.from({ length: 10 }, (_, col) => {
    const rowFromBottom = 9 - index;
    const offset = rowFromBottom % 2 === 0 ? col : 9 - col;
    return rowFromBottom * 10 + offset + 1;
  }));
  return <div className="snake-rule-diagram" role="img" aria-label="Ten by ten serpentine board, square 1 bottom left and square 100 top left">
    {numbers.flat().map((number) => <span className={`${number === 1 ? 'start' : ''} ${number === 100 ? 'finish' : ''}`} key={number}>{number}</span>)}
  </div>;
}

export default function SnakeLaddersRulebook({ game }) {
  return <div className="page-container page-section rulebook-page snake-rulebook">
    <Link to="/how-to-play" className="back-link"><ArrowLeft size={16} /> All guides</Link>
    <header className="rulebook-header art-mint"><span className="rulebook-header-emoji">🪜</span><div><span className="eyebrow">BOARD CONNECT RULEBOOK · RULESET 1.0</span><h1>{game.name}</h1><p>2–8 players · A race of luck, ladders and snakes</p></div><span className="guide-status">Playable</span></header>
    <div className="rulebook-content">
      <div className="rulebook-intro-grid">
        <article className="rulebook-intro-card"><Users /><strong>Players</strong><p>2 to 8 human players and/or bots. Room seats stay in their original turn order.</p></article>
        <article className="rulebook-intro-card"><BookOpen /><strong>Objective</strong><p>Reach square 100 as early as you can. Play continues until only one player is left, who is the loser.</p></article>
        <article className="rulebook-intro-card"><Trophy /><strong>Winning</strong><p>You must land on exactly 100. A roll beyond 100 leaves your token where it is.</p></article>
      </div>

      <section className="snake-rule-section"><h2>1. Board layout and setup</h2><p>The board has 100 numbered squares in a serpentine path. Square 1 is at the bottom-left; the numbering runs left-to-right along the bottom row, then right-to-left on the row above it, alternating up to square 100 at the top-left. The start is off-board at position 0.</p><Diagram /><div className="snake-rule-legend"><span><i className="ladder" /> Ladder: climb upward</span><span><i className="snake" /> Snake: slide downward</span><span><i className="start" /> Start: square 1</span><span><i className="finish" /> Finish: square 100</span></div><p>Each player has one distinct token. Every token starts at position 0, outside the numbered squares. A match stores its exact board and rules configuration at the moment it begins.</p></section>

      <section className="snake-rule-section"><h2>2. Turn sequence</h2><ol><li>The active player selects <strong>Roll dice</strong>. The browser sends only a roll intent; the server rolls 1 to 6 using the odds described in section 7.</li><li>From position 0, the roll moves the token to that numbered square. After entering the board, add the roll to the player&apos;s current square.</li><li>If the landing square is a ladder&apos;s lower endpoint, the token climbs to the upper endpoint. If it is a snake&apos;s head, the token slides to its tail.</li><li>Only one ladder or snake is resolved per roll. The destination does not trigger another connection.</li><li>Once the move is accepted and saved by the server, the next active seat takes its turn. Other players cannot submit a roll on the active player&apos;s behalf.</li></ol></section>

      <section className="snake-rule-section"><h2>3. Fixed BoardConnect connections</h2><p>All matches use these exact connections. A room setting change cannot alter a match that has already started.</p><div className="snake-connection-tables"><div><h3>Ladders</h3><div className="snake-connection-list">{BOARD_LINKS.ladders.map(({ from, to }) => <span key={from}><b>{from}</b><span>↑</span><b>{to}</b></span>)}</div></div><div><h3>Snakes</h3><div className="snake-connection-list">{BOARD_LINKS.snakes.map(({ from, to }) => <span key={from}><b>{from}</b><span>↓</span><b>{to}</b></span>)}</div></div></div></section>

      <section className="snake-rule-section"><h2>4. Finishing and edge cases</h2><ul><li><strong>Exact finish:</strong> the token finishes only when its final position is exactly 100. Finished players take no more turns.</li><li><strong>Overshoot:</strong> if the roll would move beyond 100, the token remains on its current square and the turn ends.</li><li><strong>Immediate win:</strong> reaching 100 ends the match immediately. No later player receives another turn.</li><li><strong>Six:</strong> a six does not grant an extra turn by default.</li><li><strong>Collisions:</strong> multiple tokens may share a square. They do not block one another and have no collision penalty.</li><li><strong>Elimination:</strong> no player is eliminated from the match.</li><li><strong>Reconnection:</strong> disconnected players keep their seat. Rejoining restores their persisted position, last roll, turn order and move log.</li></ul></section>

      <section className="snake-rule-section"><h2>5. Optional host rule: extra turn on six</h2><p>This is an optional house rule, disabled by default. Before starting, the host may enable <strong>Extra turn on a six</strong> in the room settings. When enabled, rolling a six grants the same player another roll. To prevent an unlimited turn, the player may roll at most five times before the turn passes to the next seat. A win always ends the match immediately, including on a bonus roll.</p><p>The selected setting is copied into the saved match when it starts and cannot be changed mid-match.</p></section>

      <section className="snake-rule-section"><h2>6. Move examples</h2><div className="snake-example-grid"><article><small>EXAMPLE A · LADDER</small><strong>Roll 1 from square 2</strong><p>The player lands on square 3 and climbs the ladder to square 22. The move ends at 22; no second connection is checked.</p><span className="snake-example-path">2 → 3 → 22</span></article><article><small>EXAMPLE B · SNAKE</small><strong>Roll 1 from square 16</strong><p>The player lands on square 17 and slides down to square 4. The next turn passes normally.</p><span className="snake-example-path">16 → 17 → 4</span></article><article><small>EXAMPLE C · OVERSHOOT</small><strong>Roll 4 from square 98</strong><p>The move would exceed 100, so the player stays on square 98 and the turn ends.</p><span className="snake-example-path">98 + 4 → 98</span></article><article><small>EXAMPLE D · EXACT FINISH</small><strong>Roll 2 from square 98</strong><p>The player lands on square 100 and wins the match immediately.</p><span className="snake-example-path">98 → 100 · WIN</span></article></div></section>

      <section className="snake-rule-section"><h2>7. Bots and fair play</h2><p>Dice are adjusted, not purely random. Without bots, every player has the same odds, with fewer snake bites and slightly more ladders. With bots, Easy and Medium favour human players, while Hard and Impossible favour the bots. A snake that has already bitten you is much less likely to bite you again.</p></section>
      <div className="rulebook-notice"><BookOpen size={20} /><div><strong>BoardConnect ruleset v1.0</strong><p>These are the platform&apos;s defined defaults. They are not a claim that every commercial or traditional edition of Snake &amp; Ladders uses identical rules.</p></div></div>
    </div>
  </div>;
}
