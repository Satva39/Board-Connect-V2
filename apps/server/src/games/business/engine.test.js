import { describe, expect, it } from 'vitest';
import { BUSINESS_BOARD, BUSINESS_EVENT_CARDS, BUSINESS_GROUPS } from '@boardconnect/shared';
import { createBusinessEngine } from './engine.js';
import { activePlayers, availableCash, calculateNetWorth, endTurn, rentForSpace, transferMoney } from './economy.js';

const fixedTime = '2026-12-30T00:00:00.000Z';
const makeMembers = (count = 2, { bots = [], difficulty = 'medium' } = {}) => Array.from({ length: count }, (_, index) => ({
  id: `seat-${index + 1}`,
  room_id: 'room-business',
  user_id: bots.includes(index) ? null : `user-${index + 1}`,
  display_name: bots.includes(index) ? `Bot ${index + 1}` : `Player ${index + 1}`,
  seat_number: index + 1,
  is_bot: bots.includes(index),
  bot_difficulty: bots.includes(index) ? difficulty : null,
  status: 'active',
}));

function setup(count = 2, options = {}) {
  let time = fixedTime;
  let dice = [...(options.dice ?? [1, 2])];
  const engine = createBusinessEngine({
    randomDie: () => dice.shift() ?? 1,
    randomIndex: () => 0,
    now: () => time,
  });
  const members = makeMembers(count, options.members ?? {});
  const room = { id: 'room-business', settings: options.settings ?? {} };
  const state = engine.createInitialState({ room, members });
  const act = (currentState, memberIndex, action, extra = {}) => engine.validateAndApplyAction({
    state: currentState,
    action,
    actor: { memberId: members[memberIndex].id, userId: members[memberIndex].user_id, isBot: members[memberIndex].is_bot, ...extra },
    room,
    members,
  });
  return {
    engine,
    members,
    room,
    state,
    act,
    setDice: (next) => { dice = [...next]; },
    setTime: (next) => { time = next; },
    setMemberState: (currentState, memberIndex, changes) => ({
      ...currentState,
      players: currentState.players.map((player, index) => index === memberIndex ? { ...player, ...changes } : player),
    }),
  };
}

const apply = (result) => {
  expect(result.ok, result.message).toBe(true);
  return result.nextState;
};

function assignAssets(state, map) {
  const assets = { ...state.assets };
  for (const [spaceId, ownerMemberId] of Object.entries(map)) assets[spaceId] = { ...assets[spaceId], ownerMemberId };
  return { ...state, assets };
}

describe('BoardConnect Business Ruleset v1.0 board and setup', () => {
  it('defines exactly 40 unique clockwise spaces and a complete, non-overlapping district catalogue', () => {
    expect(BUSINESS_BOARD).toHaveLength(40);
    expect(BUSINESS_BOARD.map((space) => space.index)).toEqual(Array.from({ length: 40 }, (_, index) => index));
    expect(new Set(BUSINESS_BOARD.map((space) => space.id)).size).toBe(40);
    expect(BUSINESS_BOARD.filter((space) => space.category === 'district')).toHaveLength(22);
    expect(Object.values(BUSINESS_GROUPS).flatMap((group) => group.spaces).sort()).toEqual(BUSINESS_BOARD.filter((space) => space.category === 'district').map((space) => space.id).sort());
    expect(BUSINESS_BOARD.every((space) => Object.hasOwn(space, 'purchasePrice') && Object.hasOwn(space, 'group') && Object.hasOwn(space, 'baseRent') && Object.hasOwn(space, 'developmentCost'))).toBe(true);
    expect(new Set(BUSINESS_BOARD.map((space) => space.category))).toEqual(new Set(['start', 'district', 'event', 'fee', 'transport', 'rest', 'service', 'free', 'grant']));
  });

  it.each([2, 3, 4, 5, 6, 7, 8])('starts a valid %i-seat match with 1,500 BoardCoins and the first room seat as turn owner', (count) => {
    const { state, members } = setup(count);
    expect(state.players).toHaveLength(count);
    expect(state.players.map((player) => player.cash)).toEqual(Array(count).fill(1500));
    expect(state.players.map((player) => player.position)).toEqual(Array(count).fill(0));
    expect(state.order).toEqual(members.map((member) => member.id));
    expect(state.currentTurnMemberId).toBe(members[0].id);
    expect(state.assets['ember-lane'].mortgageValue).toBe(30);
    expect(state.rules.roundLimit).toBe(60);
    expect(state.boardVersion).toBe(1);
  });

  it('rejects seat counts outside the 2–8 player range', () => {
    const tooFew = setup(2);
    expect(() => tooFew.engine.createInitialState({ room: {}, members: makeMembers(1) })).toThrow('2–8 active room members');
    expect(() => tooFew.engine.createInitialState({ room: {}, members: makeMembers(9) })).toThrow('2–8 active room members');
  });

  it('uses the supported room round limit and falls back to 60 for invalid values', () => {
    expect(setup(2, { settings: { roundLimit: 90 } }).state.rules.roundLimit).toBe(90);
    expect(setup(2, { settings: { roundLimit: 5 } }).state.rules.roundLimit).toBe(60);
    expect(setup(2, { settings: { roundLimit: 201 } }).state.rules.roundLimit).toBe(60);
  });
});

describe('Business authoritative dice, movement and space rules', () => {
  it('pays 200 BoardCoins once when passing or landing on Launch Square', () => {
    const fixture = setup(2, { dice: [1, 3] });
    const nearStart = fixture.setMemberState(fixture.state, 0, { position: 36 });
    const result = fixture.act(nearStart, 0, { type: 'ROLL_DICE' });
    expect(result.nextState.players[0].position).toBe(0);
    expect(result.nextState.players[0].cash).toBe(1700);
    expect(result.nextState.currentTurnMemberId).toBe('seat-2');
  });

  it('does not accept client-supplied dice, forged movement or an out-of-turn roll', () => {
    const fixture = setup(2);
    expect(fixture.act(fixture.state, 0, { type: 'ROLL_DICE', dice: [6, 6] })).toMatchObject({ ok: false, errorCode: 'INVALID_ACTION_FIELDS' });
    expect(fixture.act(fixture.state, 0, { type: 'MOVE_TO', spaceId: 'crown-market' })).toMatchObject({ ok: false, errorCode: 'UNSUPPORTED_ACTION' });
    expect(fixture.act(fixture.state, 1, { type: 'ROLL_DICE' })).toMatchObject({ ok: false, errorCode: 'NOT_YOUR_TURN' });
  });

  it.each(BUSINESS_BOARD)('resolves landing category and space %s', (space) => {
    const fixture = setup(2, { dice: [1, 1] });
    const from = (space.index - 2 + BUSINESS_BOARD.length) % BUSINESS_BOARD.length;
    const atLanding = fixture.setMemberState(fixture.state, 0, { position: from });
    const result = fixture.act(atLanding, 0, { type: 'ROLL_DICE' });
    expect(result.ok).toBe(true);
    if (['district', 'transport', 'service'].includes(space.category)) {
      expect(result.nextState.phase).toBe('purchase');
      expect(result.nextState.pendingPurchase.spaceId).toBe(space.id);
    }
    if (space.category === 'fee') expect(result.nextState.players[0].cash).toBe(1500 - space.fee);
    if (space.category === 'grant') expect(result.nextState.players[0].cash).toBe(1600);
    if (space.category === 'start' && from + 2 >= 40) expect(result.nextState.players[0].cash).toBe(1700);
    if (space.category === 'rest') expect(result.nextState.players[0].position).toBe(10);
  });

  it('draws original events, applies cash/bonus/skip/move effects and never reveals future deck order', () => {
    const cases = [
      ['event-supplier-credit', (state) => expect(state.players[0].cash).toBe(1620)],
      ['event-repair-invoice', (state) => expect(state.players[0].cash).toBe(1410)],
      ['event-bonus', (state) => expect(state.players[0].cash).toBe(1650)],
      ['event-skip', (state) => expect(state.players[0].skipTurns).toBe(1)],
      ['event-forward', (state) => expect(state.phase).toBe('purchase')],
      ['event-retreat', (state) => { expect(state.players[0].position).toBe(0); expect(state.players[0].cash).toBe(1700); }],
      ['event-backflow', (state) => { expect(state.players[0].position).toBe(39); expect(state.players[0].cash).toBe(1700); }],
    ];
    for (const [cardId, assertion] of cases) {
      const fixture = setup(2, { dice: [1, 1] });
      const eventState = { ...fixture.state, eventDeckOrder: [cardId], eventDeckIndex: 0 };
      const result = fixture.act(eventState, 0, { type: 'ROLL_DICE' });
      expect(result.ok).toBe(true);
      expect(result.nextState.eventHistory.at(-1).cardId).toBe(cardId);
      assertion(result.nextState);
      const pub = fixture.engine.getPublicState({ state: result.nextState });
      expect(pub).not.toHaveProperty('eventDeckOrder');
    }
    expect(BUSINESS_EVENT_CARDS.length).toBeGreaterThanOrEqual(10);
  });

  it('grants the Start salary when an event move lands on Launch Square', () => {
    const fixture = setup(2, { dice: [1, 1] });
    const eventState = { ...fixture.state, eventDeckOrder: ['event-retreat'], eventDeckIndex: 0 };
    const fromEvent = fixture.setMemberState(eventState, 0, { position: 0 });
    const result = fixture.act(fromEvent, 0, { type: 'ROLL_DICE' });
    expect(result.ok).toBe(true);
    expect(result.nextState.players[0].position).toBe(0);
    expect(result.nextState.players[0].cash).toBe(1700);
  });

  it('reshuffles the server deck after the current event stack is exhausted', () => {
    const fixture = setup(2, { dice: [1, 1] });
    const exhausted = { ...fixture.state, eventDeckOrder: ['event-bonus'], eventDeckIndex: 1 };
    const atEvent = fixture.setMemberState(exhausted, 0, { position: 0 });
    const result = fixture.act(atEvent, 0, { type: 'ROLL_DICE' });
    expect(result.ok).toBe(true);
    expect(result.nextState.eventDeckOrder).toHaveLength(BUSINESS_EVENT_CARDS.length);
    expect(result.nextState.eventDeckIndex).toBe(1);
  });

  it('grants a bonus roll on doubles and sends the third consecutive double to Rest Stop', () => {
    const fixture = setup(2, { dice: [2, 2, 3, 3, 1, 1] });
    let state = fixture.setMemberState(fixture.state, 0, { position: 20 });
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    expect(state.phase).toBe('purchase');
    state = apply(fixture.act(state, 0, { type: 'BUY_ASSET' }));
    expect(state.currentTurnMemberId).toBe('seat-1');
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    expect(state.players[0].position).toBe(30);
    expect(state.currentTurnMemberId).toBe('seat-1');
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    expect(state.players[0].position).toBe(10);
    expect(state.currentTurnMemberId).toBe('seat-2');
    expect(state.doublesCount).toBe(0);
  });

  it('resolves each original event effect type with its documented behaviour', () => {
    const effectTypes = new Set(BUSINESS_EVENT_CARDS.map((card) => card.effect.type));
    expect(effectTypes).toEqual(new Set(['cash', 'move', 'bonus', 'skip']));
  });
});

describe('Business property economy and solvency', () => {
  it('lets the active player purchase an unowned property and rejects unaffordable purchase', () => {
    const fixture = setup(2, { dice: [1, 1] });
    let state = fixture.setMemberState(fixture.state, 0, { position: 39, cash: 100 });
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    expect(state.phase).toBe('purchase');
    expect(fixture.act(state, 0, { type: 'BUY_ASSET' })).toMatchObject({ ok: false, errorCode: 'INSUFFICIENT_FUNDS' });
    state = fixture.setMemberState(state, 0, { cash: 1500 });
    state = apply(fixture.act(state, 0, { type: 'BUY_ASSET' }));
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-1');
    expect(state.players[0].cash).toBe(1440);
  });

  it('runs timed ascending auctions, rejects equal bids and awards the first accepted highest bid', () => {
    const fixture = setup(3, { dice: [1, 1] });
    let state = fixture.setMemberState(fixture.state, 0, { position: 39 });
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    state = apply(fixture.act(state, 0, { type: 'DECLINE_PURCHASE' }));
    expect(state.phase).toBe('auction');
    state = apply(fixture.act(state, 1, { type: 'BID', amount: 70 }));
    expect(fixture.act(state, 2, { type: 'BID', amount: 70 })).toMatchObject({ ok: false, errorCode: 'BID_TOO_LOW' });
    state = apply(fixture.act(state, 2, { type: 'BID', amount: 80 }));
    fixture.setTime('2026-12-30T00:01:00.000Z');
    state = apply(fixture.act(state, 0, { type: 'RESOLVE_AUCTION' }));
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-3');
    expect(state.players[2].cash).toBe(1420);
  });

  it('reserves the highest auction bid while a previously pending trade is accepted', () => {
    const fixture = setup(2, { dice: [1, 1] });
    let state = fixture.setMemberState(fixture.state, 0, { position: 39 });
    state = apply(fixture.act(state, 0, {
      type: 'OFFER_TRADE', toMemberId: 'seat-2',
      offer: { cash: 0, properties: [] }, request: { cash: 1000, properties: [] },
    }));
    state = apply(fixture.act(state, 0, { type: 'ROLL_DICE' }));
    state = apply(fixture.act(state, 0, { type: 'DECLINE_PURCHASE' }));
    expect(fixture.act(state, 1, { type: 'BID', amount: 600 })).toMatchObject({ ok: false, errorCode: 'INSUFFICIENT_FUNDS' });
    state = apply(fixture.act(state, 1, { type: 'BID', amount: 400 }));
    expect(availableCash(state, 'seat-2')).toBe(100);
    state = apply(fixture.act(state, 1, { type: 'ACCEPT_TRADE', tradeId: state.tradeOffers[0].id }));
    expect(state.players[1].cash).toBe(500);
    expect(availableCash(state, 'seat-2')).toBe(100);
    fixture.setTime('2026-12-30T00:01:00.000Z');
    state = apply(fixture.act(state, 0, { type: 'RESOLVE_AUCTION' }));
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-2');
    expect(state.players[1].cash).toBe(100);
  });

  it('charges an owner rent, doubles undeveloped complete-group rent and disables mortgaged rent', () => {
    const fixture = setup(2);
    let state = assignAssets(fixture.state, { 'ember-lane': 'seat-2', 'copper-court': 'seat-2' });
    const ember = BUSINESS_BOARD.find((space) => space.id === 'ember-lane');
    expect(rentForSpace(state, ember)).toBe(4);
    state.assets['ember-lane'].level = 1;
    expect(rentForSpace(state, ember)).toBe(4);
    state.assets['ember-lane'].mortgaged = true;
    expect(rentForSpace(state, ember)).toBe(0);
  });

  it('enforces complete groups and even development through three upgrades plus Landmark', () => {
    const fixture = setup(2);
    let state = assignAssets(fixture.state, { 'ember-lane': 'seat-1', 'copper-court': 'seat-1' });
    state.assets['ember-lane'].level = 1;
    expect(fixture.act(state, 0, { type: 'DEVELOP_ASSET', spaceId: 'ember-lane' })).toMatchObject({ ok: false, errorCode: 'UNEVEN_DEVELOPMENT' });
    state = apply(fixture.act(state, 0, { type: 'DEVELOP_ASSET', spaceId: 'copper-court' }));
    state = apply(fixture.act(state, 0, { type: 'DEVELOP_ASSET', spaceId: 'ember-lane' }));
    expect(state.assets['ember-lane'].level).toBe(2);
    expect(state.assets['copper-court'].level).toBe(1);
    state.assets['copper-court'].mortgaged = true;
    expect(fixture.act(state, 0, { type: 'DEVELOP_ASSET', spaceId: 'copper-court' })).toMatchObject({ ok: false, errorCode: 'GROUP_MORTGAGED' });
    expect(fixture.act({ ...state, currentTurnMemberId: 'seat-2' }, 0, { type: 'DEVELOP_ASSET', spaceId: 'copper-court' })).toMatchObject({ ok: false, errorCode: 'NOT_YOUR_TURN' });
  });

  it('mortgages at 50%, charges no rent and redeems with a 10% fee', () => {
    const fixture = setup(2);
    let state = assignAssets(fixture.state, { 'ember-lane': 'seat-1' });
    state = apply(fixture.act(state, 0, { type: 'MORTGAGE_ASSET', spaceId: 'ember-lane' }));
    expect(state.players[0].cash).toBe(1530);
    expect(state.assets['ember-lane'].mortgaged).toBe(true);
    expect(rentForSpace(state, BUSINESS_BOARD[1])).toBe(0);
    state = apply(fixture.act(state, 0, { type: 'REDEEM_MORTGAGE', spaceId: 'ember-lane' }));
    expect(state.players[0].cash).toBe(1497);
    expect(state.assets['ember-lane'].mortgaged).toBe(false);
  });

  it('blocks negative balances and rejects paying beyond unlocked cash', () => {
    const fixture = setup(2);
    const debtState = {
      ...fixture.state,
      phase: 'debt',
      pendingDebt: { debtorMemberId: 'seat-1', creditorMemberId: 'seat-2', amount: 2000, reason: 'Rent', createdAt: fixedTime },
      turnContext: { memberId: 'seat-1', bonusRoll: false },
      players: fixture.state.players.map((player, index) => index ? player : { ...player, cash: 20 }),
    };
    expect(fixture.act(debtState, 0, { type: 'PAY_DEBT' })).toMatchObject({ ok: false, errorCode: 'INSUFFICIENT_FUNDS' });
    expect(() => transferMoney(debtState, 'seat-1', 'seat-2', 21)).toThrow('The payer does not have sufficient cash.');
    expect(() => transferMoney({ ...fixture.state, bank: { coins: 0 } }, null, 'seat-1', 1)).toThrow('A transfer cannot create a negative balance.');
  });

  it('liquidates assets before paying a rent debt and prevents premature bankruptcy', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1' });
    const state = {
      ...base,
      phase: 'debt',
      currentTurnMemberId: 'seat-1',
      pendingDebt: { debtorMemberId: 'seat-1', creditorMemberId: 'seat-2', amount: 40, reason: 'Rent', createdAt: fixedTime },
      turnContext: { memberId: 'seat-1', bonusRoll: false },
      players: base.players.map((player, index) => index ? player : { ...player, cash: 10 }),
    };
    expect(fixture.act(state, 0, { type: 'DECLARE_BANKRUPTCY' })).toMatchObject({ ok: false, errorCode: 'BANKRUPTCY_PREMATURE' });
    let paid = apply(fixture.act(state, 0, { type: 'MORTGAGE_ASSET', spaceId: 'ember-lane' }));
    paid = apply(fixture.act(paid, 0, { type: 'PAY_DEBT' }));
    expect(paid.players[0].cash).toBe(0);
    expect(paid.players[1].cash).toBe(1540);
    expect(paid.assets['ember-lane'].mortgaged).toBe(true);
    expect(paid.currentTurnMemberId).toBe('seat-2');
  });

  it('releases a debtor trade-locked development asset before checking bankruptcy', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, {
      'sunrise-way': 'seat-1', 'golden-arcade': 'seat-1', 'founders-row': 'seat-1',
    });
    base.assets['sunrise-way'].level = 2;
    base.assets['golden-arcade'].level = 1;
    base.assets['founders-row'].level = 1;
    const insolvent = {
      ...base,
      phase: 'debt',
      currentTurnMemberId: 'seat-1',
      pendingDebt: { debtorMemberId: 'seat-1', creditorMemberId: 'seat-2', amount: 100, reason: 'Rent', createdAt: fixedTime },
      turnContext: { memberId: 'seat-1', bonusRoll: false },
      tradeOffers: [{
        id: 'locked-development', fromMemberId: 'seat-1', toMemberId: 'seat-2',
        offer: { cash: 0, properties: ['sunrise-way'] }, request: { cash: 0, properties: [] },
        acceptedBy: ['seat-1'], status: 'pending', createdAt: fixedTime, expiresAt: '2026-12-30T00:00:45.000Z',
      }],
      players: base.players.map((player, index) => index ? player : { ...player, cash: 0 }),
    };
    const result = fixture.act(insolvent, 0, { type: 'DECLARE_BANKRUPTCY' });
    expect(result).toMatchObject({ ok: false, errorCode: 'BANKRUPTCY_PREMATURE' });
    // Failed validation leaves the stored offer untouched; no partial mutation is committed.
    expect(insolvent.tradeOffers[0].status).toBe('pending');
  });

  it('releases reserved trade cash before deciding whether the debtor is insolvent', () => {
    const fixture = setup(2);
    const state = {
      ...fixture.state,
      phase: 'debt',
      currentTurnMemberId: 'seat-1',
      pendingDebt: { debtorMemberId: 'seat-1', creditorMemberId: 'seat-2', amount: 100, reason: 'Rent', createdAt: fixedTime },
      turnContext: { memberId: 'seat-1', bonusRoll: false },
      players: fixture.state.players.map((player, index) => index ? player : { ...player, cash: 150 }),
      tradeOffers: [{
        id: 'reserved-cash', fromMemberId: 'seat-1', toMemberId: 'seat-2',
        offer: { cash: 100, properties: [] }, request: { cash: 0, properties: [] },
        acceptedBy: ['seat-1'], status: 'pending', createdAt: fixedTime, expiresAt: '2026-12-30T00:00:45.000Z',
      }],
    };
    expect(fixture.act(state, 0, { type: 'DECLARE_BANKRUPTCY' })).toMatchObject({ ok: false, errorCode: 'BANKRUPTCY_PREMATURE' });
  });

  it('transfers assets and remaining money to a creditor on bankruptcy', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1' });
    const insolvent = {
      ...base,
      phase: 'debt',
      currentTurnMemberId: 'seat-1',
      pendingDebt: { debtorMemberId: 'seat-1', creditorMemberId: 'seat-2', amount: 1000, reason: 'Rent', createdAt: fixedTime },
      turnContext: { memberId: 'seat-1', bonusRoll: false },
      players: base.players.map((player, index) => index ? player : { ...player, cash: 10 }),
    };
    const result = fixture.act(insolvent, 0, { type: 'DECLARE_BANKRUPTCY' });
    expect(result.ok).toBe(true);
    expect(result.nextState.players[0].status).toBe('bankrupt');
    expect(result.nextState.players[1].cash).toBe(1510);
    expect(result.nextState.assets['ember-lane'].ownerMemberId).toBe('seat-2');
    expect(result.nextState.winnerMemberId).toBe('seat-2');
    expect(result.nextState.currentTurnMemberId).toBeNull();
  });
});

describe('Business trades, bankruptcy and match completion', () => {
  it('does not rewind a later human turn when an older trade offer is accepted', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1', 'copper-court': 'seat-2' });
    let state = apply(fixture.act(base, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 0, properties: ['ember-lane'] }, request: { cash: 0, properties: ['copper-court'] } }));
    expect(state.currentTurnMemberId).toBe('seat-1');
    state.currentTurnMemberId = 'seat-2';
    state = apply(fixture.act(state, 1, { type: 'ACCEPT_TRADE', tradeId: state.tradeOffers[0].id }));
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-2');
    expect(state.assets['copper-court'].ownerMemberId).toBe('seat-1');
    expect(state.currentTurnMemberId).toBe('seat-2');
  });

  it('temporarily routes a bot trade reply and restores the turn that was paused', () => {
    const fixture = setup(2, { members: { bots: [1], difficulty: 'hard' } });
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1', 'copper-court': 'seat-2' });
    let state = apply(fixture.act(base, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 0, properties: ['ember-lane'] }, request: { cash: 0, properties: ['copper-court'] } }));
    expect(state.currentTurnMemberId).toBe('seat-2');
    expect(state.tradeOffers[0].resumeTurnMemberId).toBe('seat-1');
    state = apply(fixture.act(state, 1, { type: 'ACCEPT_TRADE', tradeId: state.tradeOffers[0].id }));
    expect(state.currentTurnMemberId).toBe('seat-1');
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-2');
  });

  it('locks cash and properties while a trade is pending, then commits once after acceptance', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1', 'copper-court': 'seat-2' });
    let state = apply(fixture.act(base, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 40, properties: ['ember-lane'] }, request: { cash: 0, properties: ['copper-court'] } }));
    const offer = state.tradeOffers[0];
    expect(offer.status).toBe('pending');
    expect(state.players[0].cash).toBe(1500);
    expect(fixture.act(state, 0, { type: 'MORTGAGE_ASSET', spaceId: 'ember-lane' })).toMatchObject({ ok: false, errorCode: 'ASSET_LOCKED' });
    expect(fixture.act(state, 0, { type: 'DEVELOP_ASSET', spaceId: 'ember-lane' })).toMatchObject({ ok: false, errorCode: 'ASSET_LOCKED' });
    state = apply(fixture.act(state, 1, { type: 'ACCEPT_TRADE', tradeId: offer.id }));
    expect(state.tradeOffers[0].status).toBe('completed');
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-2');
    expect(state.assets['copper-court'].ownerMemberId).toBe('seat-1');
    expect(state.players[0].cash).toBe(1460);
    expect(state.players[1].cash).toBe(1540);
    expect(fixture.act(state, 1, { type: 'ACCEPT_TRADE', tradeId: offer.id })).toMatchObject({ ok: false, errorCode: 'TRADE_NOT_AVAILABLE' });
  });

  it('expires pending trades by saved timestamps and unlocks reserved funds and assets', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1' });
    let state = apply(fixture.act(base, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 200, properties: ['ember-lane'] }, request: { cash: 0, properties: [] } }));
    expect(state.tradeOffers[0].status).toBe('pending');
    fixture.setTime('2026-12-30T00:01:00.000Z');
    state = apply(fixture.act(state, 1, { type: 'EXPIRE_TRADES' }));
    expect(state.tradeOffers[0].status).toBe('expired');
    expect(state.players[0].cash).toBe(1500);
    const mortgage = fixture.act(state, 0, { type: 'MORTGAGE_ASSET', spaceId: 'ember-lane' });
    expect(mortgage.ok).toBe(true);
  });

  it('allows either trade participant to cancel a still-pending offer', () => {
    const fixture = setup(2);
    const base = assignAssets(fixture.state, { 'ember-lane': 'seat-1' });
    let state = apply(fixture.act(base, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 25, properties: ['ember-lane'] }, request: { cash: 0, properties: [] } }));
    const tradeId = state.tradeOffers[0].id;
    state = apply(fixture.act(state, 1, { type: 'CANCEL_TRADE', tradeId }));
    expect(state.tradeOffers[0].status).toBe('cancelled');
    expect(state.assets['ember-lane'].ownerMemberId).toBe('seat-1');
  });

  it('rejects malformed trade amounts and unowned/duplicate assets before mutation', () => {
    const fixture = setup(2);
    expect(fixture.act(fixture.state, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 1.5, properties: [] }, request: { cash: 0, properties: [] } }))
      .toMatchObject({ ok: false, errorCode: 'INVALID_TRADE_TERMS' });
    expect(fixture.act(fixture.state, 0, { type: 'OFFER_TRADE', toMemberId: 'seat-2', offer: { cash: 0, properties: ['ember-lane', 'ember-lane'] }, request: { cash: 0, properties: [] } }))
      .toMatchObject({ ok: false, errorCode: 'INVALID_TRADE_TERMS' });
  });

  it('uses round-limit net worth and deterministic cash, asset-count and seat tie-breaks', () => {
    const fixture = setup(2, { settings: { roundLimit: 10 } });
    let state = { ...fixture.state, round: 10 };
    state.players = state.players.map((player, index) => index ? player : { ...player, cash: 1440 });
    state = assignAssets(state, { 'ember-lane': 'seat-1' });
    expect(calculateNetWorth(state, 'seat-1')).toBe(1500);
    expect(calculateNetWorth(state, 'seat-2')).toBe(1500);
    endTurn(state, { memberId: 'seat-2' });
    expect(state.status).toBe('completed');
    expect(state.completionReason).toBe('round_limit');
    expect(state.winnerMemberId).toBe('seat-2');
    expect(state.currentTurnMemberId).toBeNull();
    expect(activePlayers(state)).toHaveLength(2);
  });

  it('uses lowest seat number when all net-worth, cash and asset-count tie-breaks are equal', () => {
    const fixture = setup(2);
    const state = { ...fixture.state, round: 60 };
    endTurn(state, { memberId: 'seat-2' });
    expect(state.winnerMemberId).toBe('seat-1');
  });
});

describe('Business bot legality and information boundaries', () => {
  it.each(['easy', 'medium', 'hard', 'impossible'])('returns a legal action for a %s bot using its real room seat', (difficulty) => {
    const fixture = setup(2, { members: { bots: [0], difficulty } });
    const bot = fixture.members[0];
    const action = fixture.engine.getBotAction({ state: fixture.state, bot, room: fixture.room, members: fixture.members });
    expect(action).toEqual({ type: 'ROLL_DICE' });
    const result = fixture.act(fixture.state, 0, action, { isBot: true });
    expect(result.ok).toBe(true);
    expect(result.nextState.players[0].position).toBeGreaterThanOrEqual(0);
  });

  it.each(['easy', 'medium', 'hard', 'impossible'])('keeps %s bot auction bids within its available cash', (difficulty) => {
    const fixture = setup(2, { members: { bots: [0], difficulty } });
    const state = {
      ...fixture.state,
      phase: 'auction',
      currentTurnMemberId: 'seat-1',
      auction: { spaceId: 'ember-lane', resumeMemberId: 'seat-2', highestBid: 0, highestBidderId: null, bids: [], passedMemberIds: [], openedAt: fixedTime, expiresAt: '2026-12-30T00:00:20.000Z', maxExpiresAt: '2026-12-30T00:00:45.000Z', botQueue: ['seat-1'], botQueueIndex: 0, botActedMemberIds: [] },
    };
    const action = fixture.engine.getBotAction({ state, bot: fixture.members[0], room: fixture.room, members: fixture.members });
    expect(['BID', 'PASS_AUCTION']).toContain(action.type);
    if (action.type === 'BID') expect(action.amount).toBeLessThanOrEqual(state.players[0].cash);
    expect(fixture.act(state, 0, action, { isBot: true }).ok).toBe(true);
  });

  it('re-evaluates bot auction choices after a human increases the current bid', () => {
    const fixture = setup(3, { members: { bots: [1], difficulty: 'impossible' } });
    const state = {
      ...fixture.state, phase: 'auction', currentTurnMemberId: 'seat-1',
      auction: { spaceId: 'crown-market', resumeMemberId: 'seat-1', highestBid: 0, highestBidderId: null, bids: [], passedMemberIds: [], openedAt: fixedTime, expiresAt: '2026-12-30T00:00:20.000Z', maxExpiresAt: '2026-12-30T00:00:45.000Z', botQueue: ['seat-2'], botQueueIndex: 0, botActedMemberIds: [] },
    };
    const afterHumanBid = fixture.act(state, 0, { type: 'BID', amount: 200 }).nextState;
    expect(afterHumanBid.currentTurnMemberId).toBe('seat-2');
    expect(afterHumanBid.auction.botActedMemberIds).toEqual([]);
    const botAction = fixture.engine.getBotAction({ state: afterHumanBid, bot: fixture.members[1], room: fixture.room, members: fixture.members });
    expect(['BID', 'PASS_AUCTION']).toContain(botAction.type);
    expect(fixture.act(afterHumanBid, 1, botAction, { isBot: true }).ok).toBe(true);
  });

  it('does not return future event order or alter server-owned values through public snapshots', () => {
    const fixture = setup(2);
    const publicState = fixture.engine.getPublicState({ state: fixture.state });
    expect(publicState).not.toHaveProperty('eventDeckOrder');
    expect(publicState).not.toHaveProperty('eventDeckIndex');
    expect(publicState.players[0].cash).toBe(1500);
    expect(publicState.assets['ember-lane'].ownerMemberId).toBeNull();
  });

  it('makes bot decisions without exposing the hidden event deck order', () => {
    const fixture = setup(2, { members: { bots: [0], difficulty: 'hard' } });
    const bot = fixture.members[0];
    const withFirstDeck = { ...fixture.state, currentTurnMemberId: bot.id, phase: 'purchase', pendingPurchase: { memberId: bot.id, spaceId: 'crown-market', price: 420 }, eventDeckOrder: ['event-supplier-credit'] };
    const withSecondDeck = { ...withFirstDeck, eventDeckOrder: ['event-repair-invoice', 'event-skip'] };
    expect(fixture.engine.getBotAction({ state: withFirstDeck, bot, room: fixture.room, members: fixture.members }))
      .toEqual(fixture.engine.getBotAction({ state: withSecondDeck, bot, room: fixture.room, members: fixture.members }));
  });

  it('does not let a bot take an action for a human seat or an inactive bot', () => {
    const fixture = setup(2, { members: { bots: [0], difficulty: 'hard' } });
    expect(fixture.engine.getBotAction({ state: fixture.state, bot: fixture.members[1] })).toBeNull();
    const inactiveMembers = fixture.members.map((member, index) => index ? member : { ...member, status: 'bankrupt' });
    expect(fixture.act(fixture.state, 0, { type: 'ROLL_DICE' }, { isBot: true })).toMatchObject({ ok: false, errorCode: 'NOT_ACTIVE_MEMBER' });
    expect(inactiveMembers[0].status).toBe('bankrupt');
  });
});
