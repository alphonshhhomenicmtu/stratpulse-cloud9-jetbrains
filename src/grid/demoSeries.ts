import type {
  BuyTier,
  GameMapRecord,
  KillEvent,
  MapName,
  PlayerFrameState,
  PlayerProfile,
  RoundEndReason,
  RoundRecord,
  RoundTimelineFrame,
  SeriesData,
  Side,
  SpikeEvent,
  TeamInfo,
  UtilityCastEvent,
  UtilityType,
} from '../types/esports';

export const SYNTHETIC_DEMO_DISCLAIMER =
  'SYNTHETIC / DEMO REPLAY — Deterministic 24-round VCT-style tactical dataset loaded because GRID_API_KEY is not configured.';

interface Point2D {
  x: number;
  y: number;
}

interface RoundBlueprint {
  roundNumber: number;
  targetSite: 'A' | 'B' | 'C';
  winnerSide: Side;
  endReason: RoundEndReason;
  atkBuyTier: BuyTier;
  defBuyTier: BuyTier;
  atkAvgBank: number;
  atkMinBank: number;
  defAvgBank: number;
  defMinBank: number;
  atkLoadoutTotal: number;
  defLoadoutTotal: number;
  atkUlts: number;
  defUlts: number;
  atkOrbs: number;
  defOrbs: number;
  plantTimeSec: number | null;
  durationSec: number;
  calloutSummary: string;
  clutchHeroIndex?: { side: Side; slot: number };
  hasEarlyUtilWaste?: boolean;
  hasPostPlantDelay?: boolean;
  killOrder: Array<{
    t: number;
    killerSide: Side;
    killerSlot: number;
    victimSide: Side;
    victimSlot: number;
    weapon: string;
    hs: boolean;
    tradedWithinSec: number | null;
  }>;
  utilPlan: Array<{
    t: number;
    side: Side;
    slot: number;
    ability: string;
    type: UtilityType;
    zone: string;
    x: number;
    y: number;
    radius: number;
    durationSec: number;
    isPostPlant?: boolean;
  }>;
}

const SITE_ANCHORS: Record<MapName, Record<'A' | 'B' | 'C', {
  site: Point2D;
  entry: Point2D;
  mid: Point2D;
  defHold: Point2D;
  retake: Point2D;
}>> = {
  Ascent: {
    A: {
      site: { x: 22, y: 24 },
      entry: { x: 18, y: 58 },
      mid: { x: 46, y: 49 },
      defHold: { x: 25, y: 18 },
      retake: { x: 38, y: 20 },
    },
    B: {
      site: { x: 77, y: 24 },
      entry: { x: 81, y: 58 },
      mid: { x: 54, y: 48 },
      defHold: { x: 74, y: 18 },
      retake: { x: 60, y: 26 },
    },
    C: {
      site: { x: 77, y: 24 },
      entry: { x: 81, y: 58 },
      mid: { x: 54, y: 48 },
      defHold: { x: 74, y: 18 },
      retake: { x: 60, y: 26 },
    },
  },
  Haven: {
    A: {
      site: { x: 18, y: 25 },
      entry: { x: 15, y: 60 },
      mid: { x: 46, y: 50 },
      defHold: { x: 21, y: 19 },
      retake: { x: 34, y: 22 },
    },
    B: {
      site: { x: 50, y: 25 },
      entry: { x: 50, y: 54 },
      mid: { x: 49, y: 48 },
      defHold: { x: 50, y: 19 },
      retake: { x: 48, y: 14 },
    },
    C: {
      site: { x: 82, y: 25 },
      entry: { x: 84, y: 61 },
      mid: { x: 65, y: 45 },
      defHold: { x: 79, y: 19 },
      retake: { x: 66, y: 22 },
    },
  },
};

const ASCENT_TEAMS: [TeamInfo, TeamInfo] = [
  {
    id: 'c9a',
    name: 'Cloud9 Academy',
    tag: 'C9A',
    accentColor: '#00aeef',
    players: [
      { id: 'c9a-1', name: 'Vex', agent: 'Jett', role: 'Duelist', teamId: 'c9a' },
      { id: 'c9a-2', name: 'Kairo', agent: 'Omen', role: 'Controller', teamId: 'c9a' },
      { id: 'c9a-3', name: 'Sora', agent: 'Sova', role: 'Initiator', teamId: 'c9a' },
      { id: 'c9a-4', name: 'Talen', agent: 'KAY/O', role: 'Initiator', teamId: 'c9a' },
      { id: 'c9a-5', name: 'Mire', agent: 'Killjoy', role: 'Sentinel', teamId: 'c9a' },
    ],
  },
  {
    id: 'nv5',
    name: 'Nova5 Esports',
    tag: 'NV5',
    accentColor: '#f43f5e',
    players: [
      { id: 'nv5-1', name: 'Drax', agent: 'Jett', role: 'Duelist', teamId: 'nv5' },
      { id: 'nv5-2', name: 'Haze', agent: 'Omen', role: 'Controller', teamId: 'nv5' },
      { id: 'nv5-3', name: 'Ryn', agent: 'Sova', role: 'Initiator', teamId: 'nv5' },
      { id: 'nv5-4', name: 'Juno', agent: 'KAY/O', role: 'Initiator', teamId: 'nv5' },
      { id: 'nv5-5', name: 'Orin', agent: 'Killjoy', role: 'Sentinel', teamId: 'nv5' },
    ],
  },
];

const HAVEN_TEAMS: [TeamInfo, TeamInfo] = [
  {
    id: 'c9a',
    name: 'Cloud9 Academy',
    tag: 'C9A',
    accentColor: '#00aeef',
    players: [
      { id: 'c9a-1', name: 'Vex', agent: 'Neon', role: 'Duelist', teamId: 'c9a' },
      { id: 'c9a-2', name: 'Kairo', agent: 'Omen', role: 'Controller', teamId: 'c9a' },
      { id: 'c9a-3', name: 'Sora', agent: 'Sova', role: 'Initiator', teamId: 'c9a' },
      { id: 'c9a-4', name: 'Talen', agent: 'Breach', role: 'Initiator', teamId: 'c9a' },
      { id: 'c9a-5', name: 'Mire', agent: 'Cypher', role: 'Sentinel', teamId: 'c9a' },
    ],
  },
  {
    id: 'nv5',
    name: 'Nova5 Esports',
    tag: 'NV5',
    accentColor: '#f43f5e',
    players: [
      { id: 'nv5-1', name: 'Drax', agent: 'Jett', role: 'Duelist', teamId: 'nv5' },
      { id: 'nv5-2', name: 'Haze', agent: 'Omen', role: 'Controller', teamId: 'nv5' },
      { id: 'nv5-3', name: 'Ryn', agent: 'Sova', role: 'Initiator', teamId: 'nv5' },
      { id: 'nv5-4', name: 'Juno', agent: 'Breach', role: 'Initiator', teamId: 'nv5' },
      { id: 'nv5-5', name: 'Orin', agent: 'Cypher', role: 'Sentinel', teamId: 'nv5' },
    ],
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function clampCoord(val: number): number {
  return Number(Math.min(95, Math.max(5, val)).toFixed(1));
}

function defaultWeaponForTier(tier: BuyTier, slot: number): string {
  switch (tier) {
    case 'PISTOL':
      return slot === 0 ? 'Ghost' : slot === 4 ? 'Classic' : 'Ghost';
    case 'FULL_ECO':
      return slot === 0 ? 'Sheriff' : 'Classic';
    case 'HALF_BUY':
      return slot <= 1 ? 'Sheriff' : 'Stinger';
    case 'FORCE_BUY':
      return slot <= 1 ? 'Bulldog' : 'Spectre';
    case 'BONUS':
      return slot === 0 ? 'Vandal' : 'Spectre';
    case 'FULL_BUY':
      return slot === 1 ? 'Phantom' : 'Vandal';
  }
}

function defaultArmorForTier(tier: BuyTier): number {
  switch (tier) {
    case 'PISTOL':
    case 'FULL_ECO':
      return 0;
    case 'HALF_BUY':
    case 'BONUS':
      return 25;
    case 'FORCE_BUY':
      return 25;
    case 'FULL_BUY':
      return 50;
  }
}

function buildRoundFromBlueprint(
  mapName: MapName,
  bp: RoundBlueprint,
  atkTeam: TeamInfo,
  defTeam: TeamInfo,
  lossStreakAtk: number,
  lossStreakDef: number,
  scoreAtkAfter: number,
  scoreDefAfter: number
): RoundRecord {
  const anchor = SITE_ANCHORS[mapName][bp.targetSite];
  const atkPlayers = atkTeam.players;
  const defPlayers = defTeam.players;

  const getPlayer = (side: Side, slot: number): PlayerProfile =>
    (side === 'ATK' ? atkPlayers : defPlayers)[slot];

  const kills: KillEvent[] = bp.killOrder.map((k, idx) => {
    const killer = getPlayer(k.killerSide, k.killerSlot);
    const victim = getPlayer(k.victimSide, k.victimSlot);
    const progress = Math.min(1, k.t / Math.max(20, bp.plantTimeSec ?? bp.durationSec));
    const basePt = progress < 0.45 ? anchor.entry : progress < 0.78 ? anchor.site : anchor.retake;
    const jitterX = ((idx * 7 + bp.roundNumber * 3) % 9) - 4;
    const jitterY = ((idx * 5 + bp.roundNumber * 2) % 9) - 4;

    return {
      id: `${mapName.toLowerCase()}-r${bp.roundNumber}-k${idx + 1}`,
      timestampSec: k.t,
      killerId: killer.id,
      victimId: victim.id,
      assistantIds: [],
      weapon: k.weapon,
      headshot: k.hs,
      x: clampCoord(basePt.x + jitterX),
      y: clampCoord(basePt.y + jitterY),
      victimX: clampCoord(basePt.x - jitterX * 0.8 + 3),
      victimY: clampCoord(basePt.y - jitterY * 0.8 - 2),
      tradedWithinSec: k.tradedWithinSec,
      isFirstBlood: idx === 0,
    };
  });

  const utilityCasts: UtilityCastEvent[] = bp.utilPlan.map((u, idx) => {
    const caster = getPlayer(u.side, u.slot);
    return {
      id: `${mapName.toLowerCase()}-r${bp.roundNumber}-u${idx + 1}`,
      timestampSec: u.t,
      playerId: caster.id,
      teamId: caster.teamId,
      abilityName: u.ability,
      type: u.type,
      x: clampCoord(u.x),
      y: clampCoord(u.y),
      radius: u.radius,
      durationSec: u.durationSec,
      siteZone: u.zone,
      isPostPlant: Boolean(u.isPostPlant || (bp.plantTimeSec !== null && u.t >= bp.plantTimeSec)),
    };
  });

  const spikeEvents: SpikeEvent[] = [];
  if (bp.plantTimeSec !== null) {
    spikeEvents.push({
      type: 'PLANT',
      timestampSec: bp.plantTimeSec,
      playerId: atkPlayers[1].id,
      site: bp.targetSite,
      x: anchor.site.x,
      y: anchor.site.y,
    });
    if (bp.endReason === 'SPIKE_DEFUSED') {
      spikeEvents.push({
        type: 'DEFUSE_HALF',
        timestampSec: Math.max(bp.plantTimeSec + 4, bp.durationSec - 4),
        playerId: defPlayers[2].id,
        site: bp.targetSite,
        x: anchor.site.x,
        y: anchor.site.y,
      });
      spikeEvents.push({
        type: 'DEFUSE_COMPLETE',
        timestampSec: bp.durationSec,
        playerId: defPlayers[2].id,
        site: bp.targetSite,
        x: anchor.site.x,
        y: anchor.site.y,
      });
    } else if (bp.endReason === 'SPIKE_DETONATED') {
      spikeEvents.push({
        type: 'DETONATE',
        timestampSec: bp.durationSec,
        playerId: atkPlayers[1].id,
        site: bp.targetSite,
        x: anchor.site.x,
        y: anchor.site.y,
      });
    }
  }

  // Construct smooth timeline timestamps covering start, key utility/kills, plant, and end
  const rawTimestamps = new Set<number>([
    0,
    Math.min(12, Math.floor(bp.durationSec * 0.2)),
    Math.min(24, Math.floor(bp.durationSec * 0.4)),
    ...kills.map((k) => k.timestampSec),
    ...spikeEvents.map((s) => s.timestampSec),
    bp.durationSec,
  ]);
  const timestamps = Array.from(rawTimestamps)
    .filter((t) => t >= 0 && t <= bp.durationSec)
    .sort((a, b) => a - b);

  // Build frame-by-frame spatial snapshots
  const frames: RoundTimelineFrame[] = timestamps.map((t, frameIdx) => {
    const isEnd = frameIdx === timestamps.length - 1;
    const spikePlanted = bp.plantTimeSec !== null && t >= bp.plantTimeSec;
    const spikeClockSec = spikePlanted
      ? Number(Math.max(0, 45 - (t - (bp.plantTimeSec ?? t))).toFixed(1))
      : null;
    const roundClockSec = spikePlanted
      ? Number(Math.max(0, 100 - (bp.plantTimeSec ?? t)).toFixed(1))
      : Number(Math.max(0, 100 - t).toFixed(1));
    const defuseHalfDone = spikeEvents.some(
      (s) => s.type === 'DEFUSE_HALF' && t >= s.timestampSec
    );

    const deadIds = new Set<string>(
      kills.filter((k) => k.timestampSec <= t).map((k) => k.victimId)
    );

    const progressPrePlant = bp.plantTimeSec
      ? Math.min(1, t / Math.max(10, bp.plantTimeSec))
      : Math.min(1, t / Math.max(15, bp.durationSec));
    const progressPostPlant =
      spikePlanted && bp.plantTimeSec !== null
        ? Math.min(1, (t - bp.plantTimeSec) / Math.max(8, bp.durationSec - bp.plantTimeSec))
        : 0;

    const atkFramePlayers: PlayerFrameState[] = atkPlayers.map((p, slot) => {
      const alive = !deadIds.has(p.id);
      const startX = 36 + slot * 7;
      const startY = 84 + (slot % 2) * 3.8;
      const midTarget = slot === 4 ? anchor.mid : anchor.entry;
      const execTarget = {
        x: anchor.site.x + (slot - 2) * 3.5,
        y: anchor.site.y + (slot % 2 === 0 ? 4 : -3),
      };
      const x =
        t < 14
          ? lerp(startX, midTarget.x + (slot - 2) * 2.5, t / 14)
          : !spikePlanted
            ? lerp(midTarget.x + (slot - 2) * 2.5, execTarget.x, Math.max(0, (progressPrePlant - 0.25) / 0.75))
            : lerp(execTarget.x, anchor.site.x + (slot - 2) * 5.2, progressPostPlant * 0.6);
      const y =
        t < 14
          ? lerp(startY, midTarget.y + (slot % 3) * 2.2, t / 14)
          : !spikePlanted
            ? lerp(midTarget.y + (slot % 3) * 2.2, execTarget.y, Math.max(0, (progressPrePlant - 0.25) / 0.75))
            : lerp(execTarget.y, anchor.site.y + (slot % 2 === 0 ? 7 : 1), progressPostPlant * 0.6);

      return {
        playerId: p.id,
        x: clampCoord(x),
        y: clampCoord(y),
        alive,
        hp: alive ? Math.max(32, 100 - ((frameIdx * 11 + slot * 13) % 42)) : 0,
        armor: alive ? defaultArmorForTier(bp.atkBuyTier) : 0,
        weapon: defaultWeaponForTier(bp.atkBuyTier, slot),
        hasSpike: slot === 1 && !spikePlanted && alive,
        ultPoints: Math.min(7, (bp.roundNumber + slot) % 8),
        ultMax: 7,
      };
    });

    const defFramePlayers: PlayerFrameState[] = defPlayers.map((p, slot) => {
      const alive = !deadIds.has(p.id);
      const startX = 18 + slot * 16;
      const startY = 18 + (slot % 2) * 4.5;
      const holdTarget =
        slot <= 1
          ? { x: anchor.defHold.x + slot * 5, y: anchor.defHold.y + 3 }
          : slot === 2
            ? { x: anchor.mid.x, y: anchor.mid.y - 12 }
            : { x: anchor.retake.x + (slot - 3) * 6, y: anchor.retake.y };
      const retakeTarget = {
        x: anchor.site.x + (slot - 2) * 4,
        y: anchor.site.y - 4 + (slot % 2) * 5,
      };

      const x = !spikePlanted
        ? lerp(startX, holdTarget.x, Math.min(1, progressPrePlant * 1.15))
        : lerp(holdTarget.x, retakeTarget.x, progressPostPlant);
      const y = !spikePlanted
        ? lerp(startY, holdTarget.y, Math.min(1, progressPrePlant * 1.15))
        : lerp(holdTarget.y, retakeTarget.y, progressPostPlant);

      return {
        playerId: p.id,
        x: clampCoord(x),
        y: clampCoord(y),
        alive,
        hp: alive ? Math.max(28, 100 - ((frameIdx * 9 + slot * 15) % 48)) : 0,
        armor: alive ? defaultArmorForTier(bp.defBuyTier) : 0,
        weapon: defaultWeaponForTier(bp.defBuyTier, slot),
        hasSpike: false,
        ultPoints: Math.min(7, (bp.roundNumber + slot + 2) % 8),
        ultMax: 7,
      };
    });

    const aliveAtkCount = atkFramePlayers.filter((p) => p.alive).length;
    const aliveDefCount = defFramePlayers.filter((p) => p.alive).length;

    const atkLoadoutAlive = Math.round((bp.atkLoadoutTotal / 5) * aliveAtkCount);
    const defLoadoutAlive = Math.round((bp.defLoadoutTotal / 5) * aliveDefCount);

    let siteControl = -0.22;
    if (spikePlanted) {
      siteControl =
        bp.endReason === 'SPIKE_DEFUSED' && progressPostPlant > 0.65
          ? -0.45
          : Number(Math.min(0.85, 0.42 + (aliveAtkCount - aliveDefCount) * 0.14).toFixed(2));
    } else if (progressPrePlant > 0.5) {
      siteControl = Number(Math.min(0.45, Math.max(-0.65, (aliveAtkCount - aliveDefCount) * 0.18)).toFixed(2));
    }

    const eventsAtT = kills.filter((k) => k.timestampSec === t);
    const spikeAtT = spikeEvents.find((s) => s.timestampSec === t);
    let note = frameIdx === 0 ? 'Barrier drop · Default spread' : 'Mid-round rotation';
    if (spikeAtT?.type === 'PLANT') {
      note = `Spike planted on ${spikeAtT.site} Site`;
    } else if (spikeAtT?.type === 'DEFUSE_COMPLETE') {
      note = `Spike defused on ${spikeAtT.site} Site`;
    } else if (spikeAtT?.type === 'DETONATE') {
      note = `Spike detonated on ${spikeAtT.site} Site`;
    } else if (eventsAtT.length > 0) {
      const k = eventsAtT[0];
      const killerName =
        [...atkPlayers, ...defPlayers].find((p) => p.id === k.killerId)?.name ?? k.killerId;
      const victimName =
        [...atkPlayers, ...defPlayers].find((p) => p.id === k.victimId)?.name ?? k.victimId;
      note = `${k.isFirstBlood ? 'First Blood · ' : ''}${killerName} eliminated ${victimName}`;
    } else if (isEnd) {
      note = `Round end (${bp.winnerSide} wins)`;
    }

    return {
      timestampSec: t,
      phase: isEnd ? 'ENDED' : spikePlanted ? 'POST_PLANT' : 'PRE_PLANT',
      roundClockSec,
      spikeClockSec,
      spikePlanted,
      spikeSite: spikePlanted ? bp.targetSite : null,
      spikeX: spikePlanted ? anchor.site.x : null,
      spikeY: spikePlanted ? anchor.site.y : null,
      defuseHalfDone,
      siteControl,
      atkLoadoutAlive,
      defLoadoutAlive,
      players: [...atkFramePlayers, ...defFramePlayers],
      note,
    };
  });

  return {
    roundNumber: bp.roundNumber,
    mapName,
    atkTeamId: atkTeam.id,
    defTeamId: defTeam.id,
    winnerTeamId: bp.winnerSide === 'ATK' ? atkTeam.id : defTeam.id,
    winnerSide: bp.winnerSide,
    endReason: bp.endReason,
    scoreAtkAfter,
    scoreDefAfter,
    durationSec: bp.durationSec,
    calloutSummary: bp.calloutSummary,
    economy: {
      atk: {
        teamId: atkTeam.id,
        side: 'ATK',
        buyTier: bp.atkBuyTier,
        avgBankBeforeBuy: bp.atkAvgBank,
        minBankBeforeBuy: bp.atkMinBank,
        totalLoadoutValue: bp.atkLoadoutTotal,
        totalNetWorth: bp.atkAvgBank * 5,
        lossStreakEntering: lossStreakAtk,
        ultimatesReady: bp.atkUlts,
        orbEquity: bp.atkOrbs,
      },
      def: {
        teamId: defTeam.id,
        side: 'DEF',
        buyTier: bp.defBuyTier,
        avgBankBeforeBuy: bp.defAvgBank,
        minBankBeforeBuy: bp.defMinBank,
        totalLoadoutValue: bp.defLoadoutTotal,
        totalNetWorth: bp.defAvgBank * 5,
        lossStreakEntering: lossStreakDef,
        ultimatesReady: bp.defUlts,
        orbEquity: bp.defOrbs,
      },
    },
    frames,
    kills,
    utilityCasts,
    spikeEvents,
  };
}

const ASCENT_BLUEPRINTS: RoundBlueprint[] = [
  {
    roundNumber: 1,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'SPIKE_DETONATED',
    atkBuyTier: 'PISTOL',
    defBuyTier: 'PISTOL',
    atkAvgBank: 800,
    atkMinBank: 800,
    defAvgBank: 800,
    defMinBank: 800,
    atkLoadoutTotal: 3900,
    defLoadoutTotal: 3800,
    atkUlts: 0,
    defUlts: 0,
    atkOrbs: 1,
    defOrbs: 1,
    plantTimeSec: 34,
    durationSec: 79,
    calloutSummary: 'Fast A Main pistol crunch with Tree smoke and post-plant Swarm delay.',
    killOrder: [
      { t: 24, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 0, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 29, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 0, weapon: 'Ghost', hs: false, tradedWithinSec: 2.0 },
      { t: 31, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 3, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 48, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 56, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 3, weapon: 'Classic', hs: false, tradedWithinSec: 3.0 },
      { t: 59, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 4, weapon: 'Classic', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 20, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Heaven', x: 25, y: 15, radius: 9, durationSec: 15 },
      { t: 22, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Site', x: 21, y: 24, radius: 11, durationSec: 4 },
      { t: 23, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Main', x: 18, y: 40, radius: 8, durationSec: 2 },
      { t: 44, side: 'ATK', slot: 4, ability: 'Nanoswarm', type: 'molly', zone: 'A Site', x: 22, y: 24, radius: 8, durationSec: 4.5, isPostPlant: true },
      { t: 46, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Main', x: 19, y: 48, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 2,
    targetSite: 'B',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FORCE_BUY',
    defBuyTier: 'FULL_ECO',
    atkAvgBank: 3550,
    atkMinBank: 3300,
    defAvgBank: 2050,
    defMinBank: 1900,
    atkLoadoutTotal: 15200,
    defLoadoutTotal: 2900,
    atkUlts: 0,
    defUlts: 0,
    atkOrbs: 2,
    defOrbs: 1,
    plantTimeSec: 38,
    durationSec: 54,
    calloutSummary: 'Clean anti-eco sweep through B Main; zero guns donated to Nova5.',
    killOrder: [
      { t: 28, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Spectre', hs: true, tradedWithinSec: null },
      { t: 32, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Spectre', hs: false, tradedWithinSec: null },
      { t: 36, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 3, weapon: 'Sheriff', hs: true, tradedWithinSec: 2.0 },
      { t: 38, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 0, weapon: 'Bulldog', hs: false, tradedWithinSec: null },
      { t: 46, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 2, weapon: 'Spectre', hs: true, tradedWithinSec: null },
      { t: 54, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Spectre', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 25, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Market', x: 64, y: 36, radius: 9, durationSec: 15 },
      { t: 26, side: 'ATK', slot: 3, ability: 'ZERO/point', type: 'recon', zone: 'B Site', x: 76, y: 24, radius: 12, durationSec: 5 },
      { t: 30, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'B Main', x: 80, y: 55, radius: 10, durationSec: 4 },
    ],
  },
  {
    roundNumber: 3,
    targetSite: 'A',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'BONUS',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4600,
    atkMinBank: 4200,
    defAvgBank: 4300,
    defMinBank: 4100,
    atkLoadoutTotal: 13800,
    defLoadoutTotal: 21400,
    atkUlts: 1,
    defUlts: 1,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 61,
    calloutSummary: 'Nova5 rifles punish C9A bonus push on A Main; early flash burned dry.',
    hasEarlyUtilWaste: true,
    killOrder: [
      { t: 31, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 36, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 3, weapon: 'Phantom', hs: true, tradedWithinSec: 3.0 },
      { t: 39, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Spectre', hs: false, tradedWithinSec: null },
      { t: 48, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 54, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 61, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 10, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Main', x: 18, y: 60, radius: 8, durationSec: 2 },
      { t: 12, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Catwalk', x: 40, y: 45, radius: 9, durationSec: 15 },
      { t: 28, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Main', x: 18, y: 49, radius: 9, durationSec: 15 },
      { t: 30, side: 'DEF', slot: 3, ability: 'FRAG/ment', type: 'molly', zone: 'A Main', x: 18, y: 54, radius: 7, durationSec: 4 },
    ],
  },
  {
    roundNumber: 4,
    targetSite: 'B',
    winnerSide: 'ATK',
    endReason: 'SPIKE_DETONATED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5600,
    atkMinBank: 5100,
    defAvgBank: 5100,
    defMinBank: 4600,
    atkLoadoutTotal: 21800,
    defLoadoutTotal: 21600,
    atkUlts: 2,
    defUlts: 1,
    atkOrbs: 3,
    defOrbs: 2,
    plantTimeSec: 46,
    durationSec: 91,
    calloutSummary: 'Mid-to-Market split opens B Site; Kairo + Mire lock down post-plant retake.',
    hasPostPlantDelay: true,
    killOrder: [
      { t: 32, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 41, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: 2.0 },
      { t: 43, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 3, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 62, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: 3.0 },
      { t: 65, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 0, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 74, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 29, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Market', x: 63, y: 39, radius: 9, durationSec: 15 },
      { t: 30, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'Mid Courtyard', x: 52, y: 48, radius: 11, durationSec: 4 },
      { t: 39, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'B Site', x: 75, y: 26, radius: 8, durationSec: 2 },
      { t: 58, side: 'ATK', slot: 4, ability: 'Nanoswarm', type: 'molly', zone: 'B Site', x: 77, y: 24, radius: 8, durationSec: 4.5, isPostPlant: true },
      { t: 66, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'B Site', x: 76, y: 23, radius: 9, durationSec: 15, isPostPlant: true },
      { t: 70, side: 'ATK', slot: 2, ability: 'Shock Bolt', type: 'molly', zone: 'B Site', x: 77, y: 24, radius: 7, durationSec: 4.0, isPostPlant: true },
    ],
  },
  {
    roundNumber: 5,
    targetSite: 'A',
    winnerSide: 'DEF',
    endReason: 'SPIKE_DEFUSED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'HALF_BUY',
    atkAvgBank: 5400,
    atkMinBank: 4800,
    defAvgBank: 3300,
    defMinBank: 2900,
    atkLoadoutTotal: 21500,
    defLoadoutTotal: 11200,
    atkUlts: 2,
    defUlts: 2,
    atkOrbs: 2,
    defOrbs: 3,
    plantTimeSec: 42,
    durationSec: 74,
    calloutSummary: 'Thrifty half-buy upset! Nova5 Sheriffs + breach flash retake A Site cleanly.',
    hasEarlyUtilWaste: true,
    killOrder: [
      { t: 38, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 49, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Sheriff', hs: true, tradedWithinSec: null },
      { t: 53, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Stinger', hs: false, tradedWithinSec: 2.0 },
      { t: 55, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 60, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 64, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 67, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 4, weapon: 'Sheriff', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 9, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Main', x: 18, y: 58, radius: 11, durationSec: 4 },
      { t: 11, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Tree', x: 35, y: 31, radius: 9, durationSec: 15 },
      { t: 47, side: 'DEF', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Site', x: 23, y: 23, radius: 8, durationSec: 2, isPostPlant: true },
      { t: 50, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Main', x: 18, y: 45, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 6,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4650,
    atkMinBank: 4200,
    defAvgBank: 4950,
    defMinBank: 4400,
    atkLoadoutTotal: 21400,
    defLoadoutTotal: 21500,
    atkUlts: 3,
    defUlts: 2,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 48,
    durationSec: 76,
    calloutSummary: 'Vex 1v2 clutch on A Site after aggressive Catwalk split breaks Nova5 bank.',
    clutchHeroIndex: { side: 'ATK', slot: 0 },
    killOrder: [
      { t: 29, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 37, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 43, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 3, weapon: 'Phantom', hs: false, tradedWithinSec: 2.0 },
      { t: 45, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 53, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 56, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 62, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 68, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 76, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 34, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Heaven', x: 26, y: 15, radius: 9, durationSec: 15 },
      { t: 36, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Tree', x: 34, y: 29, radius: 8, durationSec: 2 },
      { t: 59, side: 'ATK', slot: 0, ability: 'Cloudburst', type: 'smoke', zone: 'A Site', x: 22, y: 24, radius: 7, durationSec: 4.5, isPostPlant: true },
    ],
  },
  {
    roundNumber: 7,
    targetSite: 'B',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_ECO',
    atkAvgBank: 5100,
    atkMinBank: 4300,
    defAvgBank: 2350,
    defMinBank: 1950,
    atkLoadoutTotal: 21700,
    defLoadoutTotal: 3400,
    atkUlts: 3,
    defUlts: 1,
    atkOrbs: 3,
    defOrbs: 2,
    plantTimeSec: 36,
    durationSec: 52,
    calloutSummary: 'Disciplined B hit punishes Nova5 save round; zero rifles dropped.',
    killOrder: [
      { t: 25, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 30, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 35, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 44, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 52, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 2, weapon: 'Phantom', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 22, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'B Site', x: 77, y: 25, radius: 11, durationSec: 4 },
      { t: 24, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Market', x: 64, y: 38, radius: 9, durationSec: 15 },
      { t: 28, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'B Boat', x: 78, y: 16, radius: 8, durationSec: 2 },
    ],
  },
  {
    roundNumber: 8,
    targetSite: 'A',
    winnerSide: 'DEF',
    endReason: 'TIME_EXPIRED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 6400,
    atkMinBank: 5600,
    defAvgBank: 4650,
    defMinBank: 4350,
    atkLoadoutTotal: 22000,
    defLoadoutTotal: 21800,
    atkUlts: 3,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 100,
    calloutSummary: 'C9A burns early A Main utility with no contact and runs out of clock rotating.',
    hasEarlyUtilWaste: true,
    killOrder: [
      { t: 54, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Operator', hs: false, tradedWithinSec: null },
      { t: 69, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: 3.0 },
      { t: 72, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 88, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 8, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Heaven', x: 26, y: 14, radius: 9, durationSec: 15 },
      { t: 10, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Main', x: 17, y: 58, radius: 8, durationSec: 2 },
      { t: 14, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'Mid Courtyard', x: 50, y: 54, radius: 11, durationSec: 4 },
      { t: 51, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Catwalk', x: 40, y: 45, radius: 9, durationSec: 15 },
      { t: 66, side: 'DEF', slot: 3, ability: 'FRAG/ment', type: 'molly', zone: 'A Main', x: 18, y: 52, radius: 8, durationSec: 4 },
    ],
  },
  {
    roundNumber: 9,
    targetSite: 'B',
    winnerSide: 'DEF',
    endReason: 'SPIKE_DEFUSED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5200,
    atkMinBank: 4600,
    defAvgBank: 5700,
    defMinBank: 5000,
    atkLoadoutTotal: 21400,
    defLoadoutTotal: 22100,
    atkUlts: 3,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 52,
    durationSec: 86,
    calloutSummary: 'Nova5 fast Market pinch shuts down B post-plant before mollies land.',
    killOrder: [
      { t: 38, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 47, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 58, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: 2.0 },
      { t: 60, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 67, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 73, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 78, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 35, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Market', x: 63, y: 39, radius: 9, durationSec: 15 },
      { t: 55, side: 'DEF', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'B Site', x: 75, y: 24, radius: 8, durationSec: 2, isPostPlant: true },
      { t: 63, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'B Main', x: 80, y: 48, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 10,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'SPIKE_DETONATED',
    atkBuyTier: 'FORCE_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 3650,
    atkMinBank: 3250,
    defAvgBank: 6200,
    defMinBank: 5600,
    atkLoadoutTotal: 16200,
    defLoadoutTotal: 22100,
    atkUlts: 4,
    defUlts: 2,
    atkOrbs: 3,
    defOrbs: 2,
    plantTimeSec: 44,
    durationSec: 89,
    calloutSummary: 'Timeout adjustment pays off: delayed A Tree exec + layered post-plant delay.',
    hasPostPlantDelay: true,
    killOrder: [
      { t: 36, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 0, weapon: 'Bulldog', hs: true, tradedWithinSec: null },
      { t: 40, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Spectre', hs: true, tradedWithinSec: null },
      { t: 54, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 0, weapon: 'Phantom', hs: true, tradedWithinSec: 2.0 },
      { t: 56, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 67, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Bulldog', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 33, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Tree', x: 35, y: 31, radius: 8, durationSec: 2 },
      { t: 34, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Heaven', x: 26, y: 14, radius: 9, durationSec: 15 },
      { t: 35, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Site', x: 22, y: 24, radius: 11, durationSec: 4 },
      { t: 59, side: 'ATK', slot: 4, ability: 'Nanoswarm', type: 'molly', zone: 'A Site', x: 22, y: 24, radius: 8, durationSec: 4.5, isPostPlant: true },
      { t: 65, side: 'ATK', slot: 2, ability: 'Shock Bolt', type: 'molly', zone: 'A Site', x: 22, y: 24, radius: 7, durationSec: 4.0, isPostPlant: true },
      { t: 70, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Site', x: 22, y: 24, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 11,
    targetSite: 'B',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5050,
    atkMinBank: 4400,
    defAvgBank: 5100,
    defMinBank: 4600,
    atkLoadoutTotal: 21500,
    defLoadoutTotal: 21800,
    atkUlts: 2,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 63,
    calloutSummary: 'Nova5 counter-aggression through B Main nets opening double before plant.',
    killOrder: [
      { t: 24, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 29, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 31, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 44, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 55, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 63, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 21, side: 'DEF', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'B Main', x: 82, y: 58, radius: 8, durationSec: 2 },
      { t: 22, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'B Main', x: 82, y: 54, radius: 9, durationSec: 15 },
      { t: 27, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'B Site', x: 77, y: 24, radius: 11, durationSec: 4 },
    ],
  },
  {
    roundNumber: 12,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4600,
    atkMinBank: 4100,
    defAvgBank: 5600,
    defMinBank: 5100,
    atkLoadoutTotal: 21900,
    defLoadoutTotal: 22200,
    atkUlts: 3,
    defUlts: 2,
    atkOrbs: 1,
    defOrbs: 1,
    plantTimeSec: 41,
    durationSec: 71,
    calloutSummary: 'Half-end all-in Catwalk-to-A crunch secures 7-5 attack half for Cloud9 Academy.',
    hasPostPlantDelay: true,
    killOrder: [
      { t: 31, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 35, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 37, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 3, weapon: 'Phantom', hs: false, tradedWithinSec: null },
      { t: 49, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 58, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 60, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 71, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 28, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Heaven', x: 26, y: 15, radius: 9, durationSec: 15 },
      { t: 29, side: 'ATK', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Site', x: 22, y: 24, radius: 11, durationSec: 4 },
      { t: 30, side: 'ATK', slot: 3, ability: 'FLASH/drive', type: 'flash', zone: 'A Tree', x: 35, y: 31, radius: 8, durationSec: 2 },
      { t: 53, side: 'ATK', slot: 4, ability: 'Nanoswarm', type: 'molly', zone: 'A Site', x: 22, y: 24, radius: 8, durationSec: 4.5, isPostPlant: true },
    ],
  },
];

// Haven: C9A starts on DEF, Nova5 starts on ATK (gives coaches both ATK & DEF review halves!)
const HAVEN_BLUEPRINTS: RoundBlueprint[] = [
  {
    roundNumber: 1,
    targetSite: 'C',
    winnerSide: 'DEF',
    endReason: 'SPIKE_DEFUSED',
    atkBuyTier: 'PISTOL',
    defBuyTier: 'PISTOL',
    atkAvgBank: 800,
    atkMinBank: 800,
    defAvgBank: 800,
    defMinBank: 800,
    atkLoadoutTotal: 3900,
    defLoadoutTotal: 3900,
    atkUlts: 0,
    defUlts: 0,
    atkOrbs: 1,
    defOrbs: 1,
    plantTimeSec: 36,
    durationSec: 68,
    calloutSummary: 'C9A Garage flank + Breach flash retakes C Site pistol cleanly.',
    killOrder: [
      { t: 28, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 43, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 0, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 47, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 3, weapon: 'Ghost', hs: true, tradedWithinSec: 2.0 },
      { t: 49, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 0, weapon: 'Ghost', hs: false, tradedWithinSec: null },
      { t: 54, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Ghost', hs: true, tradedWithinSec: null },
      { t: 58, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Classic', hs: true, tradedWithinSec: null },
      { t: 61, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 4, weapon: 'Ghost', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 25, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Link', x: 66, y: 22, radius: 9, durationSec: 15 },
      { t: 41, side: 'DEF', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'C Site', x: 80, y: 24, radius: 8, durationSec: 2, isPostPlant: true },
      { t: 44, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'C Site', x: 82, y: 25, radius: 11, durationSec: 4, isPostPlant: true },
    ],
  },
  {
    roundNumber: 2,
    targetSite: 'A',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_ECO',
    defBuyTier: 'FORCE_BUY',
    atkAvgBank: 2200,
    atkMinBank: 2200,
    defAvgBank: 3500,
    defMinBank: 3250,
    atkLoadoutTotal: 3100,
    defLoadoutTotal: 15400,
    atkUlts: 0,
    defUlts: 0,
    atkOrbs: 1,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 47,
    calloutSummary: 'Anti-eco hold on A Long shuts down Nova5 pistol stack.',
    killOrder: [
      { t: 21, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Spectre', hs: true, tradedWithinSec: null },
      { t: 27, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 3, weapon: 'Bulldog', hs: true, tradedWithinSec: null },
      { t: 33, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Spectre', hs: false, tradedWithinSec: null },
      { t: 40, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Bulldog', hs: true, tradedWithinSec: null },
      { t: 47, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 4, weapon: 'Spectre', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 19, side: 'DEF', slot: 3, ability: 'Fault Line', type: 'flash', zone: 'A Long', x: 15, y: 58, radius: 9, durationSec: 3 },
      { t: 20, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Short', x: 26, y: 46, radius: 9, durationSec: 15 },
    ],
  },
  {
    roundNumber: 3,
    targetSite: 'C',
    winnerSide: 'ATK',
    endReason: 'SPIKE_DETONATED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'BONUS',
    atkAvgBank: 4550,
    atkMinBank: 4300,
    defAvgBank: 4700,
    defMinBank: 4300,
    atkLoadoutTotal: 21500,
    defLoadoutTotal: 14100,
    atkUlts: 1,
    defUlts: 1,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 43,
    durationSec: 88,
    calloutSummary: 'Nova5 rifles convert C Long vs C9A bonus; C9A saves two guns for R4.',
    killOrder: [
      { t: 30, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 37, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: 2.0 },
      { t: 39, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 3, weapon: 'Spectre', hs: true, tradedWithinSec: null },
      { t: 54, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 27, side: 'ATK', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'C Long', x: 82, y: 52, radius: 8, durationSec: 2 },
      { t: 28, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Link', x: 66, y: 22, radius: 9, durationSec: 15 },
      { t: 56, side: 'ATK', slot: 2, ability: 'Shock Bolt', type: 'molly', zone: 'C Site', x: 82, y: 25, radius: 7, durationSec: 4, isPostPlant: true },
    ],
  },
  {
    roundNumber: 4,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5200,
    atkMinBank: 4600,
    defAvgBank: 5500,
    defMinBank: 4900,
    atkLoadoutTotal: 21800,
    defLoadoutTotal: 21700,
    atkUlts: 2,
    defUlts: 2,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 47,
    durationSec: 72,
    calloutSummary: 'Nova5 fast A Short split punishes early C9A A Long utility burn.',
    hasEarlyUtilWaste: true,
    killOrder: [
      { t: 38, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 43, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: 3.0 },
      { t: 46, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 57, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 65, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 72, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 7, side: 'DEF', slot: 3, ability: 'Fault Line', type: 'flash', zone: 'A Long', x: 14, y: 62, radius: 9, durationSec: 3 },
      { t: 9, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Long', x: 15, y: 60, radius: 11, durationSec: 4 },
      { t: 35, side: 'ATK', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'A Short', x: 25, y: 42, radius: 8, durationSec: 2 },
      { t: 36, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Link', x: 34, y: 22, radius: 9, durationSec: 15 },
    ],
  },
  {
    roundNumber: 5,
    targetSite: 'B',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'HALF_BUY',
    atkAvgBank: 5600,
    atkMinBank: 5000,
    defAvgBank: 3500,
    defMinBank: 3100,
    atkLoadoutTotal: 21900,
    defLoadoutTotal: 11600,
    atkUlts: 2,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 3,
    plantTimeSec: null,
    durationSec: 59,
    calloutSummary: 'C9A light-buy B Site crossfire + Breach stun steals rifles and resets Nova5.',
    killOrder: [
      { t: 30, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Stinger', hs: true, tradedWithinSec: null },
      { t: 34, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 3, weapon: 'Sheriff', hs: true, tradedWithinSec: 2.0 },
      { t: 36, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 0, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 44, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 51, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 59, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 4, weapon: 'Sheriff', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 27, side: 'DEF', slot: 3, ability: 'Aftershock', type: 'molly', zone: 'Mid Window', x: 50, y: 48, radius: 8, durationSec: 3.5 },
      { t: 28, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Mid Window', x: 50, y: 44, radius: 9, durationSec: 15 },
      { t: 29, side: 'DEF', slot: 4, ability: 'Cyber Cage', type: 'smoke', zone: 'B Site', x: 50, y: 25, radius: 7, durationSec: 7 },
    ],
  },
  {
    roundNumber: 6,
    targetSite: 'C',
    winnerSide: 'DEF',
    endReason: 'TIME_EXPIRED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4650,
    atkMinBank: 4200,
    defAvgBank: 5300,
    defMinBank: 4700,
    atkLoadoutTotal: 21300,
    defLoadoutTotal: 21900,
    atkUlts: 3,
    defUlts: 2,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 100,
    calloutSummary: 'Mire Cypher trip + Kairo Omen smokes stall Garage/C split down to 0:00.',
    killOrder: [
      { t: 46, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 62, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 0, weapon: 'Phantom', hs: true, tradedWithinSec: 2.0 },
      { t: 64, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 84, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 43, side: 'DEF', slot: 4, ability: 'Trapwire', type: 'trap', zone: 'Garage', x: 65, y: 45, radius: 7, durationSec: 20 },
      { t: 58, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Long', x: 84, y: 55, radius: 9, durationSec: 15 },
      { t: 80, side: 'DEF', slot: 3, ability: 'Aftershock', type: 'molly', zone: 'C Long', x: 83, y: 46, radius: 8, durationSec: 3.5 },
    ],
  },
  {
    roundNumber: 7,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'SPIKE_DETONATED',
    atkBuyTier: 'FORCE_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 3450,
    atkMinBank: 3100,
    defAvgBank: 6100,
    defMinBank: 5400,
    atkLoadoutTotal: 15800,
    defLoadoutTotal: 22000,
    atkUlts: 4,
    defUlts: 3,
    atkOrbs: 3,
    defOrbs: 2,
    plantTimeSec: 39,
    durationSec: 84,
    calloutSummary: 'Nova5 force-buy double-ult rush overwhelms A Site and denies retake.',
    hasPostPlantDelay: true,
    killOrder: [
      { t: 29, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 0, weapon: 'Bulldog', hs: true, tradedWithinSec: null },
      { t: 34, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 3, weapon: 'Spectre', hs: false, tradedWithinSec: null },
      { t: 51, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 53, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 66, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 26, side: 'ATK', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'A Site', x: 18, y: 26, radius: 8, durationSec: 2 },
      { t: 27, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Link', x: 34, y: 22, radius: 9, durationSec: 15 },
      { t: 55, side: 'ATK', slot: 2, ability: 'Shock Bolt', type: 'molly', zone: 'A Site', x: 18, y: 25, radius: 7, durationSec: 4, isPostPlant: true },
      { t: 62, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Site', x: 18, y: 25, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 8,
    targetSite: 'C',
    winnerSide: 'DEF',
    endReason: 'SPIKE_DEFUSED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5100,
    atkMinBank: 4600,
    defAvgBank: 5150,
    defMinBank: 4550,
    atkLoadoutTotal: 21500,
    defLoadoutTotal: 21800,
    atkUlts: 2,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 45,
    durationSec: 79,
    calloutSummary: 'Sora 1v2 clutch defuse on C Site after sticky smoke stick.',
    clutchHeroIndex: { side: 'DEF', slot: 2 },
    killOrder: [
      { t: 35, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 41, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 43, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 51, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 1, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 55, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 57, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 3, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 62, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 67, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 71, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 32, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Link', x: 66, y: 22, radius: 9, durationSec: 15 },
      { t: 59, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'C Site', x: 82, y: 25, radius: 11, durationSec: 4, isPostPlant: true },
    ],
  },
  {
    roundNumber: 9,
    targetSite: 'B',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_ECO',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 2450,
    atkMinBank: 2100,
    defAvgBank: 5600,
    defMinBank: 4900,
    atkLoadoutTotal: 3500,
    defLoadoutTotal: 22000,
    atkUlts: 1,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: null,
    durationSec: 50,
    calloutSummary: 'Clean anti-eco sweep at Mid Window preserves C9A full rifles.',
    killOrder: [
      { t: 23, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 28, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 3, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 36, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 43, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 50, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 20, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'Mid Window', x: 50, y: 50, radius: 9, durationSec: 15 },
      { t: 22, side: 'DEF', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'Mid Window', x: 50, y: 49, radius: 8, durationSec: 2 },
    ],
  },
  {
    roundNumber: 10,
    targetSite: 'A',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4750,
    atkMinBank: 4400,
    defAvgBank: 6700,
    defMinBank: 6000,
    atkLoadoutTotal: 21700,
    defLoadoutTotal: 22200,
    atkUlts: 3,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 49,
    durationSec: 73,
    calloutSummary: 'Nova5 slow default draws early C9A smokes, then crushes A Site with double flash.',
    hasEarlyUtilWaste: true,
    killOrder: [
      { t: 41, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 1, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 45, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 47, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 58, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 3, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 66, killerSide: 'ATK', killerSlot: 3, victimSide: 'DEF', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 73, killerSide: 'ATK', killerSlot: 4, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 10, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Long', x: 14, y: 60, radius: 9, durationSec: 15 },
      { t: 12, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'C Long', x: 84, y: 60, radius: 11, durationSec: 4 },
      { t: 38, side: 'ATK', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'A Site', x: 18, y: 25, radius: 8, durationSec: 2 },
      { t: 39, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Link', x: 34, y: 22, radius: 9, durationSec: 15 },
    ],
  },
  {
    roundNumber: 11,
    targetSite: 'C',
    winnerSide: 'DEF',
    endReason: 'SPIKE_DEFUSED',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 5400,
    atkMinBank: 4800,
    defAvgBank: 5500,
    defMinBank: 4900,
    atkLoadoutTotal: 21900,
    defLoadoutTotal: 22100,
    atkUlts: 2,
    defUlts: 3,
    atkOrbs: 2,
    defOrbs: 2,
    plantTimeSec: 44,
    durationSec: 76,
    calloutSummary: 'C9A holds retake utility for C Link pinch and wins 4v4 retake cleanly.',
    killOrder: [
      { t: 34, killerSide: 'ATK', killerSlot: 0, victimSide: 'DEF', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 51, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 55, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 57, killerSide: 'ATK', killerSlot: 1, victimSide: 'DEF', victimSlot: 0, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 62, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 1, weapon: 'Phantom', hs: false, tradedWithinSec: null },
      { t: 66, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 2, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 70, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: false, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 31, side: 'ATK', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Link', x: 66, y: 22, radius: 9, durationSec: 15 },
      { t: 48, side: 'DEF', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'C Site', x: 82, y: 25, radius: 8, durationSec: 2, isPostPlant: true },
      { t: 49, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'C Long', x: 84, y: 45, radius: 11, durationSec: 4, isPostPlant: true },
      { t: 52, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'C Long', x: 84, y: 52, radius: 9, durationSec: 15, isPostPlant: true },
    ],
  },
  {
    roundNumber: 12,
    targetSite: 'A',
    winnerSide: 'DEF',
    endReason: 'ELIMINATION',
    atkBuyTier: 'FULL_BUY',
    defBuyTier: 'FULL_BUY',
    atkAvgBank: 4650,
    atkMinBank: 4200,
    defAvgBank: 6100,
    defMinBank: 5500,
    atkLoadoutTotal: 21700,
    defLoadoutTotal: 22300,
    atkUlts: 3,
    defUlts: 3,
    atkOrbs: 1,
    defOrbs: 1,
    plantTimeSec: null,
    durationSec: 60,
    calloutSummary: 'Half-end A Long aggressive counter-flash locks an 8-4 defense half on Haven.',
    killOrder: [
      { t: 26, killerSide: 'DEF', killerSlot: 0, victimSide: 'ATK', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 31, killerSide: 'DEF', killerSlot: 3, victimSide: 'ATK', victimSlot: 3, weapon: 'Vandal', hs: true, tradedWithinSec: 2.0 },
      { t: 33, killerSide: 'ATK', killerSlot: 2, victimSide: 'DEF', victimSlot: 0, weapon: 'Vandal', hs: true, tradedWithinSec: null },
      { t: 44, killerSide: 'DEF', killerSlot: 1, victimSide: 'ATK', victimSlot: 2, weapon: 'Phantom', hs: true, tradedWithinSec: null },
      { t: 52, killerSide: 'DEF', killerSlot: 2, victimSide: 'ATK', victimSlot: 1, weapon: 'Vandal', hs: false, tradedWithinSec: null },
      { t: 60, killerSide: 'DEF', killerSlot: 4, victimSide: 'ATK', victimSlot: 4, weapon: 'Vandal', hs: true, tradedWithinSec: null },
    ],
    utilPlan: [
      { t: 23, side: 'DEF', slot: 3, ability: 'Flashpoint', type: 'flash', zone: 'A Long', x: 14, y: 60, radius: 8, durationSec: 2 },
      { t: 24, side: 'DEF', slot: 1, ability: 'Dark Cover', type: 'smoke', zone: 'A Short', x: 26, y: 46, radius: 9, durationSec: 15 },
      { t: 41, side: 'DEF', slot: 2, ability: 'Recon Bolt', type: 'recon', zone: 'A Site', x: 18, y: 26, radius: 11, durationSec: 4 },
    ],
  },
];

function buildMapGame(
  gameId: string,
  sequenceNumber: number,
  mapName: MapName,
  teams: [TeamInfo, TeamInfo],
  atkIndex: 0 | 1,
  blueprints: RoundBlueprint[]
): GameMapRecord {
  const atkTeam = teams[atkIndex];
  const defTeam = teams[atkIndex === 0 ? 1 : 0];
  let scoreAtk = 0;
  let scoreDef = 0;
  let lossStreakAtk = 0;
  let lossStreakDef = 0;

  const rounds: RoundRecord[] = blueprints.map((bp) => {
    const enteringLossAtk = lossStreakAtk;
    const enteringLossDef = lossStreakDef;
    if (bp.winnerSide === 'ATK') {
      scoreAtk += 1;
      lossStreakAtk = 0;
      lossStreakDef += 1;
    } else {
      scoreDef += 1;
      lossStreakDef = 0;
      lossStreakAtk += 1;
    }

    return buildRoundFromBlueprint(
      mapName,
      bp,
      atkTeam,
      defTeam,
      enteringLossAtk,
      enteringLossDef,
      scoreAtk,
      scoreDef
    );
  });

  return {
    gameId,
    sequenceNumber,
    mapName,
    teams,
    rounds,
  };
}

let cachedDemoSeries: SeriesData | null = null;

export function createDemoSeries(): SeriesData {
  if (cachedDemoSeries) {
    return cachedDemoSeries;
  }

  const ascentGame = buildMapGame('demo-g1-ascent', 1, 'Ascent', ASCENT_TEAMS, 0, ASCENT_BLUEPRINTS);
  const havenGame = buildMapGame('demo-g2-haven', 2, 'Haven', HAVEN_TEAMS, 1, HAVEN_BLUEPRINTS);

  cachedDemoSeries = {
    seriesId: 'demo-vct-c9a-vs-nv5-2026',
    tournamentName: 'VCT Americas Challengers Showcase (Synthetic Demo)',
    title: 'Cloud9 Academy vs Nova5 Esports — Bo3 Tactical Telemetry',
    startedAt: '2026-11-26T18:00:00Z',
    source: 'SYNTHETIC_DEMO',
    disclaimer: SYNTHETIC_DEMO_DISCLAIMER,
    warnings: [],
    games: [ascentGame, havenGame],
  };

  return cachedDemoSeries;
}
