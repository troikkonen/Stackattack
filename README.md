# Stack Attack

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Tap to drop the block swinging on its rope. Land it dead centre for a Perfect (sparkles, rising chime, combo bonus);
anything hanging over the edge is sliced off. Jelly blocks wobble on the rope but squish into place if 45% or more lands;
anvils swing faster, drop harder and squash the block under them to half height (+2).

- index.html: the whole game in one file (for a website). artifact.html: the same page without the html/head/body skeleton, for a claude.ai artifact.
- Build: `python3 tools/build.py` (src/page.tpl.html with /*SOUND*/ = src/sound.inc, /*ASSETS*/ = assets/* as data URIs).
- Assets: `python3 tools/make_assets.py` makes assets/*.webp from tex-src/ (wood, brick, grass textures and the spark sprite from the three.js examples; metal for the anvil made from its 'disturb' texture). Check licences before any paid use.
- Sound: same engine as Gravsling (rendered once at load, unlocked by the first tap). tools/soundtest.js renders every sound with node-web-audio-api 1.0.9 (index.cjs) and prints peaks.
- Checks: tools/harness.js plays games against a stub DOM; tools/render.js draws real frames with @napi-rs/canvas (no DOM overlay).
- Hash options: #party=best or #party=milestone previews the celebrations; #auto plays by itself (handy for recording clips).
- Scoring: 1 per block; a Perfect adds 1 + streak (bonus capped at +5); 3+ streak grows the block back by 14 (up to 200). Milestone fanfare every 25 blocks; new best gets the victory theme.
- Best score saved in localStorage key stackattack.best.
- Challenge a friend: every game has a seed (seeded RNG picks specials, their timing and swing starts). The end screen shares a link `#vs=NAME~SCORE~SEED36`; whoever opens it plays the same tower and sees who won. Name saved in stackattack.name. Links are not checked by a server, so a score can be edited by hand. tools/vstest.js checks it.

## License

MIT — see [LICENSE](LICENSE).

The textures in `tex-src/` and the game images made from them in `assets/` (wood, brick, grass, the spark sprite, and the anvil's metal made from the `disturb` texture) come from the [three.js](https://github.com/mrdoob/three.js) examples, which three.js distributes under its own MIT license (Copyright © 2010-2026 three.js authors).
