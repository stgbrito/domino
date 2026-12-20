import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Undo2 } from 'lucide-react';
import { ACCENT_CSS_VAR } from '../lib/scoring';
import type { GameMode, Participant, RoundEntry } from '../types/domino';

interface ActionDockProps {
  mode: GameMode;
  participants: Participant[];
  lastRound: RoundEntry | null;
  handCount: number;
  onQuickAdd: (participantId: string) => void;
  onUndo: () => void;
  onOpenHistory: () => void;
}

export function ActionDock({
  mode,
  participants,
  lastRound,
  handCount,
  onQuickAdd,
  onUndo,
  onOpenHistory,
}: ActionDockProps) {
  const lastParticipant = lastRound
    ? participants.find((p) => p.id === lastRound.participantId)
    : undefined;

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-3 pt-4">
      <div className="min-h-[32px] flex items-center justify-center">
        <AnimatePresence mode="wait">
          {lastRound && lastParticipant && (
            <motion.button
              key={lastRound.id}
              type="button"
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={onOpenHistory}
              className="glass-pill h-8 px-3.5 rounded-full inline-flex items-center gap-2 text-[12px] font-medium tabular-nums text-[var(--text-secondary)]"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: ACCENT_CSS_VAR[lastParticipant.colorKey],
                }}
                aria-hidden="true"
              />
              <span>
                Mano {handCount} · +{lastRound.points} {lastParticipant.name}
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className="w-full flex items-center justify-center gap-2.5">
        {mode === 'pairs' ? (
          participants.slice(0, 2).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onQuickAdd(p.id)}
              className="glass-pill flex-1 h-[54px] px-4 rounded-full inline-flex items-center justify-center gap-2 text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap overflow-hidden"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: ACCENT_CSS_VAR[p.colorKey] }}
                aria-hidden="true"
              />
              <span className="truncate">+ {p.name}</span>
            </button>
          ))
        ) : (
          <button
            type="button"
            onClick={() => {
              if (participants[0]) onQuickAdd(participants[0].id);
            }}
            className="glass-primary flex-1 h-[54px] px-6 rounded-full inline-flex items-center justify-center gap-2 text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap"
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.2} />
            <span>Anotar</span>
          </button>
        )}

        <button
          type="button"
          onClick={onUndo}
          disabled={!lastRound}
          className="glass-icon-btn w-[54px] h-[54px] rounded-full flex items-center justify-center shrink-0 disabled:opacity-30"
          aria-label="Deshacer última mano"
        >
          <Undo2 className="w-[18px] h-[18px]" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
