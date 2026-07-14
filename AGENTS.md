# AGENTS.md

Guidance for AI coding agents working in this repository.

## Instructions

- ALWAYS: Use `@/` for imports, and follow the `design` skill for UI and styling conventions.
- ALWAYS: Keep documentation in sync with every change.
- NEVER: Include "Co-authored-by" in commit messages.
- NEVER: Use em-dashes (the long dash, U+2014) in code, comments, docs, or copy. Regular hyphens are fine; for a pause or aside, use a comma, colon, or period.

## Skills

Custom skills live in `.agents/skills` (symlinked to `.claude/skills`). Start with the `codebase-map` skill to orient, then load the task skill that fits (`api-endpoint`, `db-migration`, `dev`, `design`, and more).

## The Dhanda game

This repo is **Dhanda - India Ka Business Game**: an online, real-time, 2-6 player Monopoly-style board game. It lives at the `/dhanda` route. The board was trimmed for mobile readability to **30 spaces = 18 states (6 regional groups of 3) + 4 metro hubs + 4 corners + 2 taxes + 4 card spaces** (`BOARD` in `packages/dhanda/src/data.ts`); hub indices are Delhi 5, Kolkata 13, Bengaluru 20, Mumbai 27, jail 16. It renders as a **snake / boustrophedon grid** (`game-board.tsx`): 5 columns on portrait, 6 on landscape, filling the whole area (the old 13x13 square ring wasted the center and made cells tiny). Dice/turn/countdown live in a top strip and the drawn card is a banner - there is no board "center" anymore. Built so far: the core loop, the three event-card decks (Mauka / Niti / Crazy Dhanda), auctions, trading, all three win modes, and all seven group + four hub special powers (including the Southern reroll). Still deferred: 2-player special rules (section 25), Hindi copy (section 31).

### Group & hub special powers (PRD sections 12-13)

All bonuses are engine-side (no UI) except the two active hub travels. Per-player flags (`northeastFirstUsed`, `centralTaxUsed`, `easternRewarded`) and `state.constructionPaidTo` (per-turn cap, reset in `endTurn`) track them.

- **Group bonuses** (6 groups; the Mineral group was cut in the mobile board trim): Northeast first development half price (`build`); Eastern draws a Mauka on group completion (`checkEasternBonus`, called from buy/auction/trade); Northern +₹40 on passing start (`move`); Central one tax -₹50 per lap (`resolveLanding`, reset on pass); National Towers/Empires 10% off (`build`). **Southern's free reroll**: granted on passing start (per-player `southernReroll`); it splits the roll - when set, `applyRoll` enters the new **`decide`** phase (dice shown, not yet moved) and the player calls `keepRoll` (commit held dice) or `reroll` (fresh dice, consumes the reroll). The move/landing logic lives in `commitRoll`; dev/mortgage actions are guarded to the `action` phase so nothing runs mid-`decide`.
- **Hub powers:** Bengaluru charges die x ₹15 on landing + owner earns ₹20 on rival Towers; Mumbai owner earns ₹20/₹40/₹60 on rival Dukaan/Company/Empire (all via `payConstructionIncome`, one payment per owner per turn). **Delhi** `airportTravel` (₹50 to fly to any unowned state, then buy it) and **Kolkata** `railTravel` (₹70 to a state you own) are active: buttons appear in `player-hud.tsx` when standing on the hub (position 5 / 13), opening `HubTravelDialog`. Not built: Delhi's "free flight after a lap" and Kolkata's ₹40 next-in-group variant.

### Turns auto-advance (no manual End Turn in the common case)

After a move resolves, `maybeAutoEnd` ends the turn automatically when nothing is left to decide - no pending purchase, no auction/trade, not standing on a usable hub (`onUsableHub`: Delhi with an affordable flight, or Kolkata while owning a state). Doubles auto-roll again (same player back to `roll` phase); everything else calls `advanceTurn`. `maybeAutoEnd` is invoked at the end of `commitRoll`, `buy`, `airportTravel`/`railTravel`, `bid`/`passBid`, and `acceptTrade`/`rejectTrade`. Because the turn auto-ends after the move, **management moved to the roll phase**: build/sell/mortgage/unmortgage and `proposeTrade` are allowed in `roll` (and `action`) phase, blocked only in `decide`; the roll-phase HUD shows Roll + Propose trade + the "Your assets" chips. `endTurn` still exists for the manual cases (a usable hub, or if a client calls it). **Gotcha:** the api dev server imports `@packages/dhanda`'s built `dist`; an engine-only change won't be picked up until the dev server restarts (rebuild dist, then restart `bun run dev`).

### Win modes (PRD section 24)

Host picks the mode in the waiting room; `start` takes `mode` + `durationMinutes`. `state.mode` is `classic | timed | target` and `state.endsAt` is the timed deadline (epoch ms).

- **classic** - last solvent player (the always-on `checkWinner`).
- **timed** - `finishByNetWorth` settles by highest net worth. The engine is time-agnostic; the **router** owns the clock: it finalizes after any action once `Date.now() >= endsAt`, and the **GET /state** handler also finalizes an _idle_ expired game (clients poll every 3s, so it ends within seconds even if nobody acts). Board shows a live countdown.
- **target** - `meetsTarget` (own a full group + a hub + net worth >= `TARGET_NET_WORTH` = 3500), checked in `endTurn` at the **start of a player's turn** so it must be held since achieved (PRD 24.3).

### Trading

Like auctions, a proposal is a sub-state: `state.trade` (`TradeOffer` = `{ fromSlot, toSlot, give, want }`, each side a `TradeBundle` of `{ cash, properties[], clearances }`). Only the **current turn player** proposes (`proposeTrade`, action phase, no auction/trade pending); the recipient `acceptTrade`s or `rejectTrade`s (either party may reject/cancel). While `state.trade` is set the router gates on the trade parties and blocks normal actions. Only **undeveloped** properties trade (PRD section 20 - sell buildings first); `canProvide` re-validates on accept so a stale offer can't overdraw. UI: `TradeDialog` (builder, opened from the "Propose trade" button) + `TradePanel` in `player-hud.tsx` (accept/reject/cancel). The action-panel priority in `player-hud.tsx` is auction > trade > normal turn.

### Auctions

Declining an unowned property (PRD section 18) starts an `Auction` sub-state (`state.auction`) that overlays the current turn. Players bid in slot order (`bid`/`passBid` actions); the high bidder wins once everyone else passes and pays immediately (bids are capped at the bidder's cash so the winner can always pay). While `state.auction` is set, the router gates input on `auction.turnSlot` (not `currentSlot`), and normal actions are blocked; when it resolves, control returns to the normal turn owner in the action phase. Start bid ₹10, min increment ₹10 (`auctionMinBid`). UI is `AuctionPanel` inside `player-hud.tsx`.

### Card decks

`packages/dhanda/src/cards.ts` holds all cards as `{ id, deck, title, text, effect }`. Effects are a small bounded union (`CardEffect`: cash / collectEach / payEach / moveTo / moveBy / toStart / toJail / clearance) so Crazy Dhanda cards stay inside the PRD safety limits (section 15.2: <=₹200 off any one player, no property theft, no elimination). The engine draws on landing (`drawAndApply` -> `applyEffect` in `engine.ts`), recycles cards to the bottom of the pile (`state.decks[kind]`), and sets `state.lastCard` (shown in the board center for all players until the next roll). Movement effects resolve their destination with `drawCards=false` so a card never chains into another draw. The retainable **Clearance Card** is a per-player `clearances` count (a `useClearance` action leaves Government Investigation free). To add/tune cards, edit `cards.ts` only; keep Crazy amounts within the caps.

### Where things live

- `packages/dhanda` - shared, framework-free game **engine + data** (board of 48 spaces, states, groups, hubs, pure reducers, win/networth). Imported by BOTH `api/hono` (authoritative) and `web/next` (rendering). **Build it (`turbo run build --filter=@packages/dhanda`) before the api/web will see changes** - they import its `dist`.
- `packages/db/src/schema/dhanda.ts` - `dhanda_rooms` (jsonb `state` = full GameState) + `dhanda_players`. After schema edits: `bun run db:generate && bun run db:migrate`.
- `api/hono/src/routers/dhanda.ts` - REST: create/join/start/state/action, mounted at `/api/dhanda`. Server is authoritative (verifies turn, rolls dice, runs engine, persists, pokes).
- `api/hono/src/lib/dhanda-rt.ts` - in-process room->sockets registry for realtime pokes.
- `web/next/src/app/dhanda/**` + `web/next/src/components/game/**` + `web/next/src/lib/dhanda/client.ts`.

### Realtime (native Vercel WebSockets)

Uses the scaffold's built-in WS pattern, NOT Pusher. Server pokes `{type:"changed"}`; clients refetch `/state`.

- The WS endpoint is declared in `api/hono/src/index.ts` (next to `/api/health/ws`) via `upgradeWebSocket` from `@/lib/server` (Node adapter on Vercel, Bun locally). Path: `/api/dhanda/ws?code=ROOM`.
- Web consumes it through the typed RPC client: `apiClient.dhanda.ws.$ws({ query: { code } })`; client has reconnect + 3s polling fallback (`room-client.tsx`).
- **Broadcast is in-process only.** Fine for local, Docker, and single-instance Vercel Fluid. Multi-instance Vercel needs Redis pub/sub behind `dhanda-rt.ts` (only `broadcast`/subscribe change).

### Layout rule: the game screen NEVER scrolls, and uses all the space

The active game (`room-client.tsx`) is `h-[100svh] overflow-hidden flex`, laid out by **orientation**: `landscape:flex-row` (board = full-height square on the left, players panel fills the remaining width) and portrait `flex-col` (board on top, panel below). The board (`game-board.tsx`) sizes to the **largest square that fits its box** via a `ResizeObserver` - this is what keeps it fitting at awkward widths (e.g. an ~840px-wide portrait window where a full-height square would be wider than the viewport). There is intentionally **no game log** (removed at user request); use that space for the board and player panel. Verified no scroll on either axis at 390x844, 840x981, 1440x900, 1920x1080. Keep it that way: prefer internal scroll regions over page growth, and don't reintroduce fixed board widths.

### Deployed to Vercel

Live: **web https://dhanda-game-web.vercel.app** and **api https://dhanda-game-api.vercel.app** (two Vercel projects under `anmolmalhans-projects`), **Neon Postgres** (`neon-byzantine-plank`) connected to the api project. Deployed via **CLI upload from the repo root** (no git remote/push). Native WebSockets work in prod (Fluid Compute default). Env: api has `POSTGRES_URL` (Neon-injected), `HONO_APP_URL`/`HONO_TRUSTED_ORIGINS` (cross-wired to the web/api domains), `BETTER_AUTH_SECRET`, `NODE_ENV=production`; web has `NEXT_PUBLIC_API_URL`/`NEXT_PUBLIC_APP_URL`/`NEXT_PUBLIC_NODE_ENV`.

**Monorepo-deploy gotchas (hard-won):**

- Each project's **Root Directory** must be the subfolder (`api/hono`, `web/next`) _relative to the repo root_, with **sourceFilesOutsideRootDirectory: true** (the vercel.json build does `cd ../..`). There's no CLI flag - set it via `PATCH https://api.vercel.com/v9/projects/{id}?teamId=...` with the token from `~/Library/Application Support/com.vercel.cli/auth.json`. Then **deploy from the repo root** (`vercel deploy --prod` with `.vercel/project.json` at root) so the whole monorepo uploads; deploying `--cwd api/hono` only uploads that folder and `cd ../..` fails.
- A **`.vercelignore`** at the repo root is required (excludes `**/node_modules`, `.next`, `.turbo`, `dist`, `bundle`, `vercel-bundle`, `.source`, `.vercel`, `.git`, `.env*`) - otherwise the CLI uploads 1.7 GB and hits the 100 MB file limit.
- Set **`NODE_ENV=production`** explicitly on both projects - the `@packages/env` schema validates it and the migrate subprocess doesn't inherit Vercel's default, so the drizzle-kit migrate fails without it.
- Neon provisions non-interactively: `vercel integration add neon --cwd api/hono` creates + connects it and injects `POSTGRES_URL`. Migrations run automatically during the api build (`migrate-on-deploy.ts`, gated to production/canary).
- To redeploy one project: point the root `.vercel/project.json` at that project's id (see `scratchpad`/the two ids) and `vercel deploy --prod` from root.

### Production serve (self-host) + Lighthouse

`next build` uses `output: standalone`, but does NOT copy `.next/static` or `public` into the standalone dir, so `bun .next/standalone/web/next/server.js` alone 404s every asset (Vercel copies them for you; local self-host doesn't). The `@web/next` `start` script therefore copies both before launching the server. If you see a wall of `_next/static/*` 404s (and Lighthouse dips on best-practices `errors-in-console` + accessibility `color-contrast` from the unstyled page), it's this. Dev-mode Lighthouse is meaningless (unminified, HMR, all-routes JS) - always score the production build.

Lighthouse of the local prod build (`/dhanda`): **accessibility / best-practices / SEO = 100, desktop performance 99-100, mobile ~80-85**. The mobile score is noisy and framework-floored: LCP tracks TTI and is a _simulated_ slow-4G estimate of loading the React/Next framework chunks (~140 KB x2) - on localhost the requests are ~15ms; the LCP fix savings are 0. It scores higher on Vercel's edge (CDN, HTTP/2, brotli). Perf changes already applied: the `start` asset-copy fix (the big one - it was 404ing everything), `sideEffects: false` on `@packages/dhanda` (tree-shaking), sonner `Toaster` deferred via `next/dynamic` in `providers.tsx`, and the marketing Navbar hidden on `/dhanda` (added to its existing `pathname.startsWith` null-return alongside `/console`, `/dashboard`) so the game is full-screen. Don't chase mobile 100 by code-splitting the navbar off `/dhanda` - it doesn't move the (framework-floored) score and the navbar is already client-only-rendered.

### Gotchas learned

- New Hono route query params must use `sValidator("query", ...)` or the RPC client won't type `query` on `$get`.
- `RoomClient` refetches when identity loads from localStorage (deps `[refresh, identity]`); without it the host/returning player flashes the join form on first paint.
- Package tsconfig: no `baseUrl` (removed in tsgo/TS7) - use `paths` alone. `structuredClone` isn't in the package's lib types - GameState is JSON-safe so clone with `JSON.parse(JSON.stringify(...))`.
- `web/next/content/docs/meta.json` must exist (the `(llms.txt)` routes import it) or `check-types` fails.

### Verifying UI changes

Use the `ui-verify` skill + `agent-browser` (isolated `--session` per player for multi-user flows, default viewport per that skill; this project has been verified at 1920x1080). `agent-browser` installs to `/Users/anmol/.npm-global/bin` which may be off PATH - use the full path or `npx agent-browser`. Dev servers: `bun run dev` (web :3000, api :4000).
