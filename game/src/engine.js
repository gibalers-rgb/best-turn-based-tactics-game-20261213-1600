// Emberfall Tactics — engine murni: RNG, grid, pathfinding, combat, AI.
// Tidak menyentuh DOM/canvas; state game dimiliki main.js.

import { COLS, ROWS, TERRAIN, PLAYER_CLASSES, ENEMY_CLASSES } from './data.js';

// RNG deterministik (mulberry32) supaya seed & screenshot bisa direproduksi.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let nextId = 1;

export function makeUnit(clsKey, team, x, y, mods) {
  const base = team === 'player' ? PLAYER_CLASSES[clsKey] : ENEMY_CLASSES[clsKey];
  const m = mods || {};
  const maxHp = Math.round(base.hp * (m.hpMul || 1)) + (m.hpBonus || 0);
  return {
    id: nextId++,
    cls: clsKey,
    team,
    name: base.name,
    title: base.title,
    glyph: base.glyph,
    x, y,
    px: x, py: y, // posisi piksel-tile untuk animasi (dalam satuan tile)
    maxHp,
    hp: maxHp,
    atk: base.atk + (m.atkBonus || 0),
    def: base.def + (m.defBonus || 0),
    move: base.move,
    range: base.range.slice(),
    crit: base.crit,
    color: base.color, dark: base.dark, accent: base.accent,
    weapon: base.weapon,
    ability: base.ability || null,
    abilityName: base.abilityName || null,
    abilityText: base.abilityText || '',
    cooldownMax: base.cooldown || 0,
    cooldown: 0,
    boss: !!base.boss,
    level: m.level || 1,
    moved: false,
    acted: false,
    alive: true,
    shield: 0,     // bonus DEF sementara (Shield Wall)
    burning: 0,    // sisa giliran terbakar
    flash: 0,      // animasi kena pukul
    lunge: 0, lungeDx: 0, lungeDy: 0,
    bobSeed: (x * 7 + y * 13) % 10,
  };
}

export function terrainAt(map, x, y) {
  if (!inBounds(x, y)) return TERRAIN.X;
  return TERRAIN[map.rows[y][x]] || TERRAIN['.'];
}

export function tileCode(map, x, y) {
  return inBounds(x, y) ? map.rows[y][x] : 'X';
}

export function unitAt(units, x, y) {
  for (const u of units) if (u.alive && u.x === x && u.y === y) return u;
  return null;
}

export function living(units, team) {
  return units.filter((u) => u.alive && (!team || u.team === team));
}

// Jangkauan serangan efektif: bukit memberi +1 range max untuk unit ranged.
export function effectiveRange(map, unit) {
  let max = unit.range[1];
  if (max > 1 && tileCode(map, unit.x, unit.y) === 'H') max += 1;
  return [unit.range[0], max];
}

export function canAttackFrom(map, unit, fx, fy, tx, ty) {
  const d = manhattan(fx, fy, tx, ty);
  let max = unit.range[1];
  if (max > 1 && tileCode(map, fx, fy) === 'H') max += 1;
  return d >= unit.range[0] && d <= max;
}

// BFS berbobot (Dijkstra kecil) untuk tile yang bisa dicapai unit.
// Mengembalikan Map key -> {x, y, cost, path:[{x,y}...]} termasuk tile awal.
// Musuh memblokir; sekutu bisa dilewati tapi tidak bisa ditinggali.
export function reachable(map, units, unit) {
  const start = { x: unit.x, y: unit.y, cost: 0, path: [] };
  const best = new Map();
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(map, nx, ny);
      if (!terr.pass) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + terr.move;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: cur.path.concat([{ x: nx, y: ny }]) };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Buang tile yang ditempati sekutu (tidak bisa berhenti di sana).
  for (const [k, node] of Array.from(best.entries())) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Semua tile yang bisa diserang unit dari posisi mana pun yang bisa dicapai
// (untuk highlight merah "threat range" saat unit dipilih).
export function threatTiles(map, units, unit, reach) {
  const out = new Set();
  const spots = reach ? Array.from(reach.values()) : [{ x: unit.x, y: unit.y }];
  for (const s of spots) {
    let max = unit.range[1];
    if (max > 1 && tileCode(map, s.x, s.y) === 'H') max += 1;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const d = manhattan(s.x, s.y, x, y);
        const code = tileCode(map, x, y);
        if (d >= unit.range[0] && d <= max && code !== 'W' && code !== 'X') out.add(key(x, y));
      }
    }
  }
  return out;
}

// Apakah serangan rogue ini backstab? Target ditempel sekutu rogue lain,
// atau rogue menyerang dari hutan.
export function isBackstab(map, units, attacker, defender) {
  if (attacker.cls !== 'rogue') return false;
  if (tileCode(map, attacker.x, attacker.y) === 'F') return true;
  for (const u of units) {
    if (!u.alive || u.id === attacker.id || u.team !== attacker.team) continue;
    if (manhattan(u.x, u.y, defender.x, defender.y) === 1) return true;
  }
  return false;
}

// Perhitungan damage murni (tanpa RNG): dipakai preview dan resolusi.
export function damageCalc(map, units, attacker, defender, opts) {
  const o = opts || {};
  const terr = terrainAt(map, defender.x, defender.y);
  const backstab = o.backstab !== undefined ? o.backstab : isBackstab(map, units, attacker, defender);
  let raw = attacker.atk + (o.atkBonus || 0);
  if (backstab) raw += 6;
  const mitigation = defender.def + terr.def + (defender.shield || 0);
  const dmg = Math.max(1, raw - mitigation);
  const critDmg = Math.max(1, Math.floor(dmg * 1.6));
  let hit = 92 - terr.avoid;
  if (backstab) hit += 8;
  if (attacker.range[1] > 1 && tileCode(map, attacker.x, attacker.y) === 'H') hit += 5;
  hit = clamp(hit, 35, 100);
  const counterPossible = !backstab && !o.noCounter &&
    canAttackFrom(map, defender, defender.x, defender.y, attacker.x, attacker.y);
  let counterDmg = 0;
  let counterHit = 0;
  if (counterPossible) {
    const aTerr = terrainAt(map, attacker.x, attacker.y);
    counterDmg = Math.max(1, defender.atk - (attacker.def + aTerr.def + (attacker.shield || 0)));
    counterHit = clamp(92 - aTerr.avoid, 35, 100);
  }
  return {
    dmg, critDmg, hit, crit: attacker.crit, backstab,
    terrDef: terr.def, terrAvoid: terr.avoid, terrName: terr.name,
    counterPossible, counterDmg, counterHit,
    lethal: dmg >= defender.hp,
    expected: Math.round((dmg * hit) / 100 * 10) / 10,
  };
}

// Resolusi satu serangan dengan RNG. Mengembalikan event untuk log/animasi;
// tidak mengurus counterattack (main.js menjadwalkannya).
export function resolveAttack(map, units, attacker, defender, rng, opts) {
  const calc = damageCalc(map, units, attacker, defender, opts);
  const roll = Math.floor(rng() * 100);
  const hit = roll < calc.hit;
  const crit = hit && Math.floor(rng() * 100) < calc.crit;
  const dmg = hit ? (crit ? calc.critDmg : calc.dmg) : 0;
  if (hit) {
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.flash = 1;
    if (defender.hp <= 0) defender.alive = false;
  }
  return { hit, crit, dmg, calc, killed: hit && !defender.alive };
}

export function aoeTiles(cx, cy, shape) {
  const out = [];
  if (shape === 'plus') {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inBounds(cx + dx, cy + dy)) out.push({ x: cx + dx, y: cy + dy });
    }
  } else { // square 3x3
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (inBounds(cx + dx, cy + dy)) out.push({ x: cx + dx, y: cy + dy });
      }
    }
  }
  return out;
}

// --- AI musuh -------------------------------------------------------------
// Skor satu rencana: bergerak ke (mx,my) lalu menyerang target.
// AI menyukai kill, target lemah/terluka, terrain defensif, dan menghindari
// berdiri di jangkauan banyak pahlawan.
export function planEnemyAction(map, units, enemy) {
  const heroes = living(units, 'player');
  const allies = living(units, 'enemy');
  if (!heroes.length) return { type: 'wait' };

  // Cultist menyembuhkan sekutu terluka parah bila ada dalam jangkauan gerak.
  if (enemy.ability === 'mend') {
    const wounded = allies
      .filter((u) => u.id !== enemy.id && u.hp < u.maxHp * 0.55)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const reach = reachable(map, units, enemy);
      let bestSpot = null;
      for (const node of reach.values()) {
        if (manhattan(node.x, node.y, wounded.x, wounded.y) <= 2) {
          if (!bestSpot || node.cost < bestSpot.cost) bestSpot = node;
        }
      }
      if (bestSpot) return { type: 'heal', moveTo: bestSpot, target: wounded, amount: 10 };
    }
  }

  const reach = reachable(map, units, enemy);
  let best = null;
  for (const node of reach.values()) {
    const terr = terrainAt(map, node.x, node.y);
    for (const hero of heroes) {
      if (!canAttackFrom(map, enemy, node.x, node.y, hero.x, hero.y)) continue;
      // Damage dari tile rencana: pakai posisi sementara.
      const ox = enemy.x; const oy = enemy.y;
      enemy.x = node.x; enemy.y = node.y;
      const calc = damageCalc(map, units, enemy, hero);
      enemy.x = ox; enemy.y = oy;
      let score = calc.expected * 3;
      if (calc.lethal) score += 60;
      score += (1 - hero.hp / hero.maxHp) * 18;      // fokus yang terluka
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 7;
      score += terr.def * 2.5 + terr.avoid * 0.08;   // berdiri di cover
      if (calc.counterPossible) score -= calc.counterDmg * 0.9;
      score -= node.cost * 0.4;
      // Hukuman berdiri di tengah kepungan pahlawan.
      let threats = 0;
      for (const h of heroes) {
        if (h.id !== hero.id && canAttackFrom(map, h, h.x, h.y, node.x, node.y)) threats++;
      }
      score -= threats * 4;
      if (!best || score > best.score) {
        best = { type: 'attack', moveTo: node, target: hero, score, calc };
      }
    }
  }
  if (best) return best;

  // Tidak bisa menyerang: maju ke tile yang paling dekat ke pahlawan
  // terlemah/terdekat, utamakan cover.
  const focus = heroes.slice().sort((a, b) => {
    const da = manhattan(enemy.x, enemy.y, a.x, a.y) + a.hp * 0.15;
    const db = manhattan(enemy.x, enemy.y, b.x, b.y) + b.hp * 0.15;
    return da - db;
  })[0];
  let bestMove = null;
  for (const node of reach.values()) {
    const terr = terrainAt(map, node.x, node.y);
    const d = manhattan(node.x, node.y, focus.x, focus.y);
    const score = -d * 5 + terr.def * 2 + terr.avoid * 0.06 - node.cost * 0.2;
    if (!bestMove || score > bestMove.score) bestMove = { node, score };
  }
  if (bestMove && (bestMove.node.x !== enemy.x || bestMove.node.y !== enemy.y)) {
    return { type: 'move', moveTo: bestMove.node, target: focus };
  }
  return { type: 'wait' };
}

// Skor akhir map/campaign.
export function scoreBreakdown(state) {
  const heroesAlive = living(state.units, 'player');
  const hpLeft = heroesAlive.reduce((s, u) => s + u.hp, 0);
  const speedBonus = Math.max(0, (state.map.par + 2 - state.turn) * 40);
  const rows = [
    ['Enemies routed', state.stats.kills * 100],
    ['Heroes standing (' + heroesAlive.length + '/5)', heroesAlive.length * 150],
    ['Health remaining', hpLeft * 2],
    ['Speed bonus (turn ' + state.turn + ' / par ' + state.map.par + ')', speedBonus],
    ['Damage dealt', state.stats.damage],
    ['Healing done', state.stats.healing],
  ];
  const subtotal = rows.reduce((s, r) => s + r[1], 0);
  const total = Math.round((state.campaignScore + subtotal) * state.difficulty.scoreMul);
  return { rows, subtotal, total };
}
