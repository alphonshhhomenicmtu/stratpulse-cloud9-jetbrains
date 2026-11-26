export type Side = 'ATK' | 'DEF';

export type MapName = 'Ascent' | 'Haven';

export type DataSourceMode = 'GRID_LIVE' | 'SYNTHETIC_DEMO';

export type BuyTier =
  | 'PISTOL'
  | 'FULL_ECO'
  | 'HALF_BUY'
  | 'FORCE_BUY'
  | 'BONUS'
  | 'FULL_BUY';

export type UtilityType = 'smoke' | 'flash' | 'recon' | 'molly' | 'wall' | 'trap';

export type RoundEndReason =
  | 'ELIMINATION'
  | 'SPIKE_DETONATED'
  | 'SPIKE_DEFUSED'
  | 'TIME_EXPIRED';

export type AgentRole = 'Duelist' | 'Controller' | 'Initiator' | 'Sentinel';

export interface PlayerProfile {
  id: string;
  name: string;
  agent: string;
  role: AgentRole;
  teamId: string;
}

export interface TeamInfo {
  id: string;
  name: string;
  tag: string;
  accentColor: string;
  players: PlayerProfile[];
}

export interface PlayerFrameState {
  playerId: string;
  x: number;
  y: number;
  alive: boolean;
  hp: number;
  armor: number;
  weapon: string;
  hasSpike: boolean;
  ultPoints: number;
  ultMax: number;
}

export interface KillEvent {
  id: string;
  timestampSec: number;
  killerId: string;
  victimId: string;
  assistantIds: string[];
  weapon: string;
  headshot: boolean;
  x: number;
  y: number;
  victimX: number;
  victimY: number;
  tradedWithinSec: number | null;
  isFirstBlood: boolean;
}

export interface UtilityCastEvent {
  id: string;
  timestampSec: number;
  playerId: string;
  teamId: string;
  abilityName: string;
  type: UtilityType;
  x: number;
  y: number;
  radius: number;
  durationSec: number;
  siteZone: string;
  isPostPlant: boolean;
}

export interface SpikeEvent {
  type: 'PLANT' | 'DEFUSE_HALF' | 'DEFUSE_COMPLETE' | 'DETONATE';
  timestampSec: number;
  playerId: string;
  site: 'A' | 'B' | 'C';
  x: number;
  y: number;
}

export interface RoundEconomyTeam {
  teamId: string;
  side: Side;
  buyTier: BuyTier;
  avgBankBeforeBuy: number;
  minBankBeforeBuy: number;
  totalLoadoutValue: number;
  totalNetWorth: number;
  lossStreakEntering: number;
  ultimatesReady: number;
  orbEquity: number;
}

export interface RoundTimelineFrame {
  timestampSec: number;
  phase: 'PRE_PLANT' | 'POST_PLANT' | 'ENDED';
  roundClockSec: number;
  spikeClockSec: number | null;
  spikePlanted: boolean;
  spikeSite: 'A' | 'B' | 'C' | null;
  spikeX: number | null;
  spikeY: number | null;
  defuseHalfDone: boolean;
  siteControl: number;
  atkLoadoutAlive: number;
  defLoadoutAlive: number;
  players: PlayerFrameState[];
  note?: string;
}

export interface RoundRecord {
  roundNumber: number;
  mapName: MapName;
  atkTeamId: string;
  defTeamId: string;
  winnerTeamId: string;
  winnerSide: Side;
  endReason: RoundEndReason;
  scoreAtkAfter: number;
  scoreDefAfter: number;
  durationSec: number;
  calloutSummary: string;
  economy: {
    atk: RoundEconomyTeam;
    def: RoundEconomyTeam;
  };
  frames: RoundTimelineFrame[];
  kills: KillEvent[];
  utilityCasts: UtilityCastEvent[];
  spikeEvents: SpikeEvent[];
}

export interface GameMapRecord {
  gameId: string;
  sequenceNumber: number;
  mapName: MapName;
  teams: [TeamInfo, TeamInfo];
  rounds: RoundRecord[];
}

export interface SeriesData {
  seriesId: string;
  tournamentName: string;
  title: string;
  startedAt: string;
  source: DataSourceMode;
  disclaimer: string;
  warnings: string[];
  games: GameMapRecord[];
}

export interface RoundWinProbInput {
  aliveAtk: number;
  aliveDef: number;
  spikePlanted: boolean;
  timeRemainingSec: number;
  loadoutDelta: number;
  siteControl: number;
  defuseHalfDone?: boolean;
}

export interface WinProbResult {
  atkWinProb: number;
  defWinProb: number;
  logOdds: number;
  isTerminal: boolean;
  reason: string;
}

export interface WpaSwingMarker {
  timestampSec: number;
  label: string;
  actorPlayerId: string | null;
  actorTeamId: string | null;
  atkProbBefore: number;
  atkProbAfter: number;
  atkDelta: number;
  kind: 'KILL' | 'FIRST_BLOOD' | 'SPIKE_PLANT' | 'SPIKE_DEFUSE' | 'CLUTCH' | 'ROUND_END';
}

export interface WpaCurvePoint {
  timestampSec: number;
  atkWinProb: number;
  defWinProb: number;
  aliveAtk: number;
  aliveDef: number;
  spikePlanted: boolean;
  label: string;
}

export interface RoundWpaAnalysis {
  roundNumber: number;
  points: WpaCurvePoint[];
  swings: WpaSwingMarker[];
  peakSwing: WpaSwingMarker | null;
  playerWpaById: Record<string, number>;
  playerClutchWpaById: Record<string, number>;
  playerFirstBloodSwingById: Record<string, number>;
}

export interface PlayerWpaSummary {
  playerId: string;
  name: string;
  agent: string;
  teamId: string;
  teamTag: string;
  roundsPlayed: number;
  kills: number;
  deaths: number;
  firstBloods: number;
  netWpa: number;
  avgWpaPerRound: number;
  clutchWpa: number;
  firstBloodSwing: number;
}

export type EcoAction = 'FULL_ECO' | 'HALF_BUY' | 'FORCE_BUY' | 'FULL_BUY';

export interface EcoOptimizerInput {
  teamAvgBank: number;
  teamMinBank: number;
  lossStreak: number;
  side: Side;
  roundNumber: number;
  scoreUs: number;
  scoreThem: number;
  opponentAvgBank: number;
  opponentLoadoutEstimate: number;
  opponentLossStreak: number;
  teamUltimatesReady: number;
  teamOrbEquity: number;
  isBonusRound?: boolean;
}

export interface EcoStrategyOption {
  action: EcoAction;
  label: string;
  affordable: boolean;
  targetSpendPerPlayer: number;
  projectedTeamLoadout: number;
  currentRoundWinProb: number;
  nextRoundFloorCredits: number;
  guaranteesNextFullBuy: boolean;
  nextRoundWinProbIfWin: number;
  nextRoundWinProbIfLose: number;
  opponentBreakBonus: number;
  expectedRounds2R: number;
  summary: string;
}

export interface EcoDecisionAnalysis {
  recommendedAction: EcoAction;
  nextLossBonus: number;
  isHalfEndOrMatchPoint: boolean;
  opponentFragile: boolean;
  options: EcoStrategyOption[];
  rationale: string;
}

export interface UtilityCastEvaluation {
  castId: string;
  roundNumber: number;
  playerId: string;
  teamId: string;
  type: UtilityType;
  timestampSec: number;
  converted: boolean;
  wastedEarly: boolean;
  postPlantDelaySec: number;
}

export interface PlayerUtilityStats {
  playerId: string;
  name: string;
  agent: string;
  teamId: string;
  teamTag: string;
  totalCasts: number;
  convertedCasts: number;
  wastedEarlyCasts: number;
  earlyCasts: number;
  utilityToTradeConversionRate: number;
  wastedEarlyUtilityRate: number;
  postPlantDelaySec: number;
  postPlantDelayIndex: number;
  compositeUtilityScore: number;
}

export interface UtilityEfficiencyReport {
  totalCasts: number;
  convertedCasts: number;
  wastedEarlyCasts: number;
  utilityToTradeConversionRate: number;
  wastedEarlyUtilityRate: number;
  totalPostPlantDelaySec: number;
  postPlantDelayIndex: number;
  castEvaluations: UtilityCastEvaluation[];
  byPlayer: PlayerUtilityStats[];
}

export interface CoachTimeoutCall {
  category: 'TEMPO_DEFAULT' | 'ECONOMY' | 'POST_PLANT_RETAKE';
  title: string;
  detail: string;
}

export interface CoachTimeoutBrief {
  generatedForTeam: string;
  opponentName: string;
  mapName: string;
  roundsAnalyzed: number;
  recordInWindow: string;
  priorityLevel: 'HIGH' | 'MEDIUM' | 'STABLE';
  headline: string;
  evidence: string[];
  calls: CoachTimeoutCall[];
  mvpSpotlight: string;
  adjustmentTarget: string;
}
