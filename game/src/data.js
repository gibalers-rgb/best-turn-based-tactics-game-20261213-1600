// Emberfall Tactics — data statis: terrain, kelas unit, dan tiga map campaign.
// Semua angka gameplay tinggal di sini supaya engine/render tetap bersih.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 118;

// Kode terrain di string map:
//   . rumput   F hutan   H bukit   W air/lava   X tembok
//   R jalan    B jembatan   K keep   V desa
export const TERRAIN = {
  '.': { name: 'Grassland', move: 1, def: 0, avoid: 0, pass: true, blurb: 'Open ground. No bonus.' },
  F: { name: 'Forest', move: 2, def: 2, avoid: 20, pass: true, blurb: '+2 DEF, +20 avoid. Costs 2 to enter.' },
  H: { name: 'Hill', move: 2, def: 1, avoid: 10, pass: true, blurb: '+1 DEF, +10 avoid, +1 range for ranged units.' },
  W: { name: 'Water', move: 99, def: 0, avoid: 0, pass: false, blurb: 'Impassable.' },
  X: { name: 'Castle wall', move: 99, def: 0, avoid: 0, pass: false, blurb: 'Impassable. Blocks the way.' },
  R: { name: 'Road', move: 1, def: 0, avoid: 0, pass: true, blurb: 'Fast, open ground.' },
  B: { name: 'Bridge', move: 1, def: 0, avoid: 0, pass: true, blurb: 'A narrow crossing. No cover.' },
  K: { name: 'Keep', move: 1, def: 3, avoid: 15, pass: true, blurb: '+3 DEF, +15 avoid, heals 4 HP each turn.' },
  V: { name: 'Village', move: 1, def: 1, avoid: 10, pass: true, blurb: '+1 DEF, heals 3 HP each turn.' },
};

// Kelas pemain. range = [min, max] jarak Manhattan.
// ability: id kemampuan khusus, cooldown dalam giliran.
export const PLAYER_CLASSES = {
  knight: {
    cls: 'knight', name: 'Ser Bram', title: 'Knight', glyph: 'K',
    hp: 36, atk: 11, def: 5, move: 4, range: [1, 1], crit: 5,
    color: '#4f8ff7', dark: '#274b8f', accent: '#d9e6ff',
    ability: 'shield', abilityName: 'Shield Wall', cooldown: 3,
    abilityText: 'Bram and adjacent allies gain +4 DEF until next turn.',
    weapon: 'sword', desc: 'Armoured front line. Holds bridges and gates.',
  },
  archer: {
    cls: 'archer', name: 'Wren', title: 'Archer', glyph: 'A',
    hp: 23, atk: 10, def: 2, move: 4, range: [2, 3], crit: 15,
    color: '#57c46a', dark: '#2c6e3c', accent: '#e2f5df',
    ability: 'volley', abilityName: 'Arrow Volley', cooldown: 3,
    abilityText: 'Rain arrows on a tile and its neighbours (range 2-4).',
    weapon: 'bow', desc: 'Long range, fragile up close. Loves hills.',
  },
  mage: {
    cls: 'mage', name: 'Odile', title: 'Mage', glyph: 'M',
    hp: 21, atk: 13, def: 1, move: 3, range: [1, 2], crit: 10,
    color: '#b06ee8', dark: '#62348f', accent: '#f0e2ff',
    ability: 'fireball', abilityName: 'Fireball', cooldown: 3,
    abilityText: 'Explosive 3x3 blast (range 3). Sets survivors burning.',
    weapon: 'staff', desc: 'Glass cannon. Fireball breaks packed formations.',
  },
  cleric: {
    cls: 'cleric', name: 'Sister Ansel', title: 'Cleric', glyph: 'C',
    hp: 25, atk: 7, def: 3, move: 4, range: [1, 1], crit: 0,
    color: '#f2c14e', dark: '#97701c', accent: '#fff3d6',
    ability: 'heal', abilityName: 'Mending Light', cooldown: 2,
    abilityText: 'Restore 14 HP to an ally within 3 tiles.',
    weapon: 'mace', desc: 'Keeps the company standing. Protect her.',
  },
  rogue: {
    cls: 'rogue', name: 'Pip', title: 'Rogue', glyph: 'R',
    hp: 25, atk: 10, def: 2, move: 6, range: [1, 1], crit: 25,
    color: '#e8734a', dark: '#8f3d20', accent: '#ffe3d6',
    ability: 'shadow', abilityName: 'Shadow Strike', cooldown: 3,
    abilityText: 'Blink next to an enemy within 3 and strike with backstab.',
    weapon: 'dagger', desc: 'Fast flanker. Backstabs deal +6 and cannot be countered.',
  },
};

export const ENEMY_CLASSES = {
  goblin: {
    cls: 'goblin', name: 'Goblin', title: 'Goblin Skirmisher', glyph: 'g',
    hp: 18, atk: 8, def: 1, move: 5, range: [1, 1], crit: 10,
    color: '#8fae4c', dark: '#55682a', accent: '#eef5d8', weapon: 'dagger',
    ability: null, desc: 'Quick and cowardly, dangerous in packs.',
  },
  orc: {
    cls: 'orc', name: 'Orc Brute', title: 'Orc Brute', glyph: 'o',
    hp: 34, atk: 12, def: 3, move: 3, range: [1, 1], crit: 5,
    color: '#5d8a5a', dark: '#33502f', accent: '#dff0da', weapon: 'axe',
    ability: null, desc: 'Slow wall of muscle.',
  },
  darkarcher: {
    cls: 'darkarcher', name: 'Dark Archer', title: 'Dark Archer', glyph: 'd',
    hp: 20, atk: 10, def: 1, move: 4, range: [2, 3], crit: 15,
    color: '#7a5aa0', dark: '#45305e', accent: '#e8ddf7', weapon: 'bow',
    ability: null, desc: 'Picks off wounded heroes from the trees.',
  },
  cultist: {
    cls: 'cultist', name: 'Cultist', title: 'Ember Cultist', glyph: 'u',
    hp: 20, atk: 11, def: 1, move: 3, range: [1, 2], crit: 10,
    color: '#c04a5e', dark: '#6e2434', accent: '#ffdfe5', weapon: 'staff',
    ability: 'mend', desc: 'Mends wounded allies and hurls ember bolts.',
  },
  wolf: {
    cls: 'wolf', name: 'War Wolf', title: 'War Wolf', glyph: 'w',
    hp: 20, atk: 10, def: 1, move: 6, range: [1, 1], crit: 20,
    color: '#9a8f85', dark: '#5c534b', accent: '#f2ece5', weapon: 'fang',
    ability: null, desc: 'Runs down stragglers.',
  },
  knight_e: {
    cls: 'knight_e', name: 'Fallen Knight', title: 'Fallen Knight', glyph: 'f',
    hp: 38, atk: 12, def: 5, move: 4, range: [1, 1], crit: 5,
    color: '#5a6b8a', dark: '#2e3850', accent: '#dbe4f5', weapon: 'sword',
    ability: null, desc: 'Once sworn to the keep. Now sworn to the ember.',
  },
  warlord: {
    cls: 'warlord', name: 'Kazgor', title: 'Ember Warlord', glyph: '!',
    hp: 52, atk: 15, def: 5, move: 4, range: [1, 1], crit: 10,
    color: '#d63c2e', dark: '#701a12', accent: '#ffe0d6', weapon: 'axe',
    ability: null, boss: true, desc: 'Slay Kazgor to end the campaign.',
  },
};

// Tiga map campaign. player/enemy: [kelas, x, y].
export const MAPS = [
  {
    id: 'ford',
    name: 'Map 1 — Ember Ford',
    short: 'Ember Ford',
    objective: 'Rout the raiders holding the far bank.',
    intro: 'Raiders have seized the ford. Cross the bridge, use the forest for cover, and drive them off.',
    theme: { grassA: '#5d8f4e', grassB: '#548548', water: '#2e6ea6', waterHi: '#57a6d8', tree: '#2f5d33', treeHi: '#478a4d', hill: '#8a7a52', sky: '#16202b' },
    rows: [
      '..FF..WW..F.',
      '.F....WW.H..',
      '....H.WW....',
      '..F...BB..F.',
      '.V....WW..X.',
      '.H....WW....',
      '..F...WW.FF.',
      '....H.WW....',
      '.FF...WW..H.',
    ],
    player: [
      ['knight', 3, 4], ['archer', 1, 3], ['mage', 1, 5],
      ['cleric', 2, 4], ['rogue', 2, 6],
    ],
    enemy: [
      ['goblin', 8, 3], ['goblin', 9, 5], ['orc', 8, 4],
      ['darkarcher', 10, 2], ['wolf', 9, 7], ['cultist', 10, 5],
    ],
    par: 7,
  },
  {
    id: 'keep',
    name: 'Map 2 — The Fallen Keep',
    short: 'The Fallen Keep',
    objective: 'Storm the gate and clear the keep yard.',
    intro: 'The keep has fallen to the ember cult. Force the gate — but mind the archers on the hills.',
    theme: { grassA: '#6b8a4e', grassB: '#617f46', water: '#2e6ea6', waterHi: '#57a6d8', tree: '#335c2e', treeHi: '#4c8443', hill: '#93835a', sky: '#1b1c26' },
    rows: [
      '..FF...X.F..',
      '.F..H..X..K.',
      '....F..X....',
      '..H....X.F..',
      '.V..RRR.....',
      '..F....X..H.',
      '.H...F.X....',
      '....F..X.F..',
      '..FF...X....',
    ],
    player: [
      ['knight', 4, 4], ['archer', 2, 3], ['mage', 2, 5],
      ['cleric', 3, 4], ['rogue', 3, 6],
    ],
    enemy: [
      ['knight_e', 8, 4], ['orc', 9, 3], ['darkarcher', 10, 1],
      ['darkarcher', 9, 6], ['cultist', 10, 4], ['goblin', 8, 6], ['wolf', 8, 2],
    ],
    par: 8,
  },
  {
    id: 'throne',
    name: 'Map 3 — Throne of Embers',
    short: 'Throne of Embers',
    objective: 'Slay Kazgor, the Ember Warlord.',
    intro: 'Kazgor waits beyond the lava bridge. Break his guard, then bring the warlord down.',
    theme: { grassA: '#5c5a48', grassB: '#524f3f', water: '#c44a1e', waterHi: '#f08a3c', tree: '#3d4a33', treeHi: '#5a6e47', hill: '#7d6a4e', sky: '#241417' },
    rows: [
      '..H..WW..F..',
      '.F...WW..XK.',
      '....HWW.X...',
      '..F..BB.....',
      '.H...WW..F..',
      '....FWW..X..',
      '..F..WW.....',
      '.H...WW.HF..',
      '..FF.WW.....',
    ],
    player: [
      ['knight', 3, 3], ['archer', 1, 2], ['mage', 1, 4],
      ['cleric', 2, 3], ['rogue', 2, 5],
    ],
    enemy: [
      ['warlord', 10, 3], ['knight_e', 8, 3], ['knight_e', 8, 5],
      ['cultist', 10, 5], ['darkarcher', 9, 1], ['orc', 8, 4], ['wolf', 9, 7],
    ],
    par: 9,
  },
];

export const TUTORIAL_PAGES = [
  {
    title: 'Command your company',
    lines: [
      'Click a hero (or press Tab) to select them.',
      'Blue tiles are where they can move; red tiles are',
      'where they can strike after moving. Click a blue',
      'tile to move, then click a red enemy to attack.',
      'Hovering an enemy shows the damage preview:',
      'expected damage, hit chance and counterattack.',
    ],
  },
  {
    title: 'Terrain wins battles',
    lines: [
      'Forest: +2 DEF and +20 avoid, but costs 2 to enter.',
      'Hill: +1 DEF, +10 avoid, +1 range for ranged units.',
      'Keep / village: strong cover and healing each turn.',
      'Water, lava and castle walls cannot be crossed —',
      'bridges and gates are chokepoints. Hold them with',
      'Ser Bram and let Wren and Odile shoot over him.',
    ],
  },
  {
    title: 'Abilities & counters',
    lines: [
      'Every hero has a special ability (button or Q):',
      'Shield Wall, Arrow Volley, Fireball, Mending Light',
      'and Shadow Strike. Cooldowns tick each turn.',
      'Defenders counterattack if you are in their range —',
      'except against Pip\u2019s backstab. Pip deals +6 when',
      'an ally stands beside his target or he strikes from',
      'forest. Press Enter to end your turn.',
    ],
  },
];

export const DIFFICULTIES = {
  story: { name: 'Story', enemyAtk: -2, enemyHp: 0.85, scoreMul: 0.8 },
  normal: { name: 'Normal', enemyAtk: 0, enemyHp: 1, scoreMul: 1 },
  hard: { name: 'Hard', enemyAtk: 2, enemyHp: 1.15, scoreMul: 1.4 },
};
