import React, { useMemo, useState } from 'react';
import type { PlayerUtilityStats, PlayerWpaSummary } from '@core/types/esports';

interface PlayerLeaderboardProps {
  wpaRows: PlayerWpaSummary[];
  utilityRows: PlayerUtilityStats[];
  scope: 'MAP' | 'SERIES';
  onScopeChange: (scope: 'MAP' | 'SERIES') => void;
}

type SortKey =
  | 'netWpa'
  | 'clutchWpa'
  | 'firstBloodSwing'
  | 'utilityToTradeConversionRate'
  | 'wastedEarlyUtilityRate'
  | 'postPlantDelaySec'
  | 'compositeUtilityScore';

interface CombinedRow {
  playerId: string;
  name: string;
  agent: string;
  teamTag: string;
  kills: number;
  deaths: number;
  firstBloods: number;
  netWpa: number;
  clutchWpa: number;
  firstBloodSwing: number;
  totalCasts: number;
  utilityToTradeConversionRate: number;
  wastedEarlyUtilityRate: number;
  postPlantDelaySec: number;
  compositeUtilityScore: number;
}

export const PlayerLeaderboard: React.FC<PlayerLeaderboardProps> = ({
  wpaRows,
  utilityRows,
  scope,
  onScopeChange,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('netWpa');
  const [sortDesc, setSortDesc] = useState(true);

  const combined = useMemo<CombinedRow[]>(() => {
    const utilById = new Map(utilityRows.map((u) => [u.playerId, u]));
    return wpaRows.map((w) => {
      const u = utilById.get(w.playerId);
      return {
        playerId: w.playerId,
        name: w.name,
        agent: w.agent,
        teamTag: w.teamTag,
        kills: w.kills,
        deaths: w.deaths,
        firstBloods: w.firstBloods,
        netWpa: w.netWpa,
        clutchWpa: w.clutchWpa,
        firstBloodSwing: w.firstBloodSwing,
        totalCasts: u?.totalCasts ?? 0,
        utilityToTradeConversionRate: u?.utilityToTradeConversionRate ?? 0,
        wastedEarlyUtilityRate: u?.wastedEarlyUtilityRate ?? 0,
        postPlantDelaySec: u?.postPlantDelaySec ?? 0,
        compositeUtilityScore: u?.compositeUtilityScore ?? 0,
      };
    });
  }, [wpaRows, utilityRows]);

  const sorted = useMemo(() => {
    return [...combined].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortDesc ? -diff : diff;
    });
  }, [combined, sortKey, sortDesc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(key !== 'wastedEarlyUtilityRate');
    }
  };

  return (
    <section className="panel" aria-label="Player Utility Efficiency and WPA Leaderboard">
      <div className="panel-header">
        <h2 className="panel-title">
          Player Utility-Efficiency &amp; WPA Leaderboard
          <span className="panel-tag">{sorted.length} Players</span>
        </h2>
        <div className="segmented">
          <button
            type="button"
            className={`seg-btn ${scope === 'MAP' ? 'active' : ''}`}
            onClick={() => onScopeChange('MAP')}
          >
            Current Map (12R)
          </button>
          <button
            type="button"
            className={`seg-btn ${scope === 'SERIES' ? 'active' : ''}`}
            onClick={() => onScopeChange('SERIES')}
          >
            Full Series (24R)
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>K/D</th>
              <th onClick={() => handleSort('netWpa')}>
                Net WPA {sortKey === 'netWpa' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('clutchWpa')}>
                Clutch WPA {sortKey === 'clutchWpa' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('firstBloodSwing')}>
                FB Swing {sortKey === 'firstBloodSwing' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('utilityToTradeConversionRate')}>
                Util→Trade {sortKey === 'utilityToTradeConversionRate' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('wastedEarlyUtilityRate')}>
                Early Waste {sortKey === 'wastedEarlyUtilityRate' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('postPlantDelaySec')}>
                PP Delay {sortKey === 'postPlantDelaySec' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
              <th onClick={() => handleSort('compositeUtilityScore')}>
                Util Score {sortKey === 'compositeUtilityScore' ? (sortDesc ? '↓' : '↑') : ''}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.playerId}>
                <td className="name-cell">
                  <span className={row.teamTag === 'C9A' ? 'text-blue' : 'text-atk'}>
                    [{row.teamTag}]
                  </span>{' '}
                  {row.name}{' '}
                  <span style={{ color: '#64748b', fontWeight: 400, fontSize: '0.72rem' }}>
                    {row.agent}
                  </span>
                </td>
                <td>
                  {row.kills}/{row.deaths}
                </td>
                <td className={row.netWpa >= 0 ? 'text-green' : 'text-atk'}>
                  {row.netWpa >= 0 ? '+' : ''}
                  {(row.netWpa * 100).toFixed(1)}%
                </td>
                <td className={row.clutchWpa > 0 ? 'text-amber' : ''}>
                  {row.clutchWpa > 0 ? `+${(row.clutchWpa * 100).toFixed(1)}%` : '0.0%'}
                </td>
                <td className={row.firstBloodSwing >= 0 ? 'text-blue' : 'text-atk'}>
                  {row.firstBloodSwing >= 0 ? '+' : ''}
                  {(row.firstBloodSwing * 100).toFixed(1)}%
                </td>
                <td>{row.utilityToTradeConversionRate.toFixed(0)}%</td>
                <td className={row.wastedEarlyUtilityRate >= 25 ? 'text-amber' : ''}>
                  {row.wastedEarlyUtilityRate.toFixed(0)}%
                </td>
                <td>{row.postPlantDelaySec.toFixed(1)}s</td>
                <td className="text-blue">
                  <strong>{row.compositeUtilityScore.toFixed(0)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
