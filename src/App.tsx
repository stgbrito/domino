import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { InlineHistory } from './components/InlineHistory';
import { InstallNotification } from './components/InstallNotification';
import { ScoreCard } from './components/ScoreCard';
import { ScoreEntrySheet } from './components/ScoreEntrySheet';
import { SettingsSheet } from './components/SettingsSheet';
import { TableBar } from './components/TableBar';
import { TablesSheet } from './components/TablesSheet';
import { TopBar } from './components/TopBar';
import { VictoryModal } from './components/VictoryModal';
import { useDominoStore } from './hooks/useDominoStore';
import { usePwaInstall } from './hooks/usePwaInstall';
import { useWakeLock } from './hooks/useWakeLock';
import { computeScores, getLeadingIds } from './lib/scoring';
import type { BonusType, GameMode } from './types/domino';

type PendingConfirm =
  | { kind: 'reset-match' }
  | { kind: 'reset-series' }
  | { kind: 'delete-table'; roomId: string; label: string }
  | { kind: 'mode-change'; mode: GameMode; playerCount?: 2 | 3 | 4 };

export function App() {
  const {
    state,
    dispatch,
    roomId,
    activeTable,
    tableSummaries,
    canAddTable,
    syncStatus,
    addTable,
    switchTable,
    renameTable,
    removeTable,
  } = useDominoStore();
  useWakeLock(state.settings.keepAwake);
  const install = usePwaInstall();

  const historySectionRef = useRef<HTMLElement | null>(null);

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryParticipantId, setEntryParticipantId] = useState(
    state.participants[0]?.id ?? 'team-1',
  );
  const [tablesOpen, setTablesOpen] = useState(false);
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

  const handleRequestDeleteTable = (targetRoomId: string, label: string) => {
    const targetSummary = tableSummaries.find(
      (t) => t.table.roomId === targetRoomId,
    );
    if (
      targetSummary &&
      (targetSummary.handsCount > 0 || targetSummary.hasSeriesData)
    ) {
      setPendingConfirm({ kind: 'delete-table', roomId: targetRoomId, label });
    } else {
      removeTable(targetRoomId);
    }
  };

  const handleConfirmAction = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'reset-match') {
      dispatch({ type: 'START_NEW_MATCH' });
    } else if (pendingConfirm.kind === 'reset-series') {
      dispatch({ type: 'RESET_SERIES' });
    } else if (pendingConfirm.kind === 'delete-table') {
      removeTable(pendingConfirm.roomId);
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

  const hasOpenModal =
    entryOpen ||
    tablesOpen ||
    settingsOpen ||
    Boolean(activeCompletedMatch && !state.victoryDismissed) ||
    pendingConfirm !== null;

  return (
    <div
      className={`ambient-canvas min-h-[100dvh] w-full flex flex-col px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] ${
        install.visible
          ? 'pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))]'
          : 'pb-[max(2rem,env(safe-area-inset-bottom))]'
      }`}
    >
      <TopBar
        activeTableLabel={activeTable.label}
        targetScore={state.settings.targetScore}
        theme={state.settings.theme}
        hasRounds={state.rounds.length > 0}
        onOpenTables={() => setTablesOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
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

      <TableBar
        tableSummaries={tableSummaries}
        activeRoomId={roomId}
        canAddTable={canAddTable}
        onSelectTable={switchTable}
        onAddTable={() => addTable()}
        onManageTables={() => setTablesOpen(true)}
      />

      <main className="flex-1 w-full max-w-2xl mx-auto flex flex-col justify-start sm:justify-center pt-7 sm:pt-8">
        <div
          className={`grid gap-3.5 sm:gap-5 ${
            state.participants.length === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2'
          }`}
        >
          {state.participants.map((participant) => (
            <ScoreCard
              key={`${roomId}-${participant.id}`}
              participant={participant}
              score={scores[participant.id] ?? 0}
              targetScore={state.settings.targetScore}
              isLeading={leadingIds.includes(participant.id)}
              compact={isCompactGrid}
              bonusesEnabled={state.settings.bonusesEnabled}
              bonusPoints={state.settings.bonusPoints}
              onAddPoints={() => openEntryFor(participant.id)}
              onQuickPase={() =>
                handleAddRound(
                  participant.id,
                  state.settings.bonusPoints,
                  'pase',
                )
              }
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

        <InlineHistory
          participants={state.participants}
          rounds={state.rounds}
          matchHistory={state.matchHistory}
          sectionRef={historySectionRef}
          onEditRound={(roundId, points) =>
            dispatch({ type: 'EDIT_ROUND', roundId, points })
          }
          onDeleteRound={(roundId) =>
            dispatch({ type: 'DELETE_ROUND', roundId })
          }
          onUndo={() => dispatch({ type: 'UNDO_LAST_ROUND' })}
        />
      </main>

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

      <TablesSheet
        open={tablesOpen}
        tableSummaries={tableSummaries}
        activeRoomId={roomId}
        canAddTable={canAddTable}
        onClose={() => setTablesOpen(false)}
        onSelectTable={switchTable}
        onAddTable={() => addTable()}
        onRenameTable={renameTable}
        onRequestDeleteTable={handleRequestDeleteTable}
      />

      <SettingsSheet
        open={settingsOpen}
        settings={state.settings}
        hasSeriesData={hasSeriesData}
        tableLabel={activeTable.label}
        roomId={roomId}
        canAddTable={canAddTable}
        syncStatus={syncStatus}
        onClose={() => setSettingsOpen(false)}
        onRequestModeChange={handleRequestModeChange}
        onUpdateSettings={(patch) =>
          dispatch({ type: 'UPDATE_SETTINGS', patch })
        }
        onAddTable={() => addTable()}
        onResetSeries={() => setPendingConfirm({ kind: 'reset-series' })}
      />

      <VictoryModal
        match={activeCompletedMatch}
        open={Boolean(activeCompletedMatch && !state.victoryDismissed)}
        theme={state.settings.theme}
        onNewMatch={() => dispatch({ type: 'START_NEW_MATCH' })}
        onViewHistory={() => {
          dispatch({ type: 'DISMISS_VICTORY' });
          window.requestAnimationFrame(() => {
            historySectionRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
            });
          });
        }}
        onClose={() => dispatch({ type: 'DISMISS_VICTORY' })}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'reset-series'
            ? 'Reiniciar serie'
            : pendingConfirm?.kind === 'delete-table'
              ? `Eliminar ${pendingConfirm.label}`
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar modalidad'
                : 'Nueva partida'
        }
        description={
          pendingConfirm?.kind === 'reset-series'
            ? 'Se borrarán las victorias acumuladas y el historial de partidas completadas.'
            : pendingConfirm?.kind === 'delete-table'
              ? 'Se quitará esta mesa de tu dispositivo. Su enlace compartible seguirá activo en la nube hasta expirar.'
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar de modalidad reiniciará los puntos de la partida actual.'
                : 'Se reiniciarán los puntos de la partida actual. Las victorias de la serie se conservan.'
        }
        confirmLabel={
          pendingConfirm?.kind === 'reset-series'
            ? 'Reiniciar'
            : pendingConfirm?.kind === 'delete-table'
              ? 'Eliminar'
              : pendingConfirm?.kind === 'mode-change'
                ? 'Cambiar'
                : 'Reiniciar'
        }
        destructive={
          pendingConfirm?.kind === 'reset-series' ||
          pendingConfirm?.kind === 'delete-table'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />

      <InstallNotification
        visible={install.visible}
        suppressed={hasOpenModal}
        canPromptNative={install.canPromptNative}
        isInstalling={install.isInstalling}
        platform={install.platform}
        onInstall={install.promptInstall}
        onDismiss={install.dismiss}
      />
    </div>
  );
}
