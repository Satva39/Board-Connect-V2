import { BUSINESS_BOARD } from '@boardconnect/shared';
import { availableCash, playerById, spaceById } from './economy.js';

export const TRADE_TTL_MS = 45_000;

function fail(errorCode, message) { return { ok: false, errorCode, message }; }
function validMoney(value) { return Number.isSafeInteger(value) && value >= 0; }
function uniqueStrings(value) { return Array.isArray(value) && value.every((item) => typeof item === 'string') && new Set(value).size === value.length; }
function lockedAssets(state) {
  return new Set(state.tradeOffers.filter((offer) => offer.status === 'pending')
    .flatMap((offer) => [...offer.offer.properties, ...offer.request.properties]));
}
function cashAvailableWithoutOffer(state, memberId, offerId) {
  const otherLocks = state.tradeOffers.filter((offer) => offer.status === 'pending' && offer.id !== offerId)
    .reduce((sum, offer) => {
      if (offer.fromMemberId === memberId) return sum + offer.offer.cash;
      if (offer.toMemberId === memberId) return sum + offer.request.cash;
      return sum;
    }, 0);
  const player = playerById(state, memberId);
  const auctionLock = state.auction?.highestBidderId === memberId ? state.auction.highestBid : 0;
  return player ? player.cash - otherLocks - auctionLock : 0;
}
function validateProperties(state, ownerId, propertyIds, locked) {
  if (!uniqueStrings(propertyIds)) return 'Property lists must contain unique space identifiers.';
  for (const propertyId of propertyIds) {
    const space = spaceById(propertyId);
    const asset = state.assets[propertyId];
    if (!space || !asset || asset.ownerMemberId !== ownerId) return 'Every offered property must belong to the offering player.';
    if (locked.has(propertyId)) return 'A property in another pending trade is locked.';
  }
  return null;
}

export function createTradeOffer(state, actor, action, now) {
  const { toMemberId, offer, request } = action;
  const from = playerById(state, actor.memberId);
  const to = playerById(state, toMemberId);
  if (!from || from.status !== 'active' || !to || to.status !== 'active' || to.memberId === from.memberId) {
    return fail('INVALID_TRADE_PARTIES', 'Choose another active player in this match.');
  }
  if (!offer || !request || !validMoney(offer.cash) || !validMoney(request.cash)
    || !uniqueStrings(offer.properties) || !uniqueStrings(request.properties)) {
    return fail('INVALID_TRADE_TERMS', 'Trade terms must contain whole BoardCoin amounts and unique property IDs.');
  }
  const locked = lockedAssets(state);
  const offerError = validateProperties(state, from.memberId, offer.properties, locked);
  const requestError = validateProperties(state, to.memberId, request.properties, locked);
  if (offerError || requestError) return fail('TRADE_ASSET_UNAVAILABLE', offerError || requestError);
  if (availableCash(state, from.memberId) < offer.cash || availableCash(state, to.memberId) < request.cash) {
    return fail('TRADE_FUNDS_LOCKED', 'One side does not have enough unlocked BoardCoins for this offer.');
  }
  if (!offer.cash && !request.cash && offer.properties.length === 0 && request.properties.length === 0) {
    return fail('EMPTY_TRADE', 'A trade must exchange at least one property or BoardCoin.');
  }
  const trade = {
    id: `trade-${state.actionCount + 1}-${from.memberId}`,
    fromMemberId: from.memberId,
    toMemberId: to.memberId,
    offer: { cash: offer.cash, properties: [...offer.properties] },
    request: { cash: request.cash, properties: [...request.properties] },
    acceptedBy: [from.memberId],
    status: 'pending',
    createdAt: now,
    expiresAt: new Date(new Date(now).getTime() + TRADE_TTL_MS).toISOString(),
    // Only bot replies temporarily take the turn cursor. Human replies may arrive
    // several turns later, so they must never restore a stale saved turn owner.
    resumeTurnMemberId: to.isBot ? state.currentTurnMemberId : null,
  };
  state.tradeOffers.push(trade);
  if (to.isBot) state.currentTurnMemberId = to.memberId;
  return { ok: true, trade };
}

export function acceptTrade(state, actor, tradeId, now) {
  const trade = state.tradeOffers.find((entry) => entry.id === tradeId && entry.status === 'pending');
  if (!trade || trade.toMemberId !== actor.memberId) return fail('TRADE_NOT_AVAILABLE', 'This trade is not waiting for your response.');
  const from = playerById(state, trade.fromMemberId);
  const to = playerById(state, trade.toMemberId);
  if (!from || from.status !== 'active' || !to || to.status !== 'active') return fail('TRADE_PARTY_INACTIVE', 'Both trade participants must still be active.');
  if (new Date(trade.expiresAt).getTime() <= new Date(now).getTime()) return fail('TRADE_EXPIRED', 'This trade has expired.');
  if (cashAvailableWithoutOffer(state, from.memberId, trade.id) < trade.offer.cash
    || cashAvailableWithoutOffer(state, to.memberId, trade.id) < trade.request.cash) {
    return fail('TRADE_FUNDS_CHANGED', 'A participant no longer has the cash required to complete this trade.');
  }
  for (const propertyId of trade.offer.properties) {
    if (state.assets[propertyId]?.ownerMemberId !== from.memberId) return fail('TRADE_ASSET_CHANGED', 'An offered property is no longer owned by its original owner.');
  }
  for (const propertyId of trade.request.properties) {
    if (state.assets[propertyId]?.ownerMemberId !== to.memberId) return fail('TRADE_ASSET_CHANGED', 'A requested property is no longer owned by its original owner.');
  }
  trade.acceptedBy = [...new Set([...trade.acceptedBy, actor.memberId])];
  if (!trade.acceptedBy.includes(trade.fromMemberId) || !trade.acceptedBy.includes(trade.toMemberId)) {
    return { ok: true, committed: false, trade };
  }

  // All checks happen before any mutation; the caller persists this state in one DB transaction.
  from.cash -= trade.offer.cash;
  to.cash += trade.offer.cash;
  to.cash -= trade.request.cash;
  from.cash += trade.request.cash;
  for (const propertyId of trade.offer.properties) state.assets[propertyId].ownerMemberId = to.memberId;
  for (const propertyId of trade.request.properties) state.assets[propertyId].ownerMemberId = from.memberId;
  trade.status = 'completed';
  trade.completedAt = now;
  if (trade.resumeTurnMemberId && state.currentTurnMemberId === trade.toMemberId) {
    state.currentTurnMemberId = trade.resumeTurnMemberId;
  }
  return { ok: true, committed: true, trade };
}

export function closeTrade(state, actor, tradeId, disposition, now) {
  const trade = state.tradeOffers.find((entry) => entry.id === tradeId && entry.status === 'pending');
  if (!trade) return fail('TRADE_NOT_AVAILABLE', 'This trade is no longer pending.');
  if (disposition === 'expired') {
    if (new Date(trade.expiresAt).getTime() > new Date(now).getTime()) return fail('TRADE_NOT_EXPIRED', 'The trade timer has not expired yet.');
  } else if (['rejected', 'cancelled'].includes(disposition)
    && ![trade.fromMemberId, trade.toMemberId].includes(actor.memberId)) {
    return fail('TRADE_NOT_YOURS', 'Only a participant in this trade can close it.');
  }
  trade.status = disposition;
  trade.closedAt = now;
  if (trade.resumeTurnMemberId && state.currentTurnMemberId === trade.toMemberId) {
    state.currentTurnMemberId = trade.resumeTurnMemberId;
  }
  return { ok: true, trade };
}

export function expireTrades(state, now) {
  const expired = [];
  for (const trade of state.tradeOffers) {
    if (trade.status === 'pending' && new Date(trade.expiresAt).getTime() <= new Date(now).getTime()) {
      trade.status = 'expired';
      trade.closedAt = now;
      if (trade.resumeTurnMemberId && state.currentTurnMemberId === trade.toMemberId) {
        state.currentTurnMemberId = trade.resumeTurnMemberId;
      }
      expired.push(trade.id);
    }
  }
  return expired;
}

export function tradeLockSnapshot(state) {
  const locked = lockedAssets(state);
  return BUSINESS_BOARD.filter((space) => locked.has(space.id)).map((space) => space.id);
}
