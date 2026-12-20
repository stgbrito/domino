import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { ACCENT_CSS_VAR, getRemainingPoints } from '../lib/scoring';
import type { Participant } from '../types/domino';
import { AnimatedScore } from './AnimatedScore';

interface ScoreCardProps {
  participant: Participant;
  score: number;
  targetScore: number | null;
  isLeading: boolean;
  compact?: boolean;
  onAddPoints: () => void;
  onRename: (name: string) => void;
}

export function ScoreCard({
  participant,
  score,
  targetScore,
  isLeading,
  compact = false,
  onAddPoints,
  onRename,
}: ScoreCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(participant.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(participant.name);
  }, [participant.name]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commitName = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== participant.name) {
      onRename(trimmed);
    } else {
      setDraft(participant.name);
    }
  };

  const accent = ACCENT_CSS_VAR[participant.colorKey];
  const remaining = getRemainingPoints(score, targetScore);
  const progress =
    targetScore !== null && targetScore > 0
      ? Math.min(100, (score / targetScore) * 100)
      : 0;

  return (
    <motion.div
      layout
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (!editing) onAddPoints();
      }}
      onKeyDown={(e) => {
        if (editing) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAddPoints();
        }
      }}
      className={`glass-card relative flex flex-col justify-between rounded-[28px] select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
        compact
          ? 'min-h-[188px] sm:min-h-[218px] p-5 sm:p-6'
          : 'min-h-[296px] sm:min-h-[348px] p-6 sm:p-8'
      }`}
      aria-label={`Anotar puntos para ${participant.name}, puntaje actual ${score}`}
    >
      {/* Top row: subtle dot + inline editable name + series wins */}
      <div className="flex items-center justify-between gap-2 min-h-[28px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0 transition-transform duration-300"
            style={{
              backgroundColor: accent,
              boxShadow: isLeading ? `0 0 10px ${accent}` : 'none',
            }}
            aria-hidden="true"
          />
          {editing ? (
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={18}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  commitName();
                } else if (e.key === 'Escape') {
                  setDraft(participant.name);
                  setEditing(false);
                }
              }}
              aria-label="Editar nombre"
              className="w-full max-w-[140px] bg-transparent border-b border-[var(--glass-border-strong)] text-[14px] sm:text-[15px] font-medium text-[var(--text-primary)] outline-none pb-0.5"
            />
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(true);
              }}
              className="truncate text-[14px] sm:text-[15px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors text-left"
              title="Tocar para editar nombre"
            >
              {participant.name}
            </button>
          )}
        </div>

        {participant.seriesWins > 0 && (
          <span
            className="inline-flex items-center gap-1 text-[12px] font-medium tabular-nums text-[var(--text-tertiary)] shrink-0"
            aria-label={`${participant.seriesWins} partidas ganadas`}
          >
            <Trophy className="w-3 h-3" strokeWidth={1.9} />
            {participant.seriesWins}
          </span>
        )}
      </div>

      {/* Hero score */}
      <div className="flex-1 flex items-center justify-center py-4">
        <AnimatedScore
          value={score}
          className={`font-light tracking-[-0.055em] leading-none text-[var(--text-primary)] ${
            compact
              ? 'text-[clamp(3.25rem,11vw,4.75rem)]'
              : 'text-[clamp(4.25rem,15vw,6.75rem)]'
          }`}
        />
      </div>

      {/* Subtle hairline progress filament */}
      <div className="space-y-2.5">
        {targetScore !== null ? (
          <>
            <div
              className="w-full h-[3px] rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--track-bg)' }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: accent }}
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{
                  type: 'spring',
                  stiffness: 220,
                  damping: 28,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[12px] font-medium tabular-nums text-[var(--text-tertiary)]">
              <span>{remaining === 0 ? 'Meta alcanzada' : `Faltan ${remaining}`}</span>
            </div>
          </>
        ) : (
          <div className="h-[19px]" aria-hidden="true" />
        )}
      </div>
    </motion.div>
  );
}
