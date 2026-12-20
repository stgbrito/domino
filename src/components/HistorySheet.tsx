import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Pencil, Trash2, Trophy, X } from 'lucide-react';
import {
  ACCENT_CSS_VAR,
  BONUS_LABELS,
  computeRoundTimeline,
} from '../lib/scoring';
import type { CompletedMatch, Participant, RoundEntry } from '../types/domino';

type HistoryTab = 'hands' | 'matches';

interface HistorySheetProps {
  open: boolean;
  participants: Participant[];
  rounds: RoundEntry[];
  matchHistory: CompletedMatch[];
  onClose: () => void;
  onEditRound: (roundId: string, points: number) => void;
  onDeleteRound: (roundId: string) => void;
}

function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('es', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function HistorySheet({
  open,
  participants,
  rounds,
  matchHistory,
  onClose,
  onEditRound,
  onDeleteRound,
}: HistorySheetProps) {
  const [tab, setTab] = useState<HistoryTab>('hands');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const timeline = computeRoundTimeline(participants, rounds).reverse();

  const startEdit = (round: RoundEntry) => {
    setEditingId(round.id);
    setEditValue(String(round.points));
  };

  const commitEdit = (roundId: string) => {
    const parsed = Number.parseInt(editValue, 10);
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 999) {
      onEditRound(roundId, parsed);
    }
    setEditingId(null);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Historial"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0"
            style={{ backgroundColor: 'var(--glass-backdrop)' }}
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, y: 44, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="glass-sheet relative z-10 w-full max-w-[460px] max-h-[82dvh] flex flex-col rounded-t-[32px] sm:rounded-[32px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-[15px] font-medium text-[var(--text-primary)]">
                Historial
              </span>
              <button
                type="button"
                onClick={onClose}
                className="glass-icon-btn w-8 h-8 rounded-full flex items-center justify-center"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" strokeWidth={1.85} />
              </button>
            </div>

            {/* Segmented tabs */}
            <div className="glass-segment-track p-1 rounded-full grid grid-cols-2 gap-1 mb-4">
              {(
                [
                  { id: 'hands', label: `Manos (${rounds.length})` },
                  { id: 'matches', label: `Partidas (${matchHistory.length})` },
                ] as const
              ).map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative h-9 rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="history-tab"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 34,
                        }}
                        className="glass-segment-thumb absolute inset-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-2 min-h-[180px]">
              {tab === 'hands' ? (
                timeline.length === 0 ? (
                  <div className="py-14 text-center text-[14px] text-[var(--text-tertiary)]">
                    Aún no hay manos anotadas.
                  </div>
                ) : (
                  timeline.map(({ round, handNumber, participant, runningTotal }) => {
                    const isEditing = editingId === round.id;
                    return (
                      <div
                        key={round.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl border border-[var(--glass-divider)]"
                        style={{ backgroundColor: 'var(--segment-track)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-[12px] font-medium tabular-nums text-[var(--text-tertiary)] w-6 shrink-0">
                            #{handNumber}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: ACCENT_CSS_VAR[participant.colorKey],
                            }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                                {participant.name}
                              </span>
                              {round.bonus && (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-[var(--glass-border)] text-[var(--text-secondary)]">
                                  {BONUS_LABELS[round.bonus]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isEditing ? (
                            <>
                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitEdit(round.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                autoFocus
                                aria-label="Editar puntos"
                                className="w-16 h-8 px-2 rounded-lg text-right text-[14px] font-medium tabular-nums bg-transparent border border-[var(--glass-border-strong)] text-[var(--text-primary)] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => commitEdit(round.id)}
                                className="glass-icon-btn w-8 h-8 rounded-full flex items-center justify-center"
                                aria-label="Guardar"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="text-right tabular-nums mr-1">
                                <div className="text-[14px] font-medium text-[var(--text-primary)]">
                                  +{round.points}
                                </div>
                                <div className="text-[11px] text-[var(--text-tertiary)]">
                                  → {runningTotal}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => startEdit(round)}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                                aria-label="Editar mano"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRound(round.id)}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger-text)] transition-colors"
                                aria-label="Eliminar mano"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              ) : matchHistory.length === 0 ? (
                <div className="py-14 text-center text-[14px] text-[var(--text-tertiary)]">
                  No hay partidas completadas todavía.
                </div>
              ) : (
                matchHistory.map((match) => (
                  <div
                    key={match.id}
                    className="px-4 py-3.5 rounded-2xl border border-[var(--glass-divider)] space-y-2.5"
                    style={{ backgroundColor: 'var(--segment-track)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Trophy
                          className="w-3.5 h-3.5 text-[var(--accent-champagne)] shrink-0"
                          strokeWidth={1.9}
                        />
                        <span className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                          {match.winnerName}
                        </span>
                        {match.isZapato && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-[var(--glass-border)] text-[var(--text-secondary)]">
                            Zapato
                          </span>
                        )}
                      </div>
                      <span className="text-[12px] tabular-nums text-[var(--text-tertiary)] shrink-0">
                        {formatTime(match.completedAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums text-[var(--text-secondary)]">
                      {match.scores.map((s) => (
                        <span
                          key={s.participantId}
                          className="inline-flex items-center gap-1.5"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: ACCENT_CSS_VAR[s.colorKey] }}
                          />
                          <span>{s.name}</span>
                          <span className="font-medium text-[var(--text-primary)]">
                            {s.score}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
