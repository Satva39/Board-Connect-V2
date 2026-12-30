import { Link } from 'react-router-dom';
import { ArrowLeft, Banknote, BookOpen, Building2, Landmark, ShieldCheck, Trophy, Users } from 'lucide-react';
import { BUSINESS_BOARD, BUSINESS_EVENT_CARDS, BUSINESS_GROUPS } from '@boardconnect/shared';
import './business-rulebook.css';

function boardCell(index) {
  if (index === 0) return { row: 10, col: 10 };
  if (index <= 9) return { row: 10 - index, col: 10 };
  if (index === 10) return { row: 0, col: 10 };
  if (index <= 19) return { row: 0, col: 20 - index };
  if (index === 20) return { row: 0, col: 0 };
  if (index <= 29) return { row: index - 20, col: 0 };
  if (index === 30) return { row: 10, col: 0 };
  return { row: 10, col: index - 30 };
}

function BoardDiagram() {
  const cells = new Map(BUSINESS_BOARD.map((space) => {
    const point = boardCell(space.index);
    return [`${point.row}:${point.col}`, space];
  }));
  return <div className="business-rule-board" role="img" aria-label="Forty-space square loop. Movement begins at Launch Square and proceeds clockwise around the perimeter.">
    {Array.from({ length: 121 }, (_, index) => {
      const row = Math.floor(index / 11);
      const col = index % 11;
      const space = cells.get(`${row}:${col}`);
      return <div key={index} className={`business-rule-board-cell ${space ? `cat-${space.category}` : row > 1 && row < 9 && col > 1 && col < 9 ? 'board-center' : 'board-void'}`}>
        {space ? <><small>{space.index + 1}</small><strong>{space.displayName}</strong><span>{space.purchasePrice ? `${space.purchasePrice} BC` : space.category}</span></> : row === 5 && col === 5 ? <><b>BUSINESS</b><small>Move clockwise ↻</small></> : null}
      </div>;
    })}
  </div>;
}

const categoryGuides = [
  ['start', 'Launch Square', 'Collect 200 BoardCoins every time your token passes or lands on it.'],
  ['district', 'Districts', 'Buy, collect rent, complete colour groups and develop up to a Landmark.'],
  ['transport', 'Transport', 'Four purchasable links; rent increases according to the owner’s total transport count.'],
  ['service', 'Services', 'Two purchasable utilities; rent is the latest dice total multiplied by the owned-service rate.'],
  ['event', 'Events', 'Draw a server-shuffled card. Cash, movement, bonus and skip effects are resolved by the server.'],
  ['fee', 'Fees', 'Pay the printed BoardCoin fee to the Central Bank.'],
  ['grant', 'Grant Square', 'Collect 100 BoardCoins from the Central Bank.'],
  ['rest', 'Rest Stop', 'Normally a quiet square. Three consecutive doubles send the player here and end the turn.'],
  ['free', 'Market Plaza', 'A neutral square with no payment or reward.'],
];

export default function BusinessRulebook({ game }) {
  const districtSpaces = BUSINESS_BOARD.filter((space) => space.category === 'district');
  return <div className="page-container page-section rulebook-page business-rulebook">
    <Link to="/how-to-play" className="back-link"><ArrowLeft size={16} /> All guides</Link>
    <header className="rulebook-header art-gold"><span className="rulebook-header-emoji">🏦</span><div><span className="eyebrow">BOARD CONNECT RULEBOOK · RULESET 1.0</span><h1>{game.name}</h1><p>2–8 players · Portfolio building, auctions and negotiation</p></div><span className="guide-status">Playable</span></header>

    <div className="business-rule-intro">
      <article><Users /><strong>Players</strong><p>2–8 human players, bots or a mixture. Room seats define the turn order.</p></article>
      <article><Banknote /><strong>Starting funds</strong><p>1,500 BoardCoins per seat. BoardCoins are fictional, non-transferable outside the match and have no cash value.</p></article>
      <article><Trophy /><strong>Objective</strong><p>Remain the last solvent participant, or lead the net-worth ranking when the round limit ends.</p></article>
      <article><BookOpen /><strong>Ruleset</strong><p>BoardConnect Business Ruleset v1.0 is an original social-game ruleset, not a claim that one local or commercial edition is universal.</p></article>
    </div>

    <section className="business-rule-section">
      <h2>1. Board and movement</h2>
      <p>The board has 40 spaces around one square loop. Start at Launch Square and move clockwise. Dice are rolled by the server; clients send a roll request and never supply a dice result. The server stores the shuffled event-deck order and reveals a card only when it is drawn.</p>
      <BoardDiagram />
      <div className="business-rule-legend"><span>District</span><span>Transport / service</span><span>Event</span><span>Fee</span><span>Special square</span></div>
      <div className="business-category-grid">{categoryGuides.map(([category, title, description]) => <article key={category}><span className={`business-category-swatch cat-${category}`} /><div><strong>{title}</strong><p>{description}</p></div></article>)}</div>
    </section>

    <section className="business-rule-section">
      <h2>2. All 40 spaces</h2>
      <p>Names, categories and prices below are the single Ruleset v1.0 board definition used by the server and board view.</p>
      <div className="business-space-table-wrap"><table className="business-space-table"><thead><tr><th>#</th><th>Space</th><th>Category</th><th>Price / effect</th><th>Base rent</th><th>Development</th><th>Group</th></tr></thead><tbody>{BUSINESS_BOARD.map((space) => <tr key={space.id}><td>{space.index + 1}</td><td>{space.displayName}</td><td>{space.category}</td><td>{space.purchasePrice ? `${space.purchasePrice} BC` : space.fee ? `Pay ${space.fee} BC` : space.grant ? `Collect ${space.grant} BC` : space.salary ? `Collect ${space.salary} BC` : '—'}</td><td>{space.category === 'district' ? `${space.baseRent} BC` : space.category === 'transport' ? '25–200 BC' : space.category === 'service' ? '4×–10× dice' : '—'}</td><td>{space.category === 'district' ? `${space.developmentCost} BC / level` : '—'}</td><td>{space.group ? BUSINESS_GROUPS[space.group]?.label ?? space.group : '—'}</td></tr>)}</tbody></table></div>
      <div className="business-group-catalog"><h3>Colour groups and development costs</h3>{Object.entries(BUSINESS_GROUPS).map(([key, group]) => <article key={key}><span style={{ background: group.colour }} /><div><strong>{group.label}</strong><small>{group.spaces.map((id) => BUSINESS_BOARD.find((space) => space.id === id)?.displayName).join(' · ')}</small></div><b>{group.developmentCost} BC / level</b></article>)}</div>
      <p className="business-rule-note">The 22 districts are shown above. Each group’s rent and development schedule is shared by every district in that group.</p>
    </section>

    <section className="business-rule-section">
      <h2>3. Turn sequence and doubles</h2>
      <ol>
        <li>The first active seat is selected from the room’s seat order. A normal turn begins with a server-generated roll of two six-sided dice.</li>
        <li>Move clockwise by the total. Passing or landing on Launch Square grants 200 BoardCoins once for each pass.</li>
        <li>A double grants another roll after the current landing action has been resolved. A purchase, rent debt or fee debt is resolved before the bonus roll resumes.</li>
        <li>Three consecutive doubles in the same turn move the token directly to Rest Stop. The third roll does not trigger the square beneath that move and the turn ends.</li>
        <li>Landing effects are handled before the turn advances. The server saves each accepted action and owns the current seat, cash and match status.</li>
      </ol>
    </section>

    <section className="business-rule-section">
      <h2>4. Buying, auctions and rent</h2>
      <p>An unowned district, transport or service can be bought at its printed price by the landing player. If they decline, a 20-second ascending auction opens to all active solvent participants. The bid step is 10 BoardCoins. A new bid extends the closing time by five seconds, up to 45 seconds from auction opening. Equal bids are rejected; the first accepted highest bid therefore remains ahead. If there are no bids, the asset returns to the bank.</p>
      <p>Owned districts, transport and services charge rent to visitors. Base district rent is multiplied by the level schedule. Owning every district in a colour group doubles base rent before any development; this group multiplier applies only to undeveloped districts. Transport rent is 25 / 50 / 100 / 200 BoardCoins for owners of one / two / three / four transport links. Service rent is the dice total ×4 for one service or ×10 for both.</p>
    </section>

    <section className="business-rule-section">
      <h2>5. Development and mortgage</h2>
      <p>Development is allowed only after a player owns the complete colour group and none of its districts are mortgaged. Three upgrade levels lead to a final Landmark level. Every level costs the group’s printed development cost. Rent multipliers by level are ×1, ×2, ×3, ×5 and ×8. Development must be even: within a group, no district may be more than one level above another. A development sale returns 50% of its cost and must also preserve even development.</p>
      <p>A property mortgage pays 50% of its printed purchase price. The mortgage mark disables rent and prevents development. All development in a district’s colour group must be sold before any district in that group may be mortgaged. Redemption costs the mortgage value plus a 10% fee. Mortgage and redemption values are whole BoardCoins.</p>
      <div className="business-level-table"><div><b>Level</b><b>Display</b><b>Rent multiplier</b></div>{['Undeveloped', 'Upgrade I', 'Upgrade II', 'Upgrade III', 'Landmark'].map((label, index) => <div key={label}><span>{index}</span><span>{label}</span><strong>×{[1, 2, 3, 5, 8][index]}</strong></div>)}</div>
    </section>

    <section className="business-rule-section">
      <h2>6. Fees, events and money</h2>
      <p>Fee spaces are paid to the Central Bank; Grant Square awards 100 BoardCoins. Event cards are drawn from a server-shuffled deck and the deck is reshuffled when exhausted. Any forward or backward event move that passes or lands on Launch Square awards 200 BoardCoins once per pass. Landing effects at the destination are then applied, except that another event card is not chained.</p><h3>Event deck · all original cards</h3><div className="business-space-table-wrap"><table className="business-space-table"><thead><tr><th>Card</th><th>Card wording and effect</th></tr></thead><tbody>{BUSINESS_EVENT_CARDS.map((card) => <tr key={card.id}><td>{card.title}</td><td>{card.text}</td></tr>)}</tbody></table></div>
      <p>All balances are non-negative integer BoardCoins. No real-money deposits, entry fees, betting, cash-out or real-money rewards exist. The Central Bank holds a finite 1,000,000,000 BoardCoin inventory; it cannot issue money it does not have.</p>
      <div className="business-transaction-diagram" aria-label="Transaction validation flow"><div><Landmark /><strong>Player intent</strong><small>Buy / bid / pay / trade</small></div><i>→</i><div><ShieldCheck /><strong>Server validation</strong><small>Seat, funds, rules and version</small></div><i>→</i><div><Banknote /><strong>Atomic save</strong><small>Balance and asset ledger</small></div></div>
    </section>

    <section className="business-rule-section">
      <h2>7. Debt, liquidation and bankruptcy</h2>
      <p>When a rent, fee or event debit cannot be paid immediately, the debtor enters the debt phase. The player may sell development evenly and/or mortgage eligible assets, then submit payment. Reserved cash and properties in pending trades cannot be spent or sold. The engine rejects a negative balance and will not accept bankruptcy while permitted liquidation can still cover the debt.</p>
      <p>When no permitted liquidation can satisfy the amount, bankruptcy transfers the player’s remaining cash and assets to the creditor if the creditor is an active player. Otherwise the assets return to the bank and remaining cash goes to the bank. The participant is marked out, their pending trades are cancelled and turn order advances. If only one solvent participant remains, they win.</p>
    </section>

    <section className="business-rule-section">
      <h2>8. Trades</h2>
      <p>A trade may exchange owned properties and whole BoardCoins between two active players. Creating an offer is the proposer’s acceptance; the recipient must accept before the exchange commits. Either participant may reject or cancel before completion. Offers expire after 45 seconds. While pending, offered/requested properties and the corresponding cash amounts are locked. Both parties, funds and property ownership are revalidated before a single atomic exchange. An expired or rejected offer unlocks all reserved items.</p>
      <div className="business-trade-diagram"><div><strong>Offer</strong><small>Assets + cash</small></div><span>↔</span><div><strong>Locks</strong><small>45-second expiry</small></div><span>↔</span><div><strong>Accept</strong><small>Atomic exchange</small></div></div>
    </section>

    <section className="business-rule-section">
      <h2>9. End of match and tie-breaks</h2>
      <p>The match ends when one active solvent participant remains. The default limit is 60 full rounds. The host may choose 30, 60, 90, 120 or 200 rounds before the match starts. When the limit is reached, the server ranks active players by the following order:</p>
      <ol><li>Highest net worth: cash + asset book value + development value − pending debt.</li><li>Highest remaining cash.</li><li>Highest number of owned assets.</li><li>Lowest original seat number.</li></ol>
      <p>The server computes and stores the final ranking and winner; the browser cannot claim a result.</p>
    </section>

    <section className="business-rule-section">
      <h2>10. Worked examples</h2>
      <div className="business-example-grid">
        <article><strong>Example A · passing Start</strong><p>A token is at space 38 and rolls a total of 4. It passes Launch Square once and lands on space 2. The player receives 200 BoardCoins, then resolves the event effect on space 2.</p></article>
        <article><strong>Example B · complete group</strong><p>A player owns both Ember districts. Ember Lane’s undeveloped base rent of 2 becomes 4 BoardCoins. One Upgrade I changes it to 4 ×2 = 8 BoardCoins; the group bonus no longer stacks on a developed district.</p></article>
        <article><strong>Example C · mortgage</strong><p>A 60-BoardCoin district pays 30 BoardCoins when mortgaged. It charges no rent while mortgaged. Redeeming it costs 30 plus 10% (3), for a total of 33 BoardCoins.</p></article>
        <article><strong>Example D · trade</strong><p>Player A offers a district and 40 BoardCoins for Player B’s district. Both assets and the 40 BoardCoins are locked. The server transfers cash and ownership only after Player B accepts and both sides still qualify.</p></article>
      </div>
    </section>

    <footer className="business-rule-footer"><Building2 /><div><strong>BoardConnect Business Ruleset v1.0</strong><p>All spaces, district names, event cards and presentation are original to BoardConnect.</p></div></footer>
  </div>;
}
