# StratPulse

**VALORANT Round-Tempo, Economy EV, and Utility-Efficiency Tactical Co-Pilot**

Built for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**.

- **Live Interactive Console (GitHub Pages):** https://alphonshhhomenicmtu.github.io/stratpulse-cloud9-jetbrains/
- **8-Slide Pro-Coach & Architecture Deck (PDF):** https://alphonshhhomenicmtu.github.io/stratpulse-cloud9-jetbrains/stratpulse-deck.pdf (local copy: [docs/stratpulse-deck.pdf](docs/stratpulse-deck.pdf))
- **Narrated 1080p demo (60s):** [docs/stratpulse-demo-narrated-1080p.mp4](docs/stratpulse-demo-narrated-1080p.mp4). Public YouTube: https://www.youtube.com/watch?v=7o20yuZ1Wg8
- **JetBrains AI Workflow Guide:** [JETBRAINS_AI_WORKFLOW.md](JETBRAINS_AI_WORKFLOW.md) · **HTTP Client:** [requests/grid-esports.http](requests/grid-esports.http)
- **Verification Status:** `52/52` Vitest PASS · `0` TypeScript strict errors · `0` Headless Chrome console/page/network errors

StratPulse turns GRID esports telemetry into a 60-second tactical timeout console for VALORANT coaching staff. Instead of digging through raw scoreboard spreadsheets between maps or guessing whether a second-loss force buy makes mathematical sense, coaches can scrub round-by-round 2D minimap replays, inspect calibrated Win-Probability Added (WPA) spikes, evaluate 2-round economy Expected Value (EV), and generate concrete timeout callouts in one click.

---

## What StratPulse Does

1. **GRID Esports GraphQL Adapter (`src/grid/gridClient.ts`)**
   - Queries GRID Central Data (`allSeries`) and Series State (`seriesState`) GraphQL endpoints using `GRID_API_KEY` from environment variables.
   - Normalizes `SeriesState`, `Game`, `Segment` (round), `Team`, `Player`, economy fields (`loadoutValue`, `netWorth`), spike plant/defuse/detonate objectives, kills, and utility casts.
   - Tolerates malformed, partial, or missing fields with non-fatal warnings and maps world coordinates into `[5, 95]` tactical map space.
   - When `GRID_API_KEY` is absent, automatically loads a deterministic **24-round VCT-style demo replay** across **Ascent (12R)** and **Haven (12R)** clearly labeled `SYNTHETIC / DEMO REPLAY`.

2. **Calibrated Logistic WPA Engine (`src/analytics/winProbModel.ts`)**
   - Computes real-time round win probability from `(aliveAtk, aliveDef, spikePlanted, timeRemainingSec, loadoutDelta, siteControl, defuseHalfDone)`.
   - Enforces exact terminal states (`0vN`, `Nv0`, `7.0s` full / `3.5s` half-defuse cutoffs, clock expiration) and strict monotonic behavior across all combat factors.
   - Attributes event-level **WPA**, **Clutch WPA** (`1vN` live decisions), and **First-Blood Swing** to individual players.

3. **2-Round Economy EV Optimizer (`src/analytics/ecoOptimizer.ts`)**
   - Models VALORANT's exact loss-bonus ladder (`1900 / 2400 / 2900`), win reward (`3000`), and full-rifle floor (`3900` credits).
   - Compares `FULL_ECO`, `HALF_BUY`, `FORCE_BUY`, and `FULL_BUY` across a 2-round horizon while accounting for ultimate readiness, orb equity, half-end/match-point resets (Round 12 or opponent at 12 rounds), and opponent economy break-points.

4. **Utility-Efficiency Engine & Timeout Brief Generator (`src/analytics/utilityEfficiency.ts`)**
   - Measures **Utility-to-Trade Conversion Rate** (casts followed by a teammate kill or <=4s traded duel within 8s and 38 map units), **Wasted Early Utility %** (opening 25s dry casts with zero follow-up pressure), and **Post-Plant Delay Index** (`0-100`).
   - Synthesizes observed rounds into a structured 60-second **Coach Timeout Brief** covering Tempo/Default adjustment, next-round Economy call, Post-Plant/Retake protocol, MVP spotlight, and primary fix target.

5. **Interactive 2D Tactical Minimap Console (`web/`)**
   - Cloud9-inspired dark tactical UI built with React 19, TypeScript, and Vite (`--base=./`).
   - Play/pause/step timeline scrubber with interpolated player movement, active utility radius overlays (smokes, flashes, recon, mollies, traps), kill tracers, planted Spike icon, interactive WPA curve click-to-scrub, live Eco EV calculator, sortable player leaderboard, and 1-click Markdown timeout brief copy.

---

## Architecture

```text
+-------------------------------------------------------------------+
|               GRID Central Data & Series State GraphQL            |
|        (api-op.grid.gg, x-api-key strictly via GRID_API_KEY)      |
+----------------------------------+--------------------------------+
                                   |
                                   v (automatic SYNTHETIC / DEMO fallback)
+-------------------------------------------------------------------+
|                   src/grid/gridClient.ts + demoSeries.ts          |
|         Payload normalization, world-coord scaling, 24R demo      |
+----------------------------------+--------------------------------+
                                   |
          +------------------------+------------------------+
          v                        v                        v
+-------------------+   +---------------------+   +----------------------+
| winProbModel.ts   |   | ecoOptimizer.ts     |   | utilityEfficiency.ts |
| Logistic WPA      |   | 2R EV & Loss Bonus  |   | Util->Trade, Delay   |
| Clutch / FB Swing |   | Break-Point Math    |   | Timeout Brief Gen    |
+---------+---------+   +----------+----------+   +-----------+----------+
          |                        |                          |
          +------------------------+--------------------------+
                                   v
+-------------------------------------------------------------------+
|         web/ Interactive 2D Tactical Minimap & Coach Console      |
|  SVG Minimap Scrubber | WPA Curve | Eco EV Calc | Leaderboard     |
+-------------------------------------------------------------------+
```

---

## Quick Start

Requires Node.js 20+ (tested on Node 24).

```bash
# 1. Install dependencies
npm install

# 2. Run the Vitest verification suite
npm test

# 3. Typecheck and build the static dashboard bundle (web/dist)
npm run build

# 4. Launch the interactive local dev server
npm run dev
```

To connect live GRID telemetry instead of the built-in 24-round `SYNTHETIC / DEMO REPLAY`, see [GRID_SETUP.md](GRID_SETUP.md).

---

## Project Layout

- `src/types/esports.ts`: Shared TypeScript domain models for rounds, frames, economy, WPA, and utility telemetry.
- `src/grid/gridClient.ts`: GRID Central Data and Series State GraphQL client and payload normalizer.
- `src/grid/demoSeries.ts`: Deterministic 24-round replay dataset (Ascent 12R + Haven 12R).
- `src/grid/mapGeometry.ts`: Normalized 2D tactical geometry and callouts for Ascent and Haven.
- `src/analytics/winProbModel.ts`: Logistic win-probability and player WPA attribution engine.
- `src/analytics/ecoOptimizer.ts`: VALORANT 2-round economy EV calculator.
- `src/analytics/utilityEfficiency.ts`: Utility-to-trade conversion, early-waste detection, post-plant delay, and timeout brief generator.
- `web/`: Vite + React 2D minimap replay dashboard (`web/dist` static output).
- `tests/`: Vitest suite covering WPA math, economy EV edge cases, utility conversion windows, and malformed GRID payloads.
- `requests/grid-esports.http`: JetBrains IDE HTTP Client file for live GRID GraphQL testing.
- `JETBRAINS_AI_WORKFLOW.md`: WebStorm/PyCharm, AI Assistant, and Junie workflow notes.
- `GRID_SETUP.md`: GRID API key setup, query schema notes, and fallback rules.
- `docs/stratpulse-deck.pdf`: 8-slide coach and architecture deck.
- `docs/stratpulse-demo-narrated-1080p.mp4`: 60-second narrated demo. Public YouTube: https://www.youtube.com/watch?v=7o20yuZ1Wg8

---

## Verification Metrics

| Gate | Command / Check | Result |
| --- | --- | --- |
| Unit & Integration Suite | `npm test` (Vitest) | **52 / 52 PASS** (`winProbModel`: 14, `ecoOptimizer`: 13, `utilityEfficiency`: 12, `gridClient`: 13) |
| Strict Typecheck | `npm run typecheck` (`tsc --noEmit`) | **0 errors** (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) |
| Production Bundle | `npm run build` (`vite build --base=./`) | Clean static build with inline SVG favicon & zero external CDN dependencies |
| Live Browser QA | Headless Chrome against live GitHub Pages | **0 console errors, 0 page errors, 0 failed network requests** |

---

## License

MIT. See [LICENSE](LICENSE).
