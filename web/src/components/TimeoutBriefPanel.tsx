import React, { useState } from 'react';
import type { CoachTimeoutBrief } from '@core/types/esports';

interface TimeoutBriefPanelProps {
  brief: CoachTimeoutBrief;
  windowMode: 'LAST_4' | 'FULL_HALF';
  onWindowModeChange: (mode: 'LAST_4' | 'FULL_HALF') => void;
  onRegenerate: () => void;
  generatedCount: number;
}

export const TimeoutBriefPanel: React.FC<TimeoutBriefPanelProps> = ({
  brief,
  windowMode,
  onWindowModeChange,
  onRegenerate,
  generatedCount,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const markdown = [
      `# Coach Timeout Brief — ${brief.generatedForTeam} vs ${brief.opponentName} (${brief.mapName})`,
      `Record: ${brief.recordInWindow} (${brief.roundsAnalyzed} rounds) | Priority: ${brief.priorityLevel}`,
      '',
      `## Diagnosis`,
      brief.headline,
      '',
      `## Evidence`,
      ...brief.evidence.map((e) => `- ${e}`),
      '',
      `## Next-Round Calls`,
      ...brief.calls.map((c) => `- [${c.category}] ${c.title}: ${c.detail}`),
      '',
      `MVP Spotlight: ${brief.mvpSpotlight}`,
      `Primary Adjustment: ${brief.adjustmentTarget}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(markdown).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="panel" aria-label="Coach Timeout Brief Generator">
      <div className="panel-header">
        <h2 className="panel-title">
          1-Click Coach Timeout Brief
          <span className={`brief-priority priority-${brief.priorityLevel}`}>
            {brief.priorityLevel} PRIORITY
          </span>
        </h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${windowMode === 'LAST_4' ? 'active' : ''}`}
              onClick={() => onWindowModeChange('LAST_4')}
            >
              Last 4R
            </button>
            <button
              type="button"
              className={`seg-btn ${windowMode === 'FULL_HALF' ? 'active' : ''}`}
              onClick={() => onWindowModeChange('FULL_HALF')}
            >
              Full Half
            </button>
          </div>
          <button
            type="button"
            className="primary-btn"
            onClick={onRegenerate}
            data-testid="generate-brief-btn"
          >
            Refresh 60s Brief
          </button>
          <button type="button" className="secondary-btn" onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy MD'}
          </button>
        </div>
      </div>

      <div className="brief-box" data-testid="timeout-brief-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
          <strong style={{ fontSize: '0.93rem', color: '#f8fafc' }}>{brief.headline}</strong>
          <span className="mono" style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
            {brief.generatedForTeam} ({brief.recordInWindow}) · Brief #{generatedCount}
          </span>
        </div>

        <ul className="evidence-list">
          {brief.evidence.map((line, i) => (
            <li key={`ev-${i}`}>{line}</li>
          ))}
        </ul>

        <div className="brief-calls">
          {brief.calls.map((call, idx) => (
            <div key={`call-${idx}`} className="brief-call-card">
              <div className="brief-call-cat">{call.category.replace(/_/g, ' ')}</div>
              <div className="brief-call-title">{call.title}</div>
              <div className="brief-call-detail">{call.detail}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px', fontSize: '0.78rem' }}>
          <div>
            <strong className="text-green">MVP Spotlight:</strong>{' '}
            <span style={{ color: '#cbd5e1' }}>{brief.mvpSpotlight}</span>
          </div>
          <div>
            <strong className="text-amber">Primary Fix:</strong>{' '}
            <span style={{ color: '#cbd5e1' }}>{brief.adjustmentTarget}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
