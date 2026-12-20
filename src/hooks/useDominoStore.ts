import { useEffect, useReducer } from 'react';
import {
  createParticipants,
  reconcileVictoryState,
} from '../lib/scoring';
import type {
  BonusType,
  DominoState,
  GameMode,
  GameSettings,
  ThemeMode,
} from '../types/domino';

export const STORAGE_KEY = 'domino-apunto-v1';

export function createInitialState(): DominoState {
  const settings: GameSettings = {
    mode: 'pairs',
    playerCount: 2,
    targetScore: 200,
    bonusesEnabled: true,
    bonusPoints: 30,
    keepAwake: false,
    theme: 'dark',
  };
  return {
    settings,
    participants: createParticipants('pairs', 2),
    rounds: [],
    matchHistory: [],
    activeMatchId: null,
    victoryDismissed: false,
  };
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadState(): DominoState {
  const fallback = createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DominoState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.settings ||
      !Array.isArray(parsed.participants) ||
      parsed.participants.length < 2
    ) {
      return fallback;
    }

    const mode: GameMode =
      parsed.settings.mode === 'individual' ? 'individual' : 'pairs';
    const playerCount =
      parsed.settings.playerCount === 3 || parsed.settings.playerCount === 4
        ? parsed.settings.playerCount
        : 2;
    const theme: ThemeMode =
      parsed.settings.theme === 'light' ? 'light' : 'dark';
    const targetScore =
      parsed.settings.targetScore === null ||
      (typeof parsed.settings.targetScore === 'number' &&
        parsed.settings.targetScore > 0)
        ? parsed.settings.targetScore
        : 200;

    return {
      settings: {
        mode,
        playerCount,
        targetScore,
        bonusesEnabled: Boolean(parsed.settings.bonusesEnabled ?? true),
        bonusPoints:
          typeof parsed.settings.bonusPoints === 'number' &&
          parsed.settings.bonusPoints > 0
            ? parsed.settings.bonusPoints
            : 30,
        keepAwake: Boolean(parsed.settings.keepAwake ?? false),
        theme,
      },
      participants: parsed.participants,
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      matchHistory: Array.isArray(parsed.matchHistory)
        ? parsed.matchHistory
        : [],
      activeMatchId:
        typeof parsed.activeMatchId === 'string' ? parsed.activeMatchId : null,
      victoryDismissed: Boolean(parsed.victoryDismissed ?? false),
    };
  } catch {
    return fallback;
  }
}

export type DominoAction =
  | {
      type: 'ADD_ROUND';
      participantId: string;
      points: number;
      bonus?: BonusType;
    }
  | {
      type: 'EDIT_ROUND';
      roundId: string;
      points: number;
    }
  | { type: 'DELETE_ROUND'; roundId: string }
  | { type: 'UNDO_LAST_ROUND' }
  | { type: 'RENAME_PARTICIPANT'; participantId: string; name: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<GameSettings> }
  | { type: 'SET_MODE'; mode: GameMode; playerCount?: 2 | 3 | 4 }
  | { type: 'START_NEW_MATCH' }
  | { type: 'RESET_SERIES' }
  | { type: 'SET_THEME'; theme: ThemeMode }
  | { type: 'DISMISS_VICTORY' };

export function dominoReducer(
  state: DominoState,
  action: DominoAction,
): DominoState {
  switch (action.type) {
    case 'ADD_ROUND': {
      if (action.points <= 0) return state;
      const exists = state.participants.some(
        (p) => p.id === action.participantId,
      );
      if (!exists) return state;
      const next: DominoState = {
        ...state,
        rounds: [
          ...state.rounds,
          {
            id: makeId('round'),
            participantId: action.participantId,
            points: Math.round(action.points),
            ...(action.bonus ? { bonus: action.bonus } : {}),
            timestamp: Date.now(),
          },
        ],
      };
      return reconcileVictoryState(next);
    }

    case 'EDIT_ROUND': {
      if (action.points <= 0) return state;
      const next: DominoState = {
        ...state,
        rounds: state.rounds.map((r) =>
          r.id === action.roundId
            ? { ...r, points: Math.round(action.points) }
            : r,
        ),
      };
      return reconcileVictoryState(next);
    }

    case 'DELETE_ROUND': {
      const next: DominoState = {
        ...state,
        rounds: state.rounds.filter((r) => r.id !== action.roundId),
      };
      return reconcileVictoryState(next);
    }

    case 'UNDO_LAST_ROUND': {
      if (state.rounds.length === 0) return state;
      const next: DominoState = {
        ...state,
        rounds: state.rounds.slice(0, -1),
      };
      return reconcileVictoryState(next);
    }

    case 'RENAME_PARTICIPANT': {
      const trimmed = action.name.trim();
      if (!trimmed) return state;
      const safeName = trimmed.slice(0, 18);
      const nextParticipants = state.participants.map((p) =>
        p.id === action.participantId ? { ...p, name: safeName } : p,
      );
      const nextHistory =
        state.activeMatchId !== null
          ? state.matchHistory.map((m) =>
              m.id === state.activeMatchId
                ? {
                    ...m,
                    winnerName:
                      m.winnerId === action.participantId
                        ? safeName
                        : m.winnerName,
                    scores: m.scores.map((s) =>
                      s.participantId === action.participantId
                        ? { ...s, name: safeName }
                        : s,
                    ),
                  }
                : m,
            )
          : state.matchHistory;

      return {
        ...state,
        participants: nextParticipants,
        matchHistory: nextHistory,
      };
    }

    case 'UPDATE_SETTINGS': {
      const nextSettings: GameSettings = {
        ...state.settings,
        ...action.patch,
      };
      const next: DominoState = {
        ...state,
        settings: nextSettings,
      };
      if ('targetScore' in action.patch) {
        return reconcileVictoryState(next);
      }
      return next;
    }

    case 'SET_MODE': {
      const nextMode = action.mode;
      const nextCount: 2 | 3 | 4 =
        nextMode === 'pairs'
          ? 2
          : action.playerCount ??
            (state.settings.mode === 'individual'
              ? state.settings.playerCount
              : 4);

      return {
        ...state,
        settings: {
          ...state.settings,
          mode: nextMode,
          playerCount: nextCount,
        },
        participants: createParticipants(nextMode, nextCount),
        rounds: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'START_NEW_MATCH': {
      return {
        ...state,
        rounds: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'RESET_SERIES': {
      return {
        ...state,
        participants: state.participants.map((p) => ({ ...p, seriesWins: 0 })),
        matchHistory: [],
        activeMatchId: null,
        victoryDismissed: false,
      };
    }

    case 'SET_THEME': {
      return {
        ...state,
        settings: {
          ...state.settings,
          theme: action.theme,
        },
      };
    }

    case 'DISMISS_VICTORY': {
      return {
        ...state,
        victoryDismissed: true,
      };
    }

    default:
      return state;
  }
}

export function useDominoStore() {
  const [state, dispatch] = useReducer(dominoReducer, undefined, loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  return { state, dispatch };
}
