// Emberfall Tactics — orkestrasi game: state, input, giliran, AI, animasi.
// Canvas 1280x800, offline penuh, tanpa request jaringan.

import { MAPS, DIFFICULTIES, TUTORIAL_PAGES, BOARD_X, BOARD_Y, TILE, COLS, ROWS } from './data.js';
import {
  makeRng, makeUnit, reachable, threatTiles, damageCalc, resolveAttack,
  planEnemyAction, scoreBreakdown, living, unitAt, manhattan, key,
  canAttackFrom, aoeTiles, terrainAt, tileCode, clamp,
} from './engine.js';
import { drawScene, tileCenter } from './render.js';
import { initAudio, startAmbient, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

const state = {
  screen: 'menu', // menu | intro | playing | victory | defeat | campaign
  mapIndex: 0,
  map: MAPS[0],
  units: [],
  turn: 1,
  phase: 'player', // player | enemy
  selectedId: null,
  activeEnemyId: null,
  mode: 'idle', // idle | ability
  reach: null,
  threat: null,
  attackTargets: [],
  abilityTiles: null,
  aoePreview: null,
  hover: null,
  hoverUnit: null,
  hoverPath: null,
  preview: null,
  log: [],
  message: '',
  stats: { kills: 0, damage: 0, healing: 0 },
  campaignScore: 0,
  scoreRows: [],
  finalScore: 0,
  difficultyKey: 'normal',
  difficulty: DIFFICULTIES.normal,
  tutorial: null,
  tutorialPages: TUTORIAL_PAGES,
  paused: false,
  busy: false,
  time: 0,
  mouse: { x: -99, y: -99 },
  buttons: [],
  particles: [],
  floaters: [],
  projectiles: [],
  rings: [],
  timers: [],
  moveAnim: null,
  shake: 0,
  explosionFlash: 0,
  banner: null,
  muted: false,
  unlockedMap: Number(localStorage.getItem('emberfall-unlocked') || 0),
  bestScore: Number(localStorage.getItem('emberfall-best') || 0),
  heroLevels: {}, // cls -> level, bertahan antar map campaign
  rng: makeRng(seed * 7919 + 13),
  shot: shotMode,
};

// --- Util state ------------------------------------------------------------

function log(line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

function say(line) { state.message = line; }

function banner(text, sub, color) {
  state.banner = { text, sub: sub || '', color: color || '#f5e9d0', t: 1.7, max: 1.7 };
}

function selected() {
  return state.units.find((u) => u.id === state.selectedId) || null;
}

function schedule(delay, fn) {
  state.timers.push({ t: delay, fn });
}

function floater(x, y, textStr, color, size) {
  state.floaters.push({ x, y, text: textStr, color, size: size || 19, life: 1.25, vy: -46 });
}

function burst(x, y, colors, count, speed, size, gravity) {
  for (let i = 0; i < count; i++) {
    const ang = state.rng() * Math.PI * 2;
    const sp = (0.3 + state.rng() * 0.7) * speed;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - speed * 0.35,
      size: (0.5 + state.rng()) * size,
      color: colors[Math.floor(state.rng() * colors.length)],
      life: 0.55 + state.rng() * 0.7,
      maxLife: 1.1,
      gravity: gravity === undefined ? 260 : gravity,
    });
  }
}

function healSparkles(x, y) {
  for (let i = 0; i < 22; i++) {
    state.particles.push({
      x: x + (state.rng() - 0.5) * 44,
      y: y + 16 - state.rng() * 10,
      vx: (state.rng() - 0.5) * 22,
      vy: -46 - state.rng() * 52,
      size: 2 + state.rng() * 3,
      color: ['#b8ffc4', '#7fe89a', '#eaffea'][i % 3],
      life: 0.8 + state.rng() * 0.6,
      maxLife: 1.3,
      gravity: -30,
    });
  }
}

// --- Setup map -------------------------------------------------------------

function loadMap(index, keepCampaign) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.turn = 1;
  state.phase = 'player';
  state.selectedId = null;
  state.activeEnemyId = null;
  state.mode = 'idle';
  state.reach = null;
  state.threat = null;
  state.attackTargets = [];
  state.abilityTiles = null;
  state.aoePreview = null;
  state.preview = null;
  state.hoverPath = null;
  state.particles = [];
  state.floaters = [];
  state.projectiles = [];
  state.rings = [];
  state.timers = [];
  state.moveAnim = null;
  state.busy = false;
  state.paused = false;
  state.stats = { kills: 0, damage: 0, healing: 0 };
  if (!keepCampaign) {
    state.campaignScore = 0;
    state.heroLevels = {};
  }
  state.units = [];
  for (const [cls, x, y] of state.map.player) {
    const level = state.heroLevels[cls] || 1;
    const u = makeUnit(cls, 'player', x, y, {
      level,
      hpBonus: (level - 1) * 4,
      atkBonus: level - 1,
      defBonus: Math.floor((level - 1) / 2),
    });
    state.units.push(u);
  }
  for (const [cls, x, y] of state.map.enemy) {
    const u = makeUnit(cls, 'enemy', x, y, {
      hpMul: state.difficulty.enemyHp,
      atkBonus: state.difficulty.enemyAtk,
    });
    state.units.push(u);
  }
  state.log = [];
  log(state.map.name + ' — ' + state.map.objective);
  say('Select a hero. Blue tiles move, red tiles strike.');
}

function startCampaign(fromMap) {
  state.rng = makeRng(seed * 7919 + 13 + fromMap * 101);
  loadMap(fromMap, fromMap > 0);
  if (fromMap === 0) { state.campaignScore = 0; state.heroLevels = {}; loadMap(0, true); }
  state.screen = 'intro';
}

// --- Seleksi & highlight ---------------------------------------------------

function refreshHighlights() {
  const u = selected();
  state.reach = null;
  state.threat = null;
  state.attackTargets = [];
  state.hoverPath = null;
  if (!u || state.phase !== 'player' || u.acted) {
    state.preview = null;
    return;
  }
  if (!u.moved) {
    state.reach = reachable(state.map, state.units, u);
    state.threat = threatTiles(state.map, state.units, u, state.reach);
  } else {
    state.threat = threatTiles(state.map, state.units, u, null);
  }
  // Target yang bisa diserang dari posisi sekarang (setelah bergerak,
  // atau sebelum bergerak bila sudah dalam jangkauan).
  state.attackTargets = living(state.units, 'enemy').filter((e) =>
    canAttackFrom(state.map, u, u.x, u.y, e.x, e.y));
  updatePreview();
}

function selectUnit(u, silent) {
  state.selectedId = u ? u.id : null;
  state.mode = 'idle';
  state.abilityTiles = null;
  state.aoePreview = null;
  refreshHighlights();
  if (u && !silent) {
    sfx.select();
    say(u.name + ' the ' + u.title + ' — ' +
      (u.acted ? 'has acted this turn.' : u.moved ? 'choose a target or Wait.' :
        'click a blue tile to move, or a red enemy to attack.'));
  }
}

function updatePreview() {
  const u = selected();
  const target = state.hoverUnit;
  if (u && target && target.team === 'enemy' && state.phase === 'player' &&
      !u.acted && canAttackFrom(state.map, u, u.x, u.y, target.x, target.y)) {
    state.preview = { attacker: u, defender: target, calc: damageCalc(state.map, state.units, u, target) };
  } else if (state.shot !== 'move') {
    state.preview = null;
  }
}

// Tile target ability yang valid untuk unit terpilih.
function computeAbilityTiles(u) {
  const tiles = [];
  if (!u || !u.ability) return tiles;
  if (u.ability === 'fireball') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = manhattan(u.x, u.y, x, y);
      if (d >= 1 && d <= 3) tiles.push({ x, y });
    }
  } else if (u.ability === 'volley') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = manhattan(u.x, u.y, x, y);
      if (d >= 2 && d <= 4) tiles.push({ x, y });
    }
  } else if (u.ability === 'heal') {
    for (const a of living(state.units, 'player')) {
      if (manhattan(u.x, u.y, a.x, a.y) <= 3) tiles.push({ x: a.x, y: a.y });
    }
  } else if (u.ability === 'shadow') {
    for (const e of living(state.units, 'enemy')) {
      if (manhattan(u.x, u.y, e.x, e.y) <= 3) tiles.push({ x: e.x, y: e.y });
    }
  }
  return tiles;
}

// --- Gerak & animasi -------------------------------------------------------

// Animasikan unit menyusuri path tile; onDone dipanggil saat tiba.
function animateMove(unit, path, onDone) {
  if (!path || !path.length) { if (onDone) onDone(); return; }
  state.busy = true;
  state.moveAnim = { unit, path: path.slice(), t: 0, step: 0, onDone };
  sfx.move();
}

function updateMoveAnim(dt) {
  const anim = state.moveAnim;
  if (!anim) return;
  const speed = 5.2; // tile per detik
  anim.t += dt * speed;
  const u = anim.unit;
  let from = anim.step === 0 ? { x: u.x, y: u.y } : anim.path[anim.step - 1];
  while (anim.t >= 1 && anim.step < anim.path.length) {
    anim.t -= 1;
    const node = anim.path[anim.step];
    u.x = node.x; u.y = node.y;
    anim.step++;
    from = node;
    sfx.step();
    const c = tileCenter(node.x, node.y);
    burst(c.x, c.y + 22, ['rgba(220,210,180,0.8)'], 3, 26, 2.4, 60);
  }
  if (anim.step >= anim.path.length) {
    const last = anim.path[anim.path.length - 1];
    u.x = last.x; u.y = last.y;
    u.px = last.x; u.py = last.y;
    state.moveAnim = null;
    state.busy = false;
    if (anim.onDone) anim.onDone();
    return;
  }
  const to = anim.path[anim.step];
  u.px = from.x + (to.x - from.x) * anim.t;
  u.py = from.y + (to.y - from.y) * anim.t - Math.sin(anim.t * Math.PI) * 0.08;
}

function finishUnit(unit) {
  unit.acted = true;
  unit.moved = true;
  if (state.selectedId === unit.id) {
    state.mode = 'idle';
    state.abilityTiles = null;
    state.aoePreview = null;
    refreshHighlights();
  }
  checkEnd();
  // Otomatis pilih pahlawan berikutnya yang belum bertindak.
  if (state.screen === 'playing' && state.phase === 'player' && !state.busy) {
    const next = living(state.units, 'player').find((u) => !u.acted);
    if (next) selectUnit(next, true);
    else say('All heroes have acted — press Enter to end the turn.');
  }
}

// --- Combat ----------------------------------------------------------------

function projectileFx(attacker, defender, kind, onHit) {
  const a = tileCenter(attacker.px, attacker.py);
  const d = tileCenter(defender.px, defender.py);
  state.projectiles.push({
    x0: a.x, y0: a.y - 14, x1: d.x, y1: d.y - 12,
    t: 0, dur: kind === 'arrow' ? 0.34 : 0.42,
    arc: kind === 'arrow' ? 46 : 26, kind, onHit,
  });
}

function lungeFx(unit, target) {
  unit.lunge = 1;
  unit.lungeDx = Math.sign(target.x - unit.x) || 0.4;
  unit.lungeDy = Math.sign(target.y - unit.y) * 0.6;
}

// Satu serangan lengkap (dengan counterattack terjadwal bila berlaku).
// onDone dipanggil setelah semua resolusi selesai.
function performAttack(attacker, defender, opts, onDone) {
  const o = opts || {};
  state.busy = true;
  const ranged = attacker.range[1] > 1 && manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  const doHit = () => {
    const res = resolveAttack(state.map, state.units, attacker, defender, state.rng, o);
    const dc = tileCenter(defender.px, defender.py);
    if (attacker.team === 'player' && res.hit) state.stats.damage += res.dmg;
    if (!res.hit) {
      floater(dc.x, dc.y - 52, 'MISS', '#cfd6e4', 17);
      log(attacker.name + ' attacks ' + defender.name + ' — miss!');
      sfx.miss();
    } else {
      floater(dc.x, dc.y - 54, (res.crit ? 'CRIT ' : '') + '-' + res.dmg,
        res.crit ? '#ffb84d' : (defender.team === 'player' ? '#ff8a76' : '#ffffff'),
        res.crit ? 25 : 20);
      if (res.calc.backstab) floater(dc.x, dc.y - 80, 'BACKSTAB!', '#ffb84d', 16);
      burst(dc.x, dc.y - 8, ['#ffd98a', '#ff8a5c', '#ffffff'], res.crit ? 26 : 15, 150, 3);
      log(attacker.name + ' hits ' + defender.name + ' for ' + res.dmg +
        (res.crit ? ' (crit!)' : '') + (res.calc.backstab ? ' (backstab)' : '') + '.');
      if (res.crit) sfx.crit(); else sfx.hurt();
      state.shake = Math.max(state.shake, res.crit ? 0.7 : 0.35);
    }
    if (res.killed) {
      log(defender.name + ' falls!');
      burst(dc.x, dc.y - 6, [defender.color, defender.accent, '#ffffff'], 34, 190, 3.6);
      floater(dc.x, dc.y - 84, 'KO!', '#ffd98a', 24);
      sfx.death();
      if (defender.team === 'enemy') state.stats.kills++;
    }
    const finish = () => {
      state.busy = false;
      if (onDone) onDone(res);
    };
    // Counterattack: defender hidup, bukan backstab, penyerang dalam range.
    if (!res.killed && defender.alive && res.calc.counterPossible && !o.noCounter) {
      schedule(0.5, () => {
        if (!attacker.alive || !defender.alive) { finish(); return; }
        state.busy = true;
        const counterRanged = defender.range[1] > 1 &&
          manhattan(defender.x, defender.y, attacker.x, attacker.y) > 1;
        const doCounter = () => {
          const cres = resolveAttack(state.map, state.units, defender, attacker, state.rng, { noCounter: true });
          const ac = tileCenter(attacker.px, attacker.py);
          if (!cres.hit) {
            floater(ac.x, ac.y - 52, 'MISS', '#cfd6e4', 16);
            log(defender.name + ' counters — miss!');
            sfx.miss();
          } else {
            floater(ac.x, ac.y - 54, '-' + cres.dmg,
              attacker.team === 'player' ? '#ff8a76' : '#ffffff', 19);
            burst(ac.x, ac.y - 8, ['#ffd98a', '#ffffff'], 12, 130, 3);
            log(defender.name + ' counters ' + attacker.name + ' for ' + cres.dmg + '.');
            sfx.hurt();
            if (cres.killed) {
              log(attacker.name + ' falls to the counter!');
              burst(ac.x, ac.y - 6, [attacker.color, '#ffffff'], 30, 180, 3.4);
              sfx.death();
              if (attacker.team === 'enemy') state.stats.kills++;
            }
          }
          finish();
        };
        if (counterRanged) { sfx.bow(); projectileFx(defender, attacker, 'arrow', doCounter); }
        else { lungeFx(defender, attacker); sfx.sword(); schedule(0.22, doCounter); }
      });
    } else {
      schedule(0.42, finish);
    }
  };
  if (ranged) {
    if (attacker.weapon === 'staff') { sfx.magic(); projectileFx(attacker, defender, 'bolt', doHit); }
    else { sfx.bow(); projectileFx(attacker, defender, 'arrow', doHit); }
  } else {
    lungeFx(attacker, defender);
    sfx.sword();
    schedule(0.22, doHit);
  }
}

// --- Ability ---------------------------------------------------------------

function useAbilityButton() {
  const u = selected();
  if (!u || u.acted || u.cooldown > 0 || state.phase !== 'player' || state.busy) return;
  initAudio();
  if (u.ability === 'shield') {
    // Shield Wall: instan, diri + sekutu bersebelahan.
    u.cooldown = u.cooldownMax;
    let buffed = 0;
    for (const a of living(state.units, 'player')) {
      if (manhattan(u.x, u.y, a.x, a.y) <= 1) {
        a.shield = Math.max(a.shield, 4);
        buffed++;
        const c = tileCenter(a.px, a.py);
        healSparkles(c.x, c.y);
        floater(c.x, c.y - 56, '+4 DEF', '#8fd0ff', 16);
      }
    }
    sfx.shield();
    log(u.name + ' raises Shield Wall (' + buffed + ' protected).');
    say('Shield Wall! Adjacent heroes gain +4 DEF until next turn.');
    finishUnit(u);
    return;
  }
  state.mode = state.mode === 'ability' ? 'idle' : 'ability';
  state.abilityTiles = state.mode === 'ability' ? computeAbilityTiles(u) : null;
  state.aoePreview = null;
  if (state.mode === 'ability') {
    sfx.select();
    say(u.abilityName + ': click a highlighted target. Esc cancels.');
  }
  refreshHighlights();
  if (state.mode === 'ability') state.abilityTiles = computeAbilityTiles(u);
}

function castAoe(u, tx, ty, shape, baseDmg, label) {
  state.busy = true;
  u.cooldown = u.cooldownMax;
  const tiles = aoeTiles(tx, ty, shape);
  const tc = tileCenter(tx, ty);
  const doBoom = () => {
    state.explosionFlash = 1;
    state.rings.push({ x: tc.x, y: tc.y - 6, radius: 14, width: 7, color: '#ffb84d', life: 0.55, maxLife: 0.55 });
    state.rings.push({ x: tc.x, y: tc.y - 6, radius: 6, width: 4, color: '#fff0d0', life: 0.7, maxLife: 0.7 });
    state.shake = Math.max(state.shake, 0.85);
    sfx.fire();
    for (const t of tiles) {
      const c = tileCenter(t.x, t.y);
      burst(c.x, c.y - 4, ['#ffb84d', '#f06a2e', '#ffd98a', '#8a8a8a'], 26, 195, 4.8);
    }
    let hits = 0;
    for (const victim of living(state.units)) {
      if (!tiles.some((t) => t.x === victim.x && t.y === victim.y)) continue;
      if (victim.id === u.id) continue;
      const terr = terrainAt(state.map, victim.x, victim.y);
      const dmg = Math.max(1, baseDmg - Math.floor((victim.def + terr.def) / 2));
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.flash = 1;
      const vc = tileCenter(victim.px, victim.py);
      floater(vc.x, vc.y - 54, '-' + dmg, victim.team === 'player' ? '#ff8a76' : '#ffb84d', 20);
      if (u.team === 'player' && victim.team === 'enemy') state.stats.damage += dmg;
      hits++;
      if (label === 'Fireball' && victim.hp > 0) victim.burning = 2;
      if (victim.hp <= 0) {
        victim.alive = false;
        log(victim.name + ' is blasted down!');
        if (victim.team === 'enemy') state.stats.kills++;
        sfx.death();
      }
    }
    log(u.name + ' casts ' + label + ' — ' + hits + ' caught in the blast.');
    schedule(0.55, () => {
      state.busy = false;
      finishUnit(u);
    });
  };
  if (label === 'Fireball') {
    sfx.magic();
    state.projectiles.push({
      x0: tileCenter(u.px, u.py).x, y0: tileCenter(u.px, u.py).y - 20,
      x1: tc.x, y1: tc.y - 8, t: 0, dur: 0.5, arc: 60, kind: 'bolt', onHit: doBoom,
    });
  } else {
    // Volley: hujan panah dari atas.
    sfx.bow();
    for (let i = 0; i < 9; i++) {
      const t = tiles[i % tiles.length];
      const c = tileCenter(t.x, t.y);
      state.projectiles.push({
        x0: c.x - 70, y0: c.y - 190, x1: c.x, y1: c.y - 6,
        t: -i * 0.05, dur: 0.42, arc: 0, kind: 'arrow',
        onHit: i === 8 ? doBoom : null,
      });
    }
  }
}

function castHeal(u, ally) {
  state.busy = true;
  u.cooldown = u.cooldownMax;
  const amount = Math.min(14, ally.maxHp - ally.hp);
  const ac = tileCenter(ally.px, ally.py);
  const doHeal = () => {
    ally.hp += amount;
    state.stats.healing += amount;
    healSparkles(ac.x, ac.y);
    state.rings.push({ x: ac.x, y: ac.y + 8, radius: 10, width: 3.4, color: '#7fe89a', life: 0.6, maxLife: 0.6 });
    floater(ac.x, ac.y - 56, '+' + amount + ' HP', '#7fe89a', 20);
    log(u.name + ' mends ' + ally.name + ' for ' + amount + ' HP.');
    sfx.heal();
    schedule(0.5, () => { state.busy = false; finishUnit(u); });
  };
  if (ally.id === u.id) doHeal();
  else projectileFx(u, ally, 'heal', doHeal);
}

function castShadowStrike(u, enemy) {
  // Blink ke tile bebas bersebelahan musuh, lalu backstab.
  const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: enemy.x + dx, y: enemy.y + dy }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS &&
      terrainAt(state.map, p.x, p.y).pass && !unitAt(state.units, p.x, p.y));
  if (!spots.length) { say('No room to strike from!'); sfx.error(); return; }
  // Utamakan hutan (backstab terjamin) lalu terdekat.
  spots.sort((a, b) => {
    const fa = tileCode(state.map, a.x, a.y) === 'F' ? 0 : 1;
    const fb = tileCode(state.map, b.x, b.y) === 'F' ? 0 : 1;
    return fa - fb || manhattan(u.x, u.y, a.x, a.y) - manhattan(u.x, u.y, b.x, b.y);
  });
  const spot = spots[0];
  u.cooldown = u.cooldownMax;
  state.busy = true;
  const from = tileCenter(u.px, u.py);
  burst(from.x, from.y - 8, ['#b06ee8', '#5a3a7a', '#ffffff'], 24, 120, 3.2, 40);
  sfx.shadow();
  schedule(0.28, () => {
    u.x = spot.x; u.y = spot.y; u.px = spot.x; u.py = spot.y; u.moved = true;
    const to = tileCenter(spot.x, spot.y);
    burst(to.x, to.y - 8, ['#b06ee8', '#ffffff'], 24, 120, 3.2, 40);
    log(u.name + ' shadow-steps behind ' + enemy.name + '!');
    performAttack(u, enemy, { backstab: true, noCounter: true }, () => finishUnit(u));
  });
}

function abilityClick(tx, ty) {
  const u = selected();
  if (!u) return;
  const valid = state.abilityTiles && state.abilityTiles.some((t) => t.x === tx && t.y === ty);
  if (!valid) { say('That tile is not a valid ' + u.abilityName + ' target.'); sfx.error(); return; }
  state.mode = 'idle';
  state.abilityTiles = null;
  state.aoePreview = null;
  if (u.ability === 'fireball') castAoe(u, tx, ty, 'square', 12, 'Fireball');
  else if (u.ability === 'volley') castAoe(u, tx, ty, 'plus', 9, 'Arrow Volley');
  else if (u.ability === 'heal') {
    const ally = unitAt(state.units, tx, ty);
    if (ally && ally.team === 'player') castHeal(u, ally);
  } else if (u.ability === 'shadow') {
    const enemy = unitAt(state.units, tx, ty);
    if (enemy && enemy.team === 'enemy') castShadowStrike(u, enemy);
  }
}

// --- Alur giliran ----------------------------------------------------------

function startOfTurnEffects(team) {
  for (const u of living(state.units, team)) {
    if (u.burning > 0) {
      u.burning--;
      u.hp = Math.max(0, u.hp - 3);
      const c = tileCenter(u.px, u.py);
      floater(c.x, c.y - 54, 'burn -3', '#ff9a5c', 16);
      burst(c.x, c.y - 6, ['#f06a2e', '#ffb84d'], 12, 90, 3);
      log(u.name + ' burns for 3.');
      if (u.hp <= 0) {
        u.alive = false;
        log(u.name + ' succumbs to the flames!');
        if (u.team === 'enemy') state.stats.kills++;
      }
    }
    if (!u.alive) continue;
    const code = tileCode(state.map, u.x, u.y);
    const heal = code === 'K' ? 4 : (code === 'V' ? 3 : 0);
    if (heal && u.hp < u.maxHp) {
      const amount = Math.min(heal, u.maxHp - u.hp);
      u.hp += amount;
      const c = tileCenter(u.px, u.py);
      floater(c.x, c.y - 54, '+' + amount, '#7fe89a', 15);
      healSparkles(c.x, c.y);
    }
  }
}

function endPlayerTurn() {
  if (state.screen !== 'playing' || state.phase !== 'player' || state.busy) return;
  state.selectedId = null;
  state.mode = 'idle';
  state.reach = null;
  state.threat = null;
  state.attackTargets = [];
  state.preview = null;
  state.phase = 'enemy';
  banner('ENEMY PHASE', 'The raiders move…', '#ff8a76');
  sfx.enemyTurn();
  log('— Enemy phase (turn ' + state.turn + ') —');
  schedule(0.9, () => runEnemyPhase(0));
}

function runEnemyPhase(index) {
  if (state.screen !== 'playing') return;
  if (checkEnd()) return;
  const foes = living(state.units, 'enemy');
  if (index >= foes.length) {
    beginPlayerTurn();
    return;
  }
  const enemy = foes[index];
  state.activeEnemyId = enemy.id;
  const plan = planEnemyAction(state.map, state.units, enemy);
  const next = () => schedule(0.38, () => runEnemyPhase(index + 1));
  const doAction = () => {
    if (!enemy.alive) { next(); return; }
    if (plan.type === 'attack' && plan.target.alive &&
        canAttackFrom(state.map, enemy, enemy.x, enemy.y, plan.target.x, plan.target.y)) {
      say(enemy.name + ' attacks ' + plan.target.name + '!');
      performAttack(enemy, plan.target, {}, next);
    } else if (plan.type === 'heal' && plan.target.alive) {
      const amount = Math.min(plan.amount, plan.target.maxHp - plan.target.hp);
      plan.target.hp += amount;
      const c = tileCenter(plan.target.px, plan.target.py);
      healSparkles(c.x, c.y);
      floater(c.x, c.y - 54, '+' + amount, '#7fe89a', 16);
      log(enemy.name + ' mends ' + plan.target.name + ' for ' + amount + '.');
      sfx.heal();
      schedule(0.45, next);
    } else {
      next();
    }
  };
  if (plan.moveTo && (plan.moveTo.x !== enemy.x || plan.moveTo.y !== enemy.y)) {
    animateMove(enemy, plan.moveTo.path, doAction);
  } else {
    schedule(0.3, doAction);
  }
}

function beginPlayerTurn() {
  state.activeEnemyId = null;
  state.turn++;
  state.phase = 'player';
  for (const u of living(state.units, 'player')) {
    u.moved = false;
    u.acted = false;
    u.shield = 0;
    if (u.cooldown > 0) u.cooldown--;
  }
  startOfTurnEffects('player');
  if (checkEnd()) return;
  banner('PLAYER PHASE', 'Turn ' + state.turn + ' — command your heroes.', '#8fd0ff');
  sfx.turn();
  log('— Turn ' + state.turn + ' —');
  const first = living(state.units, 'player')[0];
  if (first) selectUnit(first, true);
  say('Turn ' + state.turn + '. Select a hero (Tab cycles).');
}

// Mengembalikan true bila map selesai.
function checkEnd() {
  if (state.screen !== 'playing') return true;
  const heroes = living(state.units, 'player');
  const foes = living(state.units, 'enemy');
  const bossDown = state.map.id === 'throne' &&
    !state.units.some((u) => u.boss && u.alive);
  if (heroes.length === 0) {
    finishMap(false);
    return true;
  }
  if (foes.length === 0 || bossDown) {
    finishMap(true);
    return true;
  }
  return false;
}

function finishMap(victory) {
  const breakdown = scoreBreakdown(state);
  state.scoreRows = breakdown.rows;
  state.finalScore = breakdown.total;
  state.selectedId = null;
  state.reach = null;
  state.threat = null;
  state.attackTargets = [];
  if (victory) {
    state.campaignScore += breakdown.subtotal;
    // Level up pahlawan yang selamat.
    for (const u of living(state.units, 'player')) {
      state.heroLevels[u.cls] = (state.heroLevels[u.cls] || 1) + 1;
    }
    state.unlockedMap = Math.max(state.unlockedMap, Math.min(2, state.mapIndex + 1));
    localStorage.setItem('emberfall-unlocked', String(state.unlockedMap));
    if (state.mapIndex >= MAPS.length - 1) {
      state.screen = 'campaign';
      if (state.finalScore > state.bestScore) {
        state.bestScore = state.finalScore;
        localStorage.setItem('emberfall-best', String(state.bestScore));
      }
    } else {
      state.screen = 'victory';
    }
    sfx.victory();
    for (let i = 0; i < 5; i++) {
      schedule(i * 0.22, () => {
        burst(240 + state.rng() * 800, 180 + state.rng() * 260,
          ['#ffd98a', '#ffb84d', '#8fd0ff', '#7fe89a'], 30, 210, 3.4, 190);
      });
    }
    log('Victory on ' + state.map.short + '!');
  } else {
    state.screen = 'defeat';
    sfx.defeat();
    log('Defeat on ' + state.map.short + '.');
  }
}

// --- Input -----------------------------------------------------------------

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (canvas.width / rect.width),
    y: (evt.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function tileAtPos(pos) {
  const x = Math.floor((pos.x - BOARD_X) / TILE);
  const y = Math.floor((pos.y - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function boardClick(tile) {
  if (state.screen !== 'playing' || state.phase !== 'player' || state.busy || state.paused) return;
  if (state.tutorial !== null) return;
  initAudio(); startAmbient();
  const clicked = unitAt(state.units, tile.x, tile.y);
  const sel = selected();

  if (state.mode === 'ability') {
    abilityClick(tile.x, tile.y);
    return;
  }
  // Klik musuh dalam jangkauan serangan unit terpilih -> serang.
  if (sel && !sel.acted && clicked && clicked.team === 'enemy' &&
      canAttackFrom(state.map, sel, sel.x, sel.y, clicked.x, clicked.y)) {
    state.preview = { attacker: sel, defender: clicked, calc: damageCalc(state.map, state.units, sel, clicked) };
    performAttack(sel, clicked, {}, () => finishUnit(sel));
    return;
  }
  // Klik pahlawan -> pilih.
  if (clicked && clicked.team === 'player') {
    selectUnit(clicked);
    return;
  }
  // Klik tile biru -> bergerak.
  if (sel && !sel.moved && !sel.acted && state.reach && state.reach.has(key(tile.x, tile.y))) {
    const node = state.reach.get(key(tile.x, tile.y));
    if (node.x === sel.x && node.y === sel.y) return;
    sel.moved = true;
    state.reach = null;
    state.hoverPath = null;
    animateMove(sel, node.path, () => {
      refreshHighlights();
      const targets = state.attackTargets;
      say(sel.name + ' moved. ' + (targets.length
        ? 'Click a red-ringed enemy to attack, Q for ' + sel.abilityName + ', or Wait.'
        : 'No enemy in range — Wait, or use ' + sel.abilityName + ' [Q].'));
      if (checkEnd()) return;
    });
    return;
  }
  if (clicked && clicked.team === 'enemy') {
    say(clicked.name + ' — ' + clicked.hp + '/' + clicked.maxHp + ' HP. Move a hero into range to strike.');
    state.hoverUnit = clicked;
    sfx.deselect();
    return;
  }
  if (sel) {
    selectUnit(null);
    say('Select a hero. Blue tiles move, red tiles strike.');
  }
}

function handleButton(id) {
  initAudio();
  if (id.startsWith('diff:')) {
    state.difficultyKey = id.slice(5);
    state.difficulty = DIFFICULTIES[state.difficultyKey];
    loadMap(state.mapIndex, false);
    sfx.select();
    return;
  }
  switch (id) {
    case 'start': startAmbient(); startCampaign(0); break;
    case 'continue-map': startAmbient(); startCampaign(state.unlockedMap); break;
    case 'begin':
      state.screen = 'playing';
      banner(state.map.name.toUpperCase(), state.map.objective, '#f5e9d0');
      sfx.turn();
      { const first = living(state.units, 'player')[0]; if (first) selectUnit(first, true); }
      break;
    case 'howto': state.tutorial = 0; sfx.select(); break;
    case 'tut-prev': state.tutorial = Math.max(0, state.tutorial - 1); break;
    case 'tut-next':
      state.tutorial = state.tutorial >= TUTORIAL_PAGES.length - 1 ? null : state.tutorial + 1;
      break;
    case 'tut-close': state.tutorial = null; break;
    case 'help': state.tutorial = 0; break;
    case 'mute':
      state.muted = setMuted(!isMuted());
      say(state.muted ? 'Sound off.' : 'Sound on.');
      break;
    case 'pause':
      if (state.screen === 'playing') state.paused = !state.paused;
      break;
    case 'resume': state.paused = false; break;
    case 'restart-map':
      state.paused = false;
      loadMap(state.mapIndex, true);
      state.screen = 'playing';
      { const first = living(state.units, 'player')[0]; if (first) selectUnit(first, true); }
      break;
    case 'retry-map':
      loadMap(state.mapIndex, true);
      state.screen = 'intro';
      break;
    case 'next-map':
      loadMap(state.mapIndex + 1, true);
      state.screen = 'intro';
      break;
    case 'play-again': startCampaign(0); break;
    case 'quit-menu':
      state.paused = false;
      state.tutorial = null;
      loadMap(0, false);
      state.screen = 'menu';
      break;
    case 'ability': useAbilityButton(); break;
    case 'wait': {
      const u = selected();
      if (u && !u.acted && state.phase === 'player' && !state.busy) {
        log(u.name + ' waits.');
        sfx.deselect();
        finishUnit(u);
      }
      break;
    }
    case 'cancel':
      if (state.mode === 'ability') {
        state.mode = 'idle'; state.abilityTiles = null; state.aoePreview = null;
        refreshHighlights();
      } else selectUnit(null);
      break;
    case 'endturn': endPlayerTurn(); break;
    default: break;
  }
}

canvas.addEventListener('mousemove', (evt) => {
  state.mouse = canvasPos(evt);
  const tile = tileAtPos(state.mouse);
  state.hover = tile;
  state.hoverUnit = tile ? unitAt(state.units, tile.x, tile.y) : null;
  // Pratinjau jalur + AoE.
  const sel = selected();
  state.hoverPath = null;
  state.aoePreview = null;
  if (tile && sel && state.mode === 'ability' && state.abilityTiles &&
      state.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
    if (sel.ability === 'fireball') state.aoePreview = aoeTiles(tile.x, tile.y, 'square');
    else if (sel.ability === 'volley') state.aoePreview = aoeTiles(tile.x, tile.y, 'plus');
  } else if (tile && sel && !sel.moved && state.reach && state.reach.has(key(tile.x, tile.y))) {
    state.hoverPath = state.reach.get(key(tile.x, tile.y)).path;
  }
  updatePreview();
});

canvas.addEventListener('click', (evt) => {
  const pos = canvasPos(evt);
  state.mouse = pos;
  // Tombol dulu (panel di atas papan).
  for (let i = state.buttons.length - 1; i >= 0; i--) {
    const b = state.buttons[i];
    if (b.enabled && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  if (state.tutorial !== null || state.paused) return;
  const tile = tileAtPos(pos);
  if (tile) boardClick(tile);
});

canvas.addEventListener('contextmenu', (evt) => {
  evt.preventDefault();
  if (state.mode === 'ability') handleButton('cancel');
  else selectUnit(null);
});

window.addEventListener('keydown', (evt) => {
  const k = evt.key;
  if (k === 'Tab') {
    evt.preventDefault();
    if (state.screen !== 'playing' || state.phase !== 'player' || state.busy) return;
    const ready = living(state.units, 'player').filter((u) => !u.acted);
    if (!ready.length) { say('All heroes have acted — Enter ends the turn.'); return; }
    const idx = ready.findIndex((u) => u.id === state.selectedId);
    selectUnit(ready[(idx + 1) % ready.length]);
    return;
  }
  if (state.tutorial !== null) {
    if (k === 'Escape' || k === 'Enter') state.tutorial = null;
    else if (k === 'ArrowRight') handleButton('tut-next');
    else if (k === 'ArrowLeft') handleButton('tut-prev');
    return;
  }
  switch (k) {
    case 'Enter':
      if (state.screen === 'menu') handleButton('start');
      else if (state.screen === 'intro') handleButton('begin');
      else if (state.screen === 'victory') handleButton('next-map');
      else if (state.screen === 'campaign') handleButton('play-again');
      else if (state.screen === 'defeat') handleButton('retry-map');
      else endPlayerTurn();
      break;
    case 'Escape':
      if (state.mode === 'ability') handleButton('cancel');
      else if (state.selectedId) selectUnit(null);
      else if (state.screen === 'playing') state.paused = !state.paused;
      break;
    case ' ':
      evt.preventDefault();
      handleButton('wait');
      break;
    case 'q': case 'Q': useAbilityButton(); break;
    case 'p': case 'P':
      if (state.screen === 'playing') state.paused = !state.paused;
      break;
    case 'h': case 'H': state.tutorial = 0; break;
    case 'm': case 'M': handleButton('mute'); break;
    case 'r': case 'R':
      if (state.screen === 'playing' && state.paused) handleButton('restart-map');
      break;
    default:
      if (k >= '1' && k <= '5' && state.screen === 'playing' && state.phase === 'player') {
        const hero = living(state.units, 'player')[Number(k) - 1];
        if (hero) selectUnit(hero);
      }
      break;
  }
});

// --- Loop ------------------------------------------------------------------

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!shotMode) update(dt);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}

function update(dt) {
  if (state.paused || state.tutorial !== null) return;
  state.time += dt;
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  state.shake = Math.max(0, state.shake - dt * 2.2);
  state.explosionFlash = Math.max(0, state.explosionFlash - dt * 2.6);
  // Timer terjadwal (counterattack, fase AI, kembang api kemenangan).
  for (let i = state.timers.length - 1; i >= 0; i--) {
    state.timers[i].t -= dt;
    if (state.timers[i].t <= 0) {
      const fn = state.timers[i].fn;
      state.timers.splice(i, 1);
      fn();
    }
  }
  updateMoveAnim(dt);
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dt * 3.2);
    u.lunge = Math.max(0, u.lunge - dt * 4.2);
    if (!state.moveAnim || state.moveAnim.unit.id !== u.id) {
      u.px += (u.x - u.px) * Math.min(1, dt * 14);
      u.py += (u.y - u.py) * Math.min(1, dt * 14);
    }
  }
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.t += dt / pr.dur;
    if (pr.t >= 1) {
      state.projectiles.splice(i, 1);
      if (pr.onHit) pr.onHit();
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.vx *= 0.985;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    const ring = state.rings[i];
    ring.life -= dt;
    ring.radius += dt * 190;
    ring.width = Math.max(0.6, ring.width - dt * 9);
    if (ring.life <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const f = state.floaters[i];
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= 0.94;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }
}

// --- Mode screenshot deterministik (?shot=...&seed=1) -----------------------

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
}

function byCls(cls, team) {
  return state.units.find((u) => u.cls === cls && (!team || u.team === team));
}

function setupShot(mode) {
  state.time = 2.35;
  state.rng = makeRng(4242);
  if (mode === 'start') {
    loadMap(0, false);
    state.screen = 'menu';
    state.bestScore = 2840;
    state.unlockedMap = 1;
    log('Ember Ford awaits. Five heroes, six raiders, one bridge.');
    return;
  }
  if (mode === 'move') {
    loadMap(0, false);
    state.screen = 'playing';
    state.turn = 2;
    place(byCls('knight'), 6, 3, 31);
    place(byCls('archer'), 4, 2, 23);
    place(byCls('mage'), 5, 4, 21);
    place(byCls('cleric'), 5, 3, 25);
    place(byCls('rogue'), 5, 5, 22);
    const orc = byCls('orc');
    place(orc, 7, 3, 24);
    const goblins = state.units.filter((u) => u.cls === 'goblin');
    place(goblins[0], 8, 3, 18);
    place(goblins[1], 9, 5, 13);
    place(byCls('darkarcher'), 10, 2, 20);
    place(byCls('wolf'), 9, 6, 20);
    place(byCls('cultist'), 10, 5, 20);
    state.stats = { kills: 0, damage: 21, healing: 0 };
    log('Wren shoots Goblin for 6 from the hill.');
    log('Orc Brute hits Ser Bram for 5.');
    selectUnit(byCls('knight'), true);
    state.hover = { x: 7, y: 3 };
    state.hoverUnit = orc;
    const c = tileCenter(7, 3);
    state.mouse = { x: c.x, y: c.y };
    state.preview = {
      attacker: byCls('knight'), defender: orc,
      calc: damageCalc(state.map, state.units, byCls('knight'), orc),
    };
    say('Ser Bram selected — blue tiles move, red tiles strike. Click the Orc to attack.');
    return;
  }
  if (mode === 'battle') {
    loadMap(1, true);
    state.screen = 'playing';
    state.turn = 4;
    state.campaignScore = 640;
    place(byCls('knight'), 7, 4, 27);
    byCls('knight').shield = 4;
    place(byCls('archer'), 5, 3, 19);
    place(byCls('mage'), 6, 5, 17);
    place(byCls('cleric'), 6, 4, 25);
    place(byCls('rogue'), 8, 5, 21);
    place(byCls('knight_e'), 8, 4, 19);
    place(byCls('orc'), 9, 3, 15);
    const archers = state.units.filter((u) => u.cls === 'darkarcher');
    place(archers[0], 10, 1, 20);
    place(archers[1], 9, 6, 11);
    const cultist = byCls('cultist');
    place(cultist, 9, 4, 8);
    cultist.burning = 2;
    byCls('orc').burning = 1;
    place(byCls('goblin'), 8, 6, 12);
    place(byCls('wolf'), 8, 2, 20);
    state.stats = { kills: 1, damage: 96, healing: 14 };
    log('Ser Bram raises Shield Wall (3 protected).');
    log('Pip backstabs Fallen Knight for 13!');
    log('Odile casts Fireball — 3 caught in the blast.');
    selectUnit(byCls('mage'), true);
    byCls('mage').acted = true;
    byCls('knight').acted = true;
    refreshHighlights();
    // Ledakan beku di sekitar kultis + proyektil & floater.
    const tc = tileCenter(9, 4);
    state.explosionFlash = 0.55;
    state.shake = 0.25;
    for (const t of aoeTiles(9, 4, 'square')) {
      const c = tileCenter(t.x, t.y);
      burst(c.x, c.y - 4, ['#ffb84d', '#f06a2e', '#ffd98a', '#8a8a8a'], 30, 205, 5.6);
    }
    for (const p of state.particles) p.life = p.maxLife * (0.45 + state.rng() * 0.5);
    state.rings.push({ x: tc.x, y: tc.y - 6, radius: 74, width: 6, color: '#ffb84d', life: 0.4, maxLife: 0.55 });
    state.rings.push({ x: tc.x, y: tc.y - 6, radius: 44, width: 4, color: '#fff0d0', life: 0.5, maxLife: 0.7 });
    floater(tc.x, tc.y - 66, '-11', '#ffb84d', 23);
    floater(tileCenter(9, 3).x, tileCenter(9, 3).y - 56, '-10', '#ffb84d', 20);
    floater(tileCenter(8, 4).x, tileCenter(8, 4).y - 64, '-9', '#ffb84d', 20);
    floater(tileCenter(8, 5).x, tileCenter(8, 5).y - 80, 'BACKSTAB!', '#ffb84d', 16);
    const mageC = tileCenter(6, 5);
    state.projectiles.push({
      x0: mageC.x, y0: mageC.y - 20, x1: tc.x, y1: tc.y - 8,
      t: 0.72, dur: 0.5, arc: 60, kind: 'bolt', onHit: null,
    });
    const archC = tileCenter(5, 3);
    const wolfC = tileCenter(8, 2);
    state.projectiles.push({
      x0: archC.x, y0: archC.y - 14, x1: wolfC.x, y1: wolfC.y - 12,
      t: 0.55, dur: 0.34, arc: 46, kind: 'arrow', onHit: null,
    });
    state.preview = {
      attacker: byCls('archer'), defender: byCls('wolf'),
      calc: damageCalc(state.map, state.units, byCls('archer'), byCls('wolf')),
    };
    say('Odile\u2019s Fireball breaks the keep-yard formation!');
    return;
  }
  if (mode === 'end') {
    state.heroLevels = { knight: 3, archer: 3, mage: 3, cleric: 3, rogue: 3 };
    loadMap(2, true);
    state.turn = 8;
    state.campaignScore = 1420;
    place(byCls('knight'), 8, 3, 30);
    place(byCls('archer'), 7, 2, 18);
    place(byCls('mage'), 7, 4, 15);
    place(byCls('cleric'), 8, 4, 22);
    place(byCls('rogue'), 9, 3, 19);
    for (const e of living(state.units, 'enemy')) {
      e.alive = false;
      e.hp = 0;
    }
    state.stats = { kills: 7, damage: 212, healing: 42 };
    log('Pip backstabs Kazgor for 16!');
    log('Kazgor, the Ember Warlord, falls!');
    const breakdown = scoreBreakdown(state);
    state.scoreRows = breakdown.rows;
    state.finalScore = breakdown.total;
    state.screen = 'campaign';
    for (let i = 0; i < 90; i++) {
      state.particles.push({
        x: 120 + state.rng() * 1040,
        y: 90 + state.rng() * 480,
        vx: (state.rng() - 0.5) * 60,
        vy: 24 + state.rng() * 60,
        size: 2 + state.rng() * 3.4,
        color: ['#ffd98a', '#ffb84d', '#8fd0ff', '#7fe89a', '#ff8a76'][i % 5],
        life: 1, maxLife: 1.2, gravity: 60,
      });
    }
    say('Kazgor has fallen — the campaign is won!');
    return;
  }
  loadMap(0, false);
  state.screen = 'menu';
}

// --- Boot ------------------------------------------------------------------

if (shotMode) {
  document.body.classList.add('shot');
  setupShot(shotMode);
} else {
  loadMap(0, false);
  state.screen = 'menu';
}
requestAnimationFrame(frame);

// Diekspos untuk debugging lokal (bukan jaringan).
window.__emberfall = { state, loadMap, selectUnit, clamp };
