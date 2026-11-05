# Mathblaster — early preview

**Status:** early preview at [mathblaster.sockeyegames.org](https://mathblaster.sockeyegames.org); repo `dougkavanagh/mathblaster`  
**Age:** times-tables fluency, roughly 7–12  
**Loop:** realtime 3D combat that never pauses for a quiz

Two protocols share one neon grid:

- **Intercept** — four tagged drones close in; punch the matching key (or tap the lane).
- **Sweep** — fly the skiff; a correct pad chain-fires the nearest swarm.

Shared setup: tables 1–12, Cadet / Pilot / Ace, home-row / mixed / full key decks. Missed facts come back more often.

Hub listing `id` is `mathblaster`. Title-screen **More games** link follows `GAME_HUB_LINK.md`. Cloudflare Pages deploy matches Final Quest (`npm run deploy` → `wrangler pages deploy dist`).
