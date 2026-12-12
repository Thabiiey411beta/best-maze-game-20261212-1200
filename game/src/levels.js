// The five depths of the labyrinth. Each one is bigger, darker and better
// guarded than the last, and each asks for one more key than the one before.

export const LEVELS = [
  {
    name: 'The Sunken Gate',
    cols: 15, rows: 11, keys: 1, gems: 6, traps: 3, sentries: 1, oil: 2,
    parSeconds: 75, braid: 0.10,
    palette: { floor: '#17352f', floorAlt: '#1b3f37', wall: '#2e6b5a', wallTop: '#46a184', accent: '#ffd166' },
  },
  {
    name: 'Mosslight Halls',
    cols: 19, rows: 13, keys: 1, gems: 8, traps: 5, sentries: 2, oil: 2,
    parSeconds: 105, braid: 0.12,
    palette: { floor: '#1d2f1a', floorAlt: '#243a20', wall: '#3f6b2e', wallTop: '#65a646', accent: '#c8f169' },
  },
  {
    name: 'The Drowned Library',
    cols: 23, rows: 15, keys: 2, gems: 10, traps: 7, sentries: 2, oil: 3,
    parSeconds: 140, braid: 0.13,
    palette: { floor: '#1a2438', floorAlt: '#212e47', wall: '#35507e', wallTop: '#5b84c4', accent: '#8fd0ff' },
  },
  {
    name: 'Ember Vaults',
    cols: 27, rows: 17, keys: 2, gems: 12, traps: 9, sentries: 3, oil: 3,
    parSeconds: 180, braid: 0.14,
    palette: { floor: '#331d16', floorAlt: '#40241b', wall: '#7e3b28', wallTop: '#c4633f', accent: '#ffb35c' },
  },
  {
    name: 'Heart of the Lantern',
    cols: 31, rows: 19, keys: 3, gems: 14, traps: 12, sentries: 4, oil: 4,
    parSeconds: 230, braid: 0.15,
    palette: { floor: '#2a1833', floorAlt: '#351f42', wall: '#5b3478', wallTop: '#9263c4', accent: '#f2c6ff' },
  },
];

export const SCORE = {
  gem: 150,
  key: 250,
  gate: 100,
  oil: 40,
  levelClear: 1000,
  parBonusPerSecond: 12,
  hintCost: 200,
  trapPenalty: 150,
  caughtPenalty: 300,
};
