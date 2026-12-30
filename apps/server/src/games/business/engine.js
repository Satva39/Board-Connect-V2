import { randomInt as secureRandomInt } from 'node:crypto';
import {
  BUSINESS_BOARD,
  BUSINESS_BOARD_VERSION,
  BUSINESS_EVENT_CARDS,
  BUSINESS_GROUPS,
  BUSINESS_TOKEN_COLOURS,
} from '@boardconnect/shared';
import {
  activePlayers,
  availableCash,
  clone,
  countOwnedInGroup,
  createAssetLedger,
  endTurn,
  isActivePlayer,
  maybeCompleteBySurvivors,
  ownsCompleteGroup,
  playerById,
  recordAction,
  rentForSpace,
  spaceById,
  transferMoney,
} from './economy.js';
import { acceptTrade, closeTrade, createTradeOffer, expireTrades } from './trade.js';

const STARTING_CASH = 1_500;
const BANK_STARTING_COINS = 1_000_000_000;
const AUCTION_DURATION_MS = 20_000;
const AUCTION_MAX_DURATION_MS = 45_000;
const AUCTION_BID_INCREMENT = 10;
const MAX_ROUND_LIMIT = 200;
const MIN_ROUND_LIMIT = 10;
const BOT_RESERVES = { easy: 300, medium: 220, hard: 140, impossible: 100 };
const DICE_SUM_CHANCES = { 2: 1 / 36, 3: 2 / 36, 4: 3 / 36, 5: 4 / 36, 6: 5 / 36, 7: 6 / 36, 8: 5 / 36, 9: 4 / 36, 10: 3 / 36, 11: 2 / 36, 12: 1 / 36 };

function fail(errorCode, message) { return { ok: false, errorCode, message }; }
function memberId(member) { return member?.id ?? member?.member_id ?? null; }
function safeNow(now) { return now(); }
function isoAfter(now, ms) { return new Date(new Date(now).getTime() + ms).toISOString(); }
function money(value) { return Number.isSafeInteger(value) && value >= 0; }
function ownKeysOnly(action, keys) { return Object.keys(action).every((key) => ['type', ...keys].includes(key)); }
function activeRoomMember(members, id) { return members.find((member) => memberId(member) === id && ['active', 'hidden', undefined, null].includes(member.status)); }
function hasTradeLock(state, spaceId) { return state.tradeOffers.some((offer) => offer.status === 'pending' && [...offer.offer.properties, ...offer.request.properties].includes(spaceId)); }
function isCurrentTurn(state, actor) { return state.currentTurnMemberId === actor.memberId; }

function shuffleDeck(cards, randomIndex) {
  const deck = cards.map((card) => card.id);
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swap = randomIndex(index + 1);
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

function eventCardById(id) { return BUSINESS_EVENT_CARDS.find((card) => card.id === id) ?? null; }

function giveBankMoney(state, player, amount) {
  if (!money(amount) || amount > state.bank.coins) throw new Error('The bank cannot issue that amount.');
  transferMoney(state, null, player.memberId, amount);
}

function createDebt(state, player, amount, creditorMemberId, reason, now) {
  if (!money(amount) || amount === 0) return false;
  if (availableCash(state, player.memberId) >= amount) {
    transferMoney(state, player.memberId, creditorMemberId, amount);
    return false;
  }
  state.pendingDebt = {
    debtorMemberId: player.memberId,
    creditorMemberId: creditorMemberId ?? null,
    amount,
    reason,
    createdAt: now,
  };
  state.phase = 'debt';
  state.currentTurnMemberId = player.memberId;
  return true;
}

function groupSpaces(group) {
  const definition = BUSINESS_GROUPS[group];
  return definition ? definition.spaces.map(spaceById).filter(Boolean) : [];
}

function groupUpgradeLevels(state, group) {
  return groupSpaces(group).map((space) => Number(state.assets[space.id]?.level ?? 0));
}

function hasEvenDevelopmentAfter(state, space, delta) {
  const levels = groupUpgradeLevels(state, space.group);
  const index = groupSpaces(space.group).findIndex((entry) => entry.id === space.id);
  if (index < 0) return false;
  levels[index] += delta;
  return state.rules?.evenBuild === false || Math.max(...levels) - Math.min(...levels) <= 1;
}

function districtLiquidationCapacity(state, player, group) {
  const spaces = groupSpaces(group);
  const initialLevels = spaces.map((space) => Number(state.assets[space.id]?.level ?? 0));
  const blocked = spaces.map((space) => hasTradeLock(state, space.id));
  const memo = new Map();

  // Explore every legal even-sale sequence. A locked high-level district can make
  // lower-level upgrades impossible to sell, so counting their nominal value is unsafe.
  function explore(levels) {
    const key = levels.join(',');
    if (memo.has(key)) return memo.get(key);
    let proceeds = 0;
    let canClear = levels.every((level) => level === 0);
    for (let index = 0; index < spaces.length; index += 1) {
      if (levels[index] <= 0 || blocked[index]) continue;
      const next = [...levels];
      next[index] -= 1;
      if (Math.max(...next) - Math.min(...next) > 1) continue;
      const result = explore(next);
      const sale = Math.floor((spaces[index].developmentCost * spaces[index].development.salePercent) / 100);
      proceeds = Math.max(proceeds, sale + result.proceeds);
      canClear ||= result.canClear;
    }
    const result = { proceeds, canClear };
    memo.set(key, result);
    return result;
  }

  const outcome = explore(initialLevels);
  if (!outcome.canClear) return outcome.proceeds;
  return outcome.proceeds + spaces.reduce((sum, space) => {
    const asset = state.assets[space.id];
    return asset?.ownerMemberId === player.memberId && !asset.mortgaged && !hasTradeLock(state, space.id)
      ? sum + asset.mortgageValue : sum;
  }, 0);
}

function liquidationCapacity(state, player) {
  let total = availableCash(state, player.memberId);
  for (const space of BUSINESS_BOARD) {
    if (space.category === 'district') continue;
    const asset = state.assets[space.id];
    if (asset?.ownerMemberId === player.memberId && !asset.mortgaged && !hasTradeLock(state, space.id)) {
      total += asset.mortgageValue;
    }
  }
  for (const group of Object.keys(BUSINESS_GROUPS)) total += districtLiquidationCapacity(state, player, group);
  return total;
}

function finishInterruptedTurn(state) {
  const context = state.turnContext;
  state.pendingPurchase = null;
  state.auction = null;
  state.pendingDebt = null;
  state.phase = 'roll';
  state.turnContext = null;
  if (!context) return state.currentTurnMemberId;
  if (context.bonusRoll && isActivePlayer(playerById(state, context.memberId))) {
    state.currentTurnMemberId = context.memberId;
    return context.memberId;
  }
  return endTurn(state, { memberId: context.memberId });
}

function startAuction(state, player, space, now) {
  const botQueue = activePlayers(state).filter((candidate) => candidate.isBot).map((candidate) => candidate.memberId);
  state.auction = {
    spaceId: space.id,
    resumeMemberId: player.memberId,
    highestBid: 0,
    highestBidderId: null,
    bids: [],
    passedMemberIds: [],
    openedAt: now,
    expiresAt: isoAfter(now, AUCTION_DURATION_MS),
    maxExpiresAt: isoAfter(now, AUCTION_MAX_DURATION_MS),
    botQueue,
    botQueueIndex: 0,
    botActedMemberIds: [],
  };
  state.pendingPurchase = null;
  state.phase = 'auction';
  state.currentTurnMemberId = botQueue[0] ?? player.memberId;
}

function advanceAuctionBot(state) {
  if (!state.auction) return;
  const auction = state.auction;
  while (auction.botQueueIndex < auction.botQueue.length) {
    const nextBotId = auction.botQueue[auction.botQueueIndex];
    if (!auction.botActedMemberIds.includes(nextBotId) && isActivePlayer(playerById(state, nextBotId))) {
      state.currentTurnMemberId = nextBotId;
      return;
    }
    auction.botQueueIndex += 1;
  }
  state.currentTurnMemberId = auction.resumeMemberId;
}

function resolveAuction(state, now, actor) {
  const auction = state.auction;
  if (!auction) return fail('NO_ACTIVE_AUCTION', 'There is no auction to resolve.');
  if (new Date(now).getTime() < new Date(auction.expiresAt).getTime()) return fail('AUCTION_STILL_OPEN', 'The auction timer has not expired.');
  const space = spaceById(auction.spaceId);
  if (!space || state.assets[space.id]?.ownerMemberId) return fail('AUCTION_ASSET_CHANGED', 'This asset is no longer available.');
  if (auction.highestBidderId) {
    const winner = playerById(state, auction.highestBidderId);
    if (!winner || !isActivePlayer(winner) || availableCash(state, winner.memberId) < 0) return fail('AUCTION_WINNER_FUNDS_CHANGED', 'The winning bidder no longer has the required unlocked funds.');
    transferMoney(state, winner.memberId, null, auction.highestBid);
    state.assets[space.id].ownerMemberId = winner.memberId;
    recordAction(state, actor, 'AUCTION_WON', { spaceId: space.id, winnerMemberId: winner.memberId, amount: auction.highestBid });
  } else {
    recordAction(state, actor, 'AUCTION_CLOSED', { spaceId: space.id, winnerMemberId: null, amount: 0 });
  }
  finishInterruptedTurn(state);
  return { ok: true };
}

function applyLandingEffect(state, player, space, actor, now, { allowEvent = true } = {}) {
  const asset = state.assets[space.id];
  if (space.category === 'district' || space.category === 'transport' || space.category === 'service') {
    if (!asset?.ownerMemberId) {
      state.pendingPurchase = { memberId: player.memberId, spaceId: space.id, price: space.purchasePrice };
      state.phase = 'purchase';
      state.currentTurnMemberId = player.memberId;
      return { interrupted: true };
    }
    if (asset.ownerMemberId === player.memberId || asset.mortgaged) return { interrupted: false };
    const owner = playerById(state, asset.ownerMemberId);
    if (state.rules.noRentInJail && owner.position === 10) return { interrupted: false };
    const rent = rentForSpace(state, space, state.lastDiceTotal);
    if (rent > 0) {
      const interrupted = createDebt(state, player, rent, owner.memberId, `Rent for ${space.displayName}`, now);
      if (!interrupted) recordAction(state, actor, 'RENT_PAID', { spaceId: space.id, creditorMemberId: owner.memberId, amount: rent });
      else state.pendingDebt.spaceId = space.id;
      return { interrupted };
    }
    return { interrupted: false };
  }

  if (space.category === 'skip') {
    player.skipTurns = (player.skipTurns ?? 0) + 1;
    return { interrupted: false };
  }

  if (space.category === 'fee') {
    const interrupted = createDebt(state, player, space.fee, null, space.displayName, now);
    if (!interrupted) recordAction(state, actor, 'FEE_PAID', { spaceId: space.id, amount: space.fee });
    else state.pendingDebt.spaceId = space.id;
    return { interrupted };
  }

  if (space.category === 'grant') {
    giveBankMoney(state, player, space.grant);
    recordAction(state, actor, 'GRANT_COLLECTED', { spaceId: space.id, amount: space.grant });
    return { interrupted: false };
  }

  if (space.category === 'event' && allowEvent) {
    if (state.eventDeckIndex >= state.eventDeckOrder.length) {
      state.eventDeckOrder = shuffleDeck(BUSINESS_EVENT_CARDS, (max) => secureRandomInt(0, max));
      state.eventDeckIndex = 0;
    }
    const cardId = state.eventDeckOrder[state.eventDeckIndex];
    const card = eventCardById(cardId);
    if (!card) return { interrupted: false };
    state.eventDeckIndex += 1;
    state.eventHistory.push({ cardId: card.id, title: card.title, text: card.text, memberId: player.memberId, timestamp: now });
    if (state.eventHistory.length > 20) state.eventHistory = state.eventHistory.slice(-20);
    recordAction(state, actor, 'EVENT_DRAWN', { cardId: card.id, title: card.title, text: card.text });
    const effect = card.effect;
    if (effect.type === 'cash') {
      if (effect.amount >= 0) giveBankMoney(state, player, effect.amount);
      else {
        const interrupted = createDebt(state, player, -effect.amount, null, card.title, now);
        if (interrupted) state.pendingDebt.cardId = card.id;
        return { interrupted };
      }
    } else if (effect.type === 'bonus') {
      giveBankMoney(state, player, effect.amount);
    } else if (effect.type === 'skip') {
      player.skipTurns += effect.turns;
    } else if (effect.type === 'move') {
      const previous = player.position;
      const nextRaw = previous + effect.steps;
      if (effect.steps > 0 && nextRaw >= BUSINESS_BOARD.length) {
        giveBankMoney(state, player, state.rules.startSalary * Math.floor(nextRaw / BUSINESS_BOARD.length));
      } else if (effect.steps < 0) {
        // Count each backward step that reaches Launch Square, including a pass-through.
        for (let step = 1; step <= Math.abs(effect.steps); step += 1) {
          const crossedPosition = ((previous - step) % BUSINESS_BOARD.length + BUSINESS_BOARD.length) % BUSINESS_BOARD.length;
          if (crossedPosition === 0) giveBankMoney(state, player, state.rules.startSalary);
        }
      }
      player.position = ((nextRaw % BUSINESS_BOARD.length) + BUSINESS_BOARD.length) % BUSINESS_BOARD.length;
      const destination = BUSINESS_BOARD[player.position];
      recordAction(state, actor, 'EVENT_MOVE', { from: previous, to: player.position, cardId: card.id });
      if (destination.category !== 'event' && destination.category !== 'start') {
        return applyLandingEffect(state, player, destination, actor, now, { allowEvent: false });
      }
    }
    return { interrupted: false };
  }
  return { interrupted: false };
}


function finishRoll(state, player, bonusRoll) {
  if (bonusRoll) {
    state.currentTurnMemberId = player.memberId;
    state.phase = 'roll';
    return;
  }
  endTurn(state, { memberId: player.memberId });
}

function actionIsDebtRelated(state, actor, type) {
  return state.phase === 'debt' && state.pendingDebt?.debtorMemberId === actor.memberId
    && ['PAY_DEBT', 'SELL_DEVELOPMENT', 'MORTGAGE_ASSET', 'DECLARE_BANKRUPTCY'].includes(type);
}

function validateActor({ state, actor, members }) {
  if (!actor?.memberId) return fail('INVALID_ACTOR', 'The active seat could not be identified.');
  const member = activeRoomMember(members, actor.memberId);
  const player = playerById(state, actor.memberId);
  if (!member || !player || !isActivePlayer(player)) return fail('NOT_ACTIVE_MEMBER', 'This seat is not an active participant in the match.');
  if ((member.is_bot === true) !== (actor.isBot === true)) return fail('NOT_ACTIVE_MEMBER', 'A human cannot submit actions for a bot seat, or vice versa.');
  return { ok: true, member, player };
}

function sellDevelopment(state, player, space, actor) {
  const asset = state.assets[space.id];
  if (!space || space.category !== 'district' || !asset || asset.ownerMemberId !== player.memberId || asset.level <= 0) {
    return fail('NO_DEVELOPMENT_TO_SELL', 'Choose one of your developed districts.');
  }
  if (hasTradeLock(state, space.id)) return fail('ASSET_LOCKED', 'This district is locked by a pending trade.');
  if (!hasEvenDevelopmentAfter(state, space, -1)) return fail('UNEVEN_DEVELOPMENT', 'Sell development evenly across the complete colour group.');
  const proceeds = Math.floor((space.developmentCost * space.development.salePercent) / 100);
  asset.level -= 1;
  giveBankMoney(state, player, proceeds);
  recordAction(state, actor, 'DEVELOPMENT_SOLD', { spaceId: space.id, level: asset.level, amount: proceeds });
  return { ok: true };
}

function mortgageAsset(state, player, space, actor) {
  const asset = space && state.assets[space.id];
  if (!space || !asset || asset.ownerMemberId !== player.memberId) return fail('ASSET_NOT_OWNED', 'You can only mortgage an asset you own.');
  if (state.rules.mortgage === false) return fail('MORTGAGE_DISABLED', 'Mortgages are turned off for this match.');
  if (asset.mortgaged) return fail('ALREADY_MORTGAGED', 'This asset is already mortgaged.');
  if (hasTradeLock(state, space.id)) return fail('ASSET_LOCKED', 'This asset is locked by a pending trade.');
  if (space.category === 'district' && groupSpaces(space.group).some((groupSpace) => state.assets[groupSpace.id]?.level > 0)) {
    return fail('DEVELOPMENT_REMAINS', 'Sell all development in this colour group before mortgaging one of its districts.');
  }
  asset.mortgaged = true;
  giveBankMoney(state, player, asset.mortgageValue);
  recordAction(state, actor, 'ASSET_MORTGAGED', { spaceId: space.id, amount: asset.mortgageValue });
  return { ok: true };
}

function redeemAsset(state, player, space, actor) {
  const asset = space && state.assets[space.id];
  if (!space || !asset || asset.ownerMemberId !== player.memberId || !asset.mortgaged) return fail('ASSET_NOT_MORTGAGED', 'Choose one of your mortgaged assets.');
  if (hasTradeLock(state, space.id)) return fail('ASSET_LOCKED', 'This asset is locked by a pending trade.');
  const redemption = asset.mortgageValue + Math.ceil(asset.mortgageValue * state.rules.redemptionFeePercent / 100);
  if (availableCash(state, player.memberId) < redemption) return fail('INSUFFICIENT_FUNDS', `Redeeming this asset costs ${redemption} BoardCoins.`);
  transferMoney(state, player.memberId, null, redemption);
  asset.mortgaged = false;
  recordAction(state, actor, 'ASSET_REDEEMED', { spaceId: space.id, amount: redemption });
  return { ok: true };
}

function developAsset(state, player, space, actor) {
  const asset = space && state.assets[space.id];
  if (!space || space.category !== 'district' || !asset || asset.ownerMemberId !== player.memberId) return fail('ASSET_NOT_OWNED', 'You can only develop a district you own.');
  const group = groupSpaces(space.group);
  if (hasTradeLock(state, space.id)) return fail('ASSET_LOCKED', 'This district is locked by a pending trade.');
  if (!ownsCompleteGroup(state, player.memberId, space.group)) return fail('GROUP_INCOMPLETE', 'Own every district in this colour group before developing it.');
  if (group.some((entry) => state.assets[entry.id]?.mortgaged)) return fail('GROUP_MORTGAGED', 'Redeem every mortgaged district in this colour group before developing.');
  if (asset.level >= space.development.maxLevel) return fail('MAX_DEVELOPMENT', 'This district already has its final landmark.');
  if (!hasEvenDevelopmentAfter(state, space, 1)) return fail('UNEVEN_DEVELOPMENT', 'Develop evenly: no district may be more than one level above another.');
  const cost = space.development.costByLevel[asset.level + 1];
  if (availableCash(state, player.memberId) < cost) return fail('INSUFFICIENT_FUNDS', `Development costs ${cost} BoardCoins.`);
  transferMoney(state, player.memberId, null, cost);
  asset.level += 1;
  recordAction(state, actor, 'DEVELOPMENT_BUILT', { spaceId: space.id, level: asset.level, cost, landmark: asset.level === 5 });
  return { ok: true };
}

function botCashReserve(state, bot) {
  const difficulty = bot.botDifficulty ?? 'medium';
  const riskFactor = { easy: 0, medium: 0.35, hard: 0.65, impossible: 0.85 }[difficulty] ?? 0.35;
  const expectedRentExposure = BUSINESS_BOARD.reduce((sum, space) => {
    const asset = state.assets[space.id];
    if (!asset?.ownerMemberId || asset.ownerMemberId === bot.memberId || asset.mortgaged) return sum;
    const distance = (space.index - bot.position + BUSINESS_BOARD.length) % BUSINESS_BOARD.length;
    const chance = DICE_SUM_CHANCES[distance] ?? 0;
    return sum + rentForSpace(state, space, state.lastDiceTotal) * chance;
  }, 0);
  return BOT_RESERVES[difficulty] + Math.floor(expectedRentExposure * riskFactor);
}

function botValueOfAsset(state, space, memberIdValue) {
  const asset = state.assets[space.id];
  let value = space.purchasePrice ?? 0;
  if (space.category === 'district') {
    const group = BUSINESS_GROUPS[space.group];
    const owned = group.spaces.filter((id) => state.assets[id]?.ownerMemberId === memberIdValue).length;
    if (owned === group.spaces.length - 1) value += space.purchasePrice * 0.85;
    if (owned === group.spaces.length) value += space.purchasePrice * 0.35;
    value += (asset?.level ?? 0) * space.developmentCost * 0.8;
  }
  if (space.category === 'transport') value += countOwnedInGroup(state, memberIdValue, 'transport') * 45;
  if (space.category === 'service') value += countOwnedInGroup(state, memberIdValue, 'service') * 35;
  return value;
}

function botEvaluateTrade(state, botId, trade) {
  const receiveCash = trade.toMemberId === botId ? trade.offer.cash : trade.request.cash;
  const payCash = trade.toMemberId === botId ? trade.request.cash : trade.offer.cash;
  const receiveProperties = trade.toMemberId === botId ? trade.offer.properties : trade.request.properties;
  const payProperties = trade.toMemberId === botId ? trade.request.properties : trade.offer.properties;
  const receivedValue = receiveCash + receiveProperties.reduce((sum, id) => sum + botValueOfAsset(state, spaceById(id), botId), 0);
  const paidValue = payCash + payProperties.reduce((sum, id) => sum + botValueOfAsset(state, spaceById(id), botId), 0);
  return receivedValue - paidValue;
}

function chooseBotPurchase(state, bot, space) {
  const reserve = botCashReserve(state, bot);
  const remaining = availableCash(state, bot.memberId) - space.purchasePrice;
  const completesGroup = space.category === 'district'
    && BUSINESS_GROUPS[space.group].spaces.filter((id) => state.assets[id]?.ownerMemberId === bot.memberId).length === BUSINESS_GROUPS[space.group].spaces.length - 1;
  const rivalAssetCount = BUSINESS_BOARD.filter((entry) => state.assets[entry.id]?.ownerMemberId && state.assets[entry.id].ownerMemberId !== bot.memberId).length;
  if (bot.botDifficulty === 'easy') return remaining >= reserve && (space.category !== 'district' || space.baseRent >= 4);
  if (bot.botDifficulty === 'medium') return remaining >= reserve || (completesGroup && remaining >= 80);
  if (bot.botDifficulty === 'hard') return remaining >= Math.max(80, reserve - (completesGroup ? 90 : 0)) || (completesGroup && remaining >= 40);
  return remaining >= Math.max(40, reserve - (completesGroup ? 100 : 0)) || (completesGroup && rivalAssetCount >= 3 && remaining >= 20);
}

function botShouldDevelop(state, bot) {
  if (['easy'].includes(bot.botDifficulty)) return null;
  const reserve = botCashReserve(state, bot);
  const candidates = BUSINESS_BOARD.filter((space) => space.category === 'district'
    && state.assets[space.id]?.ownerMemberId === bot.memberId)
    .filter((space) => ownsCompleteGroup(state, bot.memberId, space.group)
      && groupSpaces(space.group).every((entry) => !state.assets[entry.id].mortgaged)
      && !hasTradeLock(state, space.id)
      && state.assets[space.id].level < 5
      && hasEvenDevelopmentAfter(state, space, 1))
    .map((space) => ({ space, cost: space.development.costByLevel[state.assets[space.id].level + 1] }));
  candidates.sort((a, b) => {
    const aLevel = state.assets[a.space.id].level;
    const bLevel = state.assets[b.space.id].level;
    return aLevel - bLevel || b.space.baseRent / b.cost - a.space.baseRent / a.cost;
  });
  const funds = availableCash(state, bot.memberId);
  const chosen = candidates.find(({ space, cost }) => funds - cost >= reserve
    && (bot.botDifficulty !== 'medium' || funds >= cost + 250)
    && (bot.botDifficulty !== 'hard' || funds >= cost + 150));
  return chosen ? { type: 'DEVELOP_ASSET', spaceId: chosen.space.id } : null;
}

function botShouldOfferTrade(state, bot) {
  if (!['hard', 'impossible'].includes(bot.botDifficulty) || state.phase !== 'roll') return null;
  if (state.players.some((player) => player.memberId === bot.memberId && state.round - (player.lastTradeRound ?? 0) < 3)) return null;
  for (const group of Object.keys(BUSINESS_GROUPS)) {
    const definition = BUSINESS_GROUPS[group];
    const owned = definition.spaces.filter((id) => state.assets[id]?.ownerMemberId === bot.memberId);
    const missing = definition.spaces.filter((id) => state.assets[id]?.ownerMemberId && state.assets[id]?.ownerMemberId !== bot.memberId);
    if (owned.length !== definition.spaces.length - 1 || missing.length !== 1) continue;
    const missingId = missing[0];
    const ownerId = state.assets[missingId]?.ownerMemberId;
    if (!ownerId) continue;
    const target = playerById(state, ownerId);
    if (!target || target.status !== 'active' || hasTradeLock(state, missingId)) continue;
    const cashOffer = Math.min(Math.floor(availableCash(state, bot.memberId) - botCashReserve(state, bot)), Math.max(80, Math.floor(spaceById(missingId).purchasePrice * 1.2)));
    if (cashOffer < 50) continue;
    return {
      type: 'OFFER_TRADE',
      toMemberId: target.memberId,
      offer: { cash: cashOffer, properties: [] },
      request: { cash: 0, properties: [missingId] },
    };
  }
  return null;
}

export function createBusinessEngine({ randomDie, randomIndex, now = () => new Date().toISOString() } = {}) {
  const rollDie = randomDie ?? (() => secureRandomInt(1, 7));
  const pickIndex = randomIndex ?? ((max) => secureRandomInt(0, max));

  function createInitialState({ room, members }) {
    const seats = [...(members ?? [])]
      .filter((member) => ['active', 'hidden', undefined, null].includes(member.status))
      .sort((a, b) => Number(a.seat_number) - Number(b.seat_number));
    if (seats.length < 2 || seats.length > 8) throw new Error('Business requires 2–8 active room members.');
    const configuredLimit = room?.settings?.roundLimit;
    const roundLimit = Number.isInteger(configuredLimit) && configuredLimit >= MIN_ROUND_LIMIT && configuredLimit <= MAX_ROUND_LIMIT
      ? configuredLimit : 60;
    const startedAt = safeNow(now);
    return {
      schemaVersion: 1,
      ruleset: 'boardconnect_business_v1.0',
      boardVersion: BUSINESS_BOARD_VERSION,
      board: clone(BUSINESS_BOARD),
      rules: {
        initialCash: STARTING_CASH,
        startSalary: 200,
        roundLimit,
        fullGroupBaseRentMultiplier: 2,
        mortgagePercent: 50,
        redemptionFeePercent: 10,
        developmentSalePercent: 50,
        auctionBidIncrement: AUCTION_BID_INCREMENT,
      },
      timers: { auctionDurationMs: AUCTION_DURATION_MS, auctionMaxDurationMs: AUCTION_MAX_DURATION_MS, tradeTtlMs: 45_000 },
      players: seats.map((member, index) => ({
        memberId: memberId(member),
        userId: member.user_id ?? null,
        displayName: member.display_name ?? `Player ${index + 1}`,
        seatNumber: Number(member.seat_number),
        isBot: member.is_bot === true,
        botDifficulty: member.bot_difficulty ?? 'medium',
        tokenColour: BUSINESS_TOKEN_COLOURS[index % BUSINESS_TOKEN_COLOURS.length],
        cash: STARTING_CASH,
        position: 0,
        status: 'active',
        skipTurns: 0,
        lastTradeRound: 0,
      })),
      order: seats.map(memberId),
      currentTurnMemberId: memberId(seats[0]),
      assets: createAssetLedger(),
      bank: { coins: BANK_STARTING_COINS, startingCoins: BANK_STARTING_COINS },
      eventDeckOrder: shuffleDeck(BUSINESS_EVENT_CARDS, pickIndex),
      eventDeckIndex: 0,
      eventHistory: [],
      pendingPurchase: null,
      auction: null,
      pendingDebt: null,
      tradeOffers: [],
      lastDice: null,
      lastDiceTotal: 7,
      doublesCount: 0,
      turnContext: null,
      phase: 'roll',
      round: 1,
      status: 'in_progress',
      winnerMemberId: null,
      completionReason: null,
      ranking: [],
      actionHistory: [],
      actionCount: 0,
      createdAt: startedAt,
      updatedAt: startedAt,
    };
  }

  function getPublicState({ state }) {
    return {
      schemaVersion: state.schemaVersion,
      ruleset: state.ruleset,
      boardVersion: state.boardVersion,
      board: clone(state.board),
      rules: clone(state.rules),
      timers: clone(state.timers),
      players: state.players.map((player) => ({
        memberId: player.memberId,
        userId: player.userId,
        displayName: player.displayName,
        seatNumber: player.seatNumber,
        isBot: player.isBot,
        botDifficulty: player.botDifficulty,
        tokenColour: player.tokenColour,
        cash: player.cash,
        position: player.position,
        status: player.status,
        skipTurns: player.skipTurns,
      })),
      order: [...state.order],
      currentTurnMemberId: state.currentTurnMemberId,
      assets: clone(state.assets),
      bank: { coins: state.bank.coins },
      eventCardsRemaining: Math.max(0, state.eventDeckOrder.length - state.eventDeckIndex),
      eventHistory: clone(state.eventHistory),
      pendingPurchase: clone(state.pendingPurchase),
      auction: clone(state.auction),
      pendingDebt: clone(state.pendingDebt),
      tradeOffers: state.tradeOffers.filter((offer) => offer.status === 'pending' || ['completed', 'rejected', 'cancelled', 'expired'].includes(offer.status)).slice(-20).map((offer) => clone(offer)),
      lastDice: clone(state.lastDice),
      lastDiceTotal: state.lastDiceTotal,
      doublesCount: state.doublesCount,
      phase: state.phase,
      round: state.round,
      status: state.status,
      winnerMemberId: state.winnerMemberId,
      completionReason: state.completionReason,
      ranking: clone(state.ranking),
      actionHistory: clone(state.actionHistory),
      actionCount: state.actionCount,
      createdAt: state.createdAt,
      updatedAt: state.updatedAt,
    };
  }

  function validateAndApplyAction({ state, action, actor, members }) {
    if (!state || state.status !== 'in_progress') return fail('MATCH_FINISHED', 'This match has already finished.');
    if (!Array.isArray(state.players) || state.players.length < 2 || state.players.length > 8
      || state.boardVersion !== BUSINESS_BOARD_VERSION || state.ruleset !== 'boardconnect_business_v1.0'
      || !Number.isInteger(state.round) || state.round < 1 || !Number.isInteger(state.rules?.roundLimit)
      || state.rules.roundLimit < MIN_ROUND_LIMIT || state.rules.roundLimit > MAX_ROUND_LIMIT
      || !state.assets || !state.bank || !Number.isSafeInteger(state.bank.coins) || state.bank.coins < 0
      || !['roll', 'purchase', 'auction', 'debt'].includes(state.phase)
      || !Array.isArray(state.eventDeckOrder) || !Number.isInteger(state.eventDeckIndex)
      || !Array.isArray(state.tradeOffers)) return fail('INVALID_SAVED_STATE', 'The saved Business match state is invalid.');
    if (!action || typeof action.type !== 'string') return fail('UNSUPPORTED_ACTION', 'Choose a valid Business action.');
    const validatedActor = validateActor({ state, actor, members });
    if (!validatedActor.ok) return validatedActor;
    const player = validatedActor.player;
    const nowValue = safeNow(now);
    const nextState = clone(state);
    nextState.updatedAt = nowValue;
    const nextPlayer = playerById(nextState, player.memberId);
    const actorCopy = { memberId: actor.memberId, displayName: nextPlayer.displayName };
    const type = action.type;

    const requireTurn = () => isCurrentTurn(nextState, actorCopy)
      ? null : fail('NOT_YOUR_TURN', 'It is not your turn to take this action.');
    const requirePhase = (expected) => nextState.phase === expected
      ? null : fail('WRONG_PHASE', `This action is not available during the ${nextState.phase} phase.`);
    const finish = (detail = {}) => {
      recordAction(nextState, actorCopy, type, detail);
      nextState.updatedAt = nowValue;
      return {
        ok: true,
        nextState,
        currentTurnMemberId: nextState.currentTurnMemberId,
        currentTurnUserId: playerById(nextState, nextState.currentTurnMemberId)?.userId ?? null,
        isComplete: nextState.status === 'completed',
      };
    };

    if (type === 'ROLL_DICE') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'A roll may not include client-supplied dice values.');
      const turnError = requireTurn(); if (turnError) return turnError;
      const phaseError = requirePhase('roll'); if (phaseError) return phaseError;
      const dieOne = Number(rollDie()); const dieTwo = Number(rollDie());
      if (![dieOne, dieTwo].every((face) => Number.isInteger(face) && face >= 1 && face <= 6)) {
        throw new Error('The injected dice source must return an integer from 1 to 6.');
      }
      const total = dieOne + dieTwo;
      const isDouble = dieOne === dieTwo;
      const doublesCount = isDouble ? nextState.doublesCount + 1 : 0;
      nextState.lastDice = [dieOne, dieTwo];
      nextState.lastDiceTotal = total;
      nextState.doublesCount = doublesCount;
      if (doublesCount >= 3) {
        const from = nextPlayer.position;
        nextPlayer.position = 10;
        nextState.doublesCount = 0;
        nextState.turnContext = null;
        endTurn(nextState, actorCopy);
        return finish({ dice: [dieOne, dieTwo], total, from, to: 10, tripleDoubles: true });
      }
      const from = nextPlayer.position;
      const raw = from + total;
      const startPasses = Math.floor(raw / BUSINESS_BOARD.length);
      if (startPasses > 0) {
        giveBankMoney(nextState, nextPlayer, nextState.rules.startSalary * startPasses);
        recordAction(nextState, actorCopy, 'START_SALARY', { amount: nextState.rules.startSalary * startPasses, passes: startPasses });
      }
      nextPlayer.position = raw % BUSINESS_BOARD.length;
      nextState.turnContext = { memberId: nextPlayer.memberId, bonusRoll: isDouble };
      const landed = BUSINESS_BOARD[nextPlayer.position];
      const effect = applyLandingEffect(nextState, nextPlayer, landed, actorCopy, nowValue);
      if (!effect.interrupted) {
        nextState.turnContext = null;
        finishRoll(nextState, nextPlayer, isDouble || landed.category === 'again');
      }
      return finish({ dice: [dieOne, dieTwo], total, from, to: nextPlayer.position, spaceId: landed.id, double: isDouble, interrupted: Boolean(effect.interrupted) });
    }

    if (type === 'BUY_ASSET') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The purchase action has unexpected fields.');
      const turnError = requireTurn(); if (turnError) return turnError;
      const phaseError = requirePhase('purchase'); if (phaseError) return phaseError;
      const pending = nextState.pendingPurchase;
      if (!pending || pending.memberId !== actor.memberId) return fail('NO_PENDING_PURCHASE', 'There is no purchase waiting for this player.');
      const space = spaceById(pending.spaceId);
      if (!space || nextState.assets[space.id]?.ownerMemberId) return fail('ASSET_UNAVAILABLE', 'This asset is no longer available.');
      if (availableCash(nextState, player.memberId) < space.purchasePrice) return fail('INSUFFICIENT_FUNDS', 'You do not have enough unlocked BoardCoins to buy this asset.');
      transferMoney(nextState, player.memberId, null, space.purchasePrice);
      nextState.assets[space.id].ownerMemberId = player.memberId;
      nextState.pendingPurchase = null;
      const context = nextState.turnContext;
      if (context?.bonusRoll) {
        nextState.currentTurnMemberId = player.memberId;
        nextState.phase = 'roll';
        nextState.turnContext = null;
      } else {
        finishInterruptedTurn(nextState);
      }
      return finish({ spaceId: space.id, amount: space.purchasePrice });
    }

    if (type === 'SET_RULES') {
      // Only the host (first human seat) may change rules, and only before the first roll.
      const host = nextState.players.filter((entry) => !entry.isBot).sort((a, b) => a.seatNumber - b.seatNumber)[0];
      if (host?.memberId !== actor.memberId || nextState.lastDice) return fail('RULES_LOCKED', 'Only the host can change rules before the first roll.');
      const wanted = action.rules ?? {};
      for (const key of ['doubleSet', 'auction', 'noRentInJail', 'mortgage', 'evenBuild', 'randomOrder']) {
        if (typeof wanted[key] === 'boolean') nextState.rules[key] = wanted[key];
      }
      if ([1000, 1500, 2000, 2500, 3000].includes(wanted.startingCash)) {
        nextState.rules.initialCash = wanted.startingCash;
        nextState.players.forEach((entry) => { entry.cash = wanted.startingCash; });
      }
      if (wanted.randomOrder === true) {
        for (let i = nextState.players.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [nextState.players[i], nextState.players[j]] = [nextState.players[j], nextState.players[i]];
        }
        nextState.currentTurnMemberId = nextState.players[0].memberId;
      }
      return finish({});
    }

    if (type === 'DECLINE_PURCHASE') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The decline action has unexpected fields.');
      const turnError = requireTurn(); if (turnError) return turnError;
      const phaseError = requirePhase('purchase'); if (phaseError) return phaseError;
      const pending = nextState.pendingPurchase;
      if (!pending || pending.memberId !== actor.memberId) return fail('NO_PENDING_PURCHASE', 'There is no purchase waiting for this player.');
      const space = spaceById(pending.spaceId);
      if (nextState.rules.auction === false) {
        finishInterruptedTurn(nextState);
        return finish({ spaceId: space.id });
      }
      startAuction(nextState, nextPlayer, space, nowValue);
      return finish({ spaceId: space.id, auctionExpiresAt: nextState.auction.expiresAt });
    }

    if (type === 'BID') {
      if (!ownKeysOnly(action, ['amount'])) return fail('INVALID_ACTION_FIELDS', 'The bid action contains unexpected fields.');
      if (nextState.phase !== 'auction' || !nextState.auction) return fail('NO_ACTIVE_AUCTION', 'There is no open auction.');
      const auction = nextState.auction;
      if (new Date(nowValue).getTime() >= new Date(auction.expiresAt).getTime()) return fail('AUCTION_EXPIRED', 'The auction has expired and must be resolved.');
      const amount = action.amount;
      if (!Number.isSafeInteger(amount) || amount < auction.highestBid + nextState.rules.auctionBidIncrement) {
        return fail('BID_TOO_LOW', `The next bid must be at least ${auction.highestBid + nextState.rules.auctionBidIncrement} BoardCoins.`);
      }
      const existingBidLock = auction.highestBidderId === player.memberId ? auction.highestBid : 0;
      if (availableCash(nextState, player.memberId) + existingBidLock < amount) return fail('INSUFFICIENT_FUNDS', 'Your available BoardCoins do not cover this bid and existing locked obligations.');
      auction.highestBid = amount;
      auction.highestBidderId = player.memberId;
      auction.bids.push({ memberId: player.memberId, amount, timestamp: nowValue });
      auction.passedMemberIds = auction.passedMemberIds.filter((id) => id !== player.memberId);
      auction.expiresAt = new Date(Math.min(new Date(auction.maxExpiresAt).getTime(), new Date(nowValue).getTime() + 5_000)).toISOString();
      if (player.isBot) {
        auction.botActedMemberIds = [...new Set([...auction.botActedMemberIds, player.memberId])];
        advanceAuctionBot(nextState);
      } else {
        auction.botActedMemberIds = [];
        auction.botQueueIndex = 0;
        advanceAuctionBot(nextState);
      }
      return finish({ spaceId: auction.spaceId, amount, bidderMemberId: player.memberId });
    }

    if (type === 'PASS_AUCTION') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The pass action has unexpected fields.');
      if (nextState.phase !== 'auction' || !nextState.auction) return fail('NO_ACTIVE_AUCTION', 'There is no open auction.');
      const auction = nextState.auction;
      if (player.isBot && actor.memberId !== nextState.currentTurnMemberId) return fail('NOT_YOUR_TURN', 'The bot auction seat is not active.');
      auction.passedMemberIds = [...new Set([...auction.passedMemberIds, player.memberId])];
      if (player.isBot) {
        auction.botActedMemberIds = [...new Set([...auction.botActedMemberIds, player.memberId])];
        advanceAuctionBot(nextState);
      }
      return finish({ spaceId: auction.spaceId, passedMemberId: player.memberId });
    }

    if (type === 'RESOLVE_AUCTION') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The auction resolution action has unexpected fields.');
      if (nextState.phase !== 'auction') return fail('NO_ACTIVE_AUCTION', 'There is no open auction.');
      const result = resolveAuction(nextState, nowValue, actorCopy);
      if (!result.ok) return result;
      return finish({ resolved: true });
    }

    if (type === 'DEVELOP_ASSET') {
      if (!ownKeysOnly(action, ['spaceId'])) return fail('INVALID_ACTION_FIELDS', 'The development action contains unexpected fields.');
      if (nextState.phase !== 'roll') return fail('WRONG_PHASE', 'Development is available during a normal turn, not during an auction, purchase or debt.');
      const turnError = requireTurn(); if (turnError) return turnError;
      const space = spaceById(action.spaceId);
      const result = developAsset(nextState, nextPlayer, space, actorCopy);
      if (!result.ok) return result;
      return finish({ spaceId: space.id, level: nextState.assets[space.id].level });
    }

    if (type === 'SELL_DEVELOPMENT') {
      if (!ownKeysOnly(action, ['spaceId'])) return fail('INVALID_ACTION_FIELDS', 'The sale action contains unexpected fields.');
      if (!actionIsDebtRelated(nextState, actorCopy, type) && (nextState.phase !== 'roll' || !isCurrentTurn(nextState, actorCopy))) {
        return fail('NOT_YOUR_TURN', 'Sell development during your turn or while resolving your debt.');
      }
      const space = spaceById(action.spaceId);
      const result = sellDevelopment(nextState, nextPlayer, space, actorCopy);
      if (!result.ok) return result;
      return finish({ spaceId: space.id, level: nextState.assets[space.id].level });
    }

    if (type === 'MORTGAGE_ASSET') {
      if (!ownKeysOnly(action, ['spaceId'])) return fail('INVALID_ACTION_FIELDS', 'The mortgage action contains unexpected fields.');
      if (!actionIsDebtRelated(nextState, actorCopy, type) && (nextState.phase !== 'roll' || !isCurrentTurn(nextState, actorCopy))) {
        return fail('NOT_YOUR_TURN', 'Mortgage assets during your turn or while resolving your debt.');
      }
      const space = spaceById(action.spaceId);
      const result = mortgageAsset(nextState, nextPlayer, space, actorCopy);
      if (!result.ok) return result;
      return finish({ spaceId: space.id, amount: nextState.assets[space.id].mortgageValue });
    }

    if (type === 'REDEEM_MORTGAGE') {
      if (!ownKeysOnly(action, ['spaceId'])) return fail('INVALID_ACTION_FIELDS', 'The redemption action contains unexpected fields.');
      const turnError = requireTurn(); if (turnError) return turnError;
      const phaseError = requirePhase('roll'); if (phaseError) return phaseError;
      const space = spaceById(action.spaceId);
      const result = redeemAsset(nextState, nextPlayer, space, actorCopy);
      if (!result.ok) return result;
      return finish({ spaceId: space.id });
    }

    if (type === 'PAY_DEBT') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The payment action has unexpected fields.');
      const phaseError = requirePhase('debt'); if (phaseError) return phaseError;
      const debt = nextState.pendingDebt;
      if (!debt || debt.debtorMemberId !== player.memberId) return fail('NO_PENDING_DEBT', 'There is no debt waiting for this player.');
      if (availableCash(nextState, player.memberId) < debt.amount) return fail('INSUFFICIENT_FUNDS', `You need ${debt.amount} BoardCoins and currently have ${player.cash}. Sell development or mortgage assets first.`);
      transferMoney(nextState, player.memberId, debt.creditorMemberId, debt.amount);
      const paid = { amount: debt.amount, creditorMemberId: debt.creditorMemberId, reason: debt.reason };
      nextState.pendingDebt = null;
      recordAction(nextState, actorCopy, 'DEBT_PAID', paid);
      finishInterruptedTurn(nextState);
      return finish(paid);
    }

    if (type === 'DECLARE_BANKRUPTCY') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The bankruptcy action has unexpected fields.');
      const phaseError = requirePhase('debt'); if (phaseError) return phaseError;
      const debt = nextState.pendingDebt;
      if (!debt || debt.debtorMemberId !== player.memberId) return fail('NO_PENDING_DEBT', 'There is no debt waiting for this player.');
      // Bankruptcy releases this debtor's revocable trade reservations first. Otherwise
      // a pending offer could artificially hide cash or assets that can still pay the debt.
      for (const offer of nextState.tradeOffers) {
        if (offer.status === 'pending' && (offer.fromMemberId === player.memberId || offer.toMemberId === player.memberId)) {
          offer.status = 'cancelled';
          offer.closedAt = nowValue;
        }
      }
      if (liquidationCapacity(nextState, nextPlayer) >= debt.amount) {
        return fail('BANKRUPTCY_PREMATURE', 'Cancel pending trades, then sell development or mortgage assets to satisfy this debt.');
      }
      const creditor = debt.creditorMemberId ? playerById(nextState, debt.creditorMemberId) : null;
      if (creditor && creditor.status === 'active') {
        creditor.cash += nextPlayer.cash;
        nextPlayer.cash = 0;
        for (const space of BUSINESS_BOARD) if (nextState.assets[space.id]?.ownerMemberId === player.memberId) nextState.assets[space.id].ownerMemberId = creditor.memberId;
      } else {
        nextState.bank.coins += nextPlayer.cash;
        nextPlayer.cash = 0;
        for (const space of BUSINESS_BOARD) {
          const asset = nextState.assets[space.id];
          if (asset?.ownerMemberId === player.memberId) {
            asset.ownerMemberId = null;
            asset.level = 0;
            asset.mortgaged = false;
          }
        }
      }
      nextPlayer.status = 'bankrupt';
      nextState.pendingDebt = null;
      if (!maybeCompleteBySurvivors(nextState)) endTurn(nextState, actorCopy);
      return finish({ creditorMemberId: debt.creditorMemberId });
    }

    if (type === 'OFFER_TRADE') {
      if (!ownKeysOnly(action, ['toMemberId', 'offer', 'request'])) return fail('INVALID_ACTION_FIELDS', 'The trade offer contains unexpected fields.');
      if (nextState.phase !== 'roll') return fail('TRADE_UNAVAILABLE', 'Trades are unavailable during a purchase, auction or debt resolution.');
      const result = createTradeOffer(nextState, actorCopy, action, nowValue);
      if (!result.ok) return result;
      nextPlayer.lastTradeRound = nextState.round;
      return finish({ tradeId: result.trade.id, toMemberId: result.trade.toMemberId, expiresAt: result.trade.expiresAt });
    }

    if (type === 'ACCEPT_TRADE') {
      if (!ownKeysOnly(action, ['tradeId'])) return fail('INVALID_ACTION_FIELDS', 'The trade acceptance contains unexpected fields.');
      const result = acceptTrade(nextState, actorCopy, action.tradeId, nowValue);
      if (!result.ok) return result;
      return finish({ tradeId: action.tradeId, committed: result.committed });
    }

    if (type === 'REJECT_TRADE' || type === 'CANCEL_TRADE') {
      if (!ownKeysOnly(action, ['tradeId'])) return fail('INVALID_ACTION_FIELDS', 'The trade close action contains unexpected fields.');
      const disposition = type === 'REJECT_TRADE' ? 'rejected' : 'cancelled';
      const result = closeTrade(nextState, actorCopy, action.tradeId, disposition, nowValue);
      if (!result.ok) return result;
      return finish({ tradeId: action.tradeId, disposition });
    }

    if (type === 'EXPIRE_TRADES') {
      if (!ownKeysOnly(action, [])) return fail('INVALID_ACTION_FIELDS', 'The expiry action has unexpected fields.');
      const expired = expireTrades(nextState, nowValue);
      if (expired.length === 0) return fail('NO_EXPIRED_TRADES', 'There are no expired trade offers to close.');
      return finish({ tradeIds: expired });
    }

    return fail('UNSUPPORTED_ACTION', `The action ${type} is not supported by Business Ruleset v1.0.`);
  }

  function getBotAction({ state, bot, room, members = [] }) {
    const seat = members.find((member) => memberId(member) === memberId(bot) && member.is_bot === true
      && ['active', 'hidden', undefined, null].includes(member.status));
    if (!state || bot?.is_bot !== true || !seat
      || (room?.id && seat.room_id && room.id !== seat.room_id)) return null;
    // Bot strategy receives only the same visible snapshot available to human seats.
    const visibleState = getPublicState({ state });
    if (visibleState.status !== 'in_progress' || visibleState.currentTurnMemberId !== memberId(seat)) return null;
    const player = playerById(visibleState, memberId(bot));
    if (!player || !isActivePlayer(player)) return null;
    const difficulty = ['easy', 'medium', 'hard', 'impossible'].includes(bot.bot_difficulty) ? bot.bot_difficulty : 'medium';

    if (visibleState.phase === 'debt' && visibleState.pendingDebt?.debtorMemberId === player.memberId) {
      if (availableCash(visibleState, player.memberId) >= visibleState.pendingDebt.amount) return { type: 'PAY_DEBT' };
      const developments = BUSINESS_BOARD.filter((space) => space.category === 'district'
        && visibleState.assets[space.id]?.ownerMemberId === player.memberId && visibleState.assets[space.id].level > 0
        && !hasTradeLock(visibleState, space.id) && hasEvenDevelopmentAfter(visibleState, space, -1));
      developments.sort((a, b) => visibleState.assets[b.id].level - visibleState.assets[a.id].level);
      if (developments.length) return { type: 'SELL_DEVELOPMENT', spaceId: developments[0].id };
      const mortgagable = BUSINESS_BOARD.filter((space) => visibleState.assets[space.id]?.ownerMemberId === player.memberId
        && !visibleState.assets[space.id].mortgaged && !hasTradeLock(visibleState, space.id)
        && (space.category !== 'district' || groupSpaces(space.group).every((entry) => visibleState.assets[entry.id].level === 0)));
      mortgagable.sort((a, b) => visibleState.assets[b.id].mortgageValue - visibleState.assets[a.id].mortgageValue);
      if (mortgagable.length && availableCash(visibleState, player.memberId) + mortgagable.reduce((sum, space) => sum + visibleState.assets[space.id].mortgageValue, 0) >= visibleState.pendingDebt.amount) {
        if (visibleState.rules.mortgage !== false) return { type: 'MORTGAGE_ASSET', spaceId: mortgagable[0].id };
      }
      if (liquidationCapacity(visibleState, player) < visibleState.pendingDebt.amount) return { type: 'DECLARE_BANKRUPTCY' };
      return mortgagable[0] && visibleState.rules.mortgage !== false ? { type: 'MORTGAGE_ASSET', spaceId: mortgagable[0].id } : { type: 'DECLARE_BANKRUPTCY' };
    }

    if (visibleState.phase === 'purchase' && visibleState.pendingPurchase?.memberId === player.memberId) {
      const space = spaceById(visibleState.pendingPurchase.spaceId);
      return chooseBotPurchase(visibleState, { ...player, cash: availableCash(visibleState, player.memberId), botDifficulty: difficulty }, space)
        ? { type: 'BUY_ASSET' } : { type: 'DECLINE_PURCHASE' };
    }

    if (visibleState.phase === 'auction' && visibleState.auction) {
      const auction = visibleState.auction;
      if (new Date(now()).getTime() >= new Date(auction.expiresAt).getTime()) return { type: 'RESOLVE_AUCTION' };
      if (auction.botActedMemberIds.includes(player.memberId)) return null;
      const space = spaceById(auction.spaceId);
      const rivalCount = auction.bids.length;
      const reserve = botCashReserve(visibleState, { ...player, botDifficulty: difficulty });
      const value = space ? botValueOfAsset(visibleState, space, player.memberId) : 0;
      const existingBidLock = auction.highestBidderId === player.memberId ? auction.highestBid : 0;
      const maxBid = Math.max(0, Math.min(availableCash(visibleState, player.memberId) + existingBidLock - reserve, Math.floor(value * (difficulty === 'easy' ? 0.65 : difficulty === 'medium' ? 0.8 : difficulty === 'hard' ? 1.05 : 1.2))));
      const bid = auction.highestBid + visibleState.rules.auctionBidIncrement;
      if (bid <= maxBid && (rivalCount < 3 || difficulty === 'impossible')) return { type: 'BID', amount: bid };
      return { type: 'PASS_AUCTION' };
    }

    if (visibleState.phase !== 'roll' || visibleState.currentTurnMemberId !== player.memberId) return null;

    const tradeToBot = visibleState.tradeOffers.find((offer) => offer.status === 'pending' && offer.toMemberId === player.memberId);
    if (tradeToBot) {
      const delta = botEvaluateTrade(visibleState, player.memberId, tradeToBot);
      const threshold = difficulty === 'easy' ? 100 : difficulty === 'medium' ? 50 : difficulty === 'hard' ? 10 : -10;
      return delta >= threshold ? { type: 'ACCEPT_TRADE', tradeId: tradeToBot.id } : { type: 'REJECT_TRADE', tradeId: tradeToBot.id };
    }

    const decisionPlayer = { ...player, cash: availableCash(visibleState, player.memberId), botDifficulty: difficulty };
    const development = botShouldDevelop(visibleState, decisionPlayer);
    if (development) return development;
    const trade = botShouldOfferTrade(visibleState, decisionPlayer);
    if (trade) return trade;
    return { type: 'ROLL_DICE' };
  }

  return { id: 'business', available: true, createInitialState, getPublicState, validateAndApplyAction, getBotAction };
}

const businessEngine = createBusinessEngine();
export default businessEngine;
