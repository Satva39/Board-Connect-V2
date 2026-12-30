/**
 * BoardConnect Business Ruleset v1.0 — original 40-space board data.
 * This is the single source of truth consumed by the server engine, Phaser UI and guide.
 */
const district = (index, id, displayName, group, purchasePrice, baseRent, developmentCost) => ({
  index, id, displayName, category: 'district', purchasePrice, group, baseRent, developmentCost,
  development: { maxLevel: 5, rentMultipliers: [1, 5, 14, 30, 40, 50], costByLevel: [0, developmentCost, developmentCost, developmentCost, developmentCost, developmentCost], salePercent: 50 },
});
const special = (index, id, displayName, category, extra = {}) => ({
  index, id, displayName, category, purchasePrice: null, group: null, baseRent: 0, developmentCost: null, ...extra,
});
const transport = (index, id, displayName) => ({
  index, id, displayName, category: 'transport', purchasePrice: 200, group: 'transport', baseRent: 25, developmentCost: null,
  rentByOwnedCount: [0, 25, 50, 100, 200, 300, 400, 500],
});
const service = (index, id, displayName) => ({
  index, id, displayName, category: 'service', purchasePrice: 150, group: 'service', baseRent: 4, developmentCost: null,
  diceRentMultiplier: [0, 4, 10],
});

export const BUSINESS_BOARD_VERSION = 1;
export const BUSINESS_BOARD = Object.freeze([
  special(0, 'start', 'Start', 'start', { salary: 200 }),
  transport(1, 'great-wall-of-china', 'Great Wall of China'),
  special(2, 'chance', 'Chance', 'event'),
  transport(3, 'petra', 'Petra'),
  district(4, 'manchester', 'Manchester', 'ember', 60, 4, 50),
  district(5, 'oslo', 'Oslo', 'ember', 80, 6, 50),
  special(6, 'chance-2', 'Chance', 'event'),
  district(7, 'melbourne', 'Melbourne', 'amber', 100, 6, 50),
  transport(8, 'christ-the-redeemer', 'Christ the Redeemer'),
  district(9, 'chennai', 'Chennai', 'amber', 120, 8, 50),
  special(10, 'jail', 'Jail', 'rest'),
  district(11, 'wellington', 'Wellington', 'amber', 120, 8, 50),
  district(12, 'berlin', 'Berlin', 'grove', 140, 10, 100),
  special(13, 'chance-3', 'Chance', 'event'),
  district(14, 'los-angeles', 'Los Angeles', 'grove', 160, 12, 100),
  transport(15, 'machu-picchu', 'Machu Picchu'),
  district(16, 'zurich', 'Zurich', 'grove', 160, 12, 100),
  district(17, 'singapore', 'Singapore', 'lagoon', 180, 14, 100),
  district(18, 'ahmedabad', 'Ahmedabad', 'lagoon', 180, 14, 100),
  district(19, 'dubai', 'Dubai', 'azure', 200, 16, 150),
  special(20, 'skip-1-turn', 'Skip 1 Turn', 'skip'),
  special(21, 'tax', 'Tax', 'fee', { fee: 100 }),
  transport(22, 'chichen-itza', 'Chichen Itza'),
  district(23, 'ottawa', 'Ottawa', 'azure', 220, 18, 150),
  special(24, 'chance-4', 'Chance', 'event'),
  district(25, 'lisbon', 'Lisbon', 'azure', 240, 20, 150),
  district(26, 'las-vegas', 'Las Vegas', 'indigo', 260, 22, 150),
  district(27, 'paris', 'Paris', 'indigo', 280, 24, 150),
  special(28, 'chance-5', 'Chance', 'event'),
  transport(29, 'colosseum', 'Colosseum'),
  special(30, 'tax-2', 'Tax', 'fee', { fee: 200 }),
  district(31, 'guwahati', 'Guwahati', 'indigo', 260, 22, 150),
  special(32, 'chance-6', 'Chance', 'event'),
  district(33, 'havana', 'Havana', 'violet', 300, 26, 200),
  district(34, 'perth', 'Perth', 'violet', 300, 26, 200),
  district(35, 'miami', 'Miami', 'violet', 320, 28, 200),
  transport(36, 'taj-mahal', 'Taj Mahal'),
  special(37, 'get-another-turn', 'Get Another Turn', 'again'),
  district(38, 'manchester-2', 'Manchester', 'rose', 360, 35, 200),
  district(39, 'colombo', 'Colombo', 'rose', 400, 50, 200),
]);

export const BUSINESS_GROUPS = Object.freeze({
  ember: { label: 'Ember', colour: '#d97757', spaces: ['manchester', 'oslo'], developmentCost: 50 },
  amber: { label: 'Amber', colour: '#e6aa35', spaces: ['melbourne', 'chennai', 'wellington'], developmentCost: 50 },
  grove: { label: 'Grove', colour: '#6eae72', spaces: ['berlin', 'los-angeles', 'zurich'], developmentCost: 100 },
  lagoon: { label: 'Lagoon', colour: '#47aeb1', spaces: ['singapore', 'ahmedabad'], developmentCost: 100 },
  azure: { label: 'Azure', colour: '#4a91d9', spaces: ['dubai', 'ottawa', 'lisbon'], developmentCost: 150 },
  indigo: { label: 'Indigo', colour: '#716ac8', spaces: ['las-vegas', 'paris', 'guwahati'], developmentCost: 150 },
  violet: { label: 'Violet', colour: '#aa79d0', spaces: ['havana', 'perth', 'miami'], developmentCost: 200 },
  rose: { label: 'Rose', colour: '#d36e9b', spaces: ['manchester-2', 'colombo'], developmentCost: 200 },
});

// Effects are deliberately short, symmetrical and original. The shuffled order is server-only.
export const BUSINESS_EVENT_CARDS = Object.freeze([
  { id: 'event-supplier-credit', title: 'Supplier Credit', text: 'A supplier rebate clears. Collect 120 BoardCoins.', effect: { type: 'cash', amount: 120 } },
  { id: 'event-repair-invoice', title: 'Repair Invoice', text: 'Shared equipment needs attention. Pay 90 BoardCoins.', effect: { type: 'cash', amount: -90 } },
  { id: 'event-local-contract', title: 'Local Contract', text: 'A small contract closes successfully. Collect 80 BoardCoins.', effect: { type: 'cash', amount: 80 } },
  { id: 'event-cost-review', title: 'Cost Review', text: 'A cost review identifies savings. Collect 60 BoardCoins.', effect: { type: 'cash', amount: 60 } },
  { id: 'event-compliance', title: 'Compliance Review', text: 'A compliance filing is due. Pay 110 BoardCoins.', effect: { type: 'cash', amount: -110 } },
  { id: 'event-forward', title: 'Growth Route', text: 'A new route opens. Move forward three spaces.', effect: { type: 'move', steps: 3 } },
  { id: 'event-retreat', title: 'Supply Detour', text: 'A supplier delay sends you back two spaces.', effect: { type: 'move', steps: -2 } },
  { id: 'event-backflow', title: 'Backflow Route', text: 'An urgent supplier reroute sends you back three spaces.', effect: { type: 'move', steps: -3 } },
  { id: 'event-bonus', title: 'Team Milestone', text: 'Your team reaches a milestone. Collect 150 BoardCoins.', effect: { type: 'bonus', amount: 150 } },
  { id: 'event-skip', title: 'Planning Day', text: 'Take one planning day. Your next turn is skipped.', effect: { type: 'skip', turns: 1 } },
  { id: 'event-community', title: 'Community Project', text: 'A community project returns value. Collect 70 BoardCoins.', effect: { type: 'cash', amount: 70 } },
  { id: 'event-energy', title: 'Energy Price Shift', text: 'Energy prices move against you. Pay 70 BoardCoins.', effect: { type: 'cash', amount: -70 } },
  { id: 'event-network', title: 'Network Introduction', text: 'A useful introduction opens doors. Collect 100 BoardCoins.', effect: { type: 'cash', amount: 100 } },
]);

export const BUSINESS_TOKEN_COLOURS = Object.freeze([
  '#e76f51', '#2a9d8f', '#e9c46a', '#6c63ff', '#f284b6', '#4d96ff', '#9bde7e', '#f4a261',
]);

export function getBusinessSpace(spaceIdOrIndex) {
  return BUSINESS_BOARD.find((space) => space.id === spaceIdOrIndex || space.index === spaceIdOrIndex) ?? null;
}
