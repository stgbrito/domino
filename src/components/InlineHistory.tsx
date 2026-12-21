import { useState, type RefObject } from 'react';
import { motion } from 'framer-motion';
import { Check, Pencil, Trash2, Trophy, Undo2 } from 'lucide-react';
import {
  ACCENT_CSS_VAR,
  BONUS_LABELS,
  computeRoundTimeline,
} from '../lib/scoring';
import type { CompletedMatch, Participant, RoundEntry } from '../types/domino';

type HistoryTab = 'hands' | 'matches';

interface InlineHistoryProps {
  participants: Participant[];
  rounds: RoundEntry[];
  matchHistory: CompletedMatch[];
  sectionRef?: RefObject<HTMLElement | null>;
  onEditRound: (roundId: string, points: number) => void;
  onDeleteRound: (roundId: string) => void;
  onUndo: () => void;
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

export function InlineHistory({
  participants,
  rounds,
  matchHistory,
  sectionRef,
  onEditRound,
  onDeleteRound,
  onUndo,
}: InlineHistoryProps) {
  const [tab, setTab] = useState<HistoryTab>('hands');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const timeline = computeRoundTimeline(participants, rounds).reverse();
  const hasAnyHistory = rounds.length > 0 || matchHistory.length > 0;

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

  if (!hasAnyHistory) {
    return (
      <section
        ref={sectionRef}
        className="w-full max-w-2xl mx-auto mt-14 sm:mt-10 text-center"
        aria-label="Historial"
      >
        <p className="py-2 text-[12px] font-medium tracking-[0.01em] text-[var(--text-tertiary)]">
          Sin manos todavía
        </p>
      </section>
    );
  }

  return (
    <motion.section
      ref={sectionRef}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="glass-card w-full max-w-2xl mx-auto mt-14 sm:mt-10 rounded-[24px] overflow-hidden"
      aria-label="Historial"
    >
      {/* Minimal underline tab header */}
      <div className="px-4 sm:px-5 border-b border-[var(--glass-divider)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 sm:gap-5">
          {(
            [
              { id: 'hands', label: 'Manos', count: rounds.length },
              { id: 'matches', label: 'Partidas', count: matchHistory.length },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative py-3 text-[13px] font-medium tabular-nums transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <span>{item.label}</span>
                <span className="opacity-60 font-normal">{item.count}</span>
                {active && (
                  <motion.span
                    layoutId="inline-history-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-[1.5px] rounded-full bg-[var(--text-primary)] opacity-80"
                  />
                )}
              </button>
            );
          })}
        </div>

        {rounds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              onUndo();
            }}
            className="glass-card-action h-7 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glass-border-strong)]"
            aria-label="Deshacer última mano"
          >
            <Undo2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            <span>Deshacer</span>
          </button>
        )}
      </div>

      {/* Scrollable hairline list */}
      <div className="max-h-[248px] sm:max-h-[280px] overflow-y-auto overscroll-contain glass-scroll divide-y divide-[var(--glass-divider)]">
        {tab === 'hands' ? (
          timeline.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
              Aún no hay manos en esta partida.
            </div>
          ) : (
            timeline.map(({ round, handNumber, participant, runningTotal }) => {
              const isEditing = editingId === round.id;
              return (
                <div
                  key={round.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[12px] font-medium tabular-nums text-[var(--text-tertiary)] w-6 shrink-0">
                      #{handNumber}
                    </span>
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: ACCENT_CSS_VAR[participant.colorKey],
                      }}
                      aria-hidden="true"
                    />
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                        {participant.name}
                      </span>
                      {round.bonus && BONUS_LABELS[round.bonus] && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-[var(--glass-border)] text-[var(--text-secondary)] shrink-0">
                          {BONUS_LABELS[round.bonus]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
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
                        <div className="flex items-baseline gap-2 tabular-nums mr-1">
                          <span className="text-[14px] font-medium text-[var(--text-primary)]">
                            +{round.points}
                          </span>
                          <span className="text-[12px] text-[var(--text-tertiary)] hidden sm:inline">
                            → {runningTotal}
                          </span>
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
          <div className="py-10 text-center text-[13px] text-[var(--text-tertiary)]">
            No hay partidas completadas todavía.
          </div>
        ) : (
          matchHistory.map((match) => (
            <div key={match.id} className="px-4 sm:px-5 py-3.5 space-y-2">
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
                      Lisa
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
    </motion.section>
  );
}
