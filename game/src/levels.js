// levels.js — the five depths of the Lantern Labyrinth.
// Each level is a bigger maze with more locked gates, more sentries and its
// own palette. `par` is the target clear time in seconds; beating it pays a
// score bonus, missing it costs nothing but pride.

export const LEVELS = [
  {
    name: 'The Sunken Gatehouse',
    cols: 15, rows: 11, gates: 1, gems: 6, flasks: 2, spikes: 3, sentries: 1,
    braid: 0.35, par: 75, hints: 3, seed: 'lantern-1-gatehouse',
    palette: {
      floor: '#2b3350', floorAlt: '#313a5c', wall: '#141a30', wallTop: '#46538a',
      explored: '#3d4a7d', accent: '#ffc857', glow: '255,200,87', ink: '#eef1ff',
    },
  },
  {
    name: 'Mosslight Tunnels',
    cols: 19, rows: 13, gates: 2, gems: 8, flasks: 3, spikes: 5, sentries: 2,
    braid: 0.3, par: 110, hints: 3, seed: 'lantern-2-mosslight',
    palette: {
      floor: '#22392e', floorAlt: '#284434', wall: '#0f2018', wallTop: '#3f7a58',
      explored: '#35634a', accent: '#a7e08b', glow: '167,224,139', ink: '#eefbef',
    },
  },
  {
    name: 'The Ember Vaults',
    cols: 23, rows: 15, gates: 2, gems: 10, flasks: 3, spikes: 7, sentries: 3,
    braid: 0.26, par: 145, hints: 4, seed: 'lantern-3-ember',
    palette: {
      floor: '#40261f', floorAlt: '#4a2c23', wall: '#221009', wallTop: '#96503a',
      explored: '#6e3d2c', accent: '#ff9e57', glow: '255,158,87', ink: '#fff3e8',
    },
  },
  {
    name: 'Frostbound Archive',
    cols: 27, rows: 17, gates: 3, gems: 12, flasks: 4, spikes: 9, sentries: 4,
    braid: 0.22, par: 185, hints: 4, seed: 'lantern-4-frost',
    palette: {
      floor: '#26384a', floorAlt: '#2c4156', wall: '#101c28', wallTop: '#5d86a8',
      explored: '#3d5a74', accent: '#9fe3ff', glow: '159,227,255', ink: '#eef8ff',
    },
  },
  {
    name: 'Heart of the Labyrinth',
    cols: 31, rows: 19, gates: 3, gems: 14, flasks: 5, spikes: 12, sentries: 5,
    braid: 0.18, par: 240, hints: 5, seed: 'lantern-5-heart',
    palette: {
      floor: '#37264a', floorAlt: '#402d56', wall: '#1a0f2a', wallTop: '#7a55a8',
      explored: '#543d74', accent: '#ff8fd6', glow: '255,143,214', ink: '#fbf0ff',
    },
  },
];
