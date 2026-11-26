# JetBrains AI Workflow — Building StratPulse

This document outlines the concrete JetBrains IDE and AI-assisted development workflow used to design, test, and verify **StratPulse** for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (targeting the **Best AI Workflow** category).

---

## Toolchain Setup

- **Primary IDE**: JetBrains WebStorm 2026 (TypeScript Language Service, strict `tsc --noEmit` inspections, built-in Vitest gutter runner, and JetBrains HTTP Client).
- **Companion IDE (Data Calibration)**: JetBrains PyCharm (for offline logistic coefficient sanity checks on win-probability curves and 2-round economy payoff matrices).
- **AI Assistance**: JetBrains AI Assistant + Junie task-scoped agent runs operating on tight, test-gated modules.

---

## Step-by-Step Reproducible Workflow

### 1. Schema-First Probing with JetBrains HTTP Client (`requests/grid-esports.http`)

Rather than writing blind GraphQL fetch code, we checked the GRID Central Data and Series State payloads directly inside WebStorm using the native HTTP Client:

1. Open [requests/grid-esports.http](requests/grid-esports.http) in WebStorm or PyCharm.
2. Select the `grid-open-access` environment defined in [requests/http-client.env.json](requests/http-client.env.json).
3. Create an untracked `requests/http-client.private.env.json` with your personal `GRID_API_KEY` (git-ignored so credentials never touch version control):
   ```json
   {
     "grid-open-access": {
       "GRID_API_KEY": "your-grid-hackathon-key"
     }
   }
   ```
4. Click the green gutter run icon beside `StratPulseRecentValorantSeries` to inspect live `allSeries` IDs, then feed a real `seriesId` into `StratPulseSeriesState`.
5. Feed the resulting JSON response structure into JetBrains AI Assistant to cross-check nullable fields (`segments`, `objectives`, `position`, `loadoutValue`) before implementing `normalizeGridSeriesStatePayload` in `src/grid/gridClient.ts`.

### 2. Strict Type Contracts Before UI Implementation

In WebStorm, we enforced TypeScript `strict: true`, `noUnusedLocals: true`, and `noUnusedParameters: true` in `tsconfig.json`. Every analytics module (`winProbModel.ts`, `ecoOptimizer.ts`, `utilityEfficiency.ts`) was kept 100% pure TypeScript with zero browser globals so it runs identically in Node (Vitest) and Vite (browser bundle).

Key JetBrains inspections kept enabled during AI edits:
- **TypeScript -> Type mismatch & Possibly undefined** (caught missing `spikeClockSec` null checks before runtime).
- **JavaScript & TypeScript -> Unused symbols** (kept dead code out of the Vite bundle).
- **Security -> Hardcoded secret inspection** (verified `GRID_API_KEY` is only ever referenced via `process.env.GRID_API_KEY` or injected runtime config).

### 3. Property-Driven TDD with Junie + WebStorm Vitest Runner

We structured AI implementation loops around falsifiable mathematical properties instead of vague UI prompts:

1. **WPA Engine (`tests/winProbModel.test.ts`)**:
   - Prompted Junie to verify exact probability monotonicity across `(aliveAtk, aliveDef, spikePlanted, timeRemainingSec, loadoutDelta, siteControl)` and exact `7.0s / 3.5s` defuse cutoffs.
   - Executed individual test blocks from WebStorm's Vitest gutter icons while tuning the `manRatio` and `lateBombPressure` terms so pre-plant and post-plant clocks move in opposite directions.
2. **Economy EV Optimizer (`tests/ecoOptimizer.test.ts`)**:
   - Wrote explicit unit tests for VALORANT's `1900 / 2400 / 2900` loss-bonus ladder, Round 12 half-end carry-over zeroing, Match Point (`scoreThem === 12`) overrides, and opponent economy break-point bonuses.
   - Used WebStorm's **Run with Coverage** view to verify every branch of `evaluateEconomyDecision` executes under tests.
3. **Utility Conversion & Malformed GRID Payload Hardening (`tests/utilityEfficiency.test.ts`, `tests/gridClient.test.ts`)**:
   - Generated adversarial malformed GraphQL fixtures (null segments, negative credits, stringified `NaN` timestamps, out-of-range world coordinates, HTTP 401 failures) and confirmed zero crashes and zero API key leakage in warning strings.

### 4. Visual Verification & Static Build Gate

Before finishing any milestone, we ran a single WebStorm Run Configuration chaining:

```bash
npm run typecheck && npm test && npm run build
```

Followed by headless Chrome verification against the built `web/dist/index.html` static output to verify:
- Zero console errors, zero page errors, and zero failed network requests (inline SVG favicon, zero external CDN dependencies).
- Interactive round scrubbing, Ascent/Haven map switching, Eco EV preset recomputation, leaderboard sorting, and 1-click Coach Timeout Brief generation.

---

## Why This Workflow Helps Pro Coaching Tools

Esports analytics breaks quickly when models silently output `NaN`, violate basic game intuition (like telling a team to save on Round 12), or crash on partial live feeds. Pairing JetBrains' strict TypeScript diagnostics, built-in `.http` GraphQL probing, and property-tested Vitest loops keeps AI code generation grounded in verifiable VALORANT math rather than guesswork.
