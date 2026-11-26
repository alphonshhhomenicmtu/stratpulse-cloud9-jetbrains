import { describe, expect, it } from 'vitest';
import {
  aggregatePlayerWpa,
  analyzeRoundWpa,
  computeRoundWinProbability,
} from '../src/analytics/winProbModel';
import { createDemoSeries } from '../src/grid/demoSeries';

describe('winProbModel — Calibrated Logistic WPA Engine', () => {
  it('always bounds atkWinProb and defWinProb within [0, 1] and sums to 1 across state grid', () => {
    const spikeOptions = [false, true];
    const times = [0, 3, 6.5, 10, 25, 45, 90];
    const deltas = [-18000, -4000, 0, 5000, 18000];
    const controls = [-1, -0.3, 0, 0.5, 1];

    for (let atk = 0; atk <= 5; atk++) {
      for (let def = 0; def <= 5; def++) {
        for (const spikePlanted of spikeOptions) {
          for (const timeRemainingSec of times) {
            for (const loadoutDelta of deltas) {
              for (const siteControl of controls) {
                const res = computeRoundWinProbability({
                  aliveAtk: atk,
                  aliveDef: def,
                  spikePlanted,
                  timeRemainingSec,
                  loadoutDelta,
                  siteControl,
                });
                expect(res.atkWinProb).toBeGreaterThanOrEqual(0);
                expect(res.atkWinProb).toBeLessThanOrEqual(1);
                expect(res.defWinProb).toBeGreaterThanOrEqual(0);
                expect(res.defWinProb).toBeLessThanOrEqual(1);
                expect(res.atkWinProb + res.defWinProb).toBeCloseTo(1, 10);
              }
            }
          }
        }
      }
    }
  });

  it('returns exact 0 when all attackers die pre-plant', () => {
    const res = computeRoundWinProbability({
      aliveAtk: 0,
      aliveDef: 3,
      spikePlanted: false,
      timeRemainingSec: 40,
      loadoutDelta: 8000,
      siteControl: 0.6,
    });
    expect(res.atkWinProb).toBe(0);
    expect(res.isTerminal).toBe(true);
  });

  it('returns exact 1 when all defenders are eliminated', () => {
    const res = computeRoundWinProbability({
      aliveAtk: 2,
      aliveDef: 0,
      spikePlanted: false,
      timeRemainingSec: 18,
      loadoutDelta: -5000,
      siteControl: -0.4,
    });
    expect(res.atkWinProb).toBe(1);
    expect(res.isTerminal).toBe(true);
  });

  it('handles exact 0vN post-plant defuse window boundary (7.0s full / 3.5s half)', () => {
    const impossible = computeRoundWinProbability({
      aliveAtk: 0,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 6.2,
      loadoutDelta: 0,
      siteControl: 0,
      defuseHalfDone: false,
    });
    expect(impossible.atkWinProb).toBe(1);

    const safeDefuse = computeRoundWinProbability({
      aliveAtk: 0,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 8.5,
      loadoutDelta: 0,
      siteControl: 0,
      defuseHalfDone: false,
    });
    expect(safeDefuse.atkWinProb).toBe(0);

    const halfSafe = computeRoundWinProbability({
      aliveAtk: 0,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 4.1,
      loadoutDelta: 0,
      siteControl: 0,
      defuseHalfDone: true,
    });
    expect(halfSafe.atkWinProb).toBe(0);

    const halfImpossible = computeRoundWinProbability({
      aliveAtk: 0,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 3.1,
      loadoutDelta: 0,
      siteControl: 0,
      defuseHalfDone: true,
    });
    expect(halfImpossible.atkWinProb).toBe(1);
  });

  it('returns exact terminal outcomes when round or bomb clock reaches 0', () => {
    const timeout = computeRoundWinProbability({
      aliveAtk: 3,
      aliveDef: 2,
      spikePlanted: false,
      timeRemainingSec: 0,
      loadoutDelta: 4000,
      siteControl: 0.4,
    });
    expect(timeout.atkWinProb).toBe(0);

    const detonate = computeRoundWinProbability({
      aliveAtk: 1,
      aliveDef: 4,
      spikePlanted: true,
      timeRemainingSec: 0,
      loadoutDelta: -9000,
      siteControl: -0.5,
    });
    expect(detonate.atkWinProb).toBe(1);
  });

  it('is strictly monotonically increasing in aliveAtk', () => {
    let prev = -1;
    for (let atk = 1; atk <= 5; atk++) {
      const p = computeRoundWinProbability({
        aliveAtk: atk,
        aliveDef: 3,
        spikePlanted: false,
        timeRemainingSec: 55,
        loadoutDelta: 0,
        siteControl: 0,
      }).atkWinProb;
      expect(p).toBeGreaterThan(prev);
      prev = p;
    }
  });

  it('is strictly monotonically decreasing in aliveDef', () => {
    let prev = 2;
    for (let def = 1; def <= 5; def++) {
      const p = computeRoundWinProbability({
        aliveAtk: 3,
        aliveDef: def,
        spikePlanted: true,
        timeRemainingSec: 25,
        loadoutDelta: 0,
        siteControl: 0.2,
      }).atkWinProb;
      expect(p).toBeLessThan(prev);
      prev = p;
    }
  });

  it('gives strictly higher attacker win probability when spike is planted', () => {
    const pre = computeRoundWinProbability({
      aliveAtk: 3,
      aliveDef: 3,
      spikePlanted: false,
      timeRemainingSec: 40,
      loadoutDelta: 0,
      siteControl: 0.1,
    }).atkWinProb;

    const post = computeRoundWinProbability({
      aliveAtk: 3,
      aliveDef: 3,
      spikePlanted: true,
      timeRemainingSec: 40,
      loadoutDelta: 0,
      siteControl: 0.1,
    }).atkWinProb;

    expect(post).toBeGreaterThan(pre + 0.15);
  });

  it('moves win probability in opposite directions for pre-plant vs post-plant clock drain', () => {
    const preEarly = computeRoundWinProbability({
      aliveAtk: 4,
      aliveDef: 4,
      spikePlanted: false,
      timeRemainingSec: 80,
      loadoutDelta: 0,
      siteControl: 0,
    }).atkWinProb;
    const preLate = computeRoundWinProbability({
      aliveAtk: 4,
      aliveDef: 4,
      spikePlanted: false,
      timeRemainingSec: 12,
      loadoutDelta: 0,
      siteControl: 0,
    }).atkWinProb;
    expect(preEarly).toBeGreaterThan(preLate);

    const postFresh = computeRoundWinProbability({
      aliveAtk: 2,
      aliveDef: 2,
      spikePlanted: true,
      timeRemainingSec: 40,
      loadoutDelta: 0,
      siteControl: 0.2,
    }).atkWinProb;
    const postLate = computeRoundWinProbability({
      aliveAtk: 2,
      aliveDef: 2,
      spikePlanted: true,
      timeRemainingSec: 9,
      loadoutDelta: 0,
      siteControl: 0.2,
    }).atkWinProb;
    expect(postLate).toBeGreaterThan(postFresh);
  });

  it('reduces attacker win probability when defender secures half-defuse', () => {
    const fullDefuseLeft = computeRoundWinProbability({
      aliveAtk: 1,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 14,
      loadoutDelta: 0,
      siteControl: 0.1,
      defuseHalfDone: false,
    }).atkWinProb;

    const halfDone = computeRoundWinProbability({
      aliveAtk: 1,
      aliveDef: 1,
      spikePlanted: true,
      timeRemainingSec: 14,
      loadoutDelta: 0,
      siteControl: 0.1,
      defuseHalfDone: true,
    }).atkWinProb;

    expect(halfDone).toBeLessThan(fullDefuseLeft);
  });

  it('is strictly monotonically increasing in loadoutDelta and siteControl', () => {
    const eco = computeRoundWinProbability({
      aliveAtk: 5,
      aliveDef: 5,
      spikePlanted: false,
      timeRemainingSec: 70,
      loadoutDelta: -14000,
      siteControl: 0,
    }).atkWinProb;
    const even = computeRoundWinProbability({
      aliveAtk: 5,
      aliveDef: 5,
      spikePlanted: false,
      timeRemainingSec: 70,
      loadoutDelta: 0,
      siteControl: 0,
    }).atkWinProb;
    const rifleEdge = computeRoundWinProbability({
      aliveAtk: 5,
      aliveDef: 5,
      spikePlanted: false,
      timeRemainingSec: 70,
      loadoutDelta: 14000,
      siteControl: 0,
    }).atkWinProb;

    expect(eco).toBeLessThan(even);
    expect(even).toBeLessThan(rifleEdge);

    const defCtrl = computeRoundWinProbability({
      aliveAtk: 3,
      aliveDef: 3,
      spikePlanted: false,
      timeRemainingSec: 45,
      loadoutDelta: 0,
      siteControl: -0.7,
    }).atkWinProb;
    const atkCtrl = computeRoundWinProbability({
      aliveAtk: 3,
      aliveDef: 3,
      spikePlanted: false,
      timeRemainingSec: 45,
      loadoutDelta: 0,
      siteControl: 0.7,
    }).atkWinProb;

    expect(atkCtrl).toBeGreaterThan(defCtrl);
  });

  it('attributes opposite-signed First-Blood Swing to opening killer and victim', () => {
    const series = createDemoSeries();
    const ascent = series.games[0];
    const lookup = new Map([...ascent.teams[0].players, ...ascent.teams[1].players].map((p) => [p.id, p]));
    const round1 = ascent.rounds[0];
    const analysis = analyzeRoundWpa(round1, lookup);

    const fb = round1.kills.find((k) => k.isFirstBlood)!;
    expect(analysis.playerFirstBloodSwingById[fb.killerId]).toBeGreaterThan(0.1);
    expect(analysis.playerFirstBloodSwingById[fb.victimId]).toBeLessThan(-0.1);
    expect(
      analysis.playerFirstBloodSwingById[fb.killerId] +
        analysis.playerFirstBloodSwingById[fb.victimId]
    ).toBeCloseTo(0, 8);
  });

  it('credits substantial positive Clutch WPA during 1vN clutches on Ascent R6 and Haven R8', () => {
    const series = createDemoSeries();
    const ascent = series.games[0];
    const ascentLookup = new Map(
      [...ascent.teams[0].players, ...ascent.teams[1].players].map((p) => [p.id, p])
    );
    const r6 = ascent.rounds[5];
    const r6Wpa = analyzeRoundWpa(r6, ascentLookup);
    expect(r6Wpa.playerClutchWpaById['c9a-1']).toBeGreaterThan(0.5);

    const haven = series.games[1];
    const havenLookup = new Map(
      [...haven.teams[0].players, ...haven.teams[1].players].map((p) => [p.id, p])
    );
    const r8 = haven.rounds[7];
    const r8Wpa = analyzeRoundWpa(r8, havenLookup);
    expect(r8Wpa.playerClutchWpaById['c9a-3']).toBeGreaterThan(0.5);
  });

  it('aggregates clean player WPA leaderboards across all 24 demo rounds', () => {
    const series = createDemoSeries();
    const players = [...series.games[0].teams[0].players, ...series.games[0].teams[1].players];
    const tags = new Map(series.games[0].teams.map((t) => [t.id, t.tag]));
    const allRounds = series.games.flatMap((g) => g.rounds);

    const summaries = aggregatePlayerWpa(allRounds, players, tags);
    expect(summaries).toHaveLength(10);
    for (const row of summaries) {
      expect(row.roundsPlayed).toBe(24);
      expect(Number.isFinite(row.netWpa)).toBe(true);
      expect(Number.isFinite(row.clutchWpa)).toBe(true);
      expect(Number.isFinite(row.firstBloodSwing)).toBe(true);
    }
  });
});
