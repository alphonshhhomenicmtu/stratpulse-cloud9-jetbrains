import React, { useEffect, useMemo, useState } from 'react';
import { createDemoSeries } from '@core/grid/demoSeries';
import { GridEsportsClient } from '@core/grid/gridClient';
import { aggregatePlayerWpa, analyzeRoundWpa } from '@core/analytics/winProbModel';
import { evaluateUtilityEfficiency, generateTimeoutBrief } from '@core/analytics/utilityEfficiency';
import type { EcoOptimizerInput, PlayerProfile, RoundRecord } from '@core/types/esports';
import { TacticalMinimap } from './components/TacticalMinimap';
import { WinProbChart } from './components/WinProbChart';
import { EcoCalculatorPanel } from './components/EcoCalculatorPanel';
import { PlayerLeaderboard } from './components/PlayerLeaderboard';
import { TimeoutBriefPanel } from './components/TimeoutBriefPanel';

function buildEcoFromRound(round: RoundRecord, focusTeamId: string): EcoOptimizerInput {
  const focusIsAtk = round.atkTeamId === focusTeamId;
  const us = focusIsAtk ? round.economy.atk : round.economy.def;
  const opp = focusIsAtk ? round.economy.def : round.economy.atk;

  return {
    teamAvgBank: us.avgBankBeforeBuy,
    teamMinBank: us.minBankBeforeBuy,
    lossStreak: us.lossStreakEntering,
    side: us.side,
    roundNumber: round.roundNumber,
    scoreUs: focusIsAtk ? Math.max(0, round.scoreAtkAfter - (round.winnerSide === 'ATK' ? 1 : 0)) : Math.max(0, round.scoreDefAfter - (round.winnerSide === 'DEF' ? 1 : 0)),
    scoreThem: focusIsAtk ? Math.max(0, round.scoreDefAfter - (round.winnerSide === 'DEF' ? 1 : 0)) : Math.max(0, round.scoreAtkAfter - (round.winnerSide === 'ATK' ? 1 : 0)),
    opponentAvgBank: opp.avgBankBeforeBuy,
    opponentLoadoutEstimate: Math.round(opp.totalLoadoutValue / 5),
    opponentLossStreak: opp.lossStreakEntering,
    teamUltimatesReady: us.ultimatesReady,
    teamOrbEquity: us.orbEquity,
    isBonusRound: us.buyTier === 'BONUS',
  };
}

export const App: React.FC = () => {
  const [series, setSeries] = useState(() => createDemoSeries());

  useEffect(() => {
    const seriesId = new URLSearchParams(window.location.search).get('seriesId')?.trim() || undefined;
    const client = new GridEsportsClient();
    let cancelled = false;
    void client.loadSeriesOrDemo(seriesId).then((result) => {
      if (cancelled || result.usedFallbackDemo) return;
      setSeries(result.series);
      setSelectedMapIdx(0);
      setSelectedRoundIdx(0);
      setCurrentTimeSec(0);
      setIsPlaying(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [selectedMapIdx, setSelectedMapIdx] = useState(0);
  const [selectedRoundIdx, setSelectedRoundIdx] = useState(0);
  const [focusTeamId, setFocusTeamId] = useState<string>(series.games[0].teams[0].id);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [leaderboardScope, setLeaderboardScope] = useState<'MAP' | 'SERIES'>('MAP');
  const [briefWindow, setBriefWindow] = useState<'LAST_4' | 'FULL_HALF'>('FULL_HALF');
  const [briefCounter, setBriefCounter] = useState(1);

  const currentGame = series.games[selectedMapIdx] ?? series.games[0];
  const currentRound = currentGame.rounds[selectedRoundIdx] ?? currentGame.rounds[0];

  const [ecoInput, setEcoInput] = useState<EcoOptimizerInput>(() =>
    buildEcoFromRound(series.games[0].rounds[0], series.games[0].teams[0].id)
  );

  // Sync round playback timer when playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentTimeSec((prev) => {
        const next = prev + 0.5 * playbackSpeed;
        if (next >= currentRound.durationSec) {
          setIsPlaying(false);
          return currentRound.durationSec;
        }
        return Number(next.toFixed(1));
      });
    }, 180);
    return () => window.clearInterval(interval);
  }, [isPlaying, playbackSpeed, currentRound.durationSec]);

  const mapPlayers = useMemo<PlayerProfile[]>(
    () => [...currentGame.teams[0].players, ...currentGame.teams[1].players],
    [currentGame]
  );

  const playerLookup = useMemo(
    () => new Map(mapPlayers.map((p) => [p.id, p])),
    [mapPlayers]
  );

  const teamTagsById = useMemo(
    () => new Map(currentGame.teams.map((t) => [t.id, t.tag])),
    [currentGame]
  );

  const roundWpa = useMemo(
    () => analyzeRoundWpa(currentRound, playerLookup),
    [currentRound, playerLookup]
  );

  const allSeriesRounds = useMemo(
    () => series.games.flatMap((g) => g.rounds),
    [series]
  );

  const scopeRounds = leaderboardScope === 'MAP' ? currentGame.rounds : allSeriesRounds;

  const wpaLeaderboard = useMemo(
    () => aggregatePlayerWpa(scopeRounds, mapPlayers, teamTagsById),
    [scopeRounds, mapPlayers, teamTagsById]
  );

  const utilityLeaderboard = useMemo(
    () => evaluateUtilityEfficiency(scopeRounds, mapPlayers, teamTagsById),
    [scopeRounds, mapPlayers, teamTagsById]
  );

  const focusTeam =
    currentGame.teams.find((t) => t.id === focusTeamId) ?? currentGame.teams[0];
  const opponentTeam =
    currentGame.teams.find((t) => t.id !== focusTeam.id) ?? currentGame.teams[1];

  const focusMapUtility = useMemo(
    () => evaluateUtilityEfficiency(currentGame.rounds, mapPlayers, teamTagsById, focusTeam.id),
    [currentGame.rounds, mapPlayers, teamTagsById, focusTeam.id]
  );

  const briefRounds = useMemo(() => {
    if (briefWindow === 'LAST_4') {
      const end = selectedRoundIdx + 1;
      const start = Math.max(0, end - 4);
      return currentGame.rounds.slice(start, end);
    }
    return currentGame.rounds;
  }, [briefWindow, selectedRoundIdx, currentGame.rounds]);

  const timeoutBrief = useMemo(
    () =>
      generateTimeoutBrief({
        rounds: briefRounds,
        players: mapPlayers,
        teamTagsById,
        focusTeamId: focusTeam.id,
        teamName: focusTeam.name,
        opponentName: opponentTeam.name,
        mapName: currentGame.mapName,
      }),
    [briefRounds, mapPlayers, teamTagsById, focusTeam, opponentTeam, currentGame.mapName, briefCounter]
  );

  const selectMap = (idx: number) => {
    setSelectedMapIdx(idx);
    setSelectedRoundIdx(0);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    const nextRound = series.games[idx].rounds[0];
    setEcoInput(buildEcoFromRound(nextRound, focusTeamId));
  };

  const selectRound = (idx: number) => {
    setSelectedRoundIdx(idx);
    setCurrentTimeSec(0);
    setIsPlaying(false);
    setEcoInput(buildEcoFromRound(currentGame.rounds[idx], focusTeamId));
  };

  const stepFrame = (dir: -1 | 1) => {
    setIsPlaying(false);
    const tsList = currentRound.frames.map((f) => f.timestampSec);
    if (dir > 0) {
      const next = tsList.find((t) => t > currentTimeSec + 0.1);
      setCurrentTimeSec(next ?? currentRound.durationSec);
    } else {
      const prevs = tsList.filter((t) => t < currentTimeSec - 0.1);
      setCurrentTimeSec(prevs.length > 0 ? prevs[prevs.length - 1] : 0);
    }
  };

  const focusWinsOnMap = currentGame.rounds.filter((r) => r.winnerTeamId === focusTeam.id).length;
  const oppWinsOnMap = currentGame.rounds.length - focusWinsOnMap;

  const topClutchPlayer = [...wpaLeaderboard]
    .filter((p) => p.teamId === focusTeam.id)
    .sort((a, b) => b.clutchWpa - a.clutchWpa)[0];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
              <path
                d="M4 17h5l3-9 5 15 3-6h8"
                stroke="#00aeef"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="26" cy="17" r="2.4" fill="#f59e0b" />
            </svg>
          </div>
          <div>
            <h1 className="brand-title">StratPulse</h1>
            <div className="brand-sub">
              VALORANT Round-Tempo, Economy EV &amp; Utility-Efficiency Tactical Co-Pilot
            </div>
          </div>
        </div>

        <div className="topbar-controls">
          <span
            className={`provenance-badge ${series.source === 'SYNTHETIC_DEMO' ? 'provenance-demo' : 'provenance-live'}`}
            data-testid="provenance-badge"
          >
            {series.source === 'SYNTHETIC_DEMO' ? 'SYNTHETIC / DEMO REPLAY' : 'GRID LIVE TELEMETRY'}
          </span>

          <div className="segmented" role="group" aria-label="Map Selector">
            {series.games.map((g, idx) => (
              <button
                key={g.gameId}
                type="button"
                className={`seg-btn ${selectedMapIdx === idx ? 'active' : ''}`}
                onClick={() => selectMap(idx)}
                data-testid={`map-btn-${g.mapName.toLowerCase()}`}
              >
                {g.mapName} ({g.rounds.length}R)
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Team Focus Selector">
            {currentGame.teams.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`seg-btn ${focusTeam.id === t.id ? 'active' : ''}`}
                onClick={() => {
                  setFocusTeamId(t.id);
                  setEcoInput(buildEcoFromRound(currentRound, t.id));
                }}
              >
                Focus: {t.tag}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="demo-banner">
        <span>
          <strong>Data Provenance:</strong> {series.disclaimer}
        </span>
        <span className="mono" style={{ fontSize: '0.73rem' }}>
          Series: {series.title} · 24 Total Rounds (Ascent + Haven)
        </span>
      </div>

      <section className="kpi-strip" aria-label="Team Map KPIs">
        <div className="kpi-card">
          <div className="kpi-label">{focusTeam.name} Half Score ({currentGame.mapName})</div>
          <div className="kpi-value text-blue">
            {focusWinsOnMap} - {oppWinsOnMap}
          </div>
          <div className="kpi-sub">
            Side: {currentGame.rounds[0].atkTeamId === focusTeam.id ? 'Attack First Half' : 'Defense First Half'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Utility-to-Trade Conversion</div>
          <div className="kpi-value text-green">
            {focusMapUtility.utilityToTradeConversionRate.toFixed(1)}%
          </div>
          <div className="kpi-sub">
            {focusMapUtility.convertedCasts} / {focusMapUtility.totalCasts} casts converted within 8s
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Wasted Early Utility (&lt;25s)</div>
          <div className={`kpi-value ${focusMapUtility.wastedEarlyUtilityRate >= 20 ? 'text-amber' : 'text-blue'}`}>
            {focusMapUtility.wastedEarlyUtilityRate.toFixed(1)}%
          </div>
          <div className="kpi-sub">
            {focusMapUtility.wastedEarlyCasts} dry early casts · Post-Plant Index {focusMapUtility.postPlantDelayIndex}/100
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Top Clutch WPA ({focusTeam.tag})</div>
          <div className="kpi-value text-amber">
            {topClutchPlayer ? `+${(topClutchPlayer.clutchWpa * 100).toFixed(1)}%` : '0.0%'}
          </div>
          <div className="kpi-sub">
            {topClutchPlayer
              ? `${topClutchPlayer.name} (${topClutchPlayer.agent}) · Net ${(topClutchPlayer.netWpa * 100).toFixed(1)}%`
              : 'No clutch rounds'}
          </div>
        </div>
      </section>

      <nav className="round-strip" aria-label="Round Selector">
        {currentGame.rounds.map((r, idx) => (
          <button
            key={`${currentGame.gameId}-r${r.roundNumber}`}
            type="button"
            className={`round-pill ${r.winnerSide === 'DEF' ? 'win-def' : 'win-atk'} ${selectedRoundIdx === idx ? 'selected' : ''}`}
            onClick={() => selectRound(idx)}
            data-testid={`round-pill-${r.roundNumber}`}
          >
            <div className="round-pill-num">R{r.roundNumber}</div>
            <div className="round-pill-meta">
              {r.winnerSide} · {r.scoreAtkAfter}-{r.scoreDefAfter}
            </div>
            <div className="round-pill-meta" style={{ fontSize: '0.6rem' }}>
              {r.economy.atk.buyTier.replace('_BUY', '').replace('FULL_', '')}
            </div>
          </button>
        ))}
      </nav>

      <div className="main-grid">
        <TacticalMinimap
          round={currentRound}
          currentTimeSec={currentTimeSec}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          playerLookup={playerLookup}
          onTimeChange={(t) => {
            setIsPlaying(false);
            setCurrentTimeSec(t);
          }}
          onTogglePlay={() => {
            if (currentTimeSec >= currentRound.durationSec) {
              setCurrentTimeSec(0);
            }
            setIsPlaying((prev) => !prev);
          }}
          onStepFrame={stepFrame}
          onToggleSpeed={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <WinProbChart
            analysis={roundWpa}
            durationSec={currentRound.durationSec}
            currentTimeSec={currentTimeSec}
            onSelectTime={(t) => {
              setIsPlaying(false);
              setCurrentTimeSec(t);
            }}
          />

          <EcoCalculatorPanel
            value={ecoInput}
            onChange={setEcoInput}
            onSyncCurrentRound={() => setEcoInput(buildEcoFromRound(currentRound, focusTeam.id))}
          />
        </div>
      </div>

      <div className="bottom-grid">
        <PlayerLeaderboard
          wpaRows={wpaLeaderboard}
          utilityRows={utilityLeaderboard.byPlayer}
          scope={leaderboardScope}
          onScopeChange={setLeaderboardScope}
        />

        <TimeoutBriefPanel
          brief={timeoutBrief}
          windowMode={briefWindow}
          onWindowModeChange={setBriefWindow}
          onRegenerate={() => setBriefCounter((c) => c + 1)}
          generatedCount={briefCounter}
        />
      </div>
    </div>
  );
};
