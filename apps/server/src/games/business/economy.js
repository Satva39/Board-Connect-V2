import { BUSINESS_BOARD, BUSINESS_GROUPS } from '@boardconnect/shared';

export const clone = (value) => JSON.parse(JSON.stringify(value));
export const playerById = (state, memberId) => state.players.find((player) => player.memberId === memberId) ?? null;
export const isActivePlayer = (player) => player?.status === 'active';
export const activePlayers = (state) => state.players.filter(isActivePlayer).sort((a, b) => a.seatNumber - b.seatNumber);
export const spaceById = (spaceId) => BUSINESS_BOARD.find((space) => space.id === spaceId) ?? null;

export function countOwnedInGroup(state, memberId, group) {
  if (group === 'transport' || group === 'service') {
    return BUSINESS_BOARD.filter((space) => space.category === group && state.assets[space.id]?.ownerMemberId === memberId).length;
  }
  const definition = BUSINESS_GROUPS[group];
  return definition ? definition.spaces.filter((spaceId) => state.assets[spaceId]?.ownerMemberId === memberId).length : 0;
}

export function ownsCompleteGroup(state, memberId, group) {
  const definition = BUSINESS_GROUPS[group];
  return Boolean(definition && countOwnedInGroup(state, memberId, group) === definition.spaces.length);
}

export function rentForSpace(state, space, lastDiceTotal = 7) {
  const asset = state.assets[space.id];
  if (!asset?.ownerMemberId || asset.mortgaged) return 0;
  if (space.category === 'district') {
    const level = Math.max(0, Math.min(5, Number(asset.level) || 0));
    const multiplier = space.development.rentMultipliers[level];
    const groupMultiplier = level === 0 && state.rules?.doubleSet !== false && ownsCompleteGroup(state, asset.ownerMemberId, space.group) ? 2 : 1;
    return space.baseRent * multiplier * groupMultiplier;
  }
  if (space.category === 'transport') {
    const count = countOwnedInGroup(state, asset.ownerMemberId, 'transport');
    return space.rentByOwnedCount[count] ?? 0;
  }
  if (space.category === 'service') {
    const count = countOwnedInGroup(state, asset.ownerMemberId, 'service');
    return lastDiceTotal * (space.diceRentMultiplier[count] ?? 0);
  }
  return 0;
}

export function reservedCash(state, memberId) {
  const tradeReservation = state.tradeOffers
    .filter((offer) => offer.status === 'pending')
    .reduce((sum, offer) => {
      if (offer.fromMemberId === memberId) return sum + offer.offer.cash;
      if (offer.toMemberId === memberId) return sum + offer.request.cash;
      return sum;
    }, 0);
  const auctionReservation = state.auction?.highestBidderId === memberId ? state.auction.highestBid : 0;
  return tradeReservation + auctionReservation;
}

export function availableCash(state, memberId) {
  const player = playerById(state, memberId);
  return player ? player.cash - reservedCash(state, memberId) : 0;
}

export function recordAction(state, actor, type, detail = {}) {
  state.actionCount = Number(state.actionCount ?? 0) + 1;
  state.actionHistory.push({
    id: state.actionCount,
    type,
    memberId: actor?.memberId ?? null,
    displayName: actor?.displayName ?? 'BoardConnect',
    timestamp: new Date(state.updatedAt ?? Date.now()).toISOString(),
    ...detail,
  });
}

export function transferMoney(state, fromMemberId, toMemberId, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Money transfers require a non-negative integer amount.');
  const fromPlayer = fromMemberId ? playerById(state, fromMemberId) : null;
  const toPlayer = toMemberId ? playerById(state, toMemberId) : null;
  if (fromMemberId && (!fromPlayer || fromPlayer.cash < amount)) throw new Error('The payer does not have sufficient cash.');
  if (toMemberId && !toPlayer) throw new Error('The payment recipient is not part of this match.');
  if (fromPlayer) fromPlayer.cash -= amount;
  else state.bank.coins -= amount;
  if (toPlayer) toPlayer.cash += amount;
  else state.bank.coins += amount;
  if ((fromPlayer && fromPlayer.cash < 0) || state.bank.coins < 0) throw new Error('A transfer cannot create a negative balance.');
}

export function calculateNetWorth(state, memberId) {
  const player = playerById(state, memberId);
  if (!player) return 0;
  const assetValue = BUSINESS_BOARD.reduce((sum, space) => {
    const asset = state.assets[space.id];
    if (asset?.ownerMemberId !== memberId) return sum;
    return sum + (space.purchasePrice ?? 0) + (space.category === 'district' ? (asset.level ?? 0) * (space.developmentCost ?? 0) : 0);
  }, 0);
  const debt = state.pendingDebt?.debtorMemberId === memberId ? state.pendingDebt.amount : 0;
  return player.cash + assetValue - debt;
}

export function completeMatch(state, reason) {
  const ranked = activePlayers(state).map((player) => ({
    memberId: player.memberId,
    netWorth: calculateNetWorth(state, player.memberId),
    cash: player.cash,
    assets: BUSINESS_BOARD.filter((space) => state.assets[space.id]?.ownerMemberId === player.memberId).length,
    seatNumber: player.seatNumber,
  })).sort((a, b) => b.netWorth - a.netWorth || b.cash - a.cash || b.assets - a.assets || a.seatNumber - b.seatNumber);
  state.status = 'completed';
  state.completionReason = reason;
  state.ranking = ranked;
  state.winnerMemberId = ranked[0]?.memberId ?? null;
  state.currentTurnMemberId = null;
  state.phase = 'complete';
}

/**
 * End the active turn. Full rounds count when the turn order wraps to an earlier seat.
 * Tie-breaks at the limit: net worth, cash, number of owned assets, then lower seat number.
 */
export function endTurn(state, actor, { bonusRoll = false } = {}) {
  const current = playerById(state, state.currentTurnMemberId);
  if (bonusRoll && isActivePlayer(current)) {
    state.phase = 'roll';
    state.doublesCount = Math.max(0, state.doublesCount);
    state.pendingPurchase = null;
    state.auction = null;
    return state.currentTurnMemberId;
  }

  state.doublesCount = 0;
  state.phase = 'roll';
  state.pendingPurchase = null;
  state.auction = null;
  const order = state.players;
  const currentIndex = Math.max(0, order.findIndex((player) => player.memberId === (actor?.memberId ?? state.currentTurnMemberId)));
  let crossedOrderEnd = false;
  for (let step = 1; step <= order.length * 2; step += 1) {
    const index = (currentIndex + step) % order.length;
    if (index <= currentIndex) crossedOrderEnd = true;
    const candidate = order[index];
    if (!isActivePlayer(candidate)) continue;
    if (candidate.skipTurns > 0) {
      candidate.skipTurns -= 1;
      recordAction(state, null, 'TURN_SKIPPED', { targetMemberId: candidate.memberId, reason: 'event' });
      continue;
    }
    if (crossedOrderEnd) {
      state.round += 1;
      crossedOrderEnd = false;
      if (state.round > state.rules.roundLimit) {
        completeMatch(state, 'round_limit');
        return null;
      }
    }
    state.currentTurnMemberId = candidate.memberId;
    return candidate.memberId;
  }
  completeMatch(state, 'last_player_standing');
  return null;
}

export function maybeCompleteBySurvivors(state) {
  const remaining = activePlayers(state);
  if (remaining.length <= 1) {
    completeMatch(state, 'last_player_standing');
    return true;
  }
  return false;
}

export function createAssetLedger() {
  return Object.fromEntries(BUSINESS_BOARD.filter((space) => space.purchasePrice !== null).map((space) => [space.id, {
    ownerMemberId: null,
    level: 0,
    mortgaged: false,
    mortgageValue: Math.floor(space.purchasePrice * 0.5),
  }]));
}

export function developmentValue(space, level) {
  return (space.developmentCost ?? 0) * Math.max(0, level);
}
