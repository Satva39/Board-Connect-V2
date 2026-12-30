import { test, expect } from '@playwright/test';
import { BUSINESS_BOARD } from '@boardconnect/shared';

async function openMockedBusinessMatch(page) {
  const userId = 'business-user-one';
  const roomId = '22222222-2222-4222-8222-222222222222';
  const assets = Object.fromEntries(BUSINESS_BOARD.filter((space) => space.purchasePrice !== null).map((space) => [space.id, {
    ownerMemberId: null, level: 0, mortgaged: false, mortgageValue: Math.floor(space.purchasePrice * 0.5),
  }]));
  const publicState = {
    schemaVersion: 1, ruleset: 'boardconnect_business_v1.0', boardVersion: 1,
    board: BUSINESS_BOARD, rules: { initialCash: 1500, startSalary: 200, roundLimit: 60 },
    timers: { auctionDurationMs: 20000, auctionMaxDurationMs: 45000, tradeTtlMs: 45000 },
    players: [
      { memberId: 'seat-1', userId, displayName: 'Player One', seatNumber: 1, isBot: false, botDifficulty: 'medium', tokenColour: '#e76f51', cash: 1500, position: 0, status: 'active', skipTurns: 0 },
      { memberId: 'seat-2', userId: 'business-user-two', displayName: 'Player Two', seatNumber: 2, isBot: false, botDifficulty: 'medium', tokenColour: '#2a9d8f', cash: 1500, position: 0, status: 'active', skipTurns: 0 },
    ],
    order: ['seat-1', 'seat-2'], currentTurnMemberId: 'seat-1', assets, bank: { coins: 1000000000 },
    eventCardsRemaining: 12, eventHistory: [], pendingPurchase: null, auction: null, pendingDebt: null, tradeOffers: [],
    lastDice: null, lastDiceTotal: 7, doublesCount: 0, phase: 'roll', round: 1,
    status: 'in_progress', winnerMemberId: null, completionReason: null, ranking: [], actionHistory: [], actionCount: 0,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  await page.addInitScript(({ currentUser }) => localStorage.setItem('boardconnect-test-user', currentUser), { currentUser: userId });
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: userId, username: 'business-player' } } }));
  await page.route('**/api/rooms/**', (route) => route.fulfill({ json: {
    room: { id: roomId, name: 'Business Test Room', gameId: 'business', gameName: 'Business', members: [
      { id: 'seat-1', userId, displayName: 'Player One', seatNumber: 1 },
      { id: 'seat-2', userId: 'business-user-two', displayName: 'Player Two', seatNumber: 2 },
    ], status: 'in_progress', mode: 'real_players', settings: { roundLimit: 60 } },
    match: { game_id: 'business', public_state: publicState, state_version: 1, updated_at: new Date().toISOString(), room_status: 'in_progress' },
  } }));
  await page.route('**/api/games/**/state', (route) => route.fulfill({ json: { match: {
    game_id: 'business', public_state: publicState, state_version: 1, updated_at: new Date().toISOString(), room_status: 'in_progress',
  } } }));
  await page.goto(`/play/${roomId}`);
  await expect(page.getByTestId('business-game')).toBeVisible();
}

test('Business displays its 3D perspective board, confirmed dice and asset panels on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openMockedBusinessMatch(page);
  await expect(page.locator('.business-board-frame svg')).toBeVisible();
  await expect(page.locator('.business-dice-cubes')).toBeVisible();
  await expect(page.getByRole('button', { name: /roll two dice/i })).toBeEnabled();
  await expect(page.getByText('40-space market board')).toBeVisible();
  const board = await page.locator('.business-board-frame').boundingBox();
  expect(board.width).toBeGreaterThan(300);
  expect(board.height).toBeGreaterThan(300);
});

test('Business keeps its board accessible inside a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMockedBusinessMatch(page);
  await expect(page.locator('.business-board-frame svg')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Game panels' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  const board = await page.locator('.business-board-frame').boundingBox();
  expect(board.width).toBeLessThanOrEqual(390);
});
