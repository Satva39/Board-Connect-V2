import { useEffect, useRef, useState } from 'react';
import { BUSINESS_BOARD, BUSINESS_GROUPS } from '@boardconnect/shared';

const nameOf = (id) => BUSINESS_BOARD.find((space) => space.id === id)?.displayName ?? '';
const SAY = {
  ROLL_DICE: (e) => `rolled ${e.total}`, BUY_ASSET: (e) => `bought ${nameOf(e.spaceId)}`,
  RENT_PAID: (e) => `paid ${e.amount} rent at ${nameOf(e.spaceId)}`, DEVELOPMENT_BUILT: (e) => `built on ${nameOf(e.spaceId)}`,
  EVENT_DRAWN: (e) => `drew ${e.title}`, START_SALARY: (e) => `collected ${e.amount} at Start`, AUCTION_WON: (e) => `won ${nameOf(e.spaceId)}`,
};
const key = (card) => `${card.timestamp}-${card.cardId}-${card.memberId}`;

export function PlayerRail({ state, userId }) {
  return <section className="business-players-strip" aria-label="Player balances">
    {state.players.map((p) => {
      const owned = BUSINESS_BOARD.filter((space) => state.assets[space.id]?.ownerMemberId === p.memberId);
      return <article key={p.memberId} style={{ '--token': p.tokenColour }} className={`biz-seat ${p.memberId === state.currentTurnMemberId ? 'active' : ''} ${p.status !== 'active' ? 'out' : ''}`}>
        <span className="biz-avatar">{p.seatNumber}</span>
        <span className="biz-seat-name">{p.userId === userId ? 'You' : p.displayName}{p.isBot && <em>BOT</em>}</span>
        <strong>{p.status === 'active' ? `${p.cash.toLocaleString()} BC` : 'Bankrupt'}</strong>
        <span className="biz-pips" aria-label={`${owned.length} assets`}>{owned.map((space) => <i key={space.id} title={space.displayName} style={{ background: BUSINESS_GROUPS[space.group]?.colour ?? '#f2b01e' }} />)}</span>
      </article>;
    })}
  </section>;
}

export function CenterActions({ state, myId, busy, perform }) {
  const current = state.players.find((p) => p.memberId === state.currentTurnMemberId);
  const offer = state.phase === 'purchase' && state.pendingPurchase?.memberId === myId ? state.pendingPurchase : null;
  const news = state.actionHistory.filter((entry) => SAY[entry.type]).slice(-3).reverse();
  return <>
    <p className="biz-banner">{current?.memberId === myId ? 'Your turn' : current ? `${current.displayName} is playing…` : 'Match complete'}</p>
    {offer && <div className="biz-offer">
      <button type="button" disabled={busy} onClick={() => perform('BUY_ASSET')}>Buy {nameOf(offer.spaceId)} · {offer.price}</button>
      <button type="button" className="ghost" disabled={busy} onClick={() => perform('DECLINE_PURCHASE')}>Skip</button>
    </div>}
    <ul className="biz-ticker">{news.map((entry) => <li key={entry.id}><b>{entry.displayName}</b> {SAY[entry.type](entry)}</li>)}</ul>
  </>;
}

/** Every Chance card waits its turn. Yours stays until you close it; others stay for 9 seconds. */
export function ChanceModal({ state, myId }) {
  const [queue, setQueue] = useState([]);
  const seen = useRef(new Set((state.eventHistory ?? []).map(key)));
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    for (const card of state.eventHistory ?? []) {
      if (seen.current.has(key(card))) continue;
      seen.current.add(key(card));
      // wait for the pawn to reach the Chance square
      timers.current.push(setTimeout(() => setQueue((all) => [...all, card].slice(-4)), 2000));
    }
  }, [state.eventHistory]);
  const card = queue[0];
  const mine = card?.memberId === myId;
  const close = () => setQueue((all) => all.slice(1));
  useEffect(() => {
    if (!card || mine) return undefined;
    const timer = setTimeout(close, 9000);
    return () => clearTimeout(timer);
  }, [card, mine]);
  const last = state.eventHistory?.at(-1);
  if (!card) return last ? <button type="button" className="biz-last-card" onClick={() => setQueue([last])}>? Last card</button> : null;
  return <div className={`biz-chance-wrap ${mine ? 'mine' : ''}`}>
    <div key={key(card)} className="biz-chance" role={mine ? 'dialog' : 'status'} aria-label="Chance card">
      <span className="biz-chance-mark">?</span>
      <small>{mine ? 'Your Chance card' : `${state.players.find((p) => p.memberId === card.memberId)?.displayName ?? 'A player'} drew`}</small>
      <h3>{card.title}</h3>
      <p>{card.text}</p>
      <button type="button" onClick={close}>Got it</button>
      {!mine && <i className="biz-timer" />}
    </div>
  </div>;
}
