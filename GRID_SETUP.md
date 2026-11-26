# GRID Esports Data Setup (`GRID_SETUP.md`)

StratPulse integrates with **GRID Esports Open Access / Hackathon GraphQL APIs** (Central Data + Series State) and provides a deterministic **24-round `SYNTHETIC / DEMO REPLAY`** fallback when no API key is present.

---

## Zero-Config Demo Mode (Default)

No API key is required to test or judge StratPulse locally.

When `GRID_API_KEY` is unset, `GridEsportsClient.loadSeriesOrDemo()` automatically returns `createDemoSeries()`:
- **24 full rounds**: 12 First-Half Attack rounds on **Ascent** + 12 First-Half Defense rounds on **Haven**.
- Clearly marked in both the TypeScript payload (`source: 'SYNTHETIC_DEMO'`) and the dashboard top bar (`SYNTHETIC / DEMO REPLAY` amber provenance badge).

---

## Connecting Live GRID Telemetry

### 1. Request a GRID API Key

Obtain a hackathon or Open Access key through the GRID developer portal (`https://grid.gg`).

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to git):

```bash
cp .env.example .env
```

Set your key in `.env` or export it in your shell:

```bash
export GRID_API_KEY="your-actual-grid-api-key"
```

Optional endpoint overrides (defaults match GRID Open Access):

```bash
export GRID_CENTRAL_DATA_URL="https://api-op.grid.gg/central-data/graphql"
export GRID_SERIES_STATE_URL="https://api-op.grid.gg/live-data-feed/series-state/graphql"
```

### 3. Programmatic Usage in TypeScript / Node

```ts
import { GridEsportsClient } from './src/grid/gridClient';

const client = new GridEsportsClient(); // Reads process.env.GRID_API_KEY

// 1. Discover recent VALORANT series IDs (titleId "6")
const recent = await client.fetchRecentValorantSeries('6', 5);
console.log(recent);

// 2. Fetch and normalize a specific Series State (or fall back safely to demo)
const result = await client.loadSeriesOrDemo(recent[0]?.id);
console.log(result.series.source, result.series.games.length);
```

### 4. Testing Queries Directly in WebStorm / PyCharm

Open [requests/grid-esports.http](requests/grid-esports.http) in JetBrains WebStorm or PyCharm, add your key to a local untracked `requests/http-client.private.env.json`, and run either query straight from the editor gutter.

---

## Normalization & Resilience Behavior

`normalizeGridSeriesStatePayload()` handles real-world telemetry quirks safely:
- **World Coordinates**: Coordinates already in `[0, 100]` pass through directly; raw game-engine coordinates (for example `-10000..10000`) are linearly projected into `[5, 95]` tactical map space.
- **Economy Fields**: Negative or malformed `loadoutValue` / `netWorth` values clamp cleanly to `>= 0`, and missing buy tiers are inferred from per-player loadout averages.
- **Error Isolation**: HTTP `401`, `429`, `500`, or GraphQL `errors[]` responses trigger a clean fallback to `SYNTHETIC / DEMO REPLAY` with a diagnostic warning in `series.warnings`. Your `GRID_API_KEY` is never logged or echoed into error strings.
