import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Howl } from 'howler';
import { ArrowLeft, Banknote, Building2, Clock3, Handshake, History, Landmark, Layers3, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { BUSINESS_BOARD, BUSINESS_GROUPS } from '@boardconnect/shared';
import { apiRequest } from '../../../lib/api.js';
import BusinessBoard3D from './BusinessBoard3D.jsx';
import './business.css';
import './business3d.css';
import { PropertyCard, RulesPanel, ChanceFlip } from './BusinessCards.jsx';

const formatCoins = (value) => `${Number(value ?? 0).toLocaleString('en-IN')} BC`;
const DIE_PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const DIE_ROTATION = { 1: 'rotateX(0) rotateY(0)', 2: 'rotateY(-90deg)', 3: 'rotateX(-90deg)', 4: 'rotateX(90deg)', 5: 'rotateY(90deg)', 6: 'rotateY(180deg)' };

function BusinessDie({ value = 1, rolling = false }) {
  const faces = [{ value: 1, className: 'front' }, { value: 6, className: 'back' }, { value: 2, className: 'right' }, { value: 5, className: 'left' }, { value: 3, className: 'top' }, { value: 4, className: 'bottom' }];
  return <div className="business-die" aria-label={`Die showing ${value}`}>
    <div className={`business-die-cube ${rolling ? 'rolling' : ''}`} style={{ transform: rolling ? undefined : DIE_ROTATION[value] || DIE_ROTATION[1] }}>
      {faces.map((face) => <div className={`business-die-face ${face.className}`} key={face.className}>
        {Array.from({ length: 9 }, (_, index) => <span className={DIE_PIPS[face.value].includes(index) ? 'pip' : ''} key={index} />)}
      </div>)}
    </div>
  </div>;
}
const playerName = (state, id) => state?.players?.find((player) => player.memberId === id)?.displayName ?? 'Bank';
const getSpace = (state, id) => state?.board?.find((space) => space.id === id) ?? BUSINESS_BOARD.find((space) => space.id === id);

function spendableBoardCoins(state, memberId) {
  const player = state?.players?.find((entry) => entry.memberId === memberId);
  if (!player) return 0;
  const tradeLocks = (state.tradeOffers ?? []).filter((offer) => offer.status === 'pending')
    .reduce((sum, offer) => sum + (offer.fromMemberId === memberId ? offer.offer.cash : 0) + (offer.toMemberId === memberId ? offer.request.cash : 0), 0);
  const auctionLock = state.auction?.highestBidderId === memberId ? state.auction.highestBid : 0;
  return Math.max(0, player.cash - tradeLocks - auctionLock);
}

function rentEstimate(state, space) {
  const asset = state.assets?.[space.id];
  if (!asset || asset.mortgaged) return 0;
  if (space.category === 'district') {
    const level = Math.max(0, Math.min(4, asset.level ?? 0));
    const group = BUSINESS_GROUPS[space.group];
    const ownsGroup = group.spaces.every((id) => state.assets[id]?.ownerMemberId === asset.ownerMemberId);
    return space.baseRent * space.development.rentMultipliers[level] * (level === 0 && ownsGroup ? 2 : 1);
  }
  if (space.category === 'transport') {
    const owned = BUSINESS_BOARD.filter((entry) => entry.category === 'transport' && state.assets[entry.id]?.ownerMemberId === asset.ownerMemberId).length;
    return space.rentByOwnedCount[owned] ?? 0;
  }
  if (space.category === 'service') {
    const owned = BUSINESS_BOARD.filter((entry) => entry.category === 'service' && state.assets[entry.id]?.ownerMemberId === asset.ownerMemberId).length;
    return state.lastDiceTotal * (space.diceRentMultiplier[owned] ?? 0);
  }
  return 0;
}

export default function BusinessGame({ room, initialMatch, user, socket, connected }) {
  const queryClient = useQueryClient();
  const [match, setMatch] = useState(initialMatch);
  const [pending, setPending] = useState('');
  const [problem, setProblem] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedSpaceId, setSelectedSpaceId] = useState('ember-lane');
  const [activeTab, setActiveTab] = useState('assets');
  const [bidAmount, setBidAmount] = useState(10);
  const [tradeTarget, setTradeTarget] = useState('');
  const [offerCash, setOfferCash] = useState('0');
  const [requestCash, setRequestCash] = useState('0');
  const [offerProperties, setOfferProperties] = useState([]);
  const [requestProperties, setRequestProperties] = useState([]);
  const [cardOpen, setCardOpen] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [lastConfirmedAction, setLastConfirmedAction] = useState('');
  const latestVersionRef = useRef(Number(initialMatch?.state_version ?? 0));
  const submitRef = useRef(null);
  const soundsRef = useRef(null);
  const publicState = match?.public_state;
  const player = publicState?.players?.find((entry) => entry.userId === user?.id);
  const myTurn = Boolean(player && player.memberId === publicState?.currentTurnMemberId && player.status === 'active');
  const isOver = publicState?.status === 'completed';
  const selectedSpace = getSpace(publicState, selectedSpaceId) ?? BUSINESS_BOARD[0];
  const selectedAsset = publicState?.assets?.[selectedSpace.id];
  const myAssets = useMemo(() => BUSINESS_BOARD.filter((space) => publicState?.assets?.[space.id]?.ownerMemberId === player?.memberId), [publicState?.assets, player?.memberId]);
  const availableTargets = publicState?.players?.filter((entry) => entry.status === 'active' && entry.memberId !== player?.memberId) ?? [];
  const activeAuctionSpace = publicState?.auction ? getSpace(publicState, publicState.auction.spaceId) : null;
  const ownPendingTrade = publicState?.tradeOffers?.filter((offer) => offer.status === 'pending' && (offer.fromMemberId === player?.memberId || offer.toMemberId === player?.memberId)) ?? [];
  const tradeLockedSpaceIds = new Set((publicState?.tradeOffers ?? []).filter((offer) => offer.status === 'pending').flatMap((offer) => [...offer.offer.properties, ...offer.request.properties]));
  const spendableCash = spendableBoardCoins(publicState, player?.memberId);
  const auctionBidCredit = publicState?.auction?.highestBidderId === player?.memberId ? publicState.auction.highestBid : 0;
  const availableForBid = spendableCash + auctionBidCredit;
  const selectedAssetIsTradeLocked = tradeLockedSpaceIds.has(selectedSpace.id);
  const timerSeconds = (timestamp) => Math.max(0, Math.ceil((new Date(timestamp).getTime() - clock) / 1000));

  const refreshSavedState = useCallback(async () => {
    const result = await apiRequest(`/games/${room.id}/state`);
    const version = Number(result.match.state_version);
    if (version >= latestVersionRef.current) {
      latestVersionRef.current = version;
      setMatch(result.match);
    }
    return result.match;
  }, [room.id]);

  const submitAction = useCallback(async (action, { silent = false } = {}) => {
    if (pending && !silent) return null;
    if (!silent) setPending(action.type);
    setProblem('');
    const payload = {
      roomId: room.id,
      clientActionId: crypto.randomUUID(),
      expectedVersion: latestVersionRef.current,
      action,
    };
    try {
      let result;
      if (socket?.connected) {
        result = await new Promise((resolve, reject) => {
          socket.timeout(12000).emit('game:action', payload, (error, response) => {
            if (error) return reject(new Error('The server did not confirm that action. Refresh the saved match and try again.'));
            if (!response?.ok) {
              const rejected = new Error(response?.message || 'The server rejected that action.');
              rejected.code = response?.error;
              rejected.latestVersion = response?.latestVersion;
              rejected.publicState = response?.publicState;
              return reject(rejected);
            }
            resolve(response.result);
          });
        });
      } else {
        result = await apiRequest(`/games/${room.id}/actions`, { method: 'POST', body: JSON.stringify(payload) });
      }
      const version = Number(result.stateVersion);
      if (version >= latestVersionRef.current) {
        latestVersionRef.current = version;
        setMatch({ game_id: 'business', public_state: result.publicState, state_version: version, updated_at: new Date().toISOString() });
      }
      setLastConfirmedAction(`${action.type}:${version}`);
      if (result.isComplete || result.publicState?.status === 'completed') queryClient.invalidateQueries({ queryKey: ['room', room.id] });
      return result;
    } catch (error) {
      if (error.code === 'STATE_VERSION_CONFLICT') {
        if (error.publicState) {
          const version = Number(error.latestVersion);
          if (version >= latestVersionRef.current) {
            latestVersionRef.current = version;
            setMatch((current) => ({ ...current, public_state: error.publicState, state_version: version }));
          }
        } else {
          await refreshSavedState();
        }
        if (!silent) setProblem('The match changed elsewhere. The latest saved state has been restored.');
      } else {
        if (!silent) setProblem(error.message || 'The action could not be completed.');
      }
      return null;
    } finally {
      if (!silent) setPending('');
    }
  }, [pending, room.id, socket, queryClient, refreshSavedState]);
  submitRef.current = submitAction;

  useEffect(() => {
    if (!socket) return undefined;
    const receive = (nextMatch) => {
      if (nextMatch?.game_id !== 'business') return;
      const version = Number(nextMatch.state_version);
      if (version > latestVersionRef.current) {
        latestVersionRef.current = version;
        setMatch(nextMatch);
        setProblem('');
      }
    };
    socket.on('game:state-updated', receive);
    return () => socket.off('game:state-updated', receive);
  }, [socket]);

  useEffect(() => {
    if (connected) void refreshSavedState().catch(() => {});
  }, [connected, refreshSavedState]);

  useEffect(() => {
    if (publicState?.phase === 'purchase' || publicState?.phase === 'auction' || publicState?.phase === 'debt') setActiveTab('assets');
    else if (publicState?.tradeOffers?.some((offer) => offer.status === 'pending' && offer.toMemberId === player?.memberId)) setActiveTab('trade');
  }, [publicState?.phase, publicState?.tradeOffers, player?.memberId]);

  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    soundsRef.current = {
      roll: new Howl({ src: ['/sounds/business-roll.wav'], volume: 0.36, preload: true }),
      coin: new Howl({ src: ['/sounds/business-coin.wav'], volume: 0.28, preload: true }),
      event: new Howl({ src: ['/sounds/business-event.wav'], volume: 0.3, preload: true }),
    };
    return () => {
      Object.values(soundsRef.current ?? {}).forEach((sound) => sound.unload());
      soundsRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!soundEnabled || !lastConfirmedAction || !soundsRef.current) return;
    const actionType = lastConfirmedAction.split(':')[0];
    const sound = actionType === 'ROLL_DICE' ? 'roll'
      : actionType.includes('TRADE') || actionType.includes('AUCTION') || actionType.includes('BUY') ? 'coin' : 'event';
    soundsRef.current[sound]?.play();
  }, [lastConfirmedAction, soundEnabled]);

  useEffect(() => {
    const expiries = [];
    if (publicState?.auction?.expiresAt) expiries.push(new Date(publicState.auction.expiresAt).getTime());
    publicState?.tradeOffers?.filter((offer) => offer.status === 'pending').forEach((offer) => expiries.push(new Date(offer.expiresAt).getTime()));
    if (!expiries.length || isOver) return undefined;
    const nextExpiry = Math.min(...expiries);
    const delay = Math.max(100, nextExpiry - Date.now() + 150);
    const timer = window.setTimeout(async () => {
      try {
        const fresh = await refreshSavedState();
        const state = fresh?.public_state;
        if (state?.auction && new Date(state.auction.expiresAt).getTime() <= Date.now()) {
          await submitRef.current?.({ type: 'RESOLVE_AUCTION' }, { silent: true });
        }
        const expiredTrades = state?.tradeOffers?.some((offer) => offer.status === 'pending' && new Date(offer.expiresAt).getTime() <= Date.now());
        if (expiredTrades) await submitRef.current?.({ type: 'EXPIRE_TRADES' }, { silent: true });
      } catch { /* Reconnect refresh will restore and process overdue timers. */ }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [publicState?.auction?.expiresAt, publicState?.tradeOffers, isOver, refreshSavedState]);

  // Bring buy, auction and debt decisions into view as soon as they start.
  useEffect(() => {
    if (['purchase', 'auction', 'debt'].includes(publicState?.phase)) setActiveTab('assets');
  }, [publicState?.phase]);

  const perform = (type, extra = {}) => submitAction({ type, ...extra });
  const toggleProperty = (list, setList, id) => setList((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);
  const owner = selectedAsset?.ownerMemberId ? publicState?.players?.find((entry) => entry.memberId === selectedAsset.ownerMemberId) : null;
  const canDevelop = Boolean(myTurn && publicState?.phase === 'roll' && selectedSpace.category === 'district' && selectedAsset?.ownerMemberId === player?.memberId);
  const rent = rentEstimate(publicState ?? { assets: {} }, selectedSpace);
  const actionLog = [...(publicState?.actionHistory ?? [])].reverse();

  if (!publicState) return <div className="business-game-loading">Restoring the saved Business match…</div>;

  return <main className="business-game biz3d" data-testid="business-game">
    <header className="business-game-topbar">
      <Link to={`/rooms/${room.id}`} className="business-back" aria-label="Back to room"><ArrowLeft size={19} /></Link>
      <div className="business-brand"><span className="business-mark"><Landmark size={19} /></span><div><strong>BUSINESS</strong><small>BoardConnect Ruleset v1.0</small></div></div>
      <div className="business-turn-status" role="status">
        <span className={`business-connection ${connected ? 'online' : 'offline'}`} />
        {isOver ? 'Match complete' : !connected ? 'Reconnecting · saved play available' : myTurn ? `Your turn · Round ${publicState.round}` : `${playerName(publicState, publicState.currentTurnMemberId)} · Round ${publicState.round}`}
      </div>
      <button type="button" className="business-icon-button" onClick={() => setSoundEnabled((value) => !value)} aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}>
        {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
    </header>

    <section className="business-players-strip" aria-label="Player balances">
      {publicState.players.map((entry) => <div key={entry.memberId} className={`business-player-chip ${entry.memberId === publicState.currentTurnMemberId ? 'active' : ''} ${entry.status !== 'active' ? 'bankrupt' : ''}`}>
        <span className="business-player-dot" style={{ background: entry.tokenColour }} />
        <span className="business-player-chip-name">{entry.userId === user?.id ? 'You' : entry.displayName}</span>
        <strong>{formatCoins(entry.cash)}</strong>
        <small>{entry.status === 'active' ? `${BUSINESS_BOARD.filter((space) => publicState.assets[space.id]?.ownerMemberId === entry.memberId).length} assets` : 'Bankrupt'}</small>
      </div>)}
    </section>

    {problem && <div className="business-problem" role="alert">{problem}<button type="button" onClick={() => setProblem('')}>Dismiss</button></div>}

    <nav className="business-mobile-tabs" aria-label="Game panels">
      {[
        ['assets', 'Assets'], ['trade', 'Trade'], ['log', 'Activity'],
      ].map(([key, label]) => <button key={key} type="button" className={activeTab === key ? 'selected' : ''} onClick={() => setActiveTab(key)}>{label}</button>)}
    </nav>

    <div className="business-layout">
      <aside className={`business-panel business-left-panel ${activeTab === 'players' ? 'mobile-visible' : ''}`}>
        <div className="business-panel-heading"><h2>Players & bank</h2><span>Round {publicState.round}/{publicState.rules.roundLimit}</span></div>
        {publicState.players.map((entry) => {
          const assetsOwned = BUSINESS_BOARD.filter((space) => publicState.assets[space.id]?.ownerMemberId === entry.memberId);
          return <article key={entry.memberId} className={`business-seat-card ${entry.memberId === publicState.currentTurnMemberId ? 'is-turn' : ''}`}>
            <span className="business-seat-token" style={{ background: entry.tokenColour }}>{entry.seatNumber}</span>
            <div className="business-seat-detail"><strong>{entry.userId === user?.id ? 'You' : entry.displayName}</strong><small>{entry.isBot ? `${entry.botDifficulty} bot` : 'Human'} · {assetsOwned.length} assets</small></div>
            <strong className="business-seat-cash">{formatCoins(entry.cash)}</strong>
            {entry.skipTurns > 0 && <small className="business-skip-tag">Skip queued</small>}
            {entry.status !== 'active' && <small className="business-bankrupt-tag">Bankrupt</small>}
          </article>;
        })}
        <div className="business-bank-card">
          <div><span className="business-bank-icon"><Banknote size={17} /></span><strong>Central Bank</strong></div>
          <strong>{formatCoins(publicState.bank.coins)}</strong>
          <small>Game-only currency · no cash value</small>
        </div>
      </aside>

      <section className="business-board-column">
        <div className="business-board-caption"><span><Layers3 size={15} /> 40-space market board</span><span>Clockwise movement <b>↻</b></span></div>
        <BusinessBoard3D state={publicState} onSelectSpace={(id) => { setSelectedSpaceId(id); setCardOpen(true); }} />
        <div className="business-turn-tools">
          <div className="business-dice-result">
            <span>Last roll</span>
            <strong>{publicState.lastDice ? `${publicState.lastDice[0]} + ${publicState.lastDice[1]} = ${publicState.lastDiceTotal}` : '—'}</strong>
            {publicState.doublesCount > 0 && <small>{publicState.doublesCount} consecutive double(s)</small>}
          </div>
          <div key={publicState.actionHistory?.filter((entry) => entry.type === 'ROLL_DICE').at(-1)?.id} className="business-dice-cubes" aria-label="Last confirmed dice">
            <BusinessDie value={publicState.lastDice?.[0] ?? 1} rolling={pending === 'ROLL_DICE'} />
            <BusinessDie value={publicState.lastDice?.[1] ?? 1} rolling={pending === 'ROLL_DICE'} />
          </div>
          <button type="button" className="business-roll-button" disabled={!myTurn || publicState.phase !== 'roll' || Boolean(pending) || isOver || player?.status !== 'active'} onClick={() => perform('ROLL_DICE')}>
            {pending === 'ROLL_DICE' ? 'Rolling…' : 'Roll two dice'}
          </button>
          <small className="business-turn-hint">{myTurn ? (publicState.phase === 'roll' ? `Available ${formatCoins(spendableCash)} · Roll, manage assets or make a trade.` : `Resolve the ${publicState.phase} action to continue.`) : 'Waiting for the active seat.'}</small>
        </div>
        <div className="business-board-legend">
          <span><i className="legend-district" /> District</span><span><i className="legend-event" /> Event</span><span><i className="legend-transport" /> Transport / service</span><span><i className="legend-owner" /> Owned / mortgaged</span>
        </div>
      </section>

      <aside className={`business-panel business-right-panel ${['assets', 'trade', 'log'].includes(activeTab) ? 'mobile-visible' : ''}`}>
        {activeTab === 'trade' ? <>
          <div className="business-panel-heading"><h2><Handshake size={17} /> Trade desk</h2><span>{ownPendingTrade.length} pending</span></div>
          {ownPendingTrade.map((offer) => <article className="business-trade-card" key={offer.id}>
            <strong>{offer.fromMemberId === player?.memberId ? 'Your offer' : `${playerName(publicState, offer.fromMemberId)} offers`}</strong>
            <p>{formatCoins(offer.offer.cash)} + {offer.offer.properties.map((id) => getSpace(publicState, id)?.displayName).join(', ') || 'no assets'}</p>
            <small>For {formatCoins(offer.request.cash)} + {offer.request.properties.map((id) => getSpace(publicState, id)?.displayName).join(', ') || 'no assets'}</small>
            <small>Expires in {timerSeconds(offer.expiresAt)}s</small>
            {offer.toMemberId === player?.memberId && <div className="business-inline-actions"><button type="button" disabled={Boolean(pending)} onClick={() => perform('ACCEPT_TRADE', { tradeId: offer.id })}>Accept</button><button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('REJECT_TRADE', { tradeId: offer.id })}>Reject</button></div>}
            {offer.fromMemberId === player?.memberId && <button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('CANCEL_TRADE', { tradeId: offer.id })}>Cancel offer</button>}
          </article>)}
          <div className="business-trade-form">
            <strong>Create an offer</strong>
            <label>Trade with<select value={tradeTarget} onChange={(event) => setTradeTarget(event.target.value)}><option value="">Choose player</option>{availableTargets.map((entry) => <option value={entry.memberId} key={entry.memberId}>{entry.displayName}{entry.isBot ? ' · bot' : ''}</option>)}</select></label>
            <label>BoardCoins you offer<input type="number" min="0" step="1" value={offerCash} onChange={(event) => setOfferCash(event.target.value)} /></label>
            <label>BoardCoins you request<input type="number" min="0" step="1" value={requestCash} onChange={(event) => setRequestCash(event.target.value)} /></label>
            <details><summary>Properties you offer ({offerProperties.length})</summary>{myAssets.map((space) => <label className="business-check-option" key={space.id}><input type="checkbox" checked={offerProperties.includes(space.id)} onChange={() => toggleProperty(offerProperties, setOfferProperties, space.id)} />{space.displayName}</label>)}</details>
            <details><summary>Properties you request ({requestProperties.length})</summary>{BUSINESS_BOARD.filter((space) => space.purchasePrice !== null && publicState.assets[space.id]?.ownerMemberId === tradeTarget).map((space) => <label className="business-check-option" key={space.id}><input type="checkbox" checked={requestProperties.includes(space.id)} onChange={() => toggleProperty(requestProperties, setRequestProperties, space.id)} />{space.displayName}</label>)}</details>
            <button type="button" disabled={!tradeTarget || Boolean(pending) || (Number(offerCash) === 0 && Number(requestCash) === 0 && !offerProperties.length && !requestProperties.length)} onClick={async () => {
              const result = await perform('OFFER_TRADE', { toMemberId: tradeTarget, offer: { cash: Number(offerCash), properties: offerProperties }, request: { cash: Number(requestCash), properties: requestProperties } });
              if (result) { setOfferCash('0'); setRequestCash('0'); setOfferProperties([]); setRequestProperties([]); }
            }}>Send locked offer</button>
            <small>Both sides are locked until accepted, rejected, cancelled or expired (45 seconds).</small>
          </div>
        </> : activeTab === 'log' ? <>
          <div className="business-panel-heading"><h2><History size={17} /> Match activity</h2><span>{publicState.actionCount} actions</span></div>
          <div className="business-activity-list">{actionLog.map((entry) => <article key={`${entry.id}-${entry.type}`}><span>{entry.type.replaceAll('_', ' ')}</span><strong>{entry.displayName}</strong><small>{entry.spaceId ? getSpace(publicState, entry.spaceId)?.displayName : entry.title || entry.reason || ''}</small><time>{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></article>)}</div>
          {publicState.eventHistory.slice(-3).reverse().map((event) => <article className="business-event-card" key={`${event.cardId}-${event.timestamp}`}><span>EVENT CARD</span><strong>{event.title}</strong><p>{event.text}</p><small>Drawn by {playerName(publicState, event.memberId)}</small></article>)}
        </> : <>
          <div className="business-panel-heading"><h2><Building2 size={17} /> Asset desk</h2><span>{myAssets.length} owned</span></div>
          <RulesPanel state={publicState} userId={user?.id} busy={Boolean(pending)} onChange={(rules) => perform('SET_RULES', { rules })} />
          <label className="business-space-picker">Inspect board space<select value={selectedSpace.id} onChange={(event) => setSelectedSpaceId(event.target.value)}>{publicState.board.map((space) => <option value={space.id} key={space.id}>{space.index + 1}. {space.displayName}</option>)}</select></label>
          <article className="business-property-card">
            <div className={`business-property-band band-${selectedSpace.group || selectedSpace.category}`} />
            <div className="business-property-content"><span className="business-property-category">{selectedSpace.category}</span><h3>{selectedSpace.displayName}</h3>
              {selectedSpace.purchasePrice ? <><strong className="business-property-price">{formatCoins(selectedSpace.purchasePrice)}</strong><div className="business-property-stats"><span>Base rent <b>{formatCoins(selectedSpace.baseRent)}</b></span>{selectedSpace.category === 'district' && <span>Build cost <b>{formatCoins(selectedSpace.developmentCost)}</b></span>}<span>Current rent <b>{formatCoins(rent)}</b></span></div>
                {owner ? <div className="business-owner-line"><span className="business-player-dot" style={{ background: owner.tokenColour }} />Owned by {owner.displayName}{selectedAsset?.mortgaged ? ' · Mortgaged' : ''}{selectedSpace.category === 'district' && selectedAsset?.level > 0 ? ` · Level ${selectedAsset.level}/4` : ''}{selectedAssetIsTradeLocked ? ' · Trade locked' : ''}</div> : <div className="business-owner-line">Unowned · available to buy or auction</div>}
              </> : <p className="business-space-description">{selectedSpace.category === 'start' ? 'Collect 200 BoardCoins each time you pass or land here.' : selectedSpace.category === 'rest' ? 'A triple-double sends the active player here and ends their turn.' : selectedSpace.category === 'event' ? 'Draw one server-shuffled event card. Future cards are hidden.' : selectedSpace.category === 'fee' ? `Pay ${formatCoins(selectedSpace.fee)} to the bank.` : selectedSpace.category === 'grant' ? `Collect ${formatCoins(selectedSpace.grant)} from the bank.` : 'A safe pause in the market loop.'}</p>}
            </div>
          </article>
          {publicState.phase === 'purchase' && publicState.pendingPurchase?.memberId === player?.memberId && <div className="business-decision-card"><strong>Purchase opportunity</strong><p>Buy {getSpace(publicState, publicState.pendingPurchase.spaceId)?.displayName} for {formatCoins(publicState.pendingPurchase.price)}?</p><div className="business-inline-actions"><button type="button" disabled={Boolean(pending)} onClick={() => perform('BUY_ASSET')}>Buy asset</button><button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('DECLINE_PURCHASE')}>Decline · auction</button></div></div>}
          {publicState.phase === 'auction' && activeAuctionSpace && <div className="business-decision-card business-auction-card"><strong>Open auction · {activeAuctionSpace.displayName}</strong><span className="business-auction-time"><Clock3 size={14} /> {timerSeconds(publicState.auction.expiresAt)}s remaining</span><p>Top bid: <b>{formatCoins(publicState.auction.highestBid)}</b> {publicState.auction.highestBidderId ? `by ${playerName(publicState, publicState.auction.highestBidderId)}` : '· no bids yet'}</p><div className="business-inline-actions"><input aria-label="Your bid" type="number" min={publicState.auction.highestBid + 10} step="10" value={bidAmount < publicState.auction.highestBid + 10 ? publicState.auction.highestBid + 10 : bidAmount} onChange={(event) => setBidAmount(Number(event.target.value))} /><button type="button" disabled={Boolean(pending) || player?.status !== 'active' || Math.max(bidAmount, publicState.auction.highestBid + 10) > availableForBid} onClick={() => perform('BID', { amount: Math.max(bidAmount, publicState.auction.highestBid + 10) })}>Place bid</button><button type="button" className="secondary" disabled={Boolean(pending) || player?.status !== 'active'} onClick={() => perform('PASS_AUCTION')}>Pass</button></div><small>Available to bid: {formatCoins(availableForBid)} · Minimum increase: 10 BC. The server closes the auction when the timer expires.</small></div>}
          {publicState.phase === 'debt' && publicState.pendingDebt?.debtorMemberId === player?.memberId && <div className="business-decision-card business-debt-card"><strong>Payment due · {formatCoins(publicState.pendingDebt.amount)}</strong><p>{publicState.pendingDebt.reason}. Pay {publicState.pendingDebt.creditorMemberId ? playerName(publicState, publicState.pendingDebt.creditorMemberId) : 'the bank'} after liquidation.</p><button type="button" disabled={Boolean(pending) || spendableCash < publicState.pendingDebt.amount} onClick={() => perform('PAY_DEBT')}>Pay debt</button><div className="business-liquidation-list">{myAssets.filter((space) => (publicState.assets[space.id]?.level ?? 0) > 0 && !tradeLockedSpaceIds.has(space.id)).map((space) => <button key={space.id} type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('SELL_DEVELOPMENT', { spaceId: space.id })}>Sell 1 level · {space.displayName}</button>)}{myAssets.filter((space) => !publicState.assets[space.id]?.mortgaged && !tradeLockedSpaceIds.has(space.id)).map((space) => <button key={`mortgage-${space.id}`} type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('MORTGAGE_ASSET', { spaceId: space.id })}>Mortgage · {space.displayName} (+{formatCoins(publicState.assets[space.id].mortgageValue)})</button>)}</div><button type="button" className="business-danger-button" disabled={Boolean(pending)} onClick={() => perform('DECLARE_BANKRUPTCY')}>Declare bankruptcy (only if no liquidation can cover the debt)</button></div>}
          {canDevelop && <div className="business-asset-controls"><strong>Your asset controls</strong>{selectedAsset?.ownerMemberId === player.memberId && selectedSpace.category === 'district' && <button type="button" disabled={Boolean(pending)} onClick={() => perform('DEVELOP_ASSET', { spaceId: selectedSpace.id })}>Build next level · {formatCoins(selectedSpace.developmentCost)}</button>}{selectedAsset?.ownerMemberId === player.memberId && <>{selectedAsset.mortgaged ? <button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('REDEEM_MORTGAGE', { spaceId: selectedSpace.id })}>Redeem mortgage · {formatCoins(selectedAsset.mortgageValue + Math.ceil(selectedAsset.mortgageValue * 0.1))}</button> : <button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => perform('MORTGAGE_ASSET', { spaceId: selectedSpace.id })}>Mortgage · +{formatCoins(selectedAsset.mortgageValue)}</button>}</>}</div>}
          <div className="business-owned-assets"><strong>Your portfolio</strong>{myAssets.length ? myAssets.map((space) => <button type="button" key={space.id} onClick={() => setSelectedSpaceId(space.id)} className={space.id === selectedSpace.id ? 'chosen' : ''}><span>{space.displayName}</span><small>{publicState.assets[space.id].mortgaged ? 'Mortgaged' : space.category === 'district' ? `Level ${publicState.assets[space.id].level}/4` : 'Active'}</small></button>) : <p>No assets yet. Land on an unowned space to buy it.</p>}</div>
        </>}
      </aside>
    </div>

    <ChanceFlip state={publicState} />
    {cardOpen && <PropertyCard space={selectedSpace} state={publicState} onClose={() => setCardOpen(false)}>
      {canDevelop && selectedAsset.level < 5 && <button type="button" disabled={Boolean(pending)} onClick={() => perform('DEVELOP_ASSET', { spaceId: selectedSpace.id })}>Build {selectedAsset.level === 4 ? 'hotel' : 'house'}</button>}
      {publicState.phase === 'purchase' && publicState.pendingPurchase?.memberId === player?.memberId && publicState.pendingPurchase.spaceId === selectedSpace.id && <button type="button" disabled={Boolean(pending)} onClick={() => perform('BUY_ASSET')}>Buy</button>}
    </PropertyCard>}
    {isOver && <div className="business-game-over" role="dialog" aria-modal="true"><div className="business-game-over-card"><span className="business-over-icon"><ShieldCheck size={30} /></span><small>MATCH COMPLETE · {publicState.completionReason?.replaceAll('_', ' ')}</small><h2>{playerName(publicState, publicState.winnerMemberId)} wins!</h2><p>{publicState.completionReason === 'round_limit' ? `The ${publicState.rules.roundLimit}-round limit was reached. Net worth and tie-break rules decided the result.` : 'Only one solvent participant remains.'}</p><ol>{publicState.ranking.map((entry) => <li key={entry.memberId}><span>{playerName(publicState, entry.memberId)}</span><strong>{formatCoins(entry.netWorth)} net worth</strong></li>)}</ol><Link to={`/rooms/${room.id}`} className="business-roll-button">Return to room</Link></div></div>}
  </main>;
}
