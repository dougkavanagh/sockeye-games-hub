# Mathblaster — early preview

**Status:** early preview at [mathblaster.sockeyegames.org](https://mathblaster.sockeyegames.org); repo `dougkavanagh/mathblaster`  
**Age:** times-tables fluency, roughly 7–12  
**Loop:** realtime 3D combat that never pauses for a quiz

The point of the game is fluency. Kids hammer times tables (and similar rapid-fire facts) inside arcade protocols. Cadet is the kid protocol. Pilot and Ace are the arcade game. If a change makes the loop slower, more tutorial, or more "educational app," it is the wrong change unless someone asked for it.

Three protocols share one neon canyon:

- **Intercept** — tagged drones close in; punch the matching key (or tap the lane).
- **Sweep** — fly the skiff; a correct pad chain-fires the nearest swarm.
- **Asteroid** — throwback belt. True equations explode for points. False rocks flash red and will not break.

Shared setup: tables 1–12, Cadet / Pilot / Ace, home-row / mixed / full key decks (Intercept and Sweep). Missed facts come back more often. Asteroid uses close wrong products and a green / orange / red collision shield, then the ship explodes.

Hub listing `id` is `mathblaster`. Title-screen **More games** link follows `GAME_HUB_LINK.md`. Cloudflare Pages deploy matches Final Quest (`npm run deploy` → `wrangler pages deploy dist`). Mathblaster uses **npm**, not bun. Agent notes live in that repo's `AGENTS.md`.
