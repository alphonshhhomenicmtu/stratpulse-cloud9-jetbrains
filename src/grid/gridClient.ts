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
import { createDemoSeries } from './demoSeries';

export const DEFAULT_GRID_CENTRAL_DATA_URL =
  'https://api-op.grid.gg/central-data/graphql';
export const DEFAULT_GRID_SERIES_STATE_URL =
  'https://api-op.grid.gg/live-data-feed/series-state/graphql';

export const GRID_CENTRAL_SERIES_QUERY = `
query StratPulseRecentValorantSeries($titleId: ID!, $first: Int!) {
  allSeries(
    filter: { titleId: $titleId }
    first: $first
    orderBy: StartTimeScheduled
    orderDirection: DESC
  ) {
    edges {
      node {
        id
        startTimeScheduled
        tournament {
          name
        }
        teams {
          baseInfo {
            id
            name
          }
        }
      }
    }
  }
}
`;

export const GRID_SERIES_STATE_QUERY = `
query StratPulseSeriesState($seriesId: ID!) {
  seriesState(id: $seriesId) {
    id
    startedAt
    title {
      name
    }
    teams {
      id
      name
    }
    games {
      id
      sequenceNumber
      map {
        name
      }
      teams {
        id
        name
        side
        players {
          id
          name
          character {
            name
          }
        }
      }
      segments {
        id
        sequenceNumber
        type
        finished
        durationSec
        teams {
          id
          name
          side
          won
          score
          loadoutValue
          netWorth
          money
          players {
            id
            name
            alive
            currentHealth
            currentArmor
            loadoutValue
            netWorth
            money
            kills
            deaths
            position {
              x
              y
            }
          }
        }
        objectives {
          id
          type
          completedAtSec
          playerId
          site
          position {
            x
            y
          }
        }
        kills {
          id
          timestampSec
          killerId
          victimId
          weapon
          headshot
          tradedWithinSec
          position {
            x
            y
          }
          victimPosition {
            x
            y
          }
        }
        utilityCasts {
          id
          timestampSec
          playerId
          teamId
          abilityName
          type
          siteZone
          durationSec
          radius
          position {
            x
            y
          }
        }
      }
    }
  }
}
`;

export interface GridClientConfig {
  apiKey?: string;
  centralDataUrl?: string;
  seriesStateUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface GridSeriesSummary {
  id: string;
  tournamentName: string;
  startedAt: string;
  teamNames: string[];
}

export interface GridLoadResult {
  series: SeriesData;
  usedFallbackDemo: boolean;
  reason: string;
}

function asNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asNonNegative(value: unknown, fallback: number): number {
  return Math.max(0, asNumber(value, fallback));
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

/** Fraction in [0, 1], or null when the live field is missing. Accepts 0-1 or 0-100. */
function readUnitProgress(source: Record<string, unknown>): number | null {
  const raw = source.defuseProgress ?? source.progress ?? source.completion ?? source.percentComplete;
  if (raw === undefined || raw === null || typeof raw === 'boolean') return null;
  const n = asNumber(raw, Number.NaN);
  if (!Number.isFinite(n)) return null;
  if (n > 1 && n <= 100) return n / 100;
  if (n >= 0 && n <= 1) return n;
  return null;
}

function isHalfDefuseSignal(source: Record<string, unknown>, objType: string): boolean {
  if (source.half === true || source.defuseHalfDone === true || source.defuseHalf === true || source.halfDefused === true) {
    return true;
  }
  const compact = objType.replace(/[\s_-]+/g, '');
  if (compact.includes('defusehalf') || compact.includes('halfdefuse')) return true;
  if (objType.includes('defuse') && objType.includes('half')) return true;
  const progress = readUnitProgress(source);
  return progress !== null && progress >= 0.5 && progress < 1;
}

function normalizeMapName(raw: unknown, warnings: string[]): MapName {
  const name = asString(raw, 'Ascent').toLowerCase();
  if (name.includes('haven')) return 'Haven';
  if (name.includes('ascent')) return 'Ascent';
  warnings.push(`Unsupported map "${String(raw ?? 'unknown')}" mapped to Ascent tactical grid.`);
  return 'Ascent';
}

function normalizeCoord(raw: unknown, fallback: number): number {
  const n = asNumber(raw, fallback);
  if (n >= 0 && n <= 100) return Number(n.toFixed(1));
  // Normalize large world coordinates (e.g. -10000..10000) into [5, 95]
  const scaled = ((n + 10000) / 20000) * 90 + 5;
  return Number(Math.min(95, Math.max(5, scaled)).toFixed(1));
}

function normalizeSide(raw: unknown, fallback: Side): Side {
  const s = asString(raw, '').toUpperCase();
  if (s.startsWith('ATK') || s.startsWith('ATT')) return 'ATK';
  if (s.startsWith('DEF')) return 'DEF';
  return fallback;
}

function normalizeUtilityType(raw: unknown): UtilityType {
  const s = asString(raw, '').toLowerCase();
  if (s.includes('molly') || s.includes('swarm') || s.includes('frag') || s.includes('shock') || s.includes('aftershock')) return 'molly';
  if (s.includes('smoke') || s.includes('cover') || s.includes('cage') || s.includes('cloudburst')) return 'smoke';
  if (s.includes('flash') || s.includes('blind') || s.includes('stun') || s.includes('fault')) return 'flash';
  if (s.includes('recon') || s.includes('scan') || s.includes('dart') || s.includes('zero')) return 'recon';
  if (s.includes('wall') || s.includes('barrier')) return 'wall';
  return 'trap';
}

function inferBuyTier(roundNumber: number, avgLoadout: number): BuyTier {
  if (roundNumber === 1 || roundNumber === 13) return 'PISTOL';
  if (avgLoadout < 1100) return 'FULL_ECO';
  if (avgLoadout < 2400) return 'HALF_BUY';
  if (avgLoadout < 3600) return 'FORCE_BUY';
  return 'FULL_BUY';
}

/**
 * Resiliently normalizes a raw GRID Series State GraphQL JSON response into
 * StratPulse's typed SeriesData structure. Tolerates missing fields, null arrays,
 * negative numbers, and partial segments while recording non-fatal warnings.
 */
export function normalizeGridSeriesStatePayload(payload: unknown): SeriesData {
  const warnings: string[] = [];
  const root =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const dataNode =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;
  const seriesState =
    dataNode.seriesState && typeof dataNode.seriesState === 'object'
      ? (dataNode.seriesState as Record<string, unknown>)
      : null;

  if (!seriesState) {
    throw new Error('Invalid GRID payload: missing seriesState object.');
  }

  const seriesId = asString(seriesState.id, 'grid-series-unknown');
  const startedAt = asString(seriesState.startedAt, new Date().toISOString());
  const titleObj =
    seriesState.title && typeof seriesState.title === 'object'
      ? (seriesState.title as Record<string, unknown>)
      : {};
  const titleName = asString(titleObj.name, 'VALORANT');

  const rawGames = Array.isArray(seriesState.games) ? seriesState.games : [];
  if (rawGames.length === 0) {
    warnings.push('GRID seriesState contained 0 games.');
  }

  const games: GameMapRecord[] = rawGames.map((rawGameObj, gameIdx) => {
    const rawGame =
      rawGameObj && typeof rawGameObj === 'object'
        ? (rawGameObj as Record<string, unknown>)
        : {};
    const gameId = asString(rawGame.id, `${seriesId}-game-${gameIdx + 1}`);
    const sequenceNumber = Math.max(1, Math.floor(asNumber(rawGame.sequenceNumber, gameIdx + 1)));
    const mapObj =
      rawGame.map && typeof rawGame.map === 'object'
        ? (rawGame.map as Record<string, unknown>)
        : {};
    const mapName = normalizeMapName(mapObj.name, warnings);

    const rawTeams = Array.isArray(rawGame.teams) ? rawGame.teams : [];
    const buildTeamInfo = (rawTeamObj: unknown, idx: 0 | 1): TeamInfo => {
      const rt =
        rawTeamObj && typeof rawTeamObj === 'object'
          ? (rawTeamObj as Record<string, unknown>)
          : {};
      const teamId = asString(rt.id, `team-${idx + 1}`);
      const teamName = asString(rt.name, idx === 0 ? 'Team Alpha' : 'Team Bravo');
      const tag = teamName
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() || `T${idx + 1}`;
      const rawPlayers = Array.isArray(rt.players) ? rt.players : [];
      const players: PlayerProfile[] = rawPlayers.map((rpObj, pIdx) => {
        const rp =
          rpObj && typeof rpObj === 'object' ? (rpObj as Record<string, unknown>) : {};
        const charObj =
          rp.character && typeof rp.character === 'object'
            ? (rp.character as Record<string, unknown>)
            : {};
        return {
          id: asString(rp.id, `${teamId}-p${pIdx + 1}`),
          name: asString(rp.name, `Player ${pIdx + 1}`),
          agent: asString(charObj.name, 'Agent'),
          role: pIdx === 0 ? 'Duelist' : pIdx === 1 ? 'Controller' : pIdx === 4 ? 'Sentinel' : 'Initiator',
          teamId,
        };
      });
      return {
        id: teamId,
        name: teamName,
        tag,
        accentColor: idx === 0 ? '#00aeef' : '#f43f5e',
        players,
      };
    };

    const teamA = buildTeamInfo(rawTeams[0], 0);
    const teamB = buildTeamInfo(rawTeams[1], 1);
    const teams: [TeamInfo, TeamInfo] = [teamA, teamB];
    const allPlayersById = new Map<string, PlayerProfile>(
      [...teamA.players, ...teamB.players].map((p) => [p.id, p])
    );

    const rawSegments = Array.isArray(rawGame.segments) ? rawGame.segments : [];
    let lossStreakAtk = 0;
    let lossStreakDef = 0;

    const rounds: RoundRecord[] = rawSegments
      .filter((segObj) => {
        if (!segObj || typeof segObj !== 'object') {
          warnings.push(`Skipped non-object segment in game ${gameId}.`);
          return false;
        }
        return true;
      })
      .map((segObj, segIdx) => {
        const seg = segObj as Record<string, unknown>;
        const roundNumber = Math.max(1, Math.floor(asNumber(seg.sequenceNumber, segIdx + 1)));
        const durationSec = Math.max(10, asNumber(seg.durationSec, 72));
        const segTeams = Array.isArray(seg.teams) ? seg.teams : [];

        const rawTeam0 =
          segTeams[0] && typeof segTeams[0] === 'object'
            ? (segTeams[0] as Record<string, unknown>)
            : {};
        const rawTeam1 =
          segTeams[1] && typeof segTeams[1] === 'object'
            ? (segTeams[1] as Record<string, unknown>)
            : {};

        const side0 = normalizeSide(rawTeam0.side, 'ATK');
        const atkRaw = side0 === 'ATK' ? rawTeam0 : rawTeam1;
        const defRaw = side0 === 'ATK' ? rawTeam1 : rawTeam0;

        const atkTeamId = asString(atkRaw.id, teamA.id);
        const defTeamId = asString(defRaw.id, teamB.id);

        const atkWon = Boolean(atkRaw.won);
        const winnerSide: Side = atkWon ? 'ATK' : 'DEF';
        const winnerTeamId = winnerSide === 'ATK' ? atkTeamId : defTeamId;

        const enteringLossAtk = lossStreakAtk;
        const enteringLossDef = lossStreakDef;
        if (winnerSide === 'ATK') {
          lossStreakAtk = 0;
          lossStreakDef += 1;
        } else {
          lossStreakDef = 0;
          lossStreakAtk += 1;
        }

        const atkLoadout = asNonNegative(atkRaw.loadoutValue, 18000);
        const defLoadout = asNonNegative(defRaw.loadoutValue, 18000);
        const atkNetWorth = asNonNegative(atkRaw.netWorth, Math.max(atkLoadout, 20000));
        const defNetWorth = asNonNegative(defRaw.netWorth, Math.max(defLoadout, 20000));

        // Normalize objectives (spike plant / defuse / detonate)
        const rawObjectives = Array.isArray(seg.objectives) ? seg.objectives : [];
        const spikeEvents: SpikeEvent[] = [];
        for (const objItem of rawObjectives) {
          if (!objItem || typeof objItem !== 'object') continue;
          const obj = objItem as Record<string, unknown>;
          const objType = asString(obj.type, '').toLowerCase();
          const pos =
            obj.position && typeof obj.position === 'object'
              ? (obj.position as Record<string, unknown>)
              : {};
          const siteRaw = asString(obj.site, 'A').toUpperCase();
          const site: 'A' | 'B' | 'C' = siteRaw === 'B' ? 'B' : siteRaw === 'C' ? 'C' : 'A';
          const ts = asNonNegative(obj.completedAtSec, 42);
          const pid = asString(obj.playerId, teamA.players[0]?.id ?? `${atkTeamId}-p1`);

          if (objType.includes('plant')) {
            spikeEvents.push({
              type: 'PLANT',
              timestampSec: ts,
              playerId: pid,
              site,
              x: normalizeCoord(pos.x, site === 'A' ? 22 : site === 'B' ? 55 : 80),
              y: normalizeCoord(pos.y, 24),
            });
          } else if (isHalfDefuseSignal(obj, objType)) {
            spikeEvents.push({
              type: 'DEFUSE_HALF',
              timestampSec: ts,
              playerId: pid,
              site,
              x: normalizeCoord(pos.x, site === 'A' ? 22 : site === 'B' ? 55 : 80),
              y: normalizeCoord(pos.y, 24),
            });
          } else if (objType.includes('defuse')) {
            spikeEvents.push({
              type: 'DEFUSE_COMPLETE',
              timestampSec: ts,
              playerId: pid,
              site,
              x: normalizeCoord(pos.x, site === 'A' ? 22 : site === 'B' ? 55 : 80),
              y: normalizeCoord(pos.y, 24),
            });
          } else if (objType.includes('detonate') || objType.includes('explode')) {
            spikeEvents.push({
              type: 'DETONATE',
              timestampSec: ts,
              playerId: pid,
              site,
              x: normalizeCoord(pos.x, site === 'A' ? 22 : site === 'B' ? 55 : 80),
              y: normalizeCoord(pos.y, 24),
            });
          }
        }
        spikeEvents.sort((a, b) => a.timestampSec - b.timestampSec);

        // Segment-level bomb/defuse state. Absent or untimed fields stay false.
        if (!spikeEvents.some((s) => s.type === 'DEFUSE_HALF')) {
          const bombRaw = seg.spike ?? seg.bomb ?? seg.bombState ?? seg.spikeState;
          if (bombRaw && typeof bombRaw === 'object') {
            const bomb = bombRaw as Record<string, unknown>;
            const bombType = asString(bomb.type ?? bomb.state ?? bomb.status, '').toLowerCase();
            if (isHalfDefuseSignal(bomb, bombType)) {
              const timed = bomb.defuseHalfAtSec ?? bomb.halfAtSec ?? bomb.defuseStartedAtSec ?? bomb.completedAtSec;
              if (timed !== undefined && timed !== null) {
                const siteRaw = asString(bomb.site, 'A').toUpperCase();
                const site: 'A' | 'B' | 'C' = siteRaw === 'B' ? 'B' : siteRaw === 'C' ? 'C' : 'A';
                const pos =
                  bomb.position && typeof bomb.position === 'object'
                    ? (bomb.position as Record<string, unknown>)
                    : {};
                spikeEvents.push({
                  type: 'DEFUSE_HALF',
                  timestampSec: asNonNegative(timed, 0),
                  playerId: asString(bomb.playerId, teamA.players[0]?.id ?? `${atkTeamId}-p1`),
                  site,
                  x: normalizeCoord(pos.x, site === 'A' ? 22 : site === 'B' ? 55 : 80),
                  y: normalizeCoord(pos.y, 24),
                });
                spikeEvents.sort((a, b) => a.timestampSec - b.timestampSec);
              }
            }
          }
        }

        // Normalize kills
        const rawKills = Array.isArray(seg.kills) ? seg.kills : [];
        const kills: KillEvent[] = rawKills
          .filter((k) => k && typeof k === 'object')
          .map((kObj, kIdx) => {
            const k = kObj as Record<string, unknown>;
            const pos =
              k.position && typeof k.position === 'object'
                ? (k.position as Record<string, unknown>)
                : {};
            const vPos =
              k.victimPosition && typeof k.victimPosition === 'object'
                ? (k.victimPosition as Record<string, unknown>)
                : pos;
            const traded =
              k.tradedWithinSec === null || k.tradedWithinSec === undefined
                ? null
                : asNonNegative(k.tradedWithinSec, 0);

            return {
              id: asString(k.id, `r${roundNumber}-k${kIdx + 1}`),
              timestampSec: asNonNegative(k.timestampSec, 25 + kIdx * 6),
              killerId: asString(k.killerId, `${atkTeamId}-p1`),
              victimId: asString(k.victimId, `${defTeamId}-p1`),
              assistantIds: [],
              weapon: asString(k.weapon, 'Vandal'),
              headshot: Boolean(k.headshot),
              x: normalizeCoord(pos.x, 40),
              y: normalizeCoord(pos.y, 40),
              victimX: normalizeCoord(vPos.x, 44),
              victimY: normalizeCoord(vPos.y, 38),
              tradedWithinSec: traded,
              isFirstBlood: false,
            };
          })
          .sort((a, b) => a.timestampSec - b.timestampSec);

        if (kills.length > 0) {
          kills[0].isFirstBlood = true;
        }

        const plantEvent = spikeEvents.find((s) => s.type === 'PLANT') ?? null;

        // Normalize utility casts
        const rawUtils = Array.isArray(seg.utilityCasts) ? seg.utilityCasts : [];
        const utilityCasts: UtilityCastEvent[] = rawUtils
          .filter((u) => u && typeof u === 'object')
          .map((uObj, uIdx) => {
            const u = uObj as Record<string, unknown>;
            const pos =
              u.position && typeof u.position === 'object'
                ? (u.position as Record<string, unknown>)
                : {};
            const pid = asString(u.playerId, `${atkTeamId}-p1`);
            const resolvedTeamId = asString(
              u.teamId,
              allPlayersById.get(pid)?.teamId ?? atkTeamId
            );
            const ts = asNonNegative(u.timestampSec, 20 + uIdx * 5);
            return {
              id: asString(u.id, `r${roundNumber}-u${uIdx + 1}`),
              timestampSec: ts,
              playerId: pid,
              teamId: resolvedTeamId,
              abilityName: asString(u.abilityName, 'Utility'),
              type: normalizeUtilityType(u.type ?? u.abilityName),
              x: normalizeCoord(pos.x, 35),
              y: normalizeCoord(pos.y, 35),
              radius: Math.max(4, Math.min(16, asNumber(u.radius, 9))),
              durationSec: Math.max(1, asNumber(u.durationSec, 6)),
              siteZone: asString(u.siteZone, 'Mid'),
              isPostPlant: plantEvent !== null && ts >= plantEvent.timestampSec,
            };
          });

        let endReason: RoundEndReason = 'ELIMINATION';
        if (spikeEvents.some((s) => s.type === 'DEFUSE_COMPLETE')) {
          endReason = 'SPIKE_DEFUSED';
        } else if (spikeEvents.some((s) => s.type === 'DETONATE')) {
          endReason = 'SPIKE_DETONATED';
        }

        // Build start + event + end frames from segment player states
        const extractPlayers = (rawTeam: Record<string, unknown>, fallbackTeam: TeamInfo): PlayerFrameState[] => {
          const list = Array.isArray(rawTeam.players) ? rawTeam.players : [];
          if (list.length === 0) {
            return fallbackTeam.players.map((p, idx) => ({
              playerId: p.id,
              x: 20 + idx * 14,
              y: fallbackTeam.id === atkTeamId ? 82 : 16,
              alive: true,
              hp: 100,
              armor: 50,
              weapon: 'Vandal',
              hasSpike: idx === 1 && fallbackTeam.id === atkTeamId,
              ultPoints: 3,
              ultMax: 7,
            }));
          }
          return list.map((rpObj, idx) => {
            const rp =
              rpObj && typeof rpObj === 'object' ? (rpObj as Record<string, unknown>) : {};
            const pos =
              rp.position && typeof rp.position === 'object'
                ? (rp.position as Record<string, unknown>)
                : {};
            return {
              playerId: asString(rp.id, `${fallbackTeam.id}-p${idx + 1}`),
              x: normalizeCoord(pos.x, 22 + idx * 13),
              y: normalizeCoord(pos.y, fallbackTeam.id === atkTeamId ? 76 : 22),
              alive: rp.alive === undefined ? true : Boolean(rp.alive),
              hp: Math.min(100, asNonNegative(rp.currentHealth, 100)),
              armor: Math.min(50, asNonNegative(rp.currentArmor, 50)),
              weapon: 'Vandal',
              hasSpike: false,
              ultPoints: 3,
              ultMax: 7,
            };
          });
        };

        const endPlayers = [
          ...extractPlayers(atkRaw, atkTeamId === teamA.id ? teamA : teamB),
          ...extractPlayers(defRaw, defTeamId === teamB.id ? teamB : teamA),
        ];

        const frameTimestamps = Array.from(
          new Set<number>([
            0,
            ...kills.map((k) => k.timestampSec),
            ...spikeEvents.map((s) => s.timestampSec),
            durationSec,
          ])
        ).sort((a, b) => a - b);

        const frames: RoundTimelineFrame[] = frameTimestamps.map((ts, idx) => {
          const isEnd = idx === frameTimestamps.length - 1;
          const planted = plantEvent !== null && ts >= plantEvent.timestampSec;
          const deadAtTs = new Set(kills.filter((k) => k.timestampSec <= ts).map((k) => k.victimId));
          const players = endPlayers.map((ep) => ({
            ...ep,
            alive: isEnd ? ep.alive && !deadAtTs.has(ep.playerId) : !deadAtTs.has(ep.playerId),
            hp: deadAtTs.has(ep.playerId) ? 0 : ep.hp > 0 ? ep.hp : 100,
          }));
          return {
            timestampSec: ts,
            phase: isEnd ? 'ENDED' : planted ? 'POST_PLANT' : 'PRE_PLANT',
            roundClockSec: planted
              ? Math.max(0, 100 - (plantEvent?.timestampSec ?? ts))
              : Math.max(0, 100 - ts),
            spikeClockSec: planted ? Math.max(0, 45 - (ts - (plantEvent?.timestampSec ?? ts))) : null,
            spikePlanted: planted,
            spikeSite: planted ? plantEvent?.site ?? 'A' : null,
            spikeX: planted ? plantEvent?.x ?? 22 : null,
            spikeY: planted ? plantEvent?.y ?? 24 : null,
            defuseHalfDone: spikeEvents.some(
              (s) => s.type === 'DEFUSE_HALF' && ts >= s.timestampSec
            ),
            siteControl: planted ? 0.45 : -0.15,
            atkLoadoutAlive: atkLoadout,
            defLoadoutAlive: defLoadout,
            players,
            note: isEnd ? `Round ${roundNumber} complete (${winnerSide} win)` : `t=${ts}s`,
          };
        });

        return {
          roundNumber,
          mapName,
          atkTeamId,
          defTeamId,
          winnerTeamId,
          winnerSide,
          endReason,
          scoreAtkAfter: Math.floor(asNonNegative(atkRaw.score, 0)),
          scoreDefAfter: Math.floor(asNonNegative(defRaw.score, 0)),
          durationSec,
          calloutSummary: `GRID Segment #${roundNumber} (${winnerSide} win via ${endReason.toLowerCase().replace('_', ' ')}).`,
          economy: {
            atk: {
              teamId: atkTeamId,
              side: 'ATK',
              buyTier: inferBuyTier(roundNumber, atkLoadout / 5),
              avgBankBeforeBuy: Math.round(atkNetWorth / 5),
              minBankBeforeBuy: Math.round((atkNetWorth / 5) * 0.85),
              totalLoadoutValue: atkLoadout,
              totalNetWorth: atkNetWorth,
              lossStreakEntering: enteringLossAtk,
              ultimatesReady: 2,
              orbEquity: 2,
            },
            def: {
              teamId: defTeamId,
              side: 'DEF',
              buyTier: inferBuyTier(roundNumber, defLoadout / 5),
              avgBankBeforeBuy: Math.round(defNetWorth / 5),
              minBankBeforeBuy: Math.round((defNetWorth / 5) * 0.85),
              totalLoadoutValue: defLoadout,
              totalNetWorth: defNetWorth,
              lossStreakEntering: enteringLossDef,
              ultimatesReady: 2,
              orbEquity: 2,
            },
          },
          frames,
          kills,
          utilityCasts,
          spikeEvents,
        };
      });

    return {
      gameId,
      sequenceNumber,
      mapName,
      teams,
      rounds,
    };
  });

  return {
    seriesId,
    tournamentName: `${titleName} · GRID Live Series State`,
    title: `${games[0]?.teams[0].name ?? 'Team A'} vs ${games[0]?.teams[1].name ?? 'Team B'}`,
    startedAt,
    source: 'GRID_LIVE',
    disclaimer: 'LIVE GRID TELEMETRY — Normalized from GRID Series State GraphQL.',
    warnings,
    games,
  };
}

function readEnv(key: string): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    const val = process.env[key];
    return val && val.trim().length > 0 ? val.trim() : undefined;
  }
  return undefined;
}

export class GridEsportsClient {
  private readonly apiKey: string | undefined;
  private readonly centralDataUrl: string;
  private readonly seriesStateUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: GridClientConfig = {}) {
    // API key is read strictly from runtime config or GRID_API_KEY env var; never hardcoded.
    this.apiKey = config.apiKey?.trim() || readEnv('GRID_API_KEY');
    this.centralDataUrl =
      config.centralDataUrl ||
      readEnv('GRID_CENTRAL_DATA_URL') ||
      DEFAULT_GRID_CENTRAL_DATA_URL;
    this.seriesStateUrl =
      config.seriesStateUrl ||
      readEnv('GRID_SERIES_STATE_URL') ||
      DEFAULT_GRID_SERIES_STATE_URL;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch;
  }

  public hasApiKey(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  private async executeGraphQL<T>(
    endpoint: string,
    query: string,
    variables: Record<string, unknown>
  ): Promise<T> {
    if (!this.apiKey) {
      throw new Error('GRID_API_KEY is not configured in environment.');
    }
    if (typeof this.fetchImpl !== 'function') {
      throw new Error('Fetch implementation is unavailable in this runtime.');
    }

    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new Error(`GRID GraphQL request failed with HTTP ${response.status}.`);
    }

    const json = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      const msg = json.errors.map((e) => e.message ?? 'Unknown GraphQL error').join('; ');
      throw new Error(`GRID GraphQL error: ${msg}`);
    }
    return json as unknown as T;
  }

  public async fetchRecentValorantSeries(
    titleId = '6',
    first = 10
  ): Promise<GridSeriesSummary[]> {
    const raw = await this.executeGraphQL<{
      data?: {
        allSeries?: {
          edges?: Array<{
            node?: {
              id?: string;
              startTimeScheduled?: string;
              tournament?: { name?: string };
              teams?: Array<{ baseInfo?: { name?: string } }>;
            };
          }>;
        };
      };
    }>(this.centralDataUrl, GRID_CENTRAL_SERIES_QUERY, { titleId, first });

    const edges = raw?.data?.allSeries?.edges ?? [];
    return edges
      .map((e) => e.node)
      .filter((n): n is NonNullable<typeof n> => Boolean(n && n.id))
      .map((node) => ({
        id: String(node.id),
        tournamentName: node.tournament?.name ?? 'GRID Tournament',
        startedAt: node.startTimeScheduled ?? '',
        teamNames: (node.teams ?? [])
          .map((t) => t.baseInfo?.name)
          .filter((name): name is string => Boolean(name)),
      }));
  }

  public async fetchSeriesState(seriesId: string): Promise<SeriesData> {
    const payload = await this.executeGraphQL<unknown>(
      this.seriesStateUrl,
      GRID_SERIES_STATE_QUERY,
      { seriesId }
    );
    return normalizeGridSeriesStatePayload(payload);
  }

  /**
   * Loads live GRID telemetry when GRID_API_KEY and a seriesId are available;
   * otherwise falls back cleanly to StratPulse's clearly-labeled 24-round
   * SYNTHETIC / DEMO REPLAY dataset.
   */
  public async loadSeriesOrDemo(seriesId?: string): Promise<GridLoadResult> {
    if (!this.hasApiKey() || !seriesId) {
      return {
        series: createDemoSeries(),
        usedFallbackDemo: true,
        reason: !this.hasApiKey()
          ? 'GRID_API_KEY not configured; loaded deterministic 24-round SYNTHETIC / DEMO REPLAY.'
          : 'No GRID seriesId specified; loaded deterministic 24-round SYNTHETIC / DEMO REPLAY.',
      };
    }

    try {
      const liveSeries = await this.fetchSeriesState(seriesId);
      return {
        series: liveSeries,
        usedFallbackDemo: false,
        reason: `Loaded live GRID series ${seriesId}.`,
      };
    } catch (err) {
      const safeMessage =
        err instanceof Error ? err.message : 'Unexpected GRID fetch failure.';
      const demo = createDemoSeries();
      return {
        series: {
          ...demo,
          warnings: [...demo.warnings, `GRID live fetch fallback: ${safeMessage}`],
        },
        usedFallbackDemo: true,
        reason: `Fallback to SYNTHETIC / DEMO REPLAY (${safeMessage})`,
      };
    }
  }
}
