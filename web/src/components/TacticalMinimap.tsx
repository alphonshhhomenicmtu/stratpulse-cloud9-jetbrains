import React from 'react';
import type {
  PlayerFrameState,
  PlayerProfile,
  RoundRecord,
  RoundTimelineFrame,
  UtilityType,
} from '@core/types/esports';
import { getMapLayout } from '@core/grid/mapGeometry';
import { computeRoundWinProbability } from '@core/analytics/winProbModel';

interface TacticalMinimapProps {
  round: RoundRecord;
  currentTimeSec: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2;
  playerLookup: Map<string, PlayerProfile>;
  onTimeChange: (t: number) => void;
  onTogglePlay: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onToggleSpeed: () => void;
}

function interpolateFrame(round: RoundRecord, t: number): RoundTimelineFrame {
  const frames = round.frames;
  if (frames.length === 0) {
    throw new Error('Round has no timeline frames');
  }
  if (t <= frames[0].timestampSec) return frames[0];
  if (t >= frames[frames.length - 1].timestampSec) return frames[frames.length - 1];

  let prev = frames[0];
  let next = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (frames[i].timestampSec <= t && t <= frames[i + 1].timestampSec) {
      prev = frames[i];
      next = frames[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, next.timestampSec - prev.timestampSec);
  const alpha = (t - prev.timestampSec) / span;
  const nextById = new Map(next.players.map((p) => [p.playerId, p]));

  const players: PlayerFrameState[] = prev.players.map((p) => {
    const target = nextById.get(p.playerId) ?? p;
    return {
      ...p,
      x: p.x + (target.x - p.x) * alpha,
      y: p.y + (target.y - p.y) * alpha,
      alive: alpha >= 0.99 ? target.alive : p.alive,
      hp: alpha >= 0.99 ? target.hp : p.hp,
    };
  });

  const spikePlanted = prev.spikePlanted;
  const spikeClockSec =
    spikePlanted && prev.spikeClockSec !== null
      ? Math.max(0, prev.spikeClockSec - (t - prev.timestampSec))
      : null;

  return {
    ...prev,
    timestampSec: t,
    roundClockSec: spikePlanted
      ? prev.roundClockSec
      : Math.max(0, prev.roundClockSec - (t - prev.timestampSec)),
    spikeClockSec,
    siteControl: prev.siteControl + (next.siteControl - prev.siteControl) * alpha,
    players,
  };
}

function utilityColor(type: UtilityType): { fill: string; stroke: string } {
  switch (type) {
    case 'smoke':
      return { fill: 'rgba(148, 163, 184, 0.34)', stroke: '#cbd5e1' };
    case 'flash':
      return { fill: 'rgba(250, 204, 21, 0.28)', stroke: '#facc15' };
    case 'recon':
      return { fill: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8' };
    case 'molly':
      return { fill: 'rgba(249, 115, 22, 0.32)', stroke: '#fb923c' };
    case 'wall':
      return { fill: 'rgba(45, 212, 191, 0.28)', stroke: '#2dd4bf' };
    case 'trap':
      return { fill: 'rgba(167, 139, 250, 0.28)', stroke: '#a78bfa' };
  }
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function formatKeyframeLabel(note?: string): string {
  if (!note) return 'Keyframe';
  if (note.startsWith('Barrier drop')) return 'Barrier Drop';
  if (note.startsWith('Mid-round')) return 'Mid-Round';
  if (note.startsWith('First Blood · ')) {
    const rest = note.replace('First Blood · ', '').replace(' eliminated ', ' > ');
    return `FB: ${rest}`;
  }
  if (note.includes(' eliminated ')) {
    return note.replace(' eliminated ', ' > ');
  }
  return note;
}

export const TacticalMinimap: React.FC<TacticalMinimapProps> = ({
  round,
  currentTimeSec,
  isPlaying,
  playbackSpeed,
  playerLookup,
  onTimeChange,
  onTogglePlay,
  onStepFrame,
  onToggleSpeed,
}) => {
  const layout = getMapLayout(round.mapName);
  const frame = interpolateFrame(round, currentTimeSec);

  let aliveAtk = 0;
  let aliveDef = 0;
  for (const p of frame.players) {
    if (!p.alive) continue;
    const prof = playerLookup.get(p.playerId);
    if (prof?.teamId === round.atkTeamId) aliveAtk += 1;
    else aliveDef += 1;
  }

  const wp =
    frame.phase === 'ENDED'
      ? {
          atkWinProb: round.winnerSide === 'ATK' ? 1 : 0,
          defWinProb: round.winnerSide === 'ATK' ? 0 : 1,
        }
      : computeRoundWinProbability({
          aliveAtk,
          aliveDef,
          spikePlanted: frame.spikePlanted,
          timeRemainingSec: frame.spikePlanted
            ? frame.spikeClockSec ?? 0
            : frame.roundClockSec,
          loadoutDelta: frame.atkLoadoutAlive - frame.defLoadoutAlive,
          siteControl: frame.siteControl,
          defuseHalfDone: frame.defuseHalfDone,
        });

  const activeUtilities = round.utilityCasts.filter(
    (u) => currentTimeSec >= u.timestampSec && currentTimeSec <= u.timestampSec + u.durationSec
  );
  const recentKills = round.kills.filter(
    (k) => currentTimeSec >= k.timestampSec && currentTimeSec <= k.timestampSec + 7
  );

  const loadoutDelta = frame.atkLoadoutAlive - frame.defLoadoutAlive;

  return (
    <section className="panel" aria-label="2D Tactical Minimap">
      <div className="panel-header">
        <h2 className="panel-title">
          2D Tactical Minimap · {round.mapName} R{round.roundNumber}
          <span className="panel-tag">{round.economy.atk.buyTier} vs {round.economy.def.buyTier}</span>
        </h2>
        <span className="mono" style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
          t = {currentTimeSec.toFixed(1)}s / {round.durationSec}s
        </span>
      </div>

      <div className="minimap-hud">
        <div className="hud-box">
          <div className="hud-label">{frame.spikePlanted ? 'Spike Timer' : 'Round Clock'}</div>
          <div className={`hud-val ${frame.spikePlanted ? 'text-amber' : ''}`}>
            {frame.spikePlanted
              ? `SPIKE ${formatClock(frame.spikeClockSec ?? 0)}`
              : formatClock(frame.roundClockSec)}
          </div>
        </div>
        <div className="hud-box">
          <div className="hud-label">Alive Split</div>
          <div className="hud-val">
            <span className="text-atk">{aliveAtk}</span>
            <span style={{ color: '#64748b' }}> v </span>
            <span className="text-def">{aliveDef}</span>
          </div>
        </div>
        <div className="hud-box">
          <div className="hud-label">Loadout Delta</div>
          <div className={`hud-val ${loadoutDelta >= 0 ? 'text-atk' : 'text-def'}`}>
            {loadoutDelta >= 0 ? '+' : '-'}${Math.abs(loadoutDelta).toLocaleString()}
          </div>
        </div>
        <div className="hud-box">
          <div className="hud-label">Site Control</div>
          <div className="hud-val text-blue">
            {frame.siteControl >= 0 ? '+' : ''}
            {(frame.siteControl * 100).toFixed(0)}%
          </div>
        </div>
      </div>

      <div className="winbar-wrap">
        <div className="winbar-labels">
          <span className="text-atk">ATK WIN PROB {(wp.atkWinProb * 100).toFixed(1)}%</span>
          <span className="text-def">DEF WIN PROB {(wp.defWinProb * 100).toFixed(1)}%</span>
        </div>
        <div className="winbar-track">
          <div className="winbar-atk" style={{ width: `${(wp.atkWinProb * 100).toFixed(1)}%` }} />
          <div className="winbar-def" style={{ width: `${(wp.defWinProb * 100).toFixed(1)}%` }} />
        </div>
      </div>

      <div className="minimap-stage">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid meet"
          style={{ width: '100%', height: '100%', display: 'block' }}
          role="img"
          aria-label={`${round.mapName} Round ${round.roundNumber} tactical replay minimap`}
        >
          <defs>
            <pattern id="tac-grid" width="5" height="5" patternUnits="userSpaceOnUse">
              <path
                d="M 5 0 L 0 0 0 5"
                fill="none"
                stroke="rgba(148,163,184,0.07)"
                strokeWidth="0.25"
              />
            </pattern>
          </defs>
          <rect x="0" y="0" width="100" height="100" fill="#060c17" />
          <rect x="0" y="0" width="100" height="100" fill="url(#tac-grid)" />

          {/* Walkable arena bounds */}
          {layout.corridors.map((c, idx) => (
            <rect
              key={`cor-${idx}`}
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              rx="2"
              fill="#0d192b"
              stroke="rgba(56,189,248,0.22)"
              strokeWidth="0.45"
            />
          ))}

          {/* Spawns */}
          <rect
            x={layout.spawns.def.x}
            y={layout.spawns.def.y}
            width={layout.spawns.def.w}
            height={layout.spawns.def.h}
            rx="1.5"
            fill="rgba(20, 184, 166, 0.12)"
            stroke="rgba(20, 184, 166, 0.45)"
            strokeWidth="0.35"
          />
          <text
            x={layout.spawns.def.x + layout.spawns.def.w / 2}
            y={layout.spawns.def.y + layout.spawns.def.h / 2 + 0.9}
            textAnchor="middle"
            fontSize="2.2"
            fill="#5eead4"
            fontFamily="monospace"
          >
            DEF SPAWN
          </text>

          <rect
            x={layout.spawns.atk.x}
            y={layout.spawns.atk.y}
            width={layout.spawns.atk.w}
            height={layout.spawns.atk.h}
            rx="1.5"
            fill="rgba(244, 63, 94, 0.12)"
            stroke="rgba(244, 63, 94, 0.45)"
            strokeWidth="0.35"
          />
          <text
            x={layout.spawns.atk.x + layout.spawns.atk.w / 2}
            y={layout.spawns.atk.y + layout.spawns.atk.h / 2 + 0.9}
            textAnchor="middle"
            fontSize="2.2"
            fill="#fda4af"
            fontFamily="monospace"
          >
            ATK SPAWN
          </text>

          {/* Bombsites */}
          {layout.sites.map((site) => (
            <g key={site.site}>
              <rect
                x={site.x}
                y={site.y}
                width={site.w}
                height={site.h}
                rx="1.6"
                fill="rgba(245, 158, 11, 0.10)"
                stroke="rgba(245, 158, 11, 0.55)"
                strokeDasharray="1.5 1"
                strokeWidth="0.45"
              />
              <text
                x={site.x + site.w / 2}
                y={site.y + site.h / 2 + 1.4}
                textAnchor="middle"
                fontSize="4"
                fontWeight="700"
                fill="rgba(251, 191, 36, 0.42)"
                fontFamily="monospace"
              >
                {site.site}
              </text>
            </g>
          ))}

          {/* Structural walls */}
          {layout.walls.map((w, idx) => (
            <rect
              key={`wall-${idx}`}
              x={w.x}
              y={w.y}
              width={w.w}
              height={w.h}
              rx="1.2"
              fill="#070d18"
              stroke="rgba(148, 163, 184, 0.25)"
              strokeWidth="0.35"
            />
          ))}

          {/* Map callout labels */}
          {layout.callouts.map((c) => (
            <text
              key={c.label}
              x={c.x}
              y={c.y}
              textAnchor="middle"
              fontSize="2.1"
              fill="rgba(148, 163, 184, 0.55)"
              fontFamily="monospace"
            >
              {c.label}
            </text>
          ))}

          {/* Active utility zones */}
          {activeUtilities.map((u) => {
            const style = utilityColor(u.type);
            return (
              <g key={u.id}>
                <circle
                  cx={u.x}
                  cy={u.y}
                  r={u.radius * 0.72}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth="0.45"
                  strokeDasharray={u.type === 'smoke' ? '1.2 0.8' : undefined}
                />
                <text
                  x={u.x}
                  y={u.y - u.radius * 0.72 - 1}
                  textAnchor="middle"
                  fontSize="1.9"
                  fill={style.stroke}
                  fontFamily="monospace"
                >
                  {u.abilityName}
                </text>
              </g>
            );
          })}

          {/* Recent kill tracer lines */}
          {recentKills.map((k) => (
            <g key={k.id}>
              <line
                x1={k.x}
                y1={k.y}
                x2={k.victimX}
                y2={k.victimY}
                stroke="#facc15"
                strokeWidth="0.45"
                strokeDasharray="1.2 0.8"
                opacity="0.85"
              />
              <circle cx={k.victimX} cy={k.victimY} r="1.4" fill="none" stroke="#f43f5e" strokeWidth="0.45" />
            </g>
          ))}

          {/* Planted Spike marker */}
          {frame.spikePlanted && frame.spikeX !== null && frame.spikeY !== null && (
            <g>
              <circle
                cx={frame.spikeX}
                cy={frame.spikeY}
                r="4.2"
                fill="rgba(245, 158, 11, 0.2)"
                stroke="#f59e0b"
                strokeWidth="0.45"
              />
              <polygon
                points={`${frame.spikeX},${frame.spikeY - 2.1} ${frame.spikeX + 2},${frame.spikeY + 1.5} ${frame.spikeX - 2},${frame.spikeY + 1.5}`}
                fill="#fbbf24"
                stroke="#060a12"
                strokeWidth="0.3"
              />
            </g>
          )}

          {/* Players */}
          {frame.players.map((p) => {
            const prof = playerLookup.get(p.playerId);
            const isAtk = prof?.teamId === round.atkTeamId;
            const ringColor = isAtk ? '#f43f5e' : '#14b8a6';
            const fillColor = p.alive ? (isAtk ? '#4c0519' : '#042f2e') : '#0f172a';
            const initial = (prof?.agent ?? 'P').slice(0, 1).toUpperCase();

            return (
              <g key={p.playerId} opacity={p.alive ? 1 : 0.36}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="2.45"
                  fill={fillColor}
                  stroke={p.alive ? ringColor : '#64748b'}
                  strokeWidth="0.6"
                />
                {p.alive ? (
                  <text
                    x={p.x}
                    y={p.y + 0.85}
                    textAnchor="middle"
                    fontSize="2.2"
                    fontWeight="700"
                    fill="#f8fafc"
                    fontFamily="monospace"
                  >
                    {initial}
                  </text>
                ) : (
                  <text
                    x={p.x}
                    y={p.y + 0.85}
                    textAnchor="middle"
                    fontSize="2.4"
                    fontWeight="700"
                    fill="#94a3b8"
                    fontFamily="monospace"
                  >
                    X
                  </text>
                )}
                {p.hasSpike && p.alive && (
                  <circle cx={p.x + 2.2} cy={p.y - 2.2} r="0.95" fill="#fbbf24" />
                )}
                <text
                  x={p.x}
                  y={p.y + 4.4}
                  textAnchor="middle"
                  fontSize="1.95"
                  fill={p.alive ? '#e2e8f0' : '#64748b'}
                  fontFamily="sans-serif"
                >
                  {prof?.name ?? p.playerId}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ fontSize: '0.79rem', color: '#cbd5e1' }}>
        <strong className="text-blue">Round Summary:</strong> {round.calloutSummary}
      </div>

      <div className="scrubber-controls">
        <button
          type="button"
          className="primary-btn"
          onClick={onTogglePlay}
          data-testid="play-pause-btn"
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="secondary-btn" onClick={() => onStepFrame(-1)}>
          Prev Keyframe
        </button>
        <button type="button" className="secondary-btn" onClick={() => onStepFrame(1)}>
          Next Keyframe
        </button>
        <button type="button" className="secondary-btn" onClick={onToggleSpeed}>
          {playbackSpeed}x
        </button>
        <input
          type="range"
          min={0}
          max={round.durationSec}
          step={0.5}
          value={currentTimeSec}
          onChange={(e) => onTimeChange(Number(e.target.value))}
          className="scrubber-slider"
          aria-label="Round timeline scrubber"
          data-testid="round-scrubber"
        />
      </div>

      <div className="keyframe-chips">
        {round.frames.map((f) => (
          <button
            key={`kf-${f.timestampSec}`}
            type="button"
            className={`chip-btn ${Math.abs(currentTimeSec - f.timestampSec) < 0.6 ? 'active' : ''}`}
            onClick={() => onTimeChange(f.timestampSec)}
          >
            {f.timestampSec}s · {formatKeyframeLabel(f.note)}
          </button>
        ))}
      </div>
    </section>
  );
};
