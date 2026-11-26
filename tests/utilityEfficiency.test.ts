import { describe, expect, it } from 'vitest';
import {
  evaluateUtilityEfficiency,
  generateTimeoutBrief,
} from '../src/analytics/utilityEfficiency';
import { createDemoSeries } from '../src/grid/demoSeries';
import type { PlayerProfile, RoundRecord } from '../src/types/esports';

const TEST_PLAYERS: PlayerProfile[] = [
  { id: 'a1', name: 'Alpha1', agent: 'Jett', role: 'Duelist', teamId: 'atk' },
  { id: 'a2', name: 'Alpha2', agent: 'Omen', role: 'Controller', teamId: 'atk' },
  { id: 'd1', name: 'Def1', agent: 'Sova', role: 'Initiator', teamId: 'def' },
];
const TEST_TAGS = new Map([
  ['atk', 'ATK'],
  ['def', 'DEF'],
]);

function makeControlledRound(overrides: Partial<RoundRecord>): RoundRecord {
  return {
    roundNumber: 1,
    mapName: 'Ascent',
    atkTeamId: 'atk',
    defTeamId: 'def',
    winnerTeamId: 'atk',
    winnerSide: 'ATK',
    endReason: 'ELIMINATION',
    scoreAtkAfter: 1,
    scoreDefAfter: 0,
    durationSec: 65,
    calloutSummary: 'Controlled synthetic test round',
    economy: {
      atk: {
        teamId: 'atk',
        side: 'ATK',
        buyTier: 'FULL_BUY',
        avgBankBeforeBuy: 4800,
        minBankBeforeBuy: 4300,
        totalLoadoutValue: 21500,
        totalNetWorth: 24000,
        lossStreakEntering: 0,
        ultimatesReady: 2,
        orbEquity: 2,
      },
      def: {
        teamId: 'def',
        side: 'DEF',
        buyTier: 'FULL_BUY',
        avgBankBeforeBuy: 4700,
        minBankBeforeBuy: 4200,
        totalLoadoutValue: 21500,
        totalNetWorth: 23500,
        lossStreakEntering: 0,
        ultimatesReady: 2,
        orbEquity: 2,
      },
    },
    frames: [],
    kills: [],
    utilityCasts: [],
    spikeEvents: [],
    ...overrides,
  };
}

describe('utilityEfficiency — Conversion, Early Waste, Post-Plant & Timeout Brief', () => {
  it('scores 100% conversion when exec utility lands within 8s and proximity of a teammate kill', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 34,
          killerId: 'a1',
          victimId: 'd1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 24,
          y: 26,
          victimX: 22,
          victimY: 22,
          tradedWithinSec: null,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u1',
          timestampSec: 30,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Dark Cover',
          type: 'smoke',
          x: 25,
          y: 20,
          radius: 9,
          durationSec: 15,
          siteZone: 'A Site',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.totalCasts).toBe(1);
    expect(report.convertedCasts).toBe(1);
    expect(report.utilityToTradeConversionRate).toBe(100);
    expect(report.wastedEarlyCasts).toBe(0);
  });

  it('scores 0% conversion when utility exceeds the 8-second exec conversion window', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 45,
          killerId: 'a1',
          victimId: 'd1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 24,
          y: 26,
          victimX: 22,
          victimY: 22,
          tradedWithinSec: null,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u1',
          timestampSec: 31,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'FLASH/drive',
          type: 'flash',
          x: 24,
          y: 24,
          radius: 8,
          durationSec: 2,
          siteZone: 'A Site',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.convertedCasts).toBe(0);
    expect(report.utilityToTradeConversionRate).toBe(0);
  });

  it('scores 0% conversion when utility lands across the map outside proximity radius', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 34,
          killerId: 'a1',
          victimId: 'd1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 82,
          y: 22,
          victimX: 80,
          victimY: 20,
          tradedWithinSec: null,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u1',
          timestampSec: 31,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Dark Cover',
          type: 'smoke',
          x: 16,
          y: 65,
          radius: 9,
          durationSec: 15,
          siteZone: 'A Main',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.convertedCasts).toBe(0);
  });

  it('counts a teammate death that is traded within 4s as converted utility', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 33,
          killerId: 'd1',
          victimId: 'a1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 22,
          y: 22,
          victimX: 25,
          victimY: 25,
          tradedWithinSec: 2.0,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u1',
          timestampSec: 30,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Paranoia',
          type: 'flash',
          x: 24,
          y: 24,
          radius: 8,
          durationSec: 2,
          siteZone: 'A Site',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.convertedCasts).toBe(1);
  });

  it('flags opening utility <= 25s with zero follow-up pressure as wasted early utility', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 55,
          killerId: 'a1',
          victimId: 'd1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 22,
          y: 22,
          victimX: 24,
          victimY: 24,
          tradedWithinSec: null,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u-early-waste',
          timestampSec: 10,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Dark Cover',
          type: 'smoke',
          x: 24,
          y: 16,
          radius: 9,
          durationSec: 15,
          siteZone: 'A Heaven',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.wastedEarlyCasts).toBe(1);
    expect(report.wastedEarlyUtilityRate).toBe(100);
  });

  it('does not flag early utility as wasted when a fast exec kill occurs within 12s', () => {
    const round = makeControlledRound({
      kills: [
        {
          id: 'k1',
          timestampSec: 22,
          killerId: 'a1',
          victimId: 'd1',
          assistantIds: [],
          weapon: 'Vandal',
          headshot: true,
          x: 22,
          y: 24,
          victimX: 23,
          victimY: 22,
          tradedWithinSec: null,
          isFirstBlood: true,
        },
      ],
      utilityCasts: [
        {
          id: 'u-fast-hit',
          timestampSec: 18,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Dark Cover',
          type: 'smoke',
          x: 24,
          y: 20,
          radius: 9,
          durationSec: 15,
          siteZone: 'A Site',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.wastedEarlyCasts).toBe(0);
    expect(report.convertedCasts).toBe(1);
  });

  it('computes positive Post-Plant Delay seconds and index for post-plant mollies and smokes', () => {
    const round = makeControlledRound({
      spikeEvents: [
        { type: 'PLANT', timestampSec: 40, playerId: 'a2', site: 'A', x: 22, y: 24 },
      ],
      utilityCasts: [
        {
          id: 'u-pp-molly',
          timestampSec: 52,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Nanoswarm',
          type: 'molly',
          x: 22,
          y: 24,
          radius: 8,
          durationSec: 4.5,
          siteZone: 'A Site',
          isPostPlant: true,
        },
        {
          id: 'u-pp-smoke',
          timestampSec: 60,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Dark Cover',
          type: 'smoke',
          x: 22,
          y: 24,
          radius: 9,
          durationSec: 15,
          siteZone: 'A Site',
          isPostPlant: true,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.totalPostPlantDelaySec).toBeGreaterThan(8);
    expect(report.postPlantDelayIndex).toBeGreaterThan(70);
    expect(report.postPlantDelayIndex).toBeLessThanOrEqual(100);
  });

  it('contributes zero post-plant delay for pre-plant casts', () => {
    const round = makeControlledRound({
      utilityCasts: [
        {
          id: 'u-pre',
          timestampSec: 20,
          playerId: 'a2',
          teamId: 'atk',
          abilityName: 'Nanoswarm',
          type: 'molly',
          x: 22,
          y: 24,
          radius: 8,
          durationSec: 4.5,
          siteZone: 'A Site',
          isPostPlant: false,
        },
      ],
    });

    const report = evaluateUtilityEfficiency([round], TEST_PLAYERS, TEST_TAGS, 'atk');
    expect(report.totalPostPlantDelaySec).toBe(0);
    expect(report.postPlantDelayIndex).toBe(0);
  });

  it('handles empty round array cleanly with zeroed metrics and no NaN', () => {
    const report = evaluateUtilityEfficiency([], TEST_PLAYERS, TEST_TAGS);
    expect(report.totalCasts).toBe(0);
    expect(report.utilityToTradeConversionRate).toBe(0);
    expect(report.wastedEarlyUtilityRate).toBe(0);
    expect(report.postPlantDelayIndex).toBe(0);
  });

  it('detects both real conversion and early utility waste on the 12-round Ascent demo half', () => {
    const series = createDemoSeries();
    const ascent = series.games[0];
    const players = [...ascent.teams[0].players, ...ascent.teams[1].players];
    const tags = new Map(ascent.teams.map((t) => [t.id, t.tag]));

    const report = evaluateUtilityEfficiency(ascent.rounds, players, tags, 'c9a');
    expect(report.totalCasts).toBeGreaterThan(15);
    expect(report.utilityToTradeConversionRate).toBeGreaterThan(30);
    expect(report.wastedEarlyCasts).toBeGreaterThan(0);
    expect(report.totalPostPlantDelaySec).toBeGreaterThan(10);
  });

  it('generates structured 3-call Coach Timeout Briefs across both Ascent and Haven', () => {
    const series = createDemoSeries();

    for (const game of series.games) {
      const players = [...game.teams[0].players, ...game.teams[1].players];
      const tags = new Map(game.teams.map((t) => [t.id, t.tag]));
      const brief = generateTimeoutBrief({
        rounds: game.rounds,
        players,
        teamTagsById: tags,
        focusTeamId: game.teams[0].id,
        teamName: game.teams[0].name,
        opponentName: game.teams[1].name,
        mapName: game.mapName,
      });

      expect(brief.roundsAnalyzed).toBe(12);
      expect(brief.calls).toHaveLength(3);
      expect(brief.calls.map((c) => c.category)).toEqual([
        'TEMPO_DEFAULT',
        'ECONOMY',
        'POST_PLANT_RETAKE',
      ]);
      expect(brief.evidence.length).toBeGreaterThanOrEqual(4);
      expect(brief.mvpSpotlight).not.toBe('N/A');
      expect(brief.adjustmentTarget).not.toBe('N/A');
    }
  });

  it('handles empty rounds gracefully in generateTimeoutBrief', () => {
    const brief = generateTimeoutBrief({
      rounds: [],
      players: TEST_PLAYERS,
      teamTagsById: TEST_TAGS,
      focusTeamId: 'atk',
      teamName: 'Alpha',
      opponentName: 'Beta',
      mapName: 'Ascent',
    });
    expect(brief.roundsAnalyzed).toBe(0);
    expect(brief.calls).toHaveLength(0);
    expect(brief.priorityLevel).toBe('STABLE');
  });
});
