# MoneyTimes — early preview

**Status:** early preview at [moneytimes.dougkavanagh.workers.dev](https://moneytimes.dougkavanagh.workers.dev) (custom domain `moneytimes.sockeyegames.org` configured on Worker)  
**Age:** times-tables fluency & pattern recognition, roughly 6–11  
**Loop:** fill every cell of a customizable times table (default `12 × 12`), earning `1¢` with a ka-ching sound on each correct answer

The focus automatically moves through the grid using one of seven patterns chosen at random (or pinned in Setup):

- **Left → Right** (`row-major`)
- **Column → Row** (`col-major`)
- **Diagonal Sweep** (`diagonal`)
- **Random Column** (`random-col`)
- **Random Row** (`random-row`)
- **Spiral Inward** (`spiral`)
- **Total Random** (`random-cell`)

Vault balance and in-progress boards persist locally in `localStorage`. Hub listing `id` is `moneytimes`. Footer **More games** link follows `GAME_HUB_LINK.md`. Cloudflare Workers Static Assets deploy (`npm run deploy` → `wrangler deploy`).
