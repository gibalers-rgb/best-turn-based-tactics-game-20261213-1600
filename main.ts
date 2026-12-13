// Emberfall Tactics — entrypoint make.fun.
// Menyalin game/ dan screenshots/ ke direktori output, lalu menulis
// dossier.json memakai buildDossier dari vendor (tidak diubah).
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here: string = dirname(fileURLToPath(import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(name: string): void {
  const src: string = join(here, name);
  if (!existsSync(src)) {
    throw new Error('missing deliverable directory: ' + name);
  }
  cpSync(src, join(out, name), { recursive: true });
}

// Validasi deliverable sebelum menyalin: index.html ada, tepat 4 screenshot
// JPG dan masing-masing di bawah cap 262144 bytes.
function validateDeliverables(): void {
  const indexHtml: string = join(here, 'game', 'index.html');
  if (!existsSync(indexHtml)) throw new Error('missing game/index.html');
  const shotsDir: string = join(here, 'screenshots');
  const shots: string[] = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((f: string) => f.endsWith('.jpg'))
    : [];
  if (shots.length !== 4) {
    throw new Error('expected exactly 4 screenshots, found ' + shots.length);
  }
  for (const shot of shots) {
    const size: number = statSync(join(shotsDir, shot)).size;
    if (size > 262144) throw new Error('screenshot over cap: ' + shot + ' (' + size + ' bytes)');
  }
}

validateDeliverables();
mkdirSync(out, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier: Uint8Array = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('emberfall-tactics: wrote dossier.json (' + dossier.length + ' bytes) to ' + out);
