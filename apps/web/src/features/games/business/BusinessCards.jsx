import { useRef } from 'react';
import { BUSINESS_BOARD, BUSINESS_GROUPS, BUSINESS_EVENT_CARDS } from '@boardconnect/shared';

const money = (value) => `${value.toLocaleString()} BC`;
const RENT_LABELS = ['Rent', 'Rent with colour set', 'Rent with 1 house', 'Rent with 2 houses', 'Rent with 3 houses', 'Rent with 4 houses', 'Rent with hotel'];

export function PropertyCard({ space, state, onClose, children }) {
  const district = space.category === 'district';
  const rows = district
    ? [space.baseRent, space.baseRent * 2, ...space.development.rentMultipliers.slice(1).map((m) => space.baseRent * m)].map((rent, i) => [RENT_LABELS[i], money(rent)])
    : space.category === 'transport'
      ? space.rentByOwnedCount.slice(1).map((rent, i) => [`${i + 1} monument${i ? 's' : ''} owned`, money(rent)])
      : space.fee ? [['Pay', money(space.fee)]] : [];
  const owner = state.players.find((p) => p.memberId === state.assets?.[space.id]?.ownerMemberId);
  return <div className="biz-card-back" onClick={onClose}>
    <div className="biz-card" role="dialog" aria-label={space.displayName} onClick={(event) => event.stopPropagation()}>
      <div className="biz-card-top" style={{ background: district ? BUSINESS_GROUPS[space.group].colour : '#f2b01e' }} />
      <h3>{space.displayName}</h3>
      <dl>
        {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {district && <div><dt>House cost</dt><dd>{money(space.developmentCost)}</dd></div>}
        {space.purchasePrice && <div><dt>Price</dt><dd>{money(space.purchasePrice)}</dd></div>}
        {owner && <div><dt>Owner</dt><dd>{owner.displayName}</dd></div>}
      </dl>
      <footer>{children}<button type="button" onClick={onClose}>Close</button></footer>
    </div>
  </div>;
}

const RULES = [['doubleSet', 'x2 rent on full sets', true], ['auction', 'Auction skipped property', true], ['noRentInJail', 'No rent while owner is on Jail', false], ['mortgage', 'Mortgage', true], ['evenBuild', 'Even build', true], ['randomOrder', 'Randomize player order', false]];

export function RulesPanel({ state, userId, busy, onChange }) {
  const host = state.players.filter((p) => !p.isBot).sort((a, b) => a.seatNumber - b.seatNumber)[0];
  if (state.lastDice || host?.userId !== userId) return null;
  return <fieldset className="biz-rules" disabled={busy}>
    <legend>Game settings</legend>
    <label>Starting cash
      <select value={state.rules.initialCash} onChange={(event) => onChange({ startingCash: Number(event.target.value) })}>
        {[1000, 1500, 2000, 2500, 3000].map((value) => <option key={value} value={value}>{money(value)}</option>)}
      </select>
    </label>
    {RULES.map(([key, label, fallback]) => <label key={key}>{label}<input type="checkbox" checked={state.rules[key] ?? fallback} onChange={(event) => onChange({ [key]: event.target.checked })} /></label>)}
  </fieldset>;
}

export function ChanceFlip({ state }) {
  // Only cards drawn after this screen opened are announced.
  const opened = useRef(state.eventHistory?.at(-1)?.timestamp);
  const last = state.eventHistory?.at(-1);
  const card = BUSINESS_EVENT_CARDS.find((entry) => entry.id === last?.cardId);
  if (!card || last.timestamp === opened.current) return null;
  return <div key={last.timestamp} className="biz-chance" role="status"><strong>{card.title}</strong><p>{card.text}</p></div>;
}
