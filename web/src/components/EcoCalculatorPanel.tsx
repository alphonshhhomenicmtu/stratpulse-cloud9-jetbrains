import React, { useMemo } from 'react';
import type { EcoOptimizerInput } from '@core/types/esports';
import { evaluateEconomyDecision } from '@core/analytics/ecoOptimizer';

interface EcoCalculatorPanelProps {
  value: EcoOptimizerInput;
  onChange: (next: EcoOptimizerInput) => void;
  onSyncCurrentRound: () => void;
}

const PRESETS: Array<{ label: string; config: Partial<EcoOptimizerInput> }> = [
  {
    label: 'R3 Bonus',
    config: {
      teamAvgBank: 4600,
      teamMinBank: 4200,
      lossStreak: 0,
      roundNumber: 3,
      scoreUs: 2,
      scoreThem: 0,
      opponentAvgBank: 4300,
      opponentLoadoutEstimate: 4200,
      opponentLossStreak: 2,
      teamUltimatesReady: 1,
      teamOrbEquity: 2,
      isBonusRound: true,
    },
  },
  {
    label: '2-Loss Force vs Fragile',
    config: {
      teamAvgBank: 3150,
      teamMinBank: 2800,
      lossStreak: 2,
      roundNumber: 7,
      scoreUs: 2,
      scoreThem: 4,
      opponentAvgBank: 3900,
      opponentLoadoutEstimate: 4100,
      opponentLossStreak: 0,
      teamUltimatesReady: 3,
      teamOrbEquity: 3,
      isBonusRound: false,
    },
  },
  {
    label: 'R12 Half-End',
    config: {
      teamAvgBank: 3200,
      teamMinBank: 2900,
      lossStreak: 0,
      roundNumber: 12,
      scoreUs: 6,
      scoreThem: 5,
      opponentAvgBank: 5200,
      opponentLoadoutEstimate: 4300,
      opponentLossStreak: 0,
      teamUltimatesReady: 2,
      teamOrbEquity: 1,
      isBonusRound: false,
    },
  },
];

export const EcoCalculatorPanel: React.FC<EcoCalculatorPanelProps> = ({
  value,
  onChange,
  onSyncCurrentRound,
}) => {
  const analysis = useMemo(() => evaluateEconomyDecision(value), [value]);

  const updateField = <K extends keyof EcoOptimizerInput>(
    key: K,
    val: EcoOptimizerInput[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <section className="panel" aria-label="Economy EV Calculator">
      <div className="panel-header">
        <h2 className="panel-title">
          Eco / Force-Buy EV Optimizer
          <span className="panel-tag">Loss Bonus: {analysis.nextLossBonus}</span>
        </h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button type="button" className="secondary-btn" onClick={onSyncCurrentRound}>
            Sync Round
          </button>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="chip-btn"
              onClick={() => onChange({ ...value, ...p.config })}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="eco-grid">
        <div className="field-group">
          <label htmlFor="eco-avg-bank">Team Avg Bank</label>
          <input
            id="eco-avg-bank"
            type="number"
            min={0}
            max={9000}
            step={100}
            value={value.teamAvgBank}
            onChange={(e) => updateField('teamAvgBank', Number(e.target.value))}
          />
        </div>
        <div className="field-group">
          <label htmlFor="eco-min-bank">Team Min Bank</label>
          <input
            id="eco-min-bank"
            type="number"
            min={0}
            max={9000}
            step={100}
            value={value.teamMinBank}
            onChange={(e) => updateField('teamMinBank', Number(e.target.value))}
          />
        </div>
        <div className="field-group">
          <label htmlFor="eco-loss-streak">Loss Streak</label>
          <select
            id="eco-loss-streak"
            value={value.lossStreak}
            onChange={(e) => updateField('lossStreak', Number(e.target.value))}
          >
            <option value={0}>0 Losses (+1900)</option>
            <option value={1}>1 Loss (+2400)</option>
            <option value={2}>2+ Losses (+2900)</option>
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="eco-opp-bank">Opp Avg Bank</label>
          <input
            id="eco-opp-bank"
            type="number"
            min={0}
            max={9000}
            step={100}
            value={value.opponentAvgBank}
            onChange={(e) => updateField('opponentAvgBank', Number(e.target.value))}
          />
        </div>
        <div className="field-group">
          <label htmlFor="eco-round-num">Round #</label>
          <input
            id="eco-round-num"
            type="number"
            min={1}
            max={24}
            step={1}
            value={value.roundNumber}
            onChange={(e) => updateField('roundNumber', Number(e.target.value))}
          />
        </div>
        <div className="field-group">
          <label htmlFor="eco-ults">Ultimates Ready (0-5)</label>
          <input
            id="eco-ults"
            type="number"
            min={0}
            max={5}
            step={1}
            value={value.teamUltimatesReady}
            onChange={(e) => updateField('teamUltimatesReady', Number(e.target.value))}
          />
        </div>
      </div>

      <div className="eco-rationale" data-testid="eco-rationale">
        <strong>Recommended: {analysis.recommendedAction.replace('_', ' ')}</strong> — {analysis.rationale}
      </div>

      <div className="eco-options">
        {analysis.options.map((opt) => {
          const isBest = opt.action === analysis.recommendedAction;
          return (
            <div
              key={opt.action}
              className={`eco-card ${isBest ? 'recommended' : ''} ${!opt.affordable ? 'unaffordable' : ''}`}
            >
              <div className="eco-card-top">
                <strong style={{ fontSize: '0.84rem' }}>{opt.label}</strong>
                {isBest ? (
                  <span className="eco-badge">BEST EV</span>
                ) : !opt.affordable ? (
                  <span className="mono" style={{ fontSize: '0.67rem', color: '#94a3b8' }}>
                    UNAFFORDABLE
                  </span>
                ) : null}
              </div>
              <div className="eco-metrics">
                <span>2R EV: <strong className="text-blue">{opt.expectedRounds2R.toFixed(2)}</strong></span>
                <span>Win Now: <strong>{(opt.currentRoundWinProb * 100).toFixed(1)}%</strong></span>
                <span>Spend/Plyr: <strong>${opt.targetSpendPerPlayer}</strong></span>
                <span>
                  Next Floor:{' '}
                  <strong className={opt.guaranteesNextFullBuy ? 'text-green' : 'text-amber'}>
                    ${opt.nextRoundFloorCredits}
                  </strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
