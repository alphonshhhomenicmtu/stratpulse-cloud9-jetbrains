import type {
  PlayerProfile,
  PlayerWpaSummary,
  RoundRecord,
  RoundWinProbInput,
  RoundWpaAnalysis,
  WinProbResult,
  WpaCurvePoint,
  WpaSwingMarker,
} from '../types/esports';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

/**
 * Calibrated logistic win-probability model for VALORANT round states.
 * Guarantees strict bounds in [0, 1], exact terminal states, and monotonic
 * directional response across man advantage, spike status, clock pressure,
 * loadout delta, and site control.
 */
export function computeRoundWinProbability(input: RoundWinProbInput): WinProbResult {
  const aliveAtk = Math.round(clamp(input.aliveAtk, 0, 5));
  const aliveDef = Math.round(clamp(input.aliveDef, 0, 5));
  const timeRemainingSec = Math.max(0, Number.isFinite(input.timeRemainingSec) ? input.timeRemainingSec : 0);
  const loadoutDelta = clamp(
    Number.isFinite(input.loadoutDelta) ? input.loadoutDelta : 0,
    -25000,
    25000
  );
  const siteControl = clamp(
    Number.isFinite(input.siteControl) ? input.siteControl : 0,
    -1,
    1
  );
  const defuseHalfDone = Boolean(input.defuseHalfDone);

  if (aliveAtk === 0 && !input.spikePlanted) {
    return {
      atkWinProb: 0,
      defWinProb: 1,
      logOdds: Number.NEGATIVE_INFINITY,
      isTerminal: true,
      reason: 'All attackers eliminated pre-plant',
    };
  }

  if (aliveDef === 0) {
    return {
      atkWinProb: 1,
      defWinProb: 0,
      logOdds: Number.POSITIVE_INFINITY,
      isTerminal: true,
      reason: 'All defenders eliminated',
    };
  }

  if (aliveAtk === 0 && input.spikePlanted) {
    const requiredDefuseSec = defuseHalfDone ? 3.5 : 7.0;
    if (timeRemainingSec < requiredDefuseSec) {
      return {
        atkWinProb: 1,
        defWinProb: 0,
        logOdds: Number.POSITIVE_INFINITY,
        isTerminal: true,
        reason: 'Spike timer below minimum defuse window',
      };
    }
    return {
      atkWinProb: 0,
      defWinProb: 1,
      logOdds: Number.NEGATIVE_INFINITY,
      isTerminal: true,
      reason: 'Surviving defender has clean defuse window',
    };
  }

  if (timeRemainingSec === 0) {
    if (input.spikePlanted) {
      return {
        atkWinProb: 1,
        defWinProb: 0,
        logOdds: Number.POSITIVE_INFINITY,
        isTerminal: true,
        reason: 'Spike detonated',
      };
    }
    return {
      atkWinProb: 0,
      defWinProb: 1,
      logOdds: Number.NEGATIVE_INFINITY,
      isTerminal: true,
      reason: 'Round clock expired pre-plant',
    };
  }

  // Non-terminal active combat log-odds
  const baseDefenseBias = -0.18;
  const manDiff = aliveAtk - aliveDef;
  const manRatio = manDiff / (aliveAtk + aliveDef);
  const manAdvantageTerm = 0.85 * manDiff + 1.15 * manRatio;

  let spikeAndClockTerm = 0;
  if (!input.spikePlanted) {
    const clockNorm = clamp(timeRemainingSec, 0, 100) / 100;
    const lowClockPenalty =
      timeRemainingSec < 20 ? -0.85 * ((20 - timeRemainingSec) / 20) : 0;
    spikeAndClockTerm = 0.45 * (clockNorm - 0.65) + lowClockPenalty;
  } else {
    const bombNorm = clamp(timeRemainingSec, 0, 45) / 45;
    const lateBombPressure =
      timeRemainingSec < 12 ? 2.1 * ((12 - timeRemainingSec) / 12) : 0;
    const halfDefusePenalty = defuseHalfDone ? -0.58 : 0;
    spikeAndClockTerm = 0.92 + 0.72 * (1 - bombNorm) + lateBombPressure + halfDefusePenalty;
  }

  const loadoutTerm = 0.52 * Math.tanh(loadoutDelta / 9000);
  const siteControlTerm = 0.48 * siteControl;

  const logOdds =
    baseDefenseBias +
    manAdvantageTerm +
    spikeAndClockTerm +
    loadoutTerm +
    siteControlTerm;

  const atkWinProb = clamp(sigmoid(logOdds), 0.0001, 0.9999);
  return {
    atkWinProb,
    defWinProb: 1 - atkWinProb,
    logOdds,
    isTerminal: false,
    reason: input.spikePlanted
      ? `${aliveAtk}v${aliveDef} post-plant (${timeRemainingSec.toFixed(1)}s bomb)`
      : `${aliveAtk}v${aliveDef} pre-plant (${timeRemainingSec.toFixed(1)}s clock)`,
  };
}

export function analyzeRoundWpa(
  round: RoundRecord,
  playerLookup: Map<string, PlayerProfile>
): RoundWpaAnalysis {
  const points: WpaCurvePoint[] = [];
  const swings: WpaSwingMarker[] = [];
  const playerWpaById: Record<string, number> = {};
  const playerClutchWpaById: Record<string, number> = {};
  const playerFirstBloodSwingById: Record<string, number> = {};

  const addWpa = (map: Record<string, number>, playerId: string, delta: number) => {
    map[playerId] = (map[playerId] ?? 0) + delta;
  };

  const countAlive = (frame: RoundRecord['frames'][number]) => {
    let aliveAtk = 0;
    let aliveDef = 0;
    for (const p of frame.players) {
      if (!p.alive) continue;
      const profile = playerLookup.get(p.playerId);
      if (profile?.teamId === round.atkTeamId) {
        aliveAtk += 1;
      } else {
        aliveDef += 1;
      }
    }
    return { aliveAtk, aliveDef };
  };

  for (const frame of round.frames) {
    const { aliveAtk, aliveDef } = countAlive(frame);
    let atkWinProb: number;

    if (frame.phase === 'ENDED') {
      atkWinProb = round.winnerSide === 'ATK' ? 1 : 0;
    } else {
      const timeRemainingSec = frame.spikePlanted
        ? frame.spikeClockSec ?? 0
        : frame.roundClockSec;
      const res = computeRoundWinProbability({
        aliveAtk,
        aliveDef,
        spikePlanted: frame.spikePlanted,
        timeRemainingSec,
        loadoutDelta: frame.atkLoadoutAlive - frame.defLoadoutAlive,
        siteControl: frame.siteControl,
        defuseHalfDone: frame.defuseHalfDone,
      });
      atkWinProb = res.atkWinProb;
    }

    points.push({
      timestampSec: frame.timestampSec,
      atkWinProb,
      defWinProb: 1 - atkWinProb,
      aliveAtk,
      aliveDef,
      spikePlanted: frame.spikePlanted,
      label: frame.note ?? `${frame.timestampSec}s`,
    });
  }

  // Attribute exact event-level WPA transitions by simulating live combat counters
  let aliveAtk = 5;
  let aliveDef = 5;
  let spikePlanted = false;
  let plantTimeSec: number | null = null;
  let defuseHalfDone = false;
  let currentSiteControl = round.frames[0]?.siteControl ?? -0.15;
  let currentLoadoutDelta =
    round.economy.atk.totalLoadoutValue - round.economy.def.totalLoadoutValue;

  const getProbAt = (timestampSec: number): number => {
    const timeRemaining = spikePlanted
      ? Math.max(0, 45 - (timestampSec - (plantTimeSec ?? timestampSec)))
      : Math.max(0, 100 - timestampSec);
    return computeRoundWinProbability({
      aliveAtk,
      aliveDef,
      spikePlanted,
      timeRemainingSec: timeRemaining,
      loadoutDelta: currentLoadoutDelta,
      siteControl: currentSiteControl,
      defuseHalfDone,
    }).atkWinProb;
  };

  type OrderedEvent =
    | { kind: 'KILL'; timestampSec: number; kill: RoundRecord['kills'][number] }
    | { kind: 'SPIKE'; timestampSec: number; spike: RoundRecord['spikeEvents'][number] };

  const events: OrderedEvent[] = [
    ...round.kills.map((kill) => ({
      kind: 'KILL' as const,
      timestampSec: kill.timestampSec,
      kill,
    })),
    ...round.spikeEvents.map((spike) => ({
      kind: 'SPIKE' as const,
      timestampSec: spike.timestampSec,
      spike,
    })),
  ].sort((a, b) => a.timestampSec - b.timestampSec);

  for (const event of events) {
    const nearestFrame =
      round.frames.reduce((best, candidate) =>
        Math.abs(candidate.timestampSec - event.timestampSec) <
        Math.abs(best.timestampSec - event.timestampSec)
          ? candidate
          : best
      , round.frames[0]);

    if (nearestFrame) {
      currentSiteControl = nearestFrame.siteControl;
      currentLoadoutDelta = nearestFrame.atkLoadoutAlive - nearestFrame.defLoadoutAlive;
    }

    const probBefore = getProbAt(event.timestampSec);

    if (event.kind === 'KILL') {
      const killer = playerLookup.get(event.kill.killerId);
      const victim = playerLookup.get(event.kill.victimId);
      const killerIsAtk = killer?.teamId === round.atkTeamId;
      const victimIsAtk = victim?.teamId === round.atkTeamId;

      const wasClutchForKiller =
        (killerIsAtk && aliveAtk === 1 && aliveDef >= 1) ||
        (!killerIsAtk && aliveDef === 1 && aliveAtk >= 1);

      if (victimIsAtk) {
        aliveAtk = Math.max(0, aliveAtk - 1);
      } else {
        aliveDef = Math.max(0, aliveDef - 1);
      }

      const probAfter = getProbAt(event.timestampSec);
      const atkDelta = probAfter - probBefore;

      // Positive WPA for killer's team, negative share for victim
      const killerTeamDelta = killerIsAtk ? atkDelta : -atkDelta;
      addWpa(playerWpaById, event.kill.killerId, killerTeamDelta);
      addWpa(playerWpaById, event.kill.victimId, -killerTeamDelta);

      if (wasClutchForKiller) {
        addWpa(playerClutchWpaById, event.kill.killerId, killerTeamDelta);
      }
      if (event.kill.isFirstBlood) {
        addWpa(playerFirstBloodSwingById, event.kill.killerId, killerTeamDelta);
        addWpa(playerFirstBloodSwingById, event.kill.victimId, -killerTeamDelta);
      }

      const swingKind: WpaSwingMarker['kind'] = event.kill.isFirstBlood
        ? 'FIRST_BLOOD'
        : wasClutchForKiller
          ? 'CLUTCH'
          : 'KILL';

      swings.push({
        timestampSec: event.timestampSec,
        label: `${killer?.name ?? event.kill.killerId} eliminated ${victim?.name ?? event.kill.victimId} (${event.kill.weapon})`,
        actorPlayerId: event.kill.killerId,
        actorTeamId: killer?.teamId ?? null,
        atkProbBefore: probBefore,
        atkProbAfter: probAfter,
        atkDelta,
        kind: swingKind,
      });
    } else {
      const actor = playerLookup.get(event.spike.playerId);
      if (event.spike.type === 'PLANT') {
        spikePlanted = true;
        plantTimeSec = event.timestampSec;
        currentSiteControl = Math.max(currentSiteControl, 0.35);
        const probAfter = getProbAt(event.timestampSec);
        const atkDelta = probAfter - probBefore;
        addWpa(playerWpaById, event.spike.playerId, atkDelta);
        if (aliveAtk === 1 && aliveDef >= 1) {
          addWpa(playerClutchWpaById, event.spike.playerId, atkDelta);
        }
        swings.push({
          timestampSec: event.timestampSec,
          label: `${actor?.name ?? event.spike.playerId} planted Spike on ${event.spike.site}`,
          actorPlayerId: event.spike.playerId,
          actorTeamId: round.atkTeamId,
          atkProbBefore: probBefore,
          atkProbAfter: probAfter,
          atkDelta,
          kind: 'SPIKE_PLANT',
        });
      } else if (event.spike.type === 'DEFUSE_HALF') {
        defuseHalfDone = true;
      } else if (event.spike.type === 'DEFUSE_COMPLETE') {
        const probAfter = 0;
        const atkDelta = probAfter - probBefore;
        const defDelta = -atkDelta;
        addWpa(playerWpaById, event.spike.playerId, defDelta);
        if (aliveDef === 1 && aliveAtk >= 1) {
          addWpa(playerClutchWpaById, event.spike.playerId, defDelta);
        }
        swings.push({
          timestampSec: event.timestampSec,
          label: `${actor?.name ?? event.spike.playerId} defused Spike on ${event.spike.site}`,
          actorPlayerId: event.spike.playerId,
          actorTeamId: round.defTeamId,
          atkProbBefore: probBefore,
          atkProbAfter: probAfter,
          atkDelta,
          kind: 'SPIKE_DEFUSE',
        });
      } else if (event.spike.type === 'DETONATE') {
        const probAfter = 1;
        const atkDelta = probAfter - probBefore;
        swings.push({
          timestampSec: event.timestampSec,
          label: `Spike detonated on ${event.spike.site}`,
          actorPlayerId: event.spike.playerId,
          actorTeamId: round.atkTeamId,
          atkProbBefore: probBefore,
          atkProbAfter: probAfter,
          atkDelta,
          kind: 'ROUND_END',
        });
      }
    }
  }

  const peakSwing =
    swings.length > 0
      ? swings.reduce((best, item) =>
          Math.abs(item.atkDelta) > Math.abs(best.atkDelta) ? item : best
        )
      : null;

  return {
    roundNumber: round.roundNumber,
    points,
    swings,
    peakSwing,
    playerWpaById,
    playerClutchWpaById,
    playerFirstBloodSwingById,
  };
}

export function aggregatePlayerWpa(
  rounds: RoundRecord[],
  players: PlayerProfile[],
  teamTagsById: Map<string, string>
): PlayerWpaSummary[] {
  const playerLookup = new Map(players.map((p) => [p.id, p]));
  const stats = new Map<
    string,
    {
      roundsPlayed: number;
      kills: number;
      deaths: number;
      firstBloods: number;
      netWpa: number;
      clutchWpa: number;
      firstBloodSwing: number;
    }
  >();

  for (const p of players) {
    stats.set(p.id, {
      roundsPlayed: 0,
      kills: 0,
      deaths: 0,
      firstBloods: 0,
      netWpa: 0,
      clutchWpa: 0,
      firstBloodSwing: 0,
    });
  }

  for (const round of rounds) {
    const analysis = analyzeRoundWpa(round, playerLookup);
    const participants = new Set<string>(
      round.frames[0]?.players.map((p) => p.playerId) ?? []
    );

    for (const pid of participants) {
      const entry = stats.get(pid);
      if (entry) entry.roundsPlayed += 1;
    }

    for (const kill of round.kills) {
      const killerEntry = stats.get(kill.killerId);
      if (killerEntry) {
        killerEntry.kills += 1;
        if (kill.isFirstBlood) killerEntry.firstBloods += 1;
      }
      const victimEntry = stats.get(kill.victimId);
      if (victimEntry) {
        victimEntry.deaths += 1;
      }
    }

    for (const [pid, wpa] of Object.entries(analysis.playerWpaById)) {
      const entry = stats.get(pid);
      if (entry) entry.netWpa += wpa;
    }
    for (const [pid, clutch] of Object.entries(analysis.playerClutchWpaById)) {
      const entry = stats.get(pid);
      if (entry) entry.clutchWpa += clutch;
    }
    for (const [pid, fb] of Object.entries(analysis.playerFirstBloodSwingById)) {
      const entry = stats.get(pid);
      if (entry) entry.firstBloodSwing += fb;
    }
  }

  return players
    .map((p) => {
      const s = stats.get(p.id)!;
      return {
        playerId: p.id,
        name: p.name,
        agent: p.agent,
        teamId: p.teamId,
        teamTag: teamTagsById.get(p.teamId) ?? p.teamId,
        roundsPlayed: s.roundsPlayed,
        kills: s.kills,
        deaths: s.deaths,
        firstBloods: s.firstBloods,
        netWpa: Number(s.netWpa.toFixed(4)),
        avgWpaPerRound:
          s.roundsPlayed > 0 ? Number((s.netWpa / s.roundsPlayed).toFixed(4)) : 0,
        clutchWpa: Number(s.clutchWpa.toFixed(4)),
        firstBloodSwing: Number(s.firstBloodSwing.toFixed(4)),
      };
    })
    .sort((a, b) => b.netWpa - a.netWpa);
}
