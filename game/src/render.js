// Emberfall Tactics — rendering canvas 1280x800.
// Semua digambar prosedural (tanpa aset gambar): terrain, unit per kelas,
// highlight gerak/serang, turn order bar, panel, dan layar overlay.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TERRAIN } from './data.js';
import { key, living, tileCode, terrainAt } from './engine.js';

export const W = 1280;
export const H = 800;

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function tileCenter(x, y) {
  return { x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill || 'rgba(24,30,42,0.94)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(240,200,120,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 600) + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Tombol digambar + didaftarkan ke state.buttons untuk hit-test mouse.
export function button(state, ctx, id, x, y, w, h, label, opts) {
  const o = opts || {};
  const enabled = o.enabled !== false;
  const hovered = enabled && state.mouse.x >= x && state.mouse.x <= x + w &&
    state.mouse.y >= y && state.mouse.y <= y + h;
  state.buttons.push({ id, x, y, w, h, enabled });
  ctx.save();
  rr(ctx, x, y, w, h, 8);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (!enabled) { grad.addColorStop(0, '#3a4152'); grad.addColorStop(1, '#2c3242'); }
  else if (o.primary) { grad.addColorStop(0, hovered ? '#ffb84d' : '#f59a2e'); grad.addColorStop(1, '#d97c16'); }
  else if (o.danger) { grad.addColorStop(0, hovered ? '#e05a4a' : '#c74334'); grad.addColorStop(1, '#9c2f22'); }
  else { grad.addColorStop(0, hovered ? '#46536e' : '#39445c'); grad.addColorStop(1, '#2b3448'); }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = hovered ? 'rgba(255,220,150,0.9)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = hovered ? 2 : 1;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, o.size || 15,
    enabled ? (o.primary ? '#2a1a05' : '#f2f4fa') : '#8b93a7', 'center', 700);
  ctx.restore();
  return hovered;
}

// --- Terrain ---------------------------------------------------------------

function drawTree(ctx, cx, cy, s, theme, seedv) {
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(cx - 2.5 * s, cy + 6 * s, 5 * s, 10 * s);
  const layers = [[17, -4], [13, -13], [9, -21]];
  for (let i = 0; i < layers.length; i++) {
    const [w, dy] = layers[i];
    ctx.beginPath();
    ctx.moveTo(cx - w * s, cy + dy * s + 12 * s);
    ctx.lineTo(cx + (seedv - 0.5) * 3 * s, cy + dy * s - 8 * s);
    ctx.lineTo(cx + w * s, cy + dy * s + 12 * s);
    ctx.closePath();
    ctx.fillStyle = i === 2 ? theme.treeHi : theme.tree;
    ctx.fill();
  }
}

function drawTile(ctx, state, x, y) {
  const map = state.map;
  const theme = map.theme;
  const code = tileCode(map, x, y);
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const t = state.time;
  const checker = (x + y) % 2 === 0;

  // Dasar rumput.
  ctx.fillStyle = checker ? theme.grassA : theme.grassB;
  ctx.fillRect(px, py, TILE, TILE);
  // Bercak rumput deterministik.
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hash(x, y, i) * (TILE - 12);
    const gy = py + 8 + hash(y, x, i + 9) * (TILE - 16);
    ctx.strokeStyle = 'rgba(0,0,0,0.13)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 5);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 4, gy - 6);
    ctx.stroke();
  }
  if (hash(x, y, 77) > 0.86 && code === '.') {
    ctx.fillStyle = 'rgba(255,235,170,0.8)';
    const fx = px + 12 + hash(x, y, 78) * 40;
    const fy = py + 12 + hash(x, y, 79) * 40;
    ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(fx + 7, fy + 4, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  if (code === 'R') {
    ctx.fillStyle = '#a08b62';
    ctx.fillRect(px, py + 10, TILE, TILE - 20);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 10 + hash(x, y, i + 30) * 44, py + 18 + hash(x, y, i + 40) * 28, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (code === 'W') {
    const lava = map.id === 'throne';
    ctx.fillStyle = theme.water;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = theme.waterHi;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18;
      const off = Math.sin(t * (lava ? 1.1 : 2) + x * 1.3 + y + i * 2) * 5;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(px + 6 + off, wy);
      ctx.quadraticCurveTo(px + 22 + off, wy - 5, px + 34 + off, wy);
      ctx.quadraticCurveTo(px + 46 + off, wy + 5, px + 58 + off, wy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (lava) {
      ctx.fillStyle = 'rgba(255,190,80,0.75)';
      for (let i = 0; i < 3; i++) {
        const bx = px + 10 + hash(x, y, i + 50) * 44;
        const by = py + 10 + ((hash(x, y, i + 60) * 44 + t * 9) % 44);
        ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (code === 'B') {
    // Air di bawah, papan jembatan di atas.
    ctx.fillStyle = theme.water;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.strokeStyle = 'rgba(60,40,20,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 16, py + 8);
      ctx.lineTo(px + i * 16, py + TILE - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5436';
    ctx.fillRect(px, py + 5, TILE, 5);
    ctx.fillRect(px, py + TILE - 10, TILE, 5);
  } else if (code === 'F') {
    drawTree(ctx, px + 20, py + 34, 0.95, theme, hash(x, y, 1));
    drawTree(ctx, px + 44, py + 40, 1.1, theme, hash(x, y, 2));
    drawTree(ctx, px + 32, py + 24, 0.75, theme, hash(x, y, 3));
  } else if (code === 'H') {
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 52);
    ctx.quadraticCurveTo(px + 32, py + 6, px + 58, py + 52);
    ctx.closePath();
    ctx.fillStyle = theme.hill;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 20, py + 52);
    ctx.quadraticCurveTo(px + 32, py + 22, px + 46, py + 52);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 34); ctx.lineTo(px + 30, py + 28); ctx.lineTo(px + 36, py + 34);
    ctx.stroke();
  } else if (code === 'X' || code === 'K') {
    // Tembok kastil / keep dengan crenellation.
    ctx.fillStyle = code === 'K' ? '#7d8698' : '#6a7284';
    ctx.fillRect(px + 2, py + 14, TILE - 4, TILE - 16);
    ctx.fillStyle = code === 'K' ? '#98a2b5' : '#828da1';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 16, py + 4, 10, 14);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 30 + r * 13);
      ctx.lineTo(px + TILE - 2, py + 30 + r * 13);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const bx = px + 12 + i * 20 + (r % 2) * 9;
        ctx.beginPath();
        ctx.moveTo(bx, py + 18 + r * 13);
        ctx.lineTo(bx, py + 30 + r * 13);
        ctx.stroke();
      }
    }
    if (code === 'K') {
      // Bendera keep + jendela menyala.
      ctx.strokeStyle = '#3c4356'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 32, py - 2); ctx.stroke();
      ctx.fillStyle = '#d63c2e';
      ctx.beginPath();
      ctx.moveTo(px + 32, py - 2);
      ctx.lineTo(px + 50, py + 3 + Math.sin(t * 4 + x) * 1.6);
      ctx.lineTo(px + 32, py + 9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(px + 27, py + 34, 10, 14);
      ctx.strokeStyle = '#3c4356'; ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 27, py + 34, 10, 14);
    }
  } else if (code === 'V') {
    // Rumah desa: dinding, atap, pintu, jendela.
    ctx.fillStyle = '#c9b18c';
    ctx.fillRect(px + 12, py + 28, 40, 28);
    ctx.beginPath();
    ctx.moveTo(px + 7, py + 30);
    ctx.lineTo(px + 32, py + 12);
    ctx.lineTo(px + 57, py + 30);
    ctx.closePath();
    ctx.fillStyle = '#a34a38';
    ctx.fill();
    ctx.fillStyle = '#5a4230';
    ctx.fillRect(px + 27, py + 40, 10, 16);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(px + 16, py + 36, 8, 8);
    ctx.fillRect(px + 41, py + 36, 8, 8);
  }

  // Garis grid halus.
  ctx.strokeStyle = 'rgba(10,16,10,0.20)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// --- Highlight -------------------------------------------------------------

function drawHighlights(ctx, state) {
  const pulse = 0.5 + Math.sin(state.time * 4.5) * 0.14;
  // Threat range (merah) di bawah move range (biru).
  if (state.threat && state.screen === 'playing') {
    for (const k of state.threat) {
      const [x, y] = k.split(',').map(Number);
      if (state.reach && state.reach.has(k)) continue;
      const px = BOARD_X + x * TILE;
      const py = BOARD_Y + y * TILE;
      ctx.fillStyle = 'rgba(220,60,45,' + (0.30 + pulse * 0.14) + ')';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,110,90,0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
  }
  if (state.reach && state.screen === 'playing' && state.mode !== 'ability') {
    for (const node of state.reach.values()) {
      const px = BOARD_X + node.x * TILE;
      const py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(70,150,255,' + (0.30 + pulse * 0.16) + ')';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(150,205,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.fill();
    }
  }
  // Tile ability (ungu/oranye).
  if (state.abilityTiles && state.mode === 'ability') {
    for (const t of state.abilityTiles) {
      const px = BOARD_X + t.x * TILE;
      const py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(190,90,255,' + (0.28 + pulse * 0.16) + ')';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(230,180,255,0.9)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
  }
  // Pratinjau AoE di bawah kursor saat mode ability.
  if (state.aoePreview && state.mode === 'ability') {
    for (const t of state.aoePreview) {
      const px = BOARD_X + t.x * TILE;
      const py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(255,130,40,0.42)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#ffb84d';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Target serangan yang valid: cincin merah berdenyut.
  if (state.attackTargets && state.screen === 'playing') {
    for (const u of state.attackTargets) {
      const c = tileCenter(u.x, u.y);
      ctx.beginPath();
      ctx.arc(c.x, c.y + 4, 26 + Math.sin(state.time * 6) * 2.4, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff5340';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Tanda serang kecil di atas kepala.
      ctx.fillStyle = '#ff5340';
      ctx.beginPath();
      ctx.moveTo(c.x - 7, c.y - 40);
      ctx.lineTo(c.x + 7, c.y - 40);
      ctx.lineTo(c.x, c.y - 30);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Jalur gerak pratinjau ke tile hover.
  if (state.hoverPath && state.hoverPath.length) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    const sel = state.units.find((u) => u.id === state.selectedId);
    if (sel) {
      const s = tileCenter(sel.x, sel.y);
      ctx.moveTo(s.x, s.y + 6);
      for (const p of state.hoverPath) {
        const c = tileCenter(p.x, p.y);
        ctx.lineTo(c.x, c.y + 6);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  // Kursor hover.
  if (state.hover && state.screen === 'playing') {
    const px = BOARD_X + state.hover.x * TILE;
    const py = BOARD_Y + state.hover.y * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    const L = 13;
    for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * L);
      ctx.stroke();
    }
  }
}

// --- Unit ------------------------------------------------------------------

function drawWeapon(ctx, u, cx, cy, s, flip) {
  const dir = flip ? -1 : 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir * s, s);
  ctx.lineCap = 'round';
  if (u.weapon === 'sword') {
    ctx.strokeStyle = '#d7dee9'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(24, -16); ctx.stroke();
    ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, 5); ctx.lineTo(12, 0); ctx.stroke();
    ctx.strokeStyle = '#c9a24d';
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(14, 4); ctx.stroke();
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(20, -14); ctx.stroke();
    ctx.fillStyle = '#c7d0dd';
    ctx.beginPath();
    ctx.moveTo(20, -18); ctx.quadraticCurveTo(32, -12, 28, 0);
    ctx.quadraticCurveTo(22, -4, 18, -6); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, -4, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,240,0.85)'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(14 + Math.cos(-1.25) * 15, -4 + Math.sin(-1.25) * 15);
    ctx.lineTo(14 + Math.cos(1.25) * 15, -4 + Math.sin(1.25) * 15);
    ctx.stroke();
    ctx.strokeStyle = '#d7dee9'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(26, -4); ctx.stroke();
  } else if (u.weapon === 'staff') {
    ctx.strokeStyle = '#6e5436'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(11, 14); ctx.lineTo(17, -20); ctx.stroke();
    const glow = ctx.createRadialGradient(18, -24, 1, 18, -24, 11);
    glow.addColorStop(0, u.team === 'player' ? 'rgba(220,170,255,0.95)' : 'rgba(255,150,90,0.95)');
    glow.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(18, -24, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.team === 'player' ? '#c99aff' : '#ff9a5c';
    ctx.beginPath(); ctx.arc(18, -24, 4.6, 0, Math.PI * 2); ctx.fill();
  } else if (u.weapon === 'mace') {
    ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(19, -10); ctx.stroke();
    ctx.fillStyle = '#e8c96a';
    ctx.beginPath(); ctx.arc(21, -13, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b3923e'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(21, -19); ctx.lineTo(21, -7); ctx.moveTo(15, -13); ctx.lineTo(27, -13); ctx.stroke();
  } else if (u.weapon === 'dagger') {
    ctx.strokeStyle = '#d7dee9'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(21, -6); ctx.stroke();
    ctx.strokeStyle = '#5a4230'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(7, 7); ctx.lineTo(11, 3); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, state, u) {
  const c = tileCenter(u.px, u.py);
  const bob = Math.sin(state.time * 2.6 + u.bobSeed) * 1.4;
  const lungeX = u.lunge * u.lungeDx * 15;
  const lungeY = u.lunge * u.lungeDy * 11;
  const cx = c.x + lungeX;
  const cy = c.y + 8 + bob + lungeY;
  const s = u.boss ? 1.22 : 1;
  const flip = u.team === 'enemy';
  const actedDim = u.team === 'player' && u.acted && state.screen === 'playing';

  // Bayangan + cincin tim.
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + 24, 21 * s, 7.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + 23, 24 * s, 9, 0, 0, Math.PI * 2);
  ctx.strokeStyle = u.id === state.selectedId ? '#ffe28a' :
    (u.team === 'player' ? 'rgba(90,170,255,0.9)' : 'rgba(255,90,70,0.9)');
  ctx.lineWidth = u.id === state.selectedId ? 3.4 : 2.2;
  ctx.stroke();
  if (u.id === state.selectedId) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 23, 28 + Math.sin(state.time * 5) * 2, 11, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,226,138,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.save();
  if (actedDim) ctx.globalAlpha = 0.55;

  if (u.cls === 'wolf') {
    // Serigala berkaki empat.
    ctx.translate(cx, cy);
    ctx.scale((flip ? -1 : 1) * s, s);
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.ellipse(0, -6, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17, -13, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(15, -28); ctx.lineTo(18, -20); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(19, -20); ctx.lineTo(23, -27); ctx.lineTo(24, -19); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const lx of [-13, -6, 8, 14]) {
      ctx.beginPath(); ctx.moveTo(lx, 1); ctx.lineTo(lx + (lx > 0 ? 2 : -2), 15); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-18, -10); ctx.quadraticCurveTo(-27, -16, -25, -4); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(21, -8); ctx.lineTo(24, -3); ctx.lineTo(26, -8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff5340';
    ctx.beginPath(); ctx.arc(19, -15, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    // Jubah/badan.
    ctx.beginPath();
    ctx.moveTo(cx - 13 * s, cy + 16 * s);
    ctx.quadraticCurveTo(cx - 15 * s, cy - 8 * s, cx - 7 * s, cy - 15 * s);
    ctx.lineTo(cx + 7 * s, cy - 15 * s);
    ctx.quadraticCurveTo(cx + 15 * s, cy - 8 * s, cx + 13 * s, cy + 16 * s);
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(cx, cy - 16 * s, cx, cy + 17 * s);
    bodyGrad.addColorStop(0, u.color);
    bodyGrad.addColorStop(1, u.dark);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Sabuk + emblem dada.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(cx - 11 * s, cy + 4 * s, 22 * s, 4.4 * s);
    ctx.fillStyle = u.accent;
    ctx.beginPath(); ctx.arc(cx, cy - 6 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 6 * s, 2.1 * s, 0, Math.PI * 2); ctx.fill();

    // Perisai knight di sisi berlawanan senjata.
    if (u.cls === 'knight' || u.cls === 'knight_e') {
      const sx = cx + (flip ? 13 : -13) * s;
      ctx.beginPath();
      ctx.moveTo(sx - 8 * s, cy - 12 * s);
      ctx.lineTo(sx + 8 * s, cy - 12 * s);
      ctx.lineTo(sx + 8 * s, cy + 4 * s);
      ctx.quadraticCurveTo(sx, cy + 15 * s, sx - 8 * s, cy + 4 * s);
      ctx.closePath();
      ctx.fillStyle = '#aeb9cc';
      ctx.fill();
      ctx.strokeStyle = '#5c6a82'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = u.color;
      ctx.fillRect(sx - 2 * s, cy - 11 * s, 4 * s, 20 * s);
      ctx.fillRect(sx - 7 * s, cy - 5 * s, 14 * s, 4 * s);
    }

    drawWeapon(ctx, u, cx, cy - 2 * s, s, flip);

    // Kepala.
    const hy = cy - 23 * s;
    ctx.beginPath(); ctx.arc(cx, hy, 9.4 * s, 0, Math.PI * 2);
    ctx.fillStyle = u.cls === 'goblin' || u.cls === 'orc' ? '#7fae56' : '#eec39a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2; ctx.stroke();
    // Mata.
    ctx.fillStyle = '#22252e';
    const eyeOff = flip ? -2.6 : 2.6;
    ctx.beginPath(); ctx.arc(cx + eyeOff * s - 3 * s, hy, 1.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + eyeOff * s + 3 * s, hy, 1.5 * s, 0, Math.PI * 2); ctx.fill();

    if (u.cls === 'knight' || u.cls === 'knight_e' || u.boss) {
      // Helm dengan plume / tanduk boss.
      ctx.beginPath(); ctx.arc(cx, hy - 1.5 * s, 10 * s, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = u.boss ? '#4a2c28' : '#9aa7bd'; ctx.fill();
      ctx.fillRect(cx - 10 * s, hy - 3 * s, 20 * s, 3.4 * s);
      if (u.boss) {
        ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 8 * s, hy - 7 * s); ctx.quadraticCurveTo(cx - 17 * s, hy - 14 * s, cx - 15 * s, hy - 22 * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 8 * s, hy - 7 * s); ctx.quadraticCurveTo(cx + 17 * s, hy - 14 * s, cx + 15 * s, hy - 22 * s); ctx.stroke();
        ctx.fillStyle = '#ffb84d';
        ctx.beginPath(); ctx.arc(cx, hy - 11 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = u.color;
        ctx.beginPath();
        ctx.moveTo(cx - 2 * s, hy - 10 * s);
        ctx.quadraticCurveTo(cx + (flip ? -13 : 13) * s, hy - 15 * s, cx + (flip ? -15 : 15) * s, hy - 6 * s);
        ctx.quadraticCurveTo(cx + (flip ? -6 : 6) * s, hy - 8 * s, cx + 2 * s, hy - 9 * s);
        ctx.closePath(); ctx.fill();
      }
    } else if (u.cls === 'mage' || u.cls === 'cultist') {
      // Topi runcing / tudung kultus.
      ctx.beginPath();
      ctx.moveTo(cx - 11 * s, hy - 4 * s);
      ctx.lineTo(cx + 3 * s, hy - 27 * s);
      ctx.lineTo(cx + 11 * s, hy - 4 * s);
      ctx.closePath();
      ctx.fillStyle = u.dark; ctx.fill();
      ctx.fillStyle = u.color;
      ctx.beginPath(); ctx.ellipse(cx, hy - 4 * s, 12 * s, 3.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    } else if (u.cls === 'archer' || u.cls === 'darkarcher' || u.cls === 'rogue') {
      // Tudung.
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 10.6 * s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(cx + 12 * s, hy + 7 * s, cx + 6 * s, hy + 5 * s);
      ctx.lineTo(cx - 6 * s, hy + 5 * s);
      ctx.quadraticCurveTo(cx - 12 * s, hy + 7 * s, cx - 10.4 * s, hy - 1 * s);
      ctx.closePath();
      ctx.fillStyle = u.dark; ctx.fill();
      if (u.cls === 'rogue') {
        ctx.fillStyle = 'rgba(30,24,24,0.85)';
        ctx.fillRect(cx - 8 * s, hy + 2.4 * s, 16 * s, 5.4 * s);
      }
    } else if (u.cls === 'cleric') {
      ctx.beginPath(); ctx.arc(cx, hy - 2 * s, 10.4 * s, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#f7ead0'; ctx.fill();
      ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.arc(cx, hy - 13 * s, 6 * s, 0, Math.PI * 2); ctx.stroke();
    } else if (u.cls === 'goblin') {
      ctx.fillStyle = '#7fae56';
      ctx.beginPath(); ctx.moveTo(cx - 8 * s, hy - 3 * s); ctx.lineTo(cx - 19 * s, hy - 9 * s); ctx.lineTo(cx - 9 * s, hy + 3 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 8 * s, hy - 3 * s); ctx.lineTo(cx + 19 * s, hy - 9 * s); ctx.lineTo(cx + 9 * s, hy + 3 * s); ctx.closePath(); ctx.fill();
    } else if (u.cls === 'orc') {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(cx - 5 * s, hy + 7 * s); ctx.lineTo(cx - 3.4 * s, hy + 1.6 * s); ctx.lineTo(cx - 1.6 * s, hy + 7 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 5 * s, hy + 7 * s); ctx.lineTo(cx + 3.4 * s, hy + 1.6 * s); ctx.lineTo(cx + 1.6 * s, hy + 7 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c2c2c';
      ctx.beginPath(); ctx.arc(cx, hy - 8 * s, 8.6 * s, Math.PI, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // Flash kena pukul.
  if (u.flash > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy - 8 * s, 25 * s, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,80,60,' + (u.flash * 0.4) + ')';
    ctx.fill();
  }
  // Perisai aktif: kubah biru.
  if (u.shield > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy - 6 * s, 27 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.strokeStyle = 'rgba(120,200,255,0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  // Terbakar: api kecil.
  if (u.burning > 0) {
    for (let i = 0; i < 3; i++) {
      const fx = cx - 10 + i * 10;
      const fh = 9 + Math.sin(state.time * 11 + i * 2.2) * 3.4;
      ctx.beginPath();
      ctx.moveTo(fx - 4, cy + 13);
      ctx.quadraticCurveTo(fx, cy + 13 - fh, fx + 4, cy + 13);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? 'rgba(255,170,60,0.92)' : 'rgba(240,90,40,0.88)';
      ctx.fill();
    }
  }

  // HP bar + badge glyph + level.
  const bw = 46;
  const bx = c.x - bw / 2;
  const by = c.y - 44 * s;
  ctx.fillStyle = 'rgba(10,12,18,0.78)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.55 ? '#57c46a' : (frac > 0.28 ? '#f2c14e' : '#e84a3c');
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 3); ctx.fill(); }
  text(ctx, u.hp + '/' + u.maxHp, c.x, by - 8, 10.5, '#ffffff', 'center', 700);
  // Badge kelas di kiri bawah.
  ctx.beginPath(); ctx.arc(c.x - 22, c.y + 20, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = u.dark; ctx.fill();
  ctx.strokeStyle = u.accent; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, u.glyph, c.x - 22, c.y + 20.5, 11, '#ffffff', 'center', 800);
  if (u.boss) text(ctx, 'BOSS', c.x, by - 21, 11, '#ffb84d', 'center', 800);
  if (u.team === 'player' && u.level > 1) {
    text(ctx, 'Lv' + u.level, c.x + 24, c.y + 20, 10.5, '#ffe28a', 'center', 800);
  }
  if (actedDim) text(ctx, 'done', c.x + 18, c.y - 30, 10, '#cfd6e4', 'center', 700);
}

// --- HUD -------------------------------------------------------------------

function drawHeader(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, 58);
  grad.addColorStop(0, '#232c40');
  grad.addColorStop(1, '#171e2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = 'rgba(240,200,120,0.5)';
  ctx.fillRect(0, 58, W, 2);
  // Logo api kecil.
  ctx.save();
  ctx.translate(34, 29);
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(11, -2, 7, 9);
  ctx.quadraticCurveTo(3, 16, -3, 13);
  ctx.quadraticCurveTo(-11, 8, -6, -4);
  ctx.quadraticCurveTo(-3, -10, 0, -16);
  ctx.fillStyle = '#f08a3c';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(6, 2, 3, 9);
  ctx.quadraticCurveTo(0, 12, -3, 8);
  ctx.quadraticCurveTo(-5, 2, 0, -6);
  ctx.fillStyle = '#ffd98a';
  ctx.fill();
  ctx.restore();
  text(ctx, 'EMBERFALL TACTICS', 58, 23, 21, '#f5e9d0', 'left', 800);
  text(ctx, state.map.name + '  ·  ' + state.difficulty.name, 58, 44, 13, '#aeb8cc', 'left', 600);

  const phaseLabel = state.screen !== 'playing' ? '' :
    (state.phase === 'enemy' ? 'ENEMY PHASE' : 'PLAYER PHASE');
  if (phaseLabel) {
    const col = state.phase === 'enemy' ? '#ff8a76' : '#8fd0ff';
    rr(ctx, 520, 12, 190, 34, 17);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, phaseLabel, 615, 30, 15, col, 'center', 800);
  }
  text(ctx, 'Turn ' + state.turn, 760, 30, 17, '#f2f4fa', 'center', 800);
  text(ctx, 'Score ' + (state.campaignScore + state.stats.kills * 100), 870, 30, 15, '#ffe28a', 'center', 700);
  const heroes = living(state.units, 'player').length;
  const foes = living(state.units, 'enemy').length;
  text(ctx, 'Heroes ' + heroes + '/5', 972, 30, 14, '#8fd0ff', 'center', 700);
  text(ctx, 'Foes ' + foes, 1052, 30, 14, '#ff8a76', 'center', 700);
  button(state, ctx, 'help', 1108, 12, 44, 34, '?', { size: 17 });
  button(state, ctx, 'mute', 1160, 12, 44, 34, state.muted ? 'muted' : 'sound', { size: 11 });
  button(state, ctx, 'pause', 1212, 12, 52, 34, 'II', { size: 15 });
}

// Bar urutan giliran: semua unit hidup, pahlawan siap dulu lalu musuh.
function drawTurnOrder(ctx, state) {
  const y = 66;
  text(ctx, 'TURN ORDER', 24, y + 21, 11, '#8b93a7', 'left', 800);
  const order = state.units.slice().sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.team !== b.team) return a.team === 'player' ? -1 : 1;
    return a.id - b.id;
  });
  let x = 118;
  for (const u of order) {
    const w = 62;
    const active = u.id === state.selectedId || u.id === state.activeEnemyId;
    rr(ctx, x, y, w, 42, 8);
    ctx.fillStyle = !u.alive ? 'rgba(40,44,56,0.75)' :
      (u.team === 'player' ? 'rgba(38,66,110,0.92)' : 'rgba(96,40,36,0.92)');
    ctx.fill();
    ctx.strokeStyle = active ? '#ffe28a' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = active ? 2.6 : 1.2;
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 16, y + 17, 10, 0, Math.PI * 2);
    ctx.fillStyle = u.alive ? u.color : '#555c6e';
    ctx.fill();
    text(ctx, u.glyph, x + 16, y + 17.5, 11, '#ffffff', 'center', 800);
    text(ctx, u.team === 'player' ? u.name.split(' ').pop() : u.name.split(' ')[0],
      x + 40, y + 13, 10, u.alive ? '#f2f4fa' : '#7c8499', 'center', 700);
    // Mini HP.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 29, y + 23, 24, 5);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57c46a' : (frac > 0.28 ? '#f2c14e' : '#e84a3c');
    ctx.fillRect(x + 29, y + 23, 24 * frac, 5);
    if (!u.alive) {
      ctx.strokeStyle = '#e84a3c'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + w - 6, y + 36);
      ctx.moveTo(x + w - 6, y + 6); ctx.lineTo(x + 6, y + 36);
      ctx.stroke();
    } else if (u.team === 'player' && u.acted) {
      text(ctx, 'done', x + w / 2, y + 36, 9.5, '#aeb8cc', 'center', 700);
    } else if (u.team === 'player' && !u.acted && state.phase === 'player') {
      ctx.beginPath(); ctx.arc(x + w - 8, y + 8, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#8fd0ff'; ctx.fill();
    }
    x += w + 4;
  }
  // Objective ringkas di kanan bar.
  text(ctx, state.map.objective, 1264, y + 21, 12.5, '#d8c9a3', 'right', 600);
}

function unitCard(ctx, state, u, x, y, w) {
  if (!u) {
    text(ctx, 'Select a hero to command.', x + 14, y + 26, 14, '#aeb8cc');
    text(ctx, 'Blue = move range · Red = attack range', x + 14, y + 50, 12.5, '#8b93a7');
    const terr = state.hover ? terrainAt(state.map, state.hover.x, state.hover.y) : null;
    if (terr) {
      text(ctx, terr.name, x + 14, y + 84, 15, '#ffe28a', 'left', 800);
      wrapText(ctx, terr.blurb, x + 14, y + 106, w - 28, 13, '#cfd6e4');
    }
    return;
  }
  // Potret mini.
  ctx.beginPath(); ctx.arc(x + 34, y + 34, 24, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(x + 26, y + 24, 4, x + 34, y + 34, 26);
  g.addColorStop(0, u.accent);
  g.addColorStop(1, u.dark);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = u.color; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, u.glyph, x + 34, y + 35, 22, '#ffffff', 'center', 800);
  text(ctx, u.name, x + 68, y + 22, 18, '#f5e9d0', 'left', 800);
  text(ctx, u.title + (u.team === 'player' ? '  ·  Lv' + u.level : '') +
    (u.boss ? '  ·  BOSS' : ''), x + 68, y + 43, 12.5, '#aeb8cc');
  const terr = terrainAt(state.map, u.x, u.y);
  text(ctx, 'on ' + terr.name, x + w - 14, y + 22, 12, '#d8c9a3', 'right', 600);
  // Bar HP besar.
  const bw = w - 28;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, x + 14, y + 62, bw, 14, 7); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.55 ? '#57c46a' : (frac > 0.28 ? '#f2c14e' : '#e84a3c');
  if (frac > 0) { rr(ctx, x + 14, y + 62, bw * frac, 14, 7); ctx.fill(); }
  text(ctx, 'HP ' + u.hp + ' / ' + u.maxHp, x + w / 2, y + 69.5, 12, '#ffffff', 'center', 800);
  // Baris stat.
  const stats = [
    ['ATK', u.atk], ['DEF', u.def + (u.shield ? '+' + u.shield : '')],
    ['MOVE', u.move], ['RANGE', u.range[0] === u.range[1] ? u.range[0] : u.range[0] + '-' + u.range[1]],
    ['CRIT', u.crit + '%'],
  ];
  const sw = bw / stats.length;
  stats.forEach(([label, val], i) => {
    const sx = x + 14 + i * sw + sw / 2;
    text(ctx, label, sx, y + 92, 10.5, '#8b93a7', 'center', 800);
    text(ctx, String(val), sx, y + 110, 16, '#f2f4fa', 'center', 800);
  });
  const status = [];
  if (u.shield > 0) status.push('Shield +' + u.shield + ' DEF');
  if (u.burning > 0) status.push('Burning (' + u.burning + ')');
  if (u.team === 'player') status.push(u.acted ? 'Has acted' : (u.moved ? 'Moved — may attack' : 'Ready'));
  if (status.length) text(ctx, status.join('  ·  '), x + 14, y + 132, 12, '#ffd98a');
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = '600 ' + size + 'px ' + FONT;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const testLine = line ? line + ' ' + word : word;
    if (ctx.measureText(testLine).width > maxW && line) {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += lineH || size + 5;
    } else line = testLine;
  }
  if (line) text(ctx, line, x, cy, size, color);
  return cy;
}

function drawPreview(ctx, state, x, y, w) {
  const p = state.preview;
  panel(ctx, x, y, w, 118, 'rgba(52,30,30,0.95)');
  if (!p) {
    text(ctx, 'DAMAGE PREVIEW', x + 14, y + 20, 11, '#c99a8a', 'left', 800);
    text(ctx, 'Hover or target an enemy in range', x + 14, y + 46, 13, '#aeb8cc');
    text(ctx, 'to see damage, hit chance and counter.', x + 14, y + 66, 13, '#aeb8cc');
    return;
  }
  const { attacker, defender, calc } = p;
  text(ctx, 'DAMAGE PREVIEW', x + 14, y + 18, 11, '#ffb59a', 'left', 800);
  text(ctx, attacker.name + '  →  ' + defender.name, x + 14, y + 40, 15, '#f5e9d0', 'left', 800);
  const dmgStr = calc.dmg + (calc.crit ? '  (crit ' + calc.critDmg + ')' : '');
  text(ctx, 'Damage', x + 14, y + 64, 12.5, '#aeb8cc');
  text(ctx, dmgStr, x + 130, y + 64, 15, calc.lethal ? '#ff8a76' : '#ffffff', 'left', 800);
  if (calc.lethal) text(ctx, 'LETHAL', x + w - 14, y + 64, 13, '#ff5340', 'right', 800);
  text(ctx, 'Hit chance', x + 14, y + 86, 12.5, '#aeb8cc');
  text(ctx, calc.hit + '%' + (calc.terrAvoid ? '  (' + calc.terrName + ' cover)' : ''),
    x + 130, y + 86, 14, '#ffffff', 'left', 700);
  text(ctx, 'Counter', x + 14, y + 106, 12.5, '#aeb8cc');
  if (calc.backstab) {
    text(ctx, 'BACKSTAB +6 — no counter!', x + 130, y + 106, 13.5, '#ffb84d', 'left', 800);
  } else if (calc.counterPossible && !calc.lethal) {
    text(ctx, calc.counterDmg + ' dmg at ' + calc.counterHit + '%', x + 130, y + 106, 14, '#ffcf9a', 'left', 700);
  } else {
    text(ctx, calc.lethal ? 'none (target falls)' : 'none — out of their range',
      x + 130, y + 106, 13.5, '#9fd89a', 'left', 700);
  }
  // HP sesudah serangan.
  const after = Math.max(0, defender.hp - calc.dmg);
  text(ctx, defender.hp + ' → ' + after + ' HP', x + w - 14, y + 40, 13, '#ffd98a', 'right', 800);
}

function drawSidePanel(ctx, state) {
  const x = 816;
  const w = 440;
  panel(ctx, x, BOARD_Y, w, 576);
  const focus = state.hoverUnit || state.units.find((u) => u.id === state.selectedId) || null;
  unitCard(ctx, state, focus, x, BOARD_Y + 4, w);

  const sel = state.units.find((u) => u.id === state.selectedId);
  const canAct = state.screen === 'playing' && state.phase === 'player' && sel && !sel.acted && !state.busy;
  let by = BOARD_Y + 152;
  if (sel && sel.team === 'player') {
    const cd = sel.cooldown;
    const label = cd > 0 ? sel.abilityName + '  (ready in ' + cd + ')' :
      (state.mode === 'ability' ? 'Choose a target…' : '★ ' + sel.abilityName + '  [Q]');
    button(state, ctx, 'ability', x + 14, by, w - 28, 40, label,
      { enabled: canAct && cd === 0, primary: state.mode !== 'ability' && cd === 0, size: 15 });
    by += 48;
    wrapText(ctx, sel.abilityText, x + 14, by + 2, w - 28, 12, '#aeb8cc', 16);
    by += 24;
    button(state, ctx, 'wait', x + 14, by, (w - 36) / 2, 36, 'Wait  [Space]', { enabled: canAct });
    button(state, ctx, 'cancel', x + 22 + (w - 36) / 2, by, (w - 36) / 2, 36, 'Cancel  [Esc]',
      { enabled: state.screen === 'playing' && !!sel });
    by += 42;
  }
  drawPreview(ctx, state, x + 14, by, w - 28);
  by += 122;

  // Kekuatan musuh.
  text(ctx, 'ENEMY FORCE', x + 14, by + 4, 11, '#c99a8a', 'left', 800);
  by += 18;
  const foes = living(state.units, 'enemy');
  foes.forEach((u, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const ex = x + 14 + col * ((w - 28) / 2);
    const ey = by + row * 23;
    ctx.beginPath(); ctx.arc(ex + 9, ey + 9, 9, 0, Math.PI * 2);
    ctx.fillStyle = u.color; ctx.fill();
    text(ctx, u.glyph, ex + 9, ey + 9.5, 10, '#fff', 'center', 800);
    text(ctx, u.name, ex + 24, ey + 9, 12, '#f2f4fa', 'left', 700);
    const bw2 = 62;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(ex + 118, ey + 5, bw2, 7);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57c46a' : (frac > 0.28 ? '#f2c14e' : '#e84a3c');
    ctx.fillRect(ex + 118, ey + 5, bw2 * frac, 7);
    text(ctx, u.hp + '', ex + 186, ey + 9, 11, '#cfd6e4', 'left', 700);
  });
  by += Math.ceil(Math.max(1, foes.length) / 2) * 23 + 4;

  // Log pertempuran.
  text(ctx, 'BATTLE LOG', x + 14, by + 2, 11, '#8b93a7', 'left', 800);
  by += 16;
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, '· ' + line, x + 14, by + i * 16, 12, i === lines.length - 1 ? '#e8ecf5' : '#98a2b8');
  });
}

function drawBottomBar(ctx, state) {
  panel(ctx, 24, 708, 1232, 68, 'rgba(20,26,38,0.94)');
  const hints = state.mode === 'ability'
    ? 'Ability: click a highlighted target tile. Esc cancels.'
    : 'Click hero → blue tile moves · red enemy attacks · Tab next hero · Q ability · Enter end turn · Esc cancel/pause';
  text(ctx, hints, 44, 730, 13.5, '#cfd6e4');
  text(ctx, state.message || '', 44, 756, 13.5, '#ffd98a', 'left', 700);
  const ready = living(state.units, 'player').filter((u) => !u.acted).length;
  button(state, ctx, 'endturn', 1036, 720, 200, 44,
    state.phase === 'enemy' ? 'Enemy phase…' : 'END TURN  [Enter]  (' + ready + ' ready)',
    { primary: true, enabled: state.screen === 'playing' && state.phase === 'player' && !state.busy, size: 14 });
}

// --- Efek ------------------------------------------------------------------

function drawEffects(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of state.projectiles) {
    const t = Math.min(1, pr.t);
    const x = pr.x0 + (pr.x1 - pr.x0) * t;
    const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * pr.arc;
    if (pr.kind === 'arrow') {
      const ang = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#d7dee9';
      ctx.beginPath(); ctx.moveTo(9, -3.4); ctx.lineTo(15, 0); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8734a';
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-16, -4); ctx.lineTo(-15, 0); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 20);
      glow.addColorStop(0, pr.kind === 'heal' ? 'rgba(180,255,190,0.95)' : 'rgba(255,190,90,0.95)');
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pr.kind === 'heal' ? '#b8ffc4' : '#ffb84d';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const ring of state.rings || []) {
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.85;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const alpha = Math.max(0, Math.min(1, f.life / 0.5));
    ctx.globalAlpha = alpha;
    ctx.font = '800 ' + f.size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  // Vignette ledakan.
  if (state.explosionFlash > 0) {
    ctx.fillStyle = 'rgba(255,160,70,' + (state.explosionFlash * 0.16) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.banner.t <= 0) return;
  const a = Math.min(1, state.banner.t / 0.4, (state.banner.max - state.banner.t) / 0.4 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const grad = ctx.createLinearGradient(0, 320, 0, 430);
  grad.addColorStop(0, 'rgba(10,14,22,0)');
  grad.addColorStop(0.25, 'rgba(10,14,22,0.82)');
  grad.addColorStop(0.75, 'rgba(10,14,22,0.82)');
  grad.addColorStop(1, 'rgba(10,14,22,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 318, W, 116);
  text(ctx, state.banner.text, W / 2, 362, 40, state.banner.color || '#f5e9d0', 'center', 800);
  if (state.banner.sub) text(ctx, state.banner.sub, W / 2, 402, 16, '#cfd6e4', 'center', 600);
  ctx.restore();
}

// --- Overlay layar ---------------------------------------------------------

function dim(ctx, alpha) {
  ctx.fillStyle = 'rgba(8,11,18,' + alpha + ')';
  ctx.fillRect(0, 0, W, H);
}

function drawMenu(ctx, state) {
  dim(ctx, 0.42);
  panel(ctx, 330, 120, 620, 520, 'rgba(22,28,42,0.96)');
  // Api besar.
  ctx.save();
  ctx.translate(W / 2, 196);
  const flick = Math.sin(state.time * 7) * 2;
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.quadraticCurveTo(28, -6 + flick, 18, 24);
  ctx.quadraticCurveTo(8, 42, -8, 34);
  ctx.quadraticCurveTo(-28, 20, -15, -10);
  ctx.quadraticCurveTo(-7, -26, 0, -42);
  ctx.fillStyle = '#f08a3c'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(15, 4, 8, 22);
  ctx.quadraticCurveTo(0, 32, -8, 20);
  ctx.quadraticCurveTo(-12, 4, 0, -16);
  ctx.fillStyle = '#ffd98a'; ctx.fill();
  ctx.restore();
  text(ctx, 'EMBERFALL', W / 2, 282, 52, '#f5e9d0', 'center', 800);
  text(ctx, 'T A C T I C S', W / 2, 322, 24, '#ffb84d', 'center', 800);
  text(ctx, 'Five heroes. Three battlefields. One ember warlord.', W / 2, 354, 15, '#aeb8cc', 'center', 600);
  text(ctx, 'Turn-based tactics on a 12×9 grid — terrain, abilities,', W / 2, 380, 13.5, '#8b93a7', 'center', 600);
  text(ctx, 'counterattacks and a cunning enemy AI.', W / 2, 400, 13.5, '#8b93a7', 'center', 600);
  // Pilihan kesulitan.
  const diffs = [['story', 'Story'], ['normal', 'Normal'], ['hard', 'Hard']];
  diffs.forEach(([id, label], i) => {
    const x = 450 + i * 132;
    const selected = state.difficultyKey === id;
    button(state, ctx, 'diff:' + id, x, 426, 118, 38, (selected ? '◆ ' : '') + label,
      { primary: selected, size: 15 });
  });
  button(state, ctx, 'start', 470, 482, 340, 56, '▶  START CAMPAIGN', { primary: true, size: 19 });
  button(state, ctx, 'howto', 470, 550, 164, 42, 'How to play', { size: 15 });
  button(state, ctx, 'continue-map', 646, 550, 164, 42,
    'Map ' + (state.unlockedMap + 1) + ' unlocked', { size: 14, enabled: state.unlockedMap > 0 });
  text(ctx, 'Best campaign score: ' + (state.bestScore || 0), W / 2, 618, 13, '#8b93a7', 'center', 600);
}

function drawTutorial(ctx, state) {
  dim(ctx, 0.62);
  const page = state.tutorialPages[state.tutorial];
  panel(ctx, 340, 190, 600, 400, 'rgba(22,28,42,0.97)');
  text(ctx, 'HOW TO PLAY  ·  ' + (state.tutorial + 1) + ' / ' + state.tutorialPages.length,
    W / 2, 232, 13, '#8b93a7', 'center', 800);
  text(ctx, page.title, W / 2, 268, 28, '#f5e9d0', 'center', 800);
  page.lines.forEach((line, i) => {
    text(ctx, line, W / 2, 314 + i * 27, 15.5, '#dbe2ef', 'center', 600);
  });
  button(state, ctx, 'tut-prev', 400, 514, 130, 42, '← Back',
    { enabled: state.tutorial > 0 });
  button(state, ctx, 'tut-next', 750, 514, 130, 42,
    state.tutorial >= state.tutorialPages.length - 1 ? 'Done ✓' : 'Next →', { primary: true });
  button(state, ctx, 'tut-close', 575, 514, 130, 42, 'Close');
}

function drawPause(ctx, state) {
  dim(ctx, 0.6);
  panel(ctx, 440, 220, 400, 340, 'rgba(22,28,42,0.97)');
  text(ctx, 'PAUSED', W / 2, 278, 36, '#f5e9d0', 'center', 800);
  text(ctx, state.map.name + ' · Turn ' + state.turn, W / 2, 314, 14, '#aeb8cc', 'center', 600);
  button(state, ctx, 'resume', 520, 344, 240, 48, 'Resume', { primary: true, size: 17 });
  button(state, ctx, 'restart-map', 520, 404, 240, 44, 'Restart map');
  button(state, ctx, 'howto', 520, 458, 240, 44, 'How to play');
  button(state, ctx, 'quit-menu', 520, 512, 240, 44, 'Quit to menu', { danger: true });
}

function drawEndScreen(ctx, state) {
  const victory = state.screen === 'victory' || state.screen === 'campaign';
  dim(ctx, 0.55);
  panel(ctx, 360, 130, 560, 540, 'rgba(22,28,42,0.97)');
  const title = state.screen === 'campaign' ? 'CAMPAIGN COMPLETE!' :
    (victory ? 'VICTORY!' : 'DEFEAT');
  text(ctx, title, W / 2, 196, 44, victory ? '#ffd98a' : '#ff8a76', 'center', 800);
  const sub = state.screen === 'campaign'
    ? 'Kazgor has fallen. The ember fades, and the ford is free.'
    : victory ? state.map.short + ' is yours. The company marches on.'
    : 'The company has fallen at ' + state.map.short + '.';
  text(ctx, sub, W / 2, 234, 15, '#cfd6e4', 'center', 600);
  // Bintang berdasarkan pahlawan yang berdiri.
  if (victory) {
    const alive = living(state.units, 'player').length;
    const stars = alive >= 5 ? 3 : (alive >= 3 ? 2 : 1);
    for (let i = 0; i < 3; i++) {
      text(ctx, i < stars ? '★' : '☆', W / 2 - 44 + i * 44, 276, 38,
        i < stars ? '#ffb84d' : '#4a5268', 'center', 800);
    }
  }
  // Rincian skor.
  let y = 322;
  text(ctx, 'SCORE BREAKDOWN', W / 2, y, 12, '#8b93a7', 'center', 800);
  y += 30;
  for (const [label, val] of state.scoreRows || []) {
    text(ctx, label, 440, y, 14.5, '#cfd6e4');
    text(ctx, String(val), 840, y, 14.5, '#ffffff', 'right', 700);
    y += 26;
  }
  ctx.strokeStyle = 'rgba(240,200,120,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(440, y - 8); ctx.lineTo(840, y - 8); ctx.stroke();
  text(ctx, 'TOTAL SCORE', 440, y + 14, 17, '#ffe28a', 'left', 800);
  text(ctx, String(state.finalScore || 0), 840, y + 14, 22, '#ffe28a', 'right', 800);
  y += 52;
  if (state.screen === 'victory') {
    button(state, ctx, 'next-map', 470, y, 340, 52, '▶  NEXT MAP', { primary: true, size: 18 });
    y += 64;
    button(state, ctx, 'quit-menu', 540, y, 200, 42, 'Menu');
  } else if (state.screen === 'campaign') {
    button(state, ctx, 'play-again', 470, y, 340, 52, '▶  PLAY AGAIN', { primary: true, size: 18 });
    y += 64;
    button(state, ctx, 'quit-menu', 540, y, 200, 42, 'Menu');
  } else {
    button(state, ctx, 'retry-map', 470, y, 340, 52, '↻  RETRY MAP', { primary: true, size: 18 });
    y += 64;
    button(state, ctx, 'quit-menu', 540, y, 200, 42, 'Menu');
  }
}

function drawIntro(ctx, state) {
  dim(ctx, 0.5);
  panel(ctx, 340, 240, 600, 300, 'rgba(22,28,42,0.97)');
  text(ctx, state.map.name.toUpperCase(), W / 2, 300, 30, '#f5e9d0', 'center', 800);
  wrapText(ctx, state.map.intro, 400, 348, 480, 15.5, '#dbe2ef', 24);
  text(ctx, 'Objective: ' + state.map.objective, W / 2, 428, 15, '#ffd98a', 'center', 700);
  text(ctx, 'Par: ' + state.map.par + ' turns · Enemies: ' + state.map.enemy.length,
    W / 2, 456, 13.5, '#aeb8cc', 'center', 600);
  button(state, ctx, 'begin', 500, 478, 280, 48, '⚔  BEGIN BATTLE', { primary: true, size: 17 });
}

// --- Scene utama -----------------------------------------------------------

export function drawScene(ctx, state) {
  state.buttons = [];
  // Latar.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, state.map.theme.sky);
  bg.addColorStop(1, '#0d1119');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Bara melayang di latar.
  for (let i = 0; i < 26; i++) {
    const ex = (hash(i, 3, 5) * W + Math.sin(state.time * 0.4 + i) * 14 + W) % W;
    const ey = H - ((hash(i, 7, 9) * H + state.time * (9 + i % 7)) % H);
    ctx.globalAlpha = 0.16 + hash(i, 1, 2) * 0.3;
    ctx.fillStyle = '#f08a3c';
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawHeader(ctx, state);
  drawTurnOrder(ctx, state);

  ctx.save();
  if (state.shake > 0) {
    const m = state.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  // Bingkai papan.
  panel(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 'rgba(16,20,30,0.9)');
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y);
  }
  drawHighlights(ctx, state);
  const sorted = state.units.filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, u);
  drawEffects(ctx, state);
  ctx.restore();

  drawSidePanel(ctx, state);
  drawBottomBar(ctx, state);
  drawBanner(ctx, state);

  if (state.screen === 'menu') drawMenu(ctx, state);
  else if (state.screen === 'intro') drawIntro(ctx, state);
  else if (state.screen === 'victory' || state.screen === 'defeat' || state.screen === 'campaign') {
    drawEndScreen(ctx, state);
  }
  if (state.tutorial !== null && state.tutorial !== undefined) drawTutorial(ctx, state);
  else if (state.paused && state.screen === 'playing') drawPause(ctx, state);
}

export { TERRAIN, key };
