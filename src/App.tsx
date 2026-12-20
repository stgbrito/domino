import { useEffect, useMemo, useState } from 'react';
import { ActionDock } from './components/ActionDock';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HistorySheet } from './components/HistorySheet';
import { ScoreCard } from './components/ScoreCard';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SettingsSheet } from './components/SettingsSheet';
import { TopBar } from './components/TopBar';
import { VictoryModal } from './components/VictoryModal';
import { useDominoStore } from './hooks/useDominoStore';
import { useWakeLock } from './hooks/useWakeLock';
import { computeScores, getLeadingIds } from './lib/scoring';
import type { BonusType, GameMode } from './types/domino';

type PendingConfirm =
  | { kind: 'reset-match' }
  | { kind: 'reset-series' }
  | { kind: 'new-room' }
  | { kind: 'mode-change'; mode: GameMode; playerCount?: 2 | 3 | 4 };

export function App() {
  const { state, dispatch, roomId, syncStatus, createFreshRoom } =
    useDominoStore();
  useWakeLock(state.settings.keepAwake);

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryParticipantId, setEntryParticipantId] = useState(
    state.participants[0]?.id ?? 'team-1',
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  );

  // Sync theme attribute and browser chrome meta color
  useEffect(() => {
    const theme = state.settings.theme;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#ECEFF5' : '#07080B');
    }
  }, [state.settings.theme]);

  const scores = useMemo(
    () => computeScores(state.participants, state.rounds),
    [state.participants, state.rounds],
  );

  const leadingIds = useMemo(
    () => getLeadingIds(state.participants, scores),
    [state.participants, scores],
  );

  const lastRound =
    state.rounds.length > 0 ? state.rounds[state.rounds.length - 1] : null;

  const activeCompletedMatch = useMemo(
    () =>
      state.activeMatchId
        ? state.matchHistory.find((m) => m.id === state.activeMatchId) ?? null
        : null,
    [state.activeMatchId, state.matchHistory],
  );

  const hasSeriesData =
    state.matchHistory.length > 0 ||
    state.participants.some((p) => p.seriesWins > 0);

  const openEntryFor = (participantId: string) => {
    setEntryParticipantId(participantId);
    setEntryOpen(true);
  };

  const handleAddRound = (
    participantId: string,
    points: number,
    bonus?: BonusType,
  ) => {
    dispatch({ type: 'ADD_ROUND', participantId, points, bonus });
  };

  const handleRequestModeChange = (
    mode: GameMode,
    playerCount?: 2 | 3 | 4,
  ) => {
    if (state.rounds.length > 0) {
      setPendingConfirm({ kind: 'mode-change', mode, playerCount });
    } else {
      dispatch({ type: 'SET_MODE', mode, playerCount });
    }
  };

  const handleConfirmAction = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'reset-match') {
      dispatch({ type: 'START_NEW_MATCH' });
    } else if (pendingConfirm.kind === 'reset-series') {
      dispatch({ type: 'RESET_SERIES' });
    } else if (pendingConfirm.kind === 'new-room') {
      createFreshRoom();
      setSettingsOpen(false);
    } else if (pendingConfirm.kind === 'mode-change') {
      dispatch({
        type: 'SET_MODE',
        mode: pendingConfirm.mode,
        playerCount: pendingConfirm.playerCount,
      });
    }
    setPendingConfirm(null);
  };

  const isCompactGrid =
    state.settings.mode === 'individual' && state.participants.length > 2;

  return (
    <div className="ambient-canvas min-h-[100dvh] w-full flex flex-col px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <TopBar
        targetScore={state.settings.targetScore}
        theme={state.settings.theme}
        hasRounds={state.rounds.length > 0}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onToggleTheme={() =>
          dispatch({
            type: 'SET_THEME',
            theme: state.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onResetMatch={() => {
          if (state.rounds.length > 0) {
            setPendingConfirm({ kind: 'reset-match' });
          }
        }}
      />

      <main className="flex-1 w-full max-w-2xl mx-auto flex flex-col justify-center py-6 sm:py-10">
        <div
          className={`grid gap-3.5 sm:gap-5 ${
            state.participants.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {state.participants.map((participant) => (
            <ScoreCard
              key={participant.id}
              participant={participant}
              score={scores[participant.id] ?? 0}
              targetScore={state.settings.targetScore}
              isLeading={leadingIds.includes(participant.id)}
              compact={isCompactGrid}
              onAddPoints={() => openEntryFor(participant.id)}
              onRename={(name) =>
                dispatch({
                  type: 'RENAME_PARTICIPANT',
                  participantId: participant.id,
                  name,
                })
              }
            />
          ))}
        </div>
      </main>

      <ActionDock
        mode={state.settings.mode}
        participants={state.participants}
        lastRound={lastRound}
        handCount={state.rounds.length}
        onQuickAdd={openEntryFor}
        onUndo={() => dispatch({ type: 'UNDO_LAST_ROUND' })}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <ScoreEntrySheet
        open={entryOpen}
        participants={state.participants}
        scores={scores}
        initialParticipantId={entryParticipantId}
        bonusesEnabled={state.settings.bonusesEnabled}
        bonusPoints={state.settings.bonusPoints}
        onClose={() => setEntryOpen(false)}
        onSubmit={handleAddRound}
      />

      <HistorySheet
        open={historyOpen}
        participants={state.participants}
        rounds={state.rounds}
        matchHistory={state.matchHistory}
        onClose={() => setHistoryOpen(false)}
        onEditRound={(roundId, points) =>
          dispatch({ type: 'EDIT_ROUND', roundId, points })
        }
        onDeleteRound={(roundId) =>
          dispatch({ type: 'DELETE_ROUND', roundId })
        }
      />

      <SettingsSheet
        open={settingsOpen}
        settings={state.settings}
        hasSeriesData={hasSeriesData}
        roomId={roomId}
        syncStatus={syncStatus}
        onClose={() => setSettingsOpen(false)}
        onRequestModeChange={handleRequestModeChange}
        onUpdateSettings={(patch) =>
          dispatch({ type: 'UPDATE_SETTINGS', patch })
        }
        onNewRoom={() => {
          if (state.rounds.length > 0 || hasSeriesData) {
            setPendingConfirm({ kind: 'new-room' });
          } else {
            createFreshRoom();
            setSettingsOpen(false);
          }
        }}
        onResetSeries={() => setPendingConfirm({ kind: 'reset-series' })}
      />

      <VictoryModal
        match={activeCompletedMatch}
        open={Boolean(activeCompletedMatch && !state.victoryDismissed)}
        onNewMatch={() => dispatch({ type: 'START_NEW_MATCH' })}
        onViewHistory={() => {
          dispatch({ type: 'DISMISS_VICTORY' });
          setHistoryOpen(true);
        }}
        onClose={() => dispatch({ type: 'DISMISS_VICTORY' })}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'reset-series'
            ? 'Reiniciar serie'
            : pendingConfirm?.kind === 'new-room'
              ? 'Nueva mesa'
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar modalidad'
                : 'Nueva partida'
        }
        description={
          pendingConfirm?.kind === 'reset-series'
            ? 'Se borrarán las victorias acumuladas y el historial de partidas completadas.'
            : pendingConfirm?.kind === 'new-room'
              ? 'Se generará un código nuevo y un enlace limpio para otra partida.'
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar de modalidad reiniciará los puntos de la partida actual.'
                : 'Se reiniciarán los puntos de la partida actual. Las victorias de la serie se conservan.'
        }
        confirmLabel={
          pendingConfirm?.kind === 'reset-series'
            ? 'Reiniciar'
            : pendingConfirm?.kind === 'new-room'
              ? 'Crear mesa'
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar'
                : 'Reiniciar'
        }
        destructive={pendingConfirm?.kind === 'reset-series'}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
