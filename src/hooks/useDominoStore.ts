import { useCallback, useEffect, useRef, useState } from 'react';
import {
  chooseNewerEnvelope,
  fetchRemoteEnvelope,
  generateRoomId,
  hasMeaningfulData,
  idbReadEnvelope,
  idbWriteEnvelope,
  pushRemoteEnvelope,
  readLocalEnvelopeSync,
  resolveInitialRoomId,
  syncRoomUrl,
  writeLocalEnvelopeSync,
  type StoredSessionEnvelope,
  type SyncStatus,
} from '../lib/persistence';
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

const SYNC_DEBOUNCE_MS = 350;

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

function loadInitialEnvelope(): StoredSessionEnvelope {
  const { roomId, fromUrl } = resolveInitialRoomId();
  const local = readLocalEnvelopeSync(roomId, !fromUrl);
  if (local) {
    writeLocalEnvelopeSync(local);
    return local;
  }

  return {
    version: 1,
    roomId,
    updatedAt: 0,
    revision: 0,
    state: createInitialState(),
  };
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
  const [envelope, setEnvelope] = useState<StoredSessionEnvelope>(
    loadInitialEnvelope,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');

  const envelopeRef = useRef<StoredSessionEnvelope>(envelope);
  envelopeRef.current = envelope;

  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const pushNow = useCallback(
    async (
      target: StoredSessionEnvelope,
      opts?: { keepalive?: boolean },
    ) => {
      if (target.revision === 0 && !hasMeaningfulData(target.state)) {
        return;
      }
      if (mountedRef.current) {
        setSyncStatus('saving');
      }
      try {
        const res = await pushRemoteEnvelope(target, opts);
        if (!mountedRef.current) return;

        if (res.stale && res.data) {
          const reconciled = chooseNewerEnvelope(
            envelopeRef.current,
            res.data,
          );
          if (reconciled.source === 'remote' && reconciled.winner) {
            envelopeRef.current = reconciled.winner;
            writeLocalEnvelopeSync(reconciled.winner);
            void idbWriteEnvelope(reconciled.winner);
            setEnvelope(reconciled.winner);
          }
          dirtyRef.current = false;
          setSyncStatus('synced');
          return;
        }

        if (
          envelopeRef.current.roomId === target.roomId &&
          envelopeRef.current.revision === target.revision
        ) {
          dirtyRef.current = false;
        }
        setSyncStatus(res.ok ? 'synced' : 'offline');
      } catch {
        if (mountedRef.current) {
          setSyncStatus('offline');
        }
      }
    },
    [],
  );

  const schedulePush = useCallback(
    (target: StoredSessionEnvelope) => {
      clearDebounce();
      dirtyRef.current = true;
      setSyncStatus('saving');
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void pushNow(target);
      }, SYNC_DEBOUNCE_MS);
    },
    [clearDebounce, pushNow],
  );

  const dispatch = useCallback(
    (action: DominoAction) => {
      const current = envelopeRef.current;
      const nextState = dominoReducer(current.state, action);
      if (nextState === current.state) return;

      const nextEnvelope: StoredSessionEnvelope = {
        version: 1,
        roomId: current.roomId,
        updatedAt: Date.now(),
        revision: current.revision + 1,
        state: nextState,
      };

      // 1. Synchronous localStorage write on the exact interaction tick
      envelopeRef.current = nextEnvelope;
      writeLocalEnvelopeSync(nextEnvelope);

      // 2. React state update
      setEnvelope(nextEnvelope);

      // 3. Asynchronous IndexedDB mirror
      void idbWriteEnvelope(nextEnvelope);

      // 4. Debounced Cloudflare KV backup
      schedulePush(nextEnvelope);
    },
    [schedulePush],
  );

  const createFreshRoom = useCallback(() => {
    clearDebounce();
    dirtyRef.current = false;

    const current = envelopeRef.current;
    const freshRoomId = generateRoomId();
    const freshState: DominoState = {
      ...createInitialState(),
      settings: {
        ...current.state.settings,
      },
      participants: createParticipants(
        current.state.settings.mode,
        current.state.settings.playerCount,
      ),
    };

    const freshEnvelope: StoredSessionEnvelope = {
      version: 1,
      roomId: freshRoomId,
      updatedAt: 0,
      revision: 0,
      state: freshState,
    };

    syncRoomUrl(freshRoomId);
    envelopeRef.current = freshEnvelope;
    writeLocalEnvelopeSync(freshEnvelope);
    void idbWriteEnvelope(freshEnvelope);
    setEnvelope(freshEnvelope);
    setSyncStatus('idle');
  }, [clearDebounce]);

  // Initial IndexedDB + Cloudflare KV hydration and reconciliation
  useEffect(() => {
    mountedRef.current = true;
    const activeRoomId = envelopeRef.current.roomId;
    const controller = new AbortController();

    const hydrate = async () => {
      const [idbEnv, remoteResult] = await Promise.all([
        idbReadEnvelope(activeRoomId),
        fetchRemoteEnvelope(activeRoomId, controller.signal)
          .then((data) => ({ ok: true as const, data }))
          .catch(() => ({ ok: false as const, data: null })),
      ]);

      if (
        !mountedRef.current ||
        envelopeRef.current.roomId !== activeRoomId
      ) {
        return;
      }

      // First reconcile localStorage vs IndexedDB backup
      const localBest = chooseNewerEnvelope(
        envelopeRef.current,
        idbEnv,
      ).winner;

      if (!remoteResult.ok) {
        if (localBest && localBest !== envelopeRef.current) {
          envelopeRef.current = localBest;
          writeLocalEnvelopeSync(localBest);
          setEnvelope(localBest);
        }
        if (
          localBest &&
          (localBest.revision > 0 || hasMeaningfulData(localBest.state))
        ) {
          dirtyRef.current = true;
        }
        setSyncStatus('offline');
        return;
      }

      const decision = chooseNewerEnvelope(localBest, remoteResult.data);

      if (decision.source === 'remote' && decision.winner) {
        envelopeRef.current = decision.winner;
        writeLocalEnvelopeSync(decision.winner);
        void idbWriteEnvelope(decision.winner);
        setEnvelope(decision.winner);
        dirtyRef.current = false;
        setSyncStatus('synced');
      } else if (decision.shouldPushLocal && decision.winner) {
        envelopeRef.current = decision.winner;
        writeLocalEnvelopeSync(decision.winner);
        void idbWriteEnvelope(decision.winner);
        if (decision.winner !== envelope) {
          setEnvelope(decision.winner);
        }
        await pushNow(decision.winner);
      } else if (remoteResult.data) {
        dirtyRef.current = false;
        setSyncStatus('synced');
      } else {
        setSyncStatus('idle');
      }
    };

    void hydrate();

    return () => {
      mountedRef.current = false;
      controller.abort();
    };
    // Run only once on mount for the resolved room
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flush immediately on tab close / backgrounding and retry when back online
  useEffect(() => {
    const flushOnExit = () => {
      const current = envelopeRef.current;
      writeLocalEnvelopeSync(current);
      if (
        dirtyRef.current &&
        (current.revision > 0 || hasMeaningfulData(current.state))
      ) {
        clearDebounce();
        void pushRemoteEnvelope(current, { keepalive: true }).catch(() => {});
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushOnExit();
      }
    };

    const handleOnline = () => {
      if (dirtyRef.current) {
        void pushNow(envelopeRef.current);
      }
    };

    window.addEventListener('pagehide', flushOnExit);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      clearDebounce();
      window.removeEventListener('pagehide', flushOnExit);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [clearDebounce, pushNow]);

  return {
    state: envelope.state,
    dispatch,
    roomId: envelope.roomId,
    syncStatus,
    createFreshRoom,
  };
}
