import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeRoundWpa } from '../src/analytics/winProbModel';
import { createDemoSeries, SYNTHETIC_DEMO_DISCLAIMER } from '../src/grid/demoSeries';
import {
  GridEsportsClient,
  normalizeGridSeriesStatePayload,
} from '../src/grid/gridClient';
import type { PlayerProfile } from '../src/types/esports';

describe('gridClient & demoSeries — GRID GraphQL Adapter and Synthetic Demo', () => {
  const originalEnvKey = process.env.GRID_API_KEY;

  afterEach(() => {
    if (originalEnvKey === undefined) {
      delete process.env.GRID_API_KEY;
    } else {
      process.env.GRID_API_KEY = originalEnvKey;
    }
  });

  it('provides exactly 24 deterministic demo rounds across Ascent (12) and Haven (12)', () => {
    const series = createDemoSeries();
    expect(series.games).toHaveLength(2);
    expect(series.games[0].mapName).toBe('Ascent');
    expect(series.games[0].rounds).toHaveLength(12);
    expect(series.games[1].mapName).toBe('Haven');
    expect(series.games[1].rounds).toHaveLength(12);
    expect(series.games.flatMap((g) => g.rounds)).toHaveLength(24);
  });

  it('explicitly labels synthetic demo data with SYNTHETIC / DEMO REPLAY disclaimer', () => {
    const series = createDemoSeries();
    expect(series.source).toBe('SYNTHETIC_DEMO');
    expect(series.disclaimer).toBe(SYNTHETIC_DEMO_DISCLAIMER);
    expect(series.disclaimer).toContain('SYNTHETIC / DEMO REPLAY');
  });

  it('guarantees monotonic timestamps and valid [0, 100] coordinates on all 24 demo rounds', () => {
    const series = createDemoSeries();
    for (const game of series.games) {
      const validIds = new Set([
        ...game.teams[0].players.map((p) => p.id),
        ...game.teams[1].players.map((p) => p.id),
      ]);
      for (const round of game.rounds) {
        expect(round.frames.length).toBeGreaterThanOrEqual(4);
        let prevTs = -1;
        for (const frame of round.frames) {
          expect(frame.timestampSec).toBeGreaterThan(prevTs);
          prevTs = frame.timestampSec;
          for (const p of frame.players) {
            expect(validIds.has(p.playerId)).toBe(true);
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(100);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(100);
          }
        }
      }
    }
  });

  it('falls back to SYNTHETIC_DEMO when GRID_API_KEY is absent', async () => {
    delete process.env.GRID_API_KEY;
    const client = new GridEsportsClient();
    expect(client.hasApiKey()).toBe(false);

    const result = await client.loadSeriesOrDemo('2610001');
    expect(result.usedFallbackDemo).toBe(true);
    expect(result.series.source).toBe('SYNTHETIC_DEMO');
    expect(result.reason).toContain('GRID_API_KEY');
  });

  it('sends x-api-key header from config/env and normalizes GRID Series State response', async () => {
    const samplePayload = {
      data: {
        seriesState: {
          id: 'grid-290042',
          startedAt: '2026-11-20T19:00:00Z',
          title: { name: 'VALORANT' },
          games: [
            {
              id: 'g-1',
              sequenceNumber: 1,
              map: { name: 'Ascent' },
              teams: [
                {
                  id: 't-c9',
                  name: 'Cloud9',
                  side: 'ATK',
                  players: [
                    { id: 'p1', name: 'OxyDemo', character: { name: 'Jett' } },
                    { id: 'p2', name: 'CtrlDemo', character: { name: 'Omen' } },
                  ],
                },
                {
                  id: 't-opp',
                  name: 'OpponentX',
                  side: 'DEF',
                  players: [
                    { id: 'p3', name: 'DefA', character: { name: 'Sova' } },
                    { id: 'p4', name: 'DefB', character: { name: 'Killjoy' } },
                  ],
                },
              ],
              segments: [
                {
                  id: 'seg-1',
                  sequenceNumber: 1,
                  finished: true,
                  durationSec: 68,
                  teams: [
                    {
                      id: 't-c9',
                      side: 'attacker',
                      won: true,
                      score: 1,
                      loadoutValue: 4100,
                      netWorth: 4500,
                      players: [
                        { id: 'p1', alive: true, currentHealth: 85, currentArmor: 25, position: { x: 24, y: 26 } },
                        { id: 'p2', alive: true, currentHealth: 100, currentArmor: 25, position: { x: 20, y: 30 } },
                      ],
                    },
                    {
                      id: 't-opp',
                      side: 'defender',
                      won: false,
                      score: 0,
                      loadoutValue: 3900,
                      netWorth: 4100,
                      players: [
                        { id: 'p3', alive: false, currentHealth: 0, currentArmor: 0, position: { x: 25, y: 22 } },
                        { id: 'p4', alive: false, currentHealth: 0, currentArmor: 0, position: { x: 30, y: 20 } },
                      ],
                    },
                  ],
                  objectives: [
                    { id: 'obj-1', type: 'plantSpike', completedAtSec: 36, playerId: 'p2', site: 'A', position: { x: 22, y: 24 } },
                  ],
                  kills: [
                    { id: 'k-1', timestampSec: 29, killerId: 'p1', victimId: 'p3', weapon: 'Ghost', headshot: true, position: { x: 23, y: 25 } },
                    { id: 'k-2', timestampSec: 49, killerId: 'p1', victimId: 'p4', weapon: 'Ghost', headshot: true, position: { x: 22, y: 24 } },
                  ],
                  utilityCasts: [
                    { id: 'u-1', timestampSec: 26, playerId: 'p2', teamId: 't-c9', abilityName: 'Dark Cover', type: 'smoke', durationSec: 15, radius: 9, siteZone: 'A Heaven', position: { x: 26, y: 15 } },
                  ],
                },
              ],
            },
          ],
        },
      },
    };

    const mockFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers['x-api-key']).toBe('test-grid-ephemeral-key');
      return new Response(JSON.stringify(samplePayload), { status: 200 });
    }) as unknown as typeof fetch;

    const client = new GridEsportsClient({
      apiKey: 'test-grid-ephemeral-key',
      fetchImpl: mockFetch,
    });

    const result = await client.loadSeriesOrDemo('grid-290042');
    expect(result.usedFallbackDemo).toBe(false);
    expect(result.series.source).toBe('GRID_LIVE');
    expect(result.series.games[0].rounds).toHaveLength(1);
    expect(result.series.games[0].rounds[0].economy.atk.totalLoadoutValue).toBe(4100);
    expect(result.series.games[0].rounds[0].spikeEvents[0].type).toBe('PLANT');
    expect(result.series.games[0].rounds[0].utilityCasts[0].type).toBe('smoke');
  });

  it('parses recent series list from GRID Central Data GraphQL endpoint', async () => {
    const centralPayload = {
      data: {
        allSeries: {
          edges: [
            {
              node: {
                id: '2689001',
                startTimeScheduled: '2026-11-21T20:00:00Z',
                tournament: { name: 'VCT Americas Kickoff' },
                teams: [
                  { baseInfo: { id: '1', name: 'Cloud9' } },
                  { baseInfo: { id: '2', name: 'Sentinels' } },
                ],
              },
            },
          ],
        },
      },
    };

    const mockFetch = vi.fn(async () => new Response(JSON.stringify(centralPayload), { status: 200 })) as unknown as typeof fetch;
    const client = new GridEsportsClient({
      apiKey: 'ephemeral-test-token',
      fetchImpl: mockFetch,
    });

    const list = await client.fetchRecentValorantSeries('6', 5);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('2689001');
    expect(list[0].teamNames).toEqual(['Cloud9', 'Sentinels']);
  });

  it('falls back safely on HTTP 401/500 without leaking the API key in warnings', async () => {
    const secretVal = 'super-secret-grid-token-999';
    const mockFetch = vi.fn(async () => new Response('Unauthorized', { status: 401 })) as unknown as typeof fetch;
    const client = new GridEsportsClient({
      apiKey: secretVal,
      fetchImpl: mockFetch,
    });

    const res = await client.loadSeriesOrDemo('grid-fail');
    expect(res.usedFallbackDemo).toBe(true);
    expect(res.series.source).toBe('SYNTHETIC_DEMO');
    expect(res.reason).toContain('HTTP 401');
    expect(res.reason).not.toContain(secretVal);
    expect(JSON.stringify(res.series.warnings)).not.toContain(secretVal);
  });

  it('throws clear error on GraphQL errors array from fetchSeriesState', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ errors: [{ message: 'Rate limit exceeded' }] }), {
        status: 200,
      })
    ) as unknown as typeof fetch;

    const client = new GridEsportsClient({
      apiKey: 'ephemeral-key',
      fetchImpl: mockFetch,
    });

    await expect(client.fetchSeriesState('999')).rejects.toThrow('Rate limit exceeded');
  });

  it('normalizes large world coordinates (-10000..10000) into [5, 95] map bounds', () => {
    const payload = {
      seriesState: {
        id: 'world-coord-test',
        games: [
          {
            id: 'g1',
            map: { name: 'Haven' },
            teams: [{ id: 'a', name: 'Alpha', players: [] }, { id: 'b', name: 'Beta', players: [] }],
            segments: [
              {
                sequenceNumber: 1,
                teams: [
                  { id: 'a', side: 'ATK', won: true, score: 1, players: [{ id: 'p1', position: { x: -9500, y: 9800 } }] },
                  { id: 'b', side: 'DEF', won: false, score: 0, players: [{ id: 'p2', position: { x: 15000, y: -15000 } }] },
                ],
                kills: [],
                objectives: [],
                utilityCasts: [],
              },
            ],
          },
        ],
      },
    };

    const normalized = normalizeGridSeriesStatePayload(payload);
    const framePlayers = normalized.games[0].rounds[0].frames[0].players;
    for (const p of framePlayers) {
      expect(p.x).toBeGreaterThanOrEqual(5);
      expect(p.x).toBeLessThanOrEqual(95);
      expect(p.y).toBeGreaterThanOrEqual(5);
      expect(p.y).toBeLessThanOrEqual(95);
    }
  });

  it('tolerates malformed, null, negative, and partial GRID segment fields gracefully', () => {
    const malformed = {
      data: {
        seriesState: {
          id: null,
          games: [
            {
              id: 'g-partial',
              map: { name: 'Split' },
              teams: [null, { id: 't2', name: 'Defenders', players: [null] }],
              segments: [
                null,
                {
                  sequenceNumber: 'not-a-number',
                  durationSec: -40,
                  teams: [
                    { id: 't1', side: 'ATK', won: false, loadoutValue: -999, netWorth: 'bad' },
                    { id: 't2', side: 'DEF', won: true, loadoutValue: null, netWorth: undefined },
                  ],
                  kills: [null, { timestampSec: -5, weapon: null }],
                  objectives: [null, { type: 'defuseSpike', site: 'Z', completedAtSec: 'nan' }],
                  utilityCasts: [null, { abilityName: 'Shock Dart', timestampSec: -2 }],
                },
              ],
            },
          ],
        },
      },
    };

    const normalized = normalizeGridSeriesStatePayload(malformed);
    expect(normalized.games).toHaveLength(1);
    expect(normalized.games[0].mapName).toBe('Ascent');
    expect(normalized.warnings.length).toBeGreaterThanOrEqual(2);
    expect(normalized.games[0].rounds).toHaveLength(1);
    const r = normalized.games[0].rounds[0];
    expect(r.economy.atk.totalLoadoutValue).toBeGreaterThanOrEqual(0);
    expect(r.durationSec).toBeGreaterThanOrEqual(10);
    expect(r.kills).toHaveLength(1);
    expect(r.utilityCasts[0].type).toBe('molly');
  });

  it('throws descriptive error when seriesState root object is missing', () => {
    expect(() => normalizeGridSeriesStatePayload({ data: {} })).toThrow(
      'Invalid GRID payload: missing seriesState object.'
    );
    expect(() => normalizeGridSeriesStatePayload(null)).toThrow(
      'Invalid GRID payload: missing seriesState object.'
    );
  });

  it('picks up GRID_API_KEY strictly from process.env when config.apiKey is omitted', () => {
    process.env.GRID_API_KEY = 'env-provided-ephemeral-key';
    const client = new GridEsportsClient();
    expect(client.hasApiKey()).toBe(true);
  });

  it('derives defuseHalfDone from live GRID bomb state and moves round WPA', () => {
    const teams = [
      {
        id: 't-c9',
        name: 'Cloud9',
        side: 'ATK',
        players: [
          { id: 'p1', name: 'OxyDemo', character: { name: 'Jett' } },
          { id: 'p2', name: 'CtrlDemo', character: { name: 'Omen' } },
        ],
      },
      {
        id: 't-opp',
        name: 'OpponentX',
        side: 'DEF',
        players: [
          { id: 'p3', name: 'DefA', character: { name: 'Sova' } },
          { id: 'p4', name: 'DefB', character: { name: 'Killjoy' } },
        ],
      },
    ];
    const segmentTeams = [
      {
        id: 't-c9',
        side: 'attacker',
        won: false,
        score: 0,
        loadoutValue: 12000,
        netWorth: 14000,
        players: [
          { id: 'p1', alive: true, currentHealth: 100, currentArmor: 50, position: { x: 24, y: 70 } },
          { id: 'p2', alive: true, currentHealth: 100, currentArmor: 25, position: { x: 28, y: 74 } },
        ],
      },
      {
        id: 't-opp',
        side: 'defender',
        won: true,
        score: 1,
        loadoutValue: 11000,
        netWorth: 13000,
        players: [
          { id: 'p3', alive: true, currentHealth: 80, currentArmor: 25, position: { x: 22, y: 24 } },
          { id: 'p4', alive: true, currentHealth: 90, currentArmor: 25, position: { x: 26, y: 20 } },
        ],
      },
    ];

    const seriesFor = (objectives: unknown[], bomb?: Record<string, unknown>) =>
      normalizeGridSeriesStatePayload({
        seriesState: {
          id: 'half-defuse-wpa',
          games: [
            {
              id: 'g-half',
              map: { name: 'Ascent' },
              teams,
              segments: [
                {
                  sequenceNumber: 3,
                  durationSec: 70,
                  teams: segmentTeams,
                  objectives,
                  kills: [],
                  utilityCasts: [],
                  ...(bomb ? { bomb } : {}),
                },
              ],
            },
          ],
        },
      });

    const plain = seriesFor([
      { type: 'plantSpike', completedAtSec: 30, playerId: 'p2', site: 'A', position: { x: 22, y: 24 } },
    ]);
    expect(plain.games[0].rounds[0].frames.every((f) => f.defuseHalfDone === false)).toBe(true);
    expect(plain.games[0].rounds[0].spikeEvents.some((s) => s.type === 'DEFUSE_HALF')).toBe(false);

    const half = seriesFor([
      { type: 'plantSpike', completedAtSec: 30, playerId: 'p2', site: 'A', position: { x: 22, y: 24 } },
      { type: 'defuseHalf', completedAtSec: 40, playerId: 'p3', site: 'A', position: { x: 22, y: 24 } },
      { type: 'defuseSpike', completedAtSec: 44, playerId: 'p3', site: 'A', position: { x: 22, y: 24 } },
    ]);
    const halfRound = half.games[0].rounds[0];
    expect(halfRound.spikeEvents.map((s) => s.type)).toEqual(['PLANT', 'DEFUSE_HALF', 'DEFUSE_COMPLETE']);
    const before = halfRound.frames.find((f) => f.timestampSec === 30);
    const atHalf = halfRound.frames.find((f) => f.timestampSec === 40);
    expect(before?.defuseHalfDone).toBe(false);
    expect(atHalf?.phase).not.toBe('ENDED');
    expect(atHalf?.defuseHalfDone).toBe(true);

    const lookup = new Map<string, PlayerProfile>();
    for (const team of half.games[0].teams) {
      for (const player of team.players) lookup.set(player.id, player);
    }
    const live = analyzeRoundWpa(halfRound, lookup).points.find((p) => p.timestampSec === 40);
    const baselineRound = {
      ...halfRound,
      frames: halfRound.frames.map((frame) =>
        frame.timestampSec === 40 ? { ...frame, defuseHalfDone: false } : frame
      ),
    };
    const baseline = analyzeRoundWpa(baselineRound, lookup).points.find((p) => p.timestampSec === 40);
    expect(live).toBeDefined();
    expect(baseline).toBeDefined();
    expect(live!.atkWinProb).toBeLessThan(baseline!.atkWinProb);

    const fromBomb = seriesFor(
      [{ type: 'plantSpike', completedAtSec: 30, playerId: 'p2', site: 'A' }],
      { defuseHalfDone: true, defuseHalfAtSec: 40, site: 'A', playerId: 'p3' }
    );
    const bombFrame = fromBomb.games[0].rounds[0].frames.find((f) => f.timestampSec === 40);
    expect(bombFrame?.defuseHalfDone).toBe(true);
    const bombBefore = fromBomb.games[0].rounds[0].frames.find((f) => f.timestampSec === 30);
    expect(bombBefore?.defuseHalfDone).toBe(false);
  });
});
