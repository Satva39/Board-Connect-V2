import { test, expect } from '@playwright/test';

async function openMockedSnakeMatch(page) {
  const userId = 'user-one';
  const roomId = '11111111-1111-4111-8111-111111111111';
  const publicState = {
    schemaVersion: 1,
    ruleset: 'boardconnect_snake_ladders_v1.0',
    board: {
      version: '1.0.0', size: 10, finish: 100,
      ladders: [{ from: 3, to: 22 }, { from: 5, to: 8 }, { from: 11, to: 26 }, { from: 20, to: 29 }, { from: 27, to: 56 }, { from: 36, to: 44 }, { from: 51, to: 67 }, { from: 71, to: 91 }, { from: 80, to: 100 }],
      snakes: [{ from: 17, to: 4 }, { from: 19, to: 7 }, { from: 21, to: 9 }, { from: 43, to: 34 }, { from: 50, to: 31 }, { from: 54, to: 34 }, { from: 62, to: 19 }, { from: 64, to: 60 }, { from: 87, to: 24 }, { from: 93, to: 73 }, { from: 95, to: 75 }, { from: 98, to: 79 }],
    },
    rules: { extraTurnOnSix: false, turnLimitPerSeat: 5 },
    players: [
      { memberId: 'seat-1', userId, displayName: 'Player One', seatNumber: 1, isBot: false, position: 0, lastRoll: null },
      { memberId: 'seat-2', userId: 'user-two', displayName: 'Player Two', seatNumber: 2, isBot: false, position: 0, lastRoll: null },
    ],
    currentTurnMemberId: 'seat-1', turnRollCount: 0, status: 'in_progress', winnerMemberId: null, actionHistory: [],
  };
  await page.addInitScript(({ currentUser }) => {
    localStorage.setItem('boardconnect-test-user', currentUser);
  }, { currentUser: userId });
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: userId, username: 'player1' } } }));
  await page.route('**/api/rooms/**', (route) => route.fulfill({ json: {
    room: { id: roomId, name: 'Test Snake Room', gameId: 'snake_ladders', gameName: 'Snake & Ladders', members: [{ id: 'seat-1', userId, displayName: 'Player One', seatNumber: 1 }, { id: 'seat-2', userId: 'user-two', displayName: 'Player Two', seatNumber: 2 }], status: 'in_progress', mode: 'real_players' },
    match: { game_id: 'snake_ladders', public_state: publicState, state_version: 1, updated_at: new Date().toISOString(), room_status: 'in_progress' },
  } }));
  await page.route('**/api/games/**/state', (route) => route.fulfill({ json: { match: { game_id: 'snake_ladders', public_state: publicState, state_version: 1, updated_at: new Date().toISOString(), room_status: 'in_progress' } } }));
  await page.goto(`/play/${roomId}`);
  await expect(page.getByTestId('snake-ladders-game')).toBeVisible();
  await expect(page.getByRole('button', { name: /roll dice/i })).toBeDisabled();
  await expect(page.getByText('Turn order')).toBeVisible();
}

test('Snake & Ladders renders responsive board and controls on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openMockedSnakeMatch(page);
  await expect(page.locator('.snake-board-frame')).toBeVisible();
  await expect(page.locator('.snake-board-canvas canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: /mute sound/i })).toBeVisible();
  const board = await page.locator('.snake-board-frame').boundingBox();
  expect(board.width).toBeGreaterThan(300);
  expect(board.height).toBeGreaterThan(300);
});

test('Snake & Ladders keeps board and controls within a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMockedSnakeMatch(page);
  await expect(page.locator('.snake-board-frame')).toBeVisible();
  await expect(page.locator('.snake-board-canvas canvas')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  const board = await page.locator('.snake-board-frame').boundingBox();
  expect(board.width).toBeLessThanOrEqual(390);
});
