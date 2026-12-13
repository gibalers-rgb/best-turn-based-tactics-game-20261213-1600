[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/gibalers-rgb/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/gibalers-rgb/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)

# Emberfall Tactics

Turn-based tactics di grid 12×9: pimpin lima pahlawan — Knight, Archer, Mage,
Cleric, dan Rogue — melewati tiga medan tempur (ford ber-sungai, kastil yang
jatuh, dan takhta bara) melawan pasukan AI yang makin kuat, sampai duel
terakhir melawan Kazgor, Ember Warlord.

## Cara main

- Klik pahlawan (atau `Tab` / tombol `1`–`5`) untuk memilih. Tile **biru**
  adalah jangkauan gerak, tile **merah** jangkauan serang; garis putus-putus
  menunjukkan jalur gerak. Klik tile biru untuk bergerak, lalu klik musuh
  ber-cincin merah untuk menyerang.
- Hover musuh dalam jangkauan untuk melihat **damage preview**: damage,
  peluang kena, crit, dan counterattack musuh.
- `Q` kemampuan khusus, `Space` Wait, `Enter` akhiri giliran, `Esc` batal /
  pause, `H` tutorial, `M` mute. Klik kanan membatalkan pilihan.
- Terrain menentukan hasil: hutan +2 DEF/+20 avoid, bukit +1 DEF dan +1
  range untuk unit ranged, keep/desa menyembuhkan tiap giliran, air/lava dan
  tembok kastil tak bisa dilewati — jembatan dan gerbang adalah chokepoint.
- Defender melakukan **counterattack** bila penyerang dalam range-nya —
  kecuali backstab Rogue (+6 damage, tanpa counter) saat sekutu menempel
  target atau Rogue menyerang dari hutan.

## Fitur

- **5 kelas pahlawan** dengan ability unik ber-cooldown: Shield Wall
  (Knight), Arrow Volley AoE (Archer), Fireball 3×3 + burning (Mage),
  Mending Light heal (Cleric), Shadow Strike blink-backstab (Rogue).
- **7 tipe musuh**: Goblin, Orc Brute, Dark Archer, Ember Cultist (bisa
  menyembuhkan sekutu), War Wolf, Fallen Knight, dan boss Kazgor.
- **AI musuh** yang menilai kill, target terlemah/terluka, cover terrain,
  risiko counterattack, dan kepungan sebelum bergerak+menyerang.
- **Campaign 3 map** berurutan yang makin sulit; pahlawan yang selamat
  naik level (+HP/ATK/DEF). Tiga tingkat kesulitan: Story/Normal/Hard.
- Turn order bar, HP bar, panel unit, damage preview, daftar enemy force,
  battle log, skor akhir dengan rincian + bintang, tutorial 3 halaman,
  pause/restart, banner fase, partikel, proyektil, screen shake, dan
  sound WebAudio (tanpa file audio). Sepenuhnya offline, tanpa aset eksternal.

## Menjalankan

```sh
node serve.ts        # http://localhost:8080/
node main.ts         # salin game/ + screenshots/ ke output + dossier.json
```

Mode screenshot deterministik: `?shot=start|move|battle|end&seed=1`
(pemetaan file ada di `shots.json`).

## Struktur

- `game/index.html` — halaman + canvas 1280×800
- `game/src/data.js` — terrain, kelas, 3 map campaign, tutorial
- `game/src/engine.js` — RNG, pathfinding, combat, AI, skor
- `game/src/render.js` — rendering prosedural papan/unit/HUD/overlay
- `game/src/audio.js` — synth WebAudio
- `game/src/main.js` — state, input, alur giliran, animasi, shot mode
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — entrypoint & server lokal

Lisensi MIT.
