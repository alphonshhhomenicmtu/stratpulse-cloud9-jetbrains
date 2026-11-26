import React from 'react';
import type { RoundWpaAnalysis } from '@core/types/esports';

interface WinProbChartProps {
  analysis: RoundWpaAnalysis;
  durationSec: number;
  currentTimeSec: number;
  onSelectTime: (t: number) => void;
}

export const WinProbChart: React.FC<WinProbChartProps> = ({
  analysis,
  durationSec,
  currentTimeSec,
  onSelectTime,
}) => {
  const width = 560;
  const height = 205;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const safeDur = Math.max(1, durationSec);
  const toX = (t: number) => padL + (Math.min(safeDur, Math.max(0, t)) / safeDur) * plotW;
  const toY = (prob: number) => padT + (1 - Math.min(1, Math.max(0, prob))) * plotH;

  const linePoints = analysis.points
    .map((p) => `${toX(p.timestampSec).toFixed(1)},${toY(p.atkWinProb).toFixed(1)}`)
    .join(' ');

  const areaPath =
    analysis.points.length > 0
      ? `M ${toX(analysis.points[0].timestampSec).toFixed(1)} ${(padT + plotH).toFixed(1)} ` +
        analysis.points
          .map((p) => `L ${toX(p.timestampSec).toFixed(1)} ${toY(p.atkWinProb).toFixed(1)}`)
          .join(' ') +
        ` L ${toX(analysis.points[analysis.points.length - 1].timestampSec).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const cursorX = toX(currentTimeSec);

  return (
    <section className="panel" aria-label="Real-Time Win Probability Curve">
      <div className="panel-header">
        <h2 className="panel-title">
          Win-Probability Curve &amp; WPA Spikes
          <span className="panel-tag">R{analysis.roundNumber}</span>
        </h2>
        {analysis.peakSwing && (
          <span className="mono" style={{ fontSize: '0.73rem', color: '#fbbf24' }}>
            Peak WPA: {analysis.peakSwing.atkDelta >= 0 ? '+' : ''}
            {(analysis.peakSwing.atkDelta * 100).toFixed(1)}% @ {analysis.peakSwing.timestampSec}s
          </span>
        )}
      </div>

      <div
        style={{
          background: '#070d18',
          border: '1px solid rgba(148,163,184,0.16)',
          borderRadius: '11px',
          padding: '6px',
        }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', display: 'block', cursor: 'pointer' }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
            onSelectTime(Number((ratio * safeDur).toFixed(1)));
          }}
          role="img"
          aria-label="Attacker Win Probability curve across round timestamps"
        >
          <defs>
            <linearGradient id="wpa-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.32" />
              <stop offset="50%" stopColor="#00aeef" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={tick === 0.5 ? 'rgba(56,189,248,0.4)' : 'rgba(148,163,184,0.12)'}
                  strokeDasharray={tick === 0.5 ? '4 3' : undefined}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#64748b"
                  fontFamily="monospace"
                >
                  {Math.round(tick * 100)}%
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#wpa-fill)" />}
          {linePoints && (
            <polyline
              points={linePoints}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}

          {/* Playback cursor */}
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={padT + plotH}
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />

          {/* WPA Spike markers */}
          {analysis.swings.map((s, idx) => {
            const cx = toX(s.timestampSec);
            const cy = toY(s.atkProbAfter);
            const isMajor = Math.abs(s.atkDelta) >= 0.14 || s.kind === 'SPIKE_PLANT' || s.kind === 'CLUTCH';
            const fill =
              s.kind === 'SPIKE_PLANT'
                ? '#f59e0b'
                : s.atkDelta >= 0
                  ? '#fb7185'
                  : '#2dd4bf';
            return (
              <g
                key={`sw-${idx}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectTime(s.timestampSec);
                }}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isMajor ? 5 : 3.4}
                  fill={fill}
                  stroke="#060a12"
                  strokeWidth="1.2"
                />
              </g>
            );
          })}

          {/* X-axis timestamps */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const sec = Math.round(safeDur * frac);
            return (
              <text
                key={`xt-${frac}`}
                x={toX(sec)}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
                fontFamily="monospace"
              >
                {sec}s
              </text>
            );
          })}
        </svg>
      </div>

      <div className="swing-list" aria-label="WPA Event Swings">
        {analysis.swings.map((s, idx) => (
          <button
            key={`row-${idx}`}
            type="button"
            className="swing-row"
            onClick={() => onSelectTime(s.timestampSec)}
          >
            <div>
              <span className="mono text-blue" style={{ marginRight: '7px' }}>
                {s.timestampSec}s
              </span>
              <span>{s.label}</span>
              {s.kind === 'FIRST_BLOOD' && (
                <span className="panel-tag" style={{ marginLeft: '6px' }}>
                  FB
                </span>
              )}
              {s.kind === 'CLUTCH' && (
                <span
                  className="panel-tag"
                  style={{
                    marginLeft: '6px',
                    background: 'rgba(245,158,11,0.16)',
                    color: '#fbbf24',
                    borderColor: 'rgba(245,158,11,0.4)',
                  }}
                >
                  CLUTCH
                </span>
              )}
            </div>
            <span className={`swing-delta ${s.atkDelta >= 0 ? 'delta-pos' : 'delta-neg'}`}>
              {s.atkDelta >= 0 ? '+' : ''}
              {(s.atkDelta * 100).toFixed(1)}% ATK
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
