import type {
  CoachTimeoutBrief,
  CoachTimeoutCall,
  PlayerProfile,
  PlayerUtilityStats,
  RoundRecord,
  UtilityCastEvaluation,
  UtilityCastEvent,
  UtilityEfficiencyReport,
} from '../types/esports';
import { evaluateEconomyDecision } from './ecoOptimizer';
import { aggregatePlayerWpa } from './winProbModel';

export const EXEC_CONVERSION_WINDOW_SEC = 8.0;
export const EXEC_PROXIMITY_RADIUS = 38.0;
export const EARLY_WASTE_CUTOFF_SEC = 25.0;
export const EARLY_WASTE_LOOKAHEAD_SEC = 12.0;

function distance2D(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function estimatePostPlantDelaySec(cast: UtilityCastEvent, round: RoundRecord): number {
  if (!cast.isPostPlant) return 0;

  const plantEvent = round.spikeEvents.find((e) => e.type === 'PLANT');
  if (!plantEvent) return 0;

  const elapsedSincePlant = cast.timestampSec - plantEvent.timestampSec;
  const remainingSpikeClock = Math.max(0, 45 - elapsedSincePlant);
  if (remainingSpikeClock < 2) return 0;

  let baseDelay = 0;
  switch (cast.type) {
    case 'molly':
      baseDelay = Math.min(cast.durationSec, 7.0) * 0.9;
      break;
    case 'smoke':
      baseDelay = Math.min(cast.durationSec, 15.0) * 0.35;
      break;
    case 'wall':
      baseDelay = Math.min(cast.durationSec, 10.0) * 0.45;
      break;
    case 'recon':
      baseDelay = 2.6;
      break;
    case 'flash':
      baseDelay = 1.9;
      break;
    case 'trap':
      baseDelay = 2.2;
      break;
  }

  return Number(Math.min(baseDelay, remainingSpikeClock).toFixed(2));
}

export function evaluateUtilityEfficiency(
  rounds: RoundRecord[],
  players: PlayerProfile[],
  teamTagsById: Map<string, string>,
  filterTeamId?: string
): UtilityEfficiencyReport {
  const playerLookup = new Map(players.map((p) => [p.id, p]));
  const castEvaluations: UtilityCastEvaluation[] = [];

  const perPlayerAcc = new Map<
    string,
    {
      totalCasts: number;
      convertedCasts: number;
      earlyCasts: number;
      wastedEarlyCasts: number;
      postPlantDelaySec: number;
      postPlantRounds: Set<number>;
    }
  >();

  for (const p of players) {
    if (filterTeamId && p.teamId !== filterTeamId) continue;
    perPlayerAcc.set(p.id, {
      totalCasts: 0,
      convertedCasts: 0,
      earlyCasts: 0,
      wastedEarlyCasts: 0,
      postPlantDelaySec: 0,
      postPlantRounds: new Set<number>(),
    });
  }

  let postPlantRoundsEncountered = 0;

  for (const round of rounds) {
    const hasPlant = round.spikeEvents.some((e) => e.type === 'PLANT');
    if (hasPlant) {
      postPlantRoundsEncountered += 1;
    }

    const relevantCasts = filterTeamId
      ? round.utilityCasts.filter((c) => c.teamId === filterTeamId)
      : round.utilityCasts;

    for (const cast of relevantCasts) {
      // Utility converts if a teammate scores a kill or gets traded within the exec window
      // and within tactical map proximity, OR if it delivers post-plant denial.
      const convertsKillOrTrade = round.kills.some((kill) => {
        const dt = kill.timestampSec - cast.timestampSec;
        if (dt < 0 || dt > EXEC_CONVERSION_WINDOW_SEC) return false;
        const killerTeam = playerLookup.get(kill.killerId)?.teamId;
        const victimTeam = playerLookup.get(kill.victimId)?.teamId;
        const teamInvolved =
          killerTeam === cast.teamId ||
          (victimTeam === cast.teamId && kill.tradedWithinSec !== null && kill.tradedWithinSec <= 4.0);
        if (!teamInvolved) return false;
        const distKiller = distance2D(cast.x, cast.y, kill.x, kill.y);
        const distVictim = distance2D(cast.x, cast.y, kill.victimX, kill.victimY);
        return Math.min(distKiller, distVictim) <= EXEC_PROXIMITY_RADIUS;
      });

      const postPlantDelaySec = estimatePostPlantDelaySec(cast, round);
      const converted = convertsKillOrTrade || postPlantDelaySec >= 2.0;

      // Early utility waste: cast in opening 25s with zero kill/trade or spike plant within 12s
      const isEarly = !cast.isPostPlant && cast.timestampSec <= EARLY_WASTE_CUTOFF_SEC;
      const hadEarlyActivity =
        isEarly &&
        (round.kills.some(
          (k) =>
            k.timestampSec >= cast.timestampSec &&
            k.timestampSec <= cast.timestampSec + EARLY_WASTE_LOOKAHEAD_SEC
        ) ||
          round.spikeEvents.some(
            (s) =>
              s.type === 'PLANT' &&
              s.timestampSec >= cast.timestampSec &&
              s.timestampSec <= cast.timestampSec + EARLY_WASTE_LOOKAHEAD_SEC
          ));

      const wastedEarly = isEarly && !converted && !hadEarlyActivity;

      castEvaluations.push({
        castId: cast.id,
        roundNumber: round.roundNumber,
        playerId: cast.playerId,
        teamId: cast.teamId,
        type: cast.type,
        timestampSec: cast.timestampSec,
        converted,
        wastedEarly,
        postPlantDelaySec,
      });

      const acc = perPlayerAcc.get(cast.playerId);
      if (acc) {
        acc.totalCasts += 1;
        if (converted) acc.convertedCasts += 1;
        if (isEarly) acc.earlyCasts += 1;
        if (wastedEarly) acc.wastedEarlyCasts += 1;
        if (postPlantDelaySec > 0) {
          acc.postPlantDelaySec += postPlantDelaySec;
          acc.postPlantRounds.add(round.roundNumber);
        }
      }
    }
  }

  const totalCasts = castEvaluations.length;
  const convertedCasts = castEvaluations.filter((e) => e.converted).length;
  const wastedEarlyCasts = castEvaluations.filter((e) => e.wastedEarly).length;
  const totalPostPlantDelaySec = Number(
    castEvaluations.reduce((sum, e) => sum + e.postPlantDelaySec, 0).toFixed(2)
  );

  const utilityToTradeConversionRate =
    totalCasts > 0 ? Number(((convertedCasts / totalCasts) * 100).toFixed(1)) : 0;
  const wastedEarlyUtilityRate =
    totalCasts > 0 ? Number(((wastedEarlyCasts / totalCasts) * 100).toFixed(1)) : 0;

  // Benchmark: 11 seconds of cumulative post-plant denial per planted round = 100 index
  const postPlantDelayIndex =
    postPlantRoundsEncountered > 0
      ? Number(
          Math.min(100, (totalPostPlantDelaySec / (postPlantRoundsEncountered * 11)) * 100).toFixed(1)
        )
      : 0;

  const byPlayer: PlayerUtilityStats[] = Array.from(perPlayerAcc.entries())
    .map(([playerId, acc]) => {
      const profile = playerLookup.get(playerId)!;
      const conversion =
        acc.totalCasts > 0 ? Number(((acc.convertedCasts / acc.totalCasts) * 100).toFixed(1)) : 0;
      const wastedRate =
        acc.totalCasts > 0 ? Number(((acc.wastedEarlyCasts / acc.totalCasts) * 100).toFixed(1)) : 0;
      const delaySec = Number(acc.postPlantDelaySec.toFixed(1));
      const delayIndex =
        acc.postPlantRounds.size > 0
          ? Number(Math.min(100, (delaySec / (acc.postPlantRounds.size * 5.5)) * 100).toFixed(1))
          : 0;

      const compositeUtilityScore = Number(
        Math.min(
          100,
          Math.max(0, conversion * 0.62 + (100 - wastedRate) * 0.23 + delayIndex * 0.15)
        ).toFixed(1)
      );

      return {
        playerId,
        name: profile.name,
        agent: profile.agent,
        teamId: profile.teamId,
        teamTag: teamTagsById.get(profile.teamId) ?? profile.teamId,
        totalCasts: acc.totalCasts,
        convertedCasts: acc.convertedCasts,
        wastedEarlyCasts: acc.wastedEarlyCasts,
        earlyCasts: acc.earlyCasts,
        utilityToTradeConversionRate: conversion,
        wastedEarlyUtilityRate: wastedRate,
        postPlantDelaySec: delaySec,
        postPlantDelayIndex: delayIndex,
        compositeUtilityScore,
      };
    })
    .sort((a, b) => b.compositeUtilityScore - a.compositeUtilityScore);

  return {
    totalCasts,
    convertedCasts,
    wastedEarlyCasts,
    utilityToTradeConversionRate,
    wastedEarlyUtilityRate,
    totalPostPlantDelaySec,
    postPlantDelayIndex,
    castEvaluations,
    byPlayer,
  };
}

export function generateTimeoutBrief(params: {
  rounds: RoundRecord[];
  players: PlayerProfile[];
  teamTagsById: Map<string, string>;
  focusTeamId: string;
  teamName: string;
  opponentName: string;
  mapName: string;
}): CoachTimeoutBrief {
  const { rounds, players, teamTagsById, focusTeamId, teamName, opponentName, mapName } = params;

  if (rounds.length === 0) {
    return {
      generatedForTeam: teamName,
      opponentName,
      mapName,
      roundsAnalyzed: 0,
      recordInWindow: '0-0',
      priorityLevel: 'STABLE',
      headline: 'No rounds loaded in selected tactical window.',
      evidence: ['Load a live GRID series or select a demo map half to generate coach calls.'],
      calls: [],
      mvpSpotlight: 'N/A',
      adjustmentTarget: 'N/A',
    };
  }

  const wins = rounds.filter((r) => r.winnerTeamId === focusTeamId).length;
  const losses = rounds.length - wins;
  const latestRound = rounds[rounds.length - 1];
  const focusSide = latestRound.atkTeamId === focusTeamId ? 'ATK' : 'DEF';
  const focusEco = focusSide === 'ATK' ? latestRound.economy.atk : latestRound.economy.def;
  const oppEco = focusSide === 'ATK' ? latestRound.economy.def : latestRound.economy.atk;

  const utilReport = evaluateUtilityEfficiency(rounds, players, teamTagsById, focusTeamId);
  const wpaSummaries = aggregatePlayerWpa(rounds, players, teamTagsById).filter(
    (p) => p.teamId === focusTeamId
  );

  // Opening duel differential
  let firstBloodsWon = 0;
  let firstBloodsLost = 0;
  for (const r of rounds) {
    const fb = r.kills.find((k) => k.isFirstBlood);
    if (!fb) continue;
    const killerTeam = players.find((p) => p.id === fb.killerId)?.teamId;
    if (killerTeam === focusTeamId) firstBloodsWon += 1;
    else firstBloodsLost += 1;
  }

  // Next round economy call using the latest observed state
  const nextLossStreak = latestRound.winnerTeamId === focusTeamId ? 0 : focusEco.lossStreakEntering + 1;
  const oppNextLossStreak = latestRound.winnerTeamId === focusTeamId ? oppEco.lossStreakEntering + 1 : 0;
  const scoreUs = focusSide === 'ATK' ? latestRound.scoreAtkAfter : latestRound.scoreDefAfter;
  const scoreThem = focusSide === 'ATK' ? latestRound.scoreDefAfter : latestRound.scoreAtkAfter;

  const projectedBankUs = Math.min(
    9000,
    Math.max(
      1400,
      focusEco.avgBankBeforeBuy -
        Math.round(focusEco.totalLoadoutValue / 5) +
        (latestRound.winnerTeamId === focusTeamId ? 3000 : 2400)
    )
  );
  const projectedBankOpp = Math.min(
    9000,
    Math.max(
      1900,
      oppEco.avgBankBeforeBuy -
        Math.round(oppEco.totalLoadoutValue / 5) +
        (latestRound.winnerTeamId === focusTeamId ? 1900 : 3000)
    )
  );

  const nextEcoCall = evaluateEconomyDecision({
    teamAvgBank: projectedBankUs,
    teamMinBank: Math.max(800, projectedBankUs - 450),
    lossStreak: nextLossStreak,
    side: focusSide,
    roundNumber: Math.min(24, latestRound.roundNumber + 1),
    scoreUs,
    scoreThem,
    opponentAvgBank: projectedBankOpp,
    opponentLoadoutEstimate: Math.round(oppEco.totalLoadoutValue / 5),
    opponentLossStreak: oppNextLossStreak,
    teamUltimatesReady: focusEco.ultimatesReady,
    teamOrbEquity: focusEco.orbEquity,
  });

  const priorityLevel: CoachTimeoutBrief['priorityLevel'] =
    losses > wins || utilReport.wastedEarlyUtilityRate >= 28 || utilReport.utilityToTradeConversionRate < 45
      ? 'HIGH'
      : losses === wins
        ? 'MEDIUM'
        : 'STABLE';

  let headline = `${teamName} holding ${wins}-${losses} on ${mapName} with clean utility conversion.`;
  if (utilReport.wastedEarlyUtilityRate >= 25) {
    headline = `Early utility burn (${utilReport.wastedEarlyUtilityRate}%) is starving late-round site executes on ${mapName}.`;
  } else if (firstBloodsLost > firstBloodsWon + 1) {
    headline = `Opening-duel deficit (${firstBloodsWon}-${firstBloodsLost} FB) is forcing 4v5 mid-rounds against ${opponentName}.`;
  } else if (utilReport.utilityToTradeConversionRate < 50) {
    headline = `Site utility is failing to convert into trades (${utilReport.utilityToTradeConversionRate}% conversion).`;
  }

  const evidence: string[] = [
    `Window record: ${wins}-${losses} across ${rounds.length} rounds on ${mapName} (First Bloods: ${firstBloodsWon}-${firstBloodsLost}).`,
    `Utility-to-Trade Conversion: ${utilReport.utilityToTradeConversionRate}% (${utilReport.convertedCasts}/${utilReport.totalCasts} casts converted within 8s).`,
    `Wasted Early Utility (<25s, 0 pressure): ${utilReport.wastedEarlyUtilityRate}% (${utilReport.wastedEarlyCasts} casts burned early).`,
    `Post-Plant Delay Index: ${utilReport.postPlantDelayIndex}/100 (${utilReport.totalPostPlantDelaySec.toFixed(1)}s cumulative defuse denial).`,
  ];

  const topBuy = nextEcoCall.options[0];
  const calls: CoachTimeoutCall[] = [
    {
      category: 'TEMPO_DEFAULT',
      title:
        utilReport.wastedEarlyUtilityRate >= 25
          ? 'Hold one smoke and flash past 1:10'
          : firstBloodsLost > firstBloodsWon
            ? 'Double-swing opening choke with flash support'
            : 'Keep mid-round pace split with lurk timing',
      detail:
        utilReport.wastedEarlyUtilityRate >= 25
          ? `Cut opening 25s dry utility on ${mapName}; default with silent map control and save initiator recon for the 0:45 hit.`
          : `Pair entry duelist with immediate initiator flash/recon so opening contacts guarantee a trade within 3 seconds.`,
    },
    {
      category: 'ECONOMY',
      title: `Next Round Buy: ${topBuy.label} (${topBuy.expectedRounds2R.toFixed(2)} 2R EV)`,
      detail: nextEcoCall.rationale,
    },
    {
      category: 'POST_PLANT_RETAKE',
      title:
        utilReport.postPlantDelayIndex < 45
          ? 'Layer post-plant mollies and smoke off-angles'
          : 'Maintain staggered post-plant crossfire and spam timings',
      detail:
        utilReport.postPlantDelayIndex < 45
          ? `Current post-plant delay index is ${utilReport.postPlantDelayIndex}/100; preserve at least one molly/smoke for the first tap on the spike.`
          : `Post-plant denial (${utilReport.totalPostPlantDelaySec.toFixed(1)}s total) is winning late clocks; avoid solo dry peeks after plant.`,
    },
  ];

  const topMvp = wpaSummaries[0];
  const mvpSpotlight = topMvp
    ? `${topMvp.name} (${topMvp.agent}): ${(topMvp.netWpa * 100 >= 0 ? '+' : '')}${(topMvp.netWpa * 100).toFixed(1)}% Net WPA, +${(topMvp.clutchWpa * 100).toFixed(1)}% Clutch WPA, ${topMvp.firstBloods} FB.`
    : 'No player WPA recorded.';

  const highestWastePlayer = [...utilReport.byPlayer].sort(
    (a, b) => b.wastedEarlyUtilityRate - a.wastedEarlyUtilityRate || a.compositeUtilityScore - b.compositeUtilityScore
  )[0];
  const adjustmentTarget = highestWastePlayer
    ? `${highestWastePlayer.name} (${highestWastePlayer.agent}): ${highestWastePlayer.wastedEarlyUtilityRate}% early util waste, ${highestWastePlayer.utilityToTradeConversionRate}% conversion — delay opening cast until contact.`
    : 'All players within target utility efficiency thresholds.';

  return {
    generatedForTeam: teamName,
    opponentName,
    mapName,
    roundsAnalyzed: rounds.length,
    recordInWindow: `${wins}-${losses}`,
    priorityLevel,
    headline,
    evidence,
    calls,
    mvpSpotlight,
    adjustmentTarget,
  };
}
