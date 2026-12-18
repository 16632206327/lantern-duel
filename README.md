# Lantern Duel — 36 Cards · 4 Suits · 3 Modes · 5 Rivals

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/16632206327/lantern-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/16632206327/lantern-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

Built for the [make.fun](https://make.fun) bounty "Make the best card game".

A complete, original card battler that plays offline in a desktop browser
from static files. **36 cards — 4 suits × ranks 1–9** — summoned as guardians
to three lanes against a rival keeper. No libraries, no image or audio
assets, no network requests: plain HTML/CSS/JS with WebAudio-synthesized
sound.

## The game

- **Four suits, four verbs** — ▲ Ember burns the rival keeper, ● Tide heals
  you and draws, ◆ Grove shields you and reflects hits with thorns,
  ✦ Gale refunds energy and its high ranks strike twice.
- **Three lanes** — guardians fight the guardian opposite, or the keeper
  behind an empty lane. Lane placement is the whole tactics game.
- **Energy curve** — refill each turn, max grows 3 → 8; costs 1–4 are the
  blue gems, readable at a glance next to rank, ⚔ attack and ♥ health.
- **3 modes** — 🏮 Ladder (5 rival keepers, 24 → 42 life, smarter AI each
  rung, including lethal checks), ⚔ Quick Duel, ⏱ Blitz (20-second turns).
- **Meta-progress** — a 36-card Atlas that fills as you see cards, 8
  achievements, career W/L and ladder progress, all in localStorage.
- **Title, table, win and loss screens** — both hands on the table (rival's
  face-down), life/shield/energy vitals, deck counts, a play-by-play log.
- **Keyboard + mouse** — click card then lane, or 1–7 select, ←/→ lane,
  Enter play, E end turn, A atlas, H help, M mute.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/cards.js` for
  the 36-card deck, rivals and achievements, `src/audio.js` for synthesized
  sound, `src/main.js` for duel flow, rival AI, combat, modes and rendering)
- `screenshots/` — four real renders of the game (mid-duel cover first, then
  title, victory and defeat), taken from the `?shot=` states in `shots.json`
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)

## License

MIT — see `LICENSE`.
