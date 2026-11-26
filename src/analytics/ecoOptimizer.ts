import type {
  EcoAction,
  EcoDecisionAnalysis,
  EcoOptimizerInput,
  EcoStrategyOption,
} from '../types/esports';

export const VALORANT_LOSS_BONUS_LADDER = [1900, 2400, 2900] as const;
export const VALORANT_WIN_REWARD = 3000;
export const VALORANT_PLANT_BONUS = 300;
export const VALORANT_FULL_BUY_FLOOR = 3900;
export const VALORANT_IDEAL_FULL_BUY = 4350;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

/**
 * VALORANT loss bonus ladder:
 * 0 prior consecutive losses -> 1900 credits
 * 1 prior consecutive loss   -> 2400 credits
 * 2+ prior consecutive losses -> 2900 credits (cap)
 */
export function getNextLossBonus(lossStreak: number): number {
  const safeStreak = Math.max(0, Math.floor(Number.isFinite(lossStreak) ? lossStreak : 0));
  if (safeStreak === 0) return VALORANT_LOSS_BONUS_LADDER[0];
  if (safeStreak === 1) return VALORANT_LOSS_BONUS_LADDER[1];
  return VALORANT_LOSS_BONUS_LADDER[2];
}

function estimateSingleRoundWinProb(params: {
  ourLoadoutPerPlayer: number;
  oppLoadoutPerPlayer: number;
  side: 'ATK' | 'DEF';
  teamUltimatesReady: number;
  teamOrbEquity: number;
}): number {
  const gearDelta = params.ourLoadoutPerPlayer - params.oppLoadoutPerPlayer;
  const sideBias = params.side === 'DEF' ? 0.08 : -0.04;
  // Rifles vs classics (~3600+ delta) strongly depresses upset rate (~14-18%)
  const gearTerm = 1.65 * Math.tanh(gearDelta / 2100);
  const ultTerm = 0.14 * clamp(params.teamUltimatesReady, 0, 5);
  const orbTerm = 0.04 * clamp(params.teamOrbEquity, 0, 5);
  return clamp(sigmoid(sideBias + gearTerm + ultTerm + orbTerm), 0.06, 0.92);
}

/**
 * 2-round horizon Expected Value (EV) economy optimizer for VALORANT.
 * Balances immediate upset probability, guaranteed next-round rifle floor
 * using the 1900/2400/2900 loss-bonus ladder, ultimate/orb equity,
 * half-time/match-point resets, and opponent economy break-points.
 */
export function evaluateEconomyDecision(input: EcoOptimizerInput): EcoDecisionAnalysis {
  const teamAvgBank = clamp(Number.isFinite(input.teamAvgBank) ? input.teamAvgBank : 0, 0, 9000);
  const teamMinBank = clamp(
    Number.isFinite(input.teamMinBank) ? input.teamMinBank : teamAvgBank,
    0,
    teamAvgBank
  );
  const lossStreak = Math.max(0, Math.floor(Number.isFinite(input.lossStreak) ? input.lossStreak : 0));
  const roundNumber = clamp(Math.floor(Number.isFinite(input.roundNumber) ? input.roundNumber : 1), 1, 30);
  const scoreUs = clamp(Math.floor(Number.isFinite(input.scoreUs) ? input.scoreUs : 0), 0, 20);
  const scoreThem = clamp(Math.floor(Number.isFinite(input.scoreThem) ? input.scoreThem : 0), 0, 20);
  const opponentAvgBank = clamp(
    Number.isFinite(input.opponentAvgBank) ? input.opponentAvgBank : 4200,
    0,
    9000
  );
  const opponentLoadoutEstimate = clamp(
    Number.isFinite(input.opponentLoadoutEstimate) ? input.opponentLoadoutEstimate : 4100,
    400,
    5200
  );
  const opponentLossStreak = Math.max(
    0,
    Math.floor(Number.isFinite(input.opponentLossStreak) ? input.opponentLossStreak : 0)
  );
  const teamUltimatesReady = clamp(
    Math.floor(Number.isFinite(input.teamUltimatesReady) ? input.teamUltimatesReady : 0),
    0,
    5
  );
  const teamOrbEquity = clamp(
    Math.floor(Number.isFinite(input.teamOrbEquity) ? input.teamOrbEquity : 0),
    0,
    5
  );

  const nextLossBonus = getNextLossBonus(lossStreak);
  const isHalfEnd = roundNumber === 12;
  const isMatchPointForOpponent = scoreThem >= 12;
  const isOvertime = roundNumber > 24;
  const isHalfEndOrMatchPoint = isHalfEnd || isMatchPointForOpponent || isOvertime;
  const nextRoundCarryOver = isHalfEndOrMatchPoint ? 0 : 1;

  // Opponent is economically fragile if losing this round drops them to 1900 loss bonus
  // without enough surplus bank to re-buy full rifles next round.
  const opponentFragile = opponentLossStreak === 0 && opponentAvgBank < 4400;

  // Exact VALORANT next-round 3900-credit floor protection
  const safeFloorHeadroom = Math.max(0, teamMinBank + nextLossBonus - VALORANT_FULL_BUY_FLOOR);
  const fullEcoSpend = Math.min(teamAvgBank, Math.min(350, safeFloorHeadroom));
  const halfBuyAffordable = teamAvgBank >= 1100 && safeFloorHeadroom >= 800;
  const halfBuySpend = halfBuyAffordable
    ? Math.min(teamAvgBank, Math.min(2100, safeFloorHeadroom))
    : Math.min(teamAvgBank, 1500);

  const fullBuyAffordable = teamAvgBank >= 3850 && teamMinBank >= 3400;
  const forceBuySpend = Math.min(teamAvgBank, 3300);

  const candidates: Array<{
    action: EcoAction;
    label: string;
    affordable: boolean;
    spend: number;
    summary: string;
  }> = [
    {
      action: 'FULL_ECO',
      label: 'Full Eco (Save)',
      affordable: true,
      spend: fullEcoSpend,
      summary: 'Classics + light utility only. Maximizes next-round bank and orb farming.',
    },
    {
      action: 'HALF_BUY',
      label: 'Light / Half Buy',
      affordable: halfBuyAffordable,
      spend: halfBuySpend,
      summary: 'Sheriffs/Stingers + light shields while strictly protecting next-round 3900+ rifle floor.',
    },
    {
      action: 'FORCE_BUY',
      label: 'Force Buy',
      affordable: teamAvgBank >= 2000,
      spend: forceBuySpend,
      summary: 'Spend to near-zero on Spectres/Bulldogs/util to contest immediately or break enemy bank.',
    },
    {
      action: 'FULL_BUY',
      label: 'Full Rifle Buy',
      affordable: fullBuyAffordable,
      spend: Math.min(teamAvgBank, VALORANT_IDEAL_FULL_BUY),
      summary: 'Full Vandal/Phantom + shields + full utility kit across all five roles.',
    },
  ];

  const options: EcoStrategyOption[] = candidates.map((c) => {
    const effectiveSpend = c.affordable ? c.spend : Math.min(teamAvgBank, c.spend);
    const currentRoundWinProb = estimateSingleRoundWinProb({
      ourLoadoutPerPlayer: effectiveSpend,
      oppLoadoutPerPlayer: opponentLoadoutEstimate,
      side: input.side,
      teamUltimatesReady,
      teamOrbEquity,
    });

    const minRemainingAfterSpend = Math.max(0, teamMinBank - effectiveSpend);
    const avgRemainingAfterSpend = Math.max(0, teamAvgBank - effectiveSpend);

    // If we lose: attackers can occasionally add +300 plant credit; keep floor conservative on min bank
    const nextRoundFloorCredits = minRemainingAfterSpend + nextLossBonus;
    const guaranteesNextFullBuy = nextRoundFloorCredits >= VALORANT_FULL_BUY_FLOOR;

    // Next round win probability if we LOSE this round
    const nextOurLoadoutIfLose = Math.min(
      VALORANT_IDEAL_FULL_BUY,
      avgRemainingAfterSpend + nextLossBonus
    );
    const nextOppLoadoutIfWeLose = Math.min(
      VALORANT_IDEAL_FULL_BUY,
      Math.max(3600, opponentAvgBank - 900 + VALORANT_WIN_REWARD)
    );
    const rawNextWinIfLose = estimateSingleRoundWinProb({
      ourLoadoutPerPlayer: nextOurLoadoutIfLose,
      oppLoadoutPerPlayer: nextOppLoadoutIfWeLose,
      side: input.side,
      teamUltimatesReady: Math.min(5, teamUltimatesReady + (c.action === 'FULL_ECO' ? 1 : 0)),
      teamOrbEquity: Math.max(0, teamOrbEquity - 1),
    });
    // Broken economy penalty if team falls short of 3900 rifle floor on a non-reset round
    const brokenFloorPenalty = guaranteesNextFullBuy ? 0 : -0.14;
    const nextRoundWinProbIfLose = clamp(rawNextWinIfLose + brokenFloorPenalty, 0.08, 0.88);

    // Next round win probability if we WIN this round
    const nextOurLoadoutIfWin = Math.min(
      VALORANT_IDEAL_FULL_BUY,
      avgRemainingAfterSpend + VALORANT_WIN_REWARD + 1400
    );
    const oppBankIfWeWin =
      Math.max(0, opponentAvgBank - opponentLoadoutEstimate) +
      getNextLossBonus(opponentLossStreak);
    const nextOppLoadoutIfWeWin = Math.min(VALORANT_IDEAL_FULL_BUY, oppBankIfWeWin);
    const nextRoundWinProbIfWin = estimateSingleRoundWinProb({
      ourLoadoutPerPlayer: nextOurLoadoutIfWin,
      oppLoadoutPerPlayer: nextOppLoadoutIfWeWin,
      side: input.side,
      teamUltimatesReady: Math.max(0, teamUltimatesReady - 1),
      teamOrbEquity,
    });

    // Opponent economy break-point EV bonus:
    // Hurting or breaking a fragile opponent (0 loss streak, <4400 bank) gives major 2-round leverage.
    const lethalityFactor = clamp(effectiveSpend / 3300, 0.12, 1.0);
    const opponentBreakBonus =
      opponentFragile && nextRoundCarryOver > 0
        ? Number((0.18 * currentRoundWinProb * lethalityFactor + 0.05 * lethalityFactor).toFixed(4))
        : 0;

    // Bonus-round adjustment: on R3 bonus after winning pistol + anti-eco, carrying SMGs/Spectres is standard
    const bonusRoundBoost =
      input.isBonusRound && c.action === 'HALF_BUY' && !isHalfEndOrMatchPoint ? 0.06 : 0;

    const expectedRounds2R = Number(
      (
        currentRoundWinProb +
        nextRoundCarryOver *
          (currentRoundWinProb * nextRoundWinProbIfWin +
            (1 - currentRoundWinProb) * nextRoundWinProbIfLose +
            opponentBreakBonus) +
        bonusRoundBoost
      ).toFixed(4)
    );

    return {
      action: c.action,
      label: c.label,
      affordable: c.affordable,
      targetSpendPerPlayer: Math.round(effectiveSpend),
      projectedTeamLoadout: Math.round(effectiveSpend * 5),
      currentRoundWinProb: Number(currentRoundWinProb.toFixed(4)),
      nextRoundFloorCredits: Math.round(nextRoundFloorCredits),
      guaranteesNextFullBuy,
      nextRoundWinProbIfWin: Number(nextRoundWinProbIfWin.toFixed(4)),
      nextRoundWinProbIfLose: Number(nextRoundWinProbIfLose.toFixed(4)),
      opponentBreakBonus,
      expectedRounds2R,
      summary: c.summary,
    };
  });

  // Sort affordable options by 2-round EV descending; unaffordable options sink to the bottom
  const sorted = [...options].sort((a, b) => {
    if (a.affordable !== b.affordable) return a.affordable ? -1 : 1;
    return b.expectedRounds2R - a.expectedRounds2R;
  });

  const best = sorted[0];
  const rationaleParts: string[] = [];

  if (isHalfEnd) {
    rationaleParts.push(
      `Round 12 half-end reset removes carry-over value; spend max credits on ${best.label}.`
    );
  } else if (isMatchPointForOpponent) {
    rationaleParts.push(
      `Opponent is on match point (${scoreUs}-${scoreThem}); saving has zero carry-over EV, so ${best.label} maximizes immediate survival.`
    );
  } else {
    rationaleParts.push(
      `${best.label} leads at ${best.expectedRounds2R.toFixed(2)} expected rounds across the 2-round horizon (${(best.currentRoundWinProb * 100).toFixed(1)}% immediate win prob).`
    );
    if (best.guaranteesNextFullBuy) {
      rationaleParts.push(
        `Preserves a ${best.nextRoundFloorCredits.toLocaleString()}-credit minimum floor next round with the ${nextLossBonus} loss bonus.`
      );
    } else {
      rationaleParts.push(
        `Accepts a ${best.nextRoundFloorCredits.toLocaleString()}-credit floor next round because immediate combat/break EV outweighs saving.`
      );
    }
  }

  if (opponentFragile && !isHalfEndOrMatchPoint) {
    rationaleParts.push(
      `Opponent bank (${opponentAvgBank.toLocaleString()}) is fragile on a 0-loss streak; forcing gun damage creates an economy reset.`
    );
  }

  return {
    recommendedAction: best.action,
    nextLossBonus,
    isHalfEndOrMatchPoint,
    opponentFragile,
    options: sorted,
    rationale: rationaleParts.join(' '),
  };
}
