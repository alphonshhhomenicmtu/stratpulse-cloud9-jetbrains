import { describe, expect, it } from 'vitest';
import {
  evaluateEconomyDecision,
  getNextLossBonus,
  VALORANT_FULL_BUY_FLOOR,
} from '../src/analytics/ecoOptimizer';

describe('ecoOptimizer — VALORANT Economy EV Optimizer', () => {
  it('follows exact VALORANT loss-bonus ladder (1900 / 2400 / 2900 cap)', () => {
    expect(getNextLossBonus(0)).toBe(1900);
    expect(getNextLossBonus(1)).toBe(2400);
    expect(getNextLossBonus(2)).toBe(2900);
    expect(getNextLossBonus(3)).toBe(2900);
    expect(getNextLossBonus(7)).toBe(2900);
  });

  it('safely clamps negative and NaN loss streaks to 1900', () => {
    expect(getNextLossBonus(-3)).toBe(1900);
    expect(getNextLossBonus(Number.NaN)).toBe(1900);
  });

  it('recommends FULL_BUY when team bank comfortably affords rifles and utility', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 4800,
      teamMinBank: 4300,
      lossStreak: 1,
      side: 'ATK',
      roundNumber: 6,
      scoreUs: 2,
      scoreThem: 3,
      opponentAvgBank: 5100,
      opponentLoadoutEstimate: 4300,
      opponentLossStreak: 0,
      teamUltimatesReady: 2,
      teamOrbEquity: 2,
    });
    expect(res.recommendedAction).toBe('FULL_BUY');
    expect(res.options[0].affordable).toBe(true);
  });

  it('marks FULL_BUY unaffordable and never recommends it when broke', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 2250,
      teamMinBank: 1950,
      lossStreak: 0,
      side: 'DEF',
      roundNumber: 5,
      scoreUs: 2,
      scoreThem: 2,
      opponentAvgBank: 5800,
      opponentLoadoutEstimate: 4300,
      opponentLossStreak: 0,
      teamUltimatesReady: 1,
      teamOrbEquity: 1,
    });
    const fullBuy = res.options.find((o) => o.action === 'FULL_BUY')!;
    expect(fullBuy.affordable).toBe(false);
    expect(res.recommendedAction).not.toBe('FULL_BUY');
  });

  it('protects >= 3900 next-round rifle floor instead of recklessly forcing vs rich opponent', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 2350,
      teamMinBank: 2150,
      lossStreak: 0,
      side: 'ATK',
      roundNumber: 4,
      scoreUs: 2,
      scoreThem: 1,
      opponentAvgBank: 6400,
      opponentLoadoutEstimate: 4350,
      opponentLossStreak: 0,
      teamUltimatesReady: 0,
      teamOrbEquity: 2,
    });
    expect(['FULL_ECO', 'HALF_BUY']).toContain(res.recommendedAction);
    const chosen = res.options[0];
    expect(chosen.nextRoundFloorCredits).toBeGreaterThanOrEqual(VALORANT_FULL_BUY_FLOOR);
    expect(chosen.guaranteesNextFullBuy).toBe(true);
  });

  it('overrides eco saving on Round 12 half-end reset', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 2800,
      teamMinBank: 2500,
      lossStreak: 0,
      side: 'DEF',
      roundNumber: 12,
      scoreUs: 5,
      scoreThem: 6,
      opponentAvgBank: 5900,
      opponentLoadoutEstimate: 4350,
      opponentLossStreak: 0,
      teamUltimatesReady: 1,
      teamOrbEquity: 1,
    });
    expect(res.isHalfEndOrMatchPoint).toBe(true);
    expect(res.recommendedAction).toBe('FORCE_BUY');
  });

  it('overrides eco saving when opponent is on match point (scoreThem = 12)', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 2600,
      teamMinBank: 2300,
      lossStreak: 0,
      side: 'ATK',
      roundNumber: 21,
      scoreUs: 8,
      scoreThem: 12,
      opponentAvgBank: 6500,
      opponentLoadoutEstimate: 4300,
      opponentLossStreak: 0,
      teamUltimatesReady: 2,
      teamOrbEquity: 2,
    });
    expect(res.isHalfEndOrMatchPoint).toBe(true);
    expect(res.recommendedAction).toBe('FORCE_BUY');
  });

  it('applies opponent economy break-point bonus when opponent bank is fragile', () => {
    const base = {
      teamAvgBank: 3100,
      teamMinBank: 2800,
      lossStreak: 2,
      side: 'ATK' as const,
      roundNumber: 8,
      scoreUs: 3,
      scoreThem: 4,
      opponentLoadoutEstimate: 4100,
      opponentLossStreak: 0,
      teamUltimatesReady: 3,
      teamOrbEquity: 2,
    };

    const vsFragile = evaluateEconomyDecision({ ...base, opponentAvgBank: 3800 });
    const vsRich = evaluateEconomyDecision({ ...base, opponentAvgBank: 7200 });

    expect(vsFragile.opponentFragile).toBe(true);
    expect(vsRich.opponentFragile).toBe(false);

    const forceFragile = vsFragile.options.find((o) => o.action === 'FORCE_BUY')!;
    const forceRich = vsRich.options.find((o) => o.action === 'FORCE_BUY')!;
    expect(forceFragile.opponentBreakBonus).toBeGreaterThan(0);
    expect(forceRich.opponentBreakBonus).toBe(0);
    expect(forceFragile.expectedRounds2R).toBeGreaterThan(forceRich.expectedRounds2R);
  });

  it('strictly increases current-round win probability as team ultimates increase', () => {
    const base = {
      teamAvgBank: 4200,
      teamMinBank: 3900,
      lossStreak: 1,
      side: 'DEF' as const,
      roundNumber: 7,
      scoreUs: 3,
      scoreThem: 3,
      opponentAvgBank: 4600,
      opponentLoadoutEstimate: 4200,
      opponentLossStreak: 0,
      teamOrbEquity: 1,
    };
    const zeroUlts = evaluateEconomyDecision({ ...base, teamUltimatesReady: 0 }).options[0]
      .currentRoundWinProb;
    const fourUlts = evaluateEconomyDecision({ ...base, teamUltimatesReady: 4 }).options[0]
      .currentRoundWinProb;
    expect(fourUlts).toBeGreaterThan(zeroUlts);
  });

  it('increases current-round win probability with higher ultimate orb equity', () => {
    const base = {
      teamAvgBank: 4200,
      teamMinBank: 3900,
      lossStreak: 1,
      side: 'ATK' as const,
      roundNumber: 5,
      scoreUs: 2,
      scoreThem: 2,
      opponentAvgBank: 4500,
      opponentLoadoutEstimate: 4200,
      opponentLossStreak: 0,
      teamUltimatesReady: 1,
    };
    const lowOrb = evaluateEconomyDecision({ ...base, teamOrbEquity: 0 }).options[0]
      .currentRoundWinProb;
    const highOrb = evaluateEconomyDecision({ ...base, teamOrbEquity: 5 }).options[0]
      .currentRoundWinProb;
    expect(highOrb).toBeGreaterThan(lowOrb);
  });

  it('boosts HALF_BUY EV on R3 bonus rounds', () => {
    const base = {
      teamAvgBank: 3600,
      teamMinBank: 3300,
      lossStreak: 0,
      side: 'ATK' as const,
      roundNumber: 3,
      scoreUs: 2,
      scoreThem: 0,
      opponentAvgBank: 4400,
      opponentLoadoutEstimate: 4200,
      opponentLossStreak: 2,
      teamUltimatesReady: 1,
      teamOrbEquity: 2,
    };
    const normalHalf = evaluateEconomyDecision({ ...base, isBonusRound: false }).options.find(
      (o) => o.action === 'HALF_BUY'
    )!;
    const bonusHalf = evaluateEconomyDecision({ ...base, isBonusRound: true }).options.find(
      (o) => o.action === 'HALF_BUY'
    )!;
    expect(bonusHalf.expectedRounds2R).toBeGreaterThan(normalHalf.expectedRounds2R);
  });

  it('orders affordable options ahead of unaffordable options and matches recommendedAction', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: 1600,
      teamMinBank: 1400,
      lossStreak: 1,
      side: 'DEF',
      roundNumber: 4,
      scoreUs: 1,
      scoreThem: 2,
      opponentAvgBank: 5200,
      opponentLoadoutEstimate: 4300,
      opponentLossStreak: 0,
      teamUltimatesReady: 1,
      teamOrbEquity: 1,
    });
    expect(res.recommendedAction).toBe(res.options[0].action);
    expect(res.options[0].affordable).toBe(true);
    let seenUnaffordable = false;
    for (const opt of res.options) {
      if (!opt.affordable) seenUnaffordable = true;
      else expect(seenUnaffordable).toBe(false);
    }
  });

  it('handles negative, NaN, and extreme out-of-range inputs without producing NaN', () => {
    const res = evaluateEconomyDecision({
      teamAvgBank: -500,
      teamMinBank: Number.NaN,
      lossStreak: -2,
      side: 'ATK',
      roundNumber: 99,
      scoreUs: -1,
      scoreThem: 0,
      opponentAvgBank: Number.POSITIVE_INFINITY,
      opponentLoadoutEstimate: -100,
      opponentLossStreak: -5,
      teamUltimatesReady: 40,
      teamOrbEquity: -4,
    });
    expect(res.options).toHaveLength(4);
    for (const o of res.options) {
      expect(Number.isFinite(o.expectedRounds2R)).toBe(true);
      expect(Number.isFinite(o.currentRoundWinProb)).toBe(true);
      expect(o.nextRoundFloorCredits).toBeGreaterThanOrEqual(0);
    }
  });
});
