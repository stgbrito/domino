export type GameMode = 'pairs' | 'individual';
export type ThemeMode = 'dark' | 'light';
export type AccentKey = 'sapphire' | 'champagne' | 'jade' | 'rose';
export type BonusType = 'pase' | 'capicua' | 'chuchazo';

export interface Participant {
  id: string;
  name: string;
  colorKey: AccentKey;
  seriesWins: number;
}

export interface RoundEntry {
  id: string;
  participantId: string;
  points: number;
  bonus?: BonusType;
  timestamp: number;
}

export interface CompletedMatchScore {
  participantId: string;
  name: string;
  colorKey: AccentKey;
  score: number;
}

export interface CompletedMatch {
  id: string;
  mode: GameMode;
  targetScore: number | null;
  winnerId: string;
  winnerName: string;
  scores: CompletedMatchScore[];
  handsCount: number;
  isZapato: boolean;
  completedAt: number;
}

export interface GameSettings {
  mode: GameMode;
  playerCount: 2 | 3 | 4;
  targetScore: number | null;
  bonusesEnabled: boolean;
  bonusPoints: number;
  keepAwake: boolean;
  theme: ThemeMode;
}

export interface DominoState {
  settings: GameSettings;
  participants: Participant[];
  rounds: RoundEntry[];
  matchHistory: CompletedMatch[];
  activeMatchId: string | null;
  victoryDismissed: boolean;
}

export interface TableMeta {
  roomId: string;
  label: string;
  createdAt: number;
}

export interface TableRegistry {
  version: 1;
  activeRoomId: string;
  tables: TableMeta[];
}
