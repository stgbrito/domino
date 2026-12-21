import { Plus, Undo2 } from 'lucide-react';
import { ACCENT_CSS_VAR } from '../lib/scoring';
import type { GameMode, Participant } from '../types/domino';

interface ActionDockProps {
  mode: GameMode;
  participants: Participant[];
  canUndo: boolean;
  onQuickAdd: (participantId: string) => void;
  onUndo: () => void;
}

export function ActionDock({
  mode,
  participants,
  canUndo,
  onQuickAdd,
  onUndo,
}: ActionDockProps) {
  return (
    <div className="w-full max-w-2xl mx-auto pt-4 sm:pt-5 flex items-center justify-center gap-2.5">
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
        disabled={!canUndo}
        className="glass-icon-btn w-[54px] h-[54px] rounded-full flex items-center justify-center shrink-0 disabled:opacity-30"
        aria-label="Deshacer última mano"
      >
        <Undo2 className="w-[18px] h-[18px]" strokeWidth={1.8} />
      </button>
    </div>
  );
}
