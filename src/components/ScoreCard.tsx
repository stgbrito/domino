import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Trophy } from 'lucide-react';
import { ACCENT_CSS_VAR, getRemainingPoints } from '../lib/scoring';
import type { Participant } from '../types/domino';
import { AnimatedScore } from './AnimatedScore';

interface ScoreCardProps {
  participant: Participant;
  score: number;
  targetScore: number | null;
  isLeading: boolean;
  compact?: boolean;
  bonusesEnabled: boolean;
  bonusPoints: number;
  onAddPoints: () => void;
  onQuickPase: () => void;
  onRename: (name: string) => void;
}

export function ScoreCard({
  participant,
  score,
  targetScore,
  isLeading,
  compact = false,
  bonusesEnabled,
  bonusPoints,
  onAddPoints,
  onQuickPase,
  onRename,
}: ScoreCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(participant.name);
  const [paseFeedback, setPaseFeedback] = useState<{
    id: number;
    points: number;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const suppressScoreClickRef = useRef(false);
  const paseSeqRef = useRef(0);
  const paseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDraft(participant.name);
  }, [participant.name]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    return () => {
      if (paseTimerRef.current !== null) {
        window.clearTimeout(paseTimerRef.current);
      }
    };
  }, []);

  const commitName = () => {
    suppressScoreClickRef.current = true;
    window.setTimeout(() => {
      suppressScoreClickRef.current = false;
    }, 0);
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== participant.name) {
      onRename(trimmed);
    } else {
      setDraft(participant.name);
    }
  };

  const handleQuickPase = () => {
    onQuickPase();
    paseSeqRef.current += 1;
    setPaseFeedback({ id: paseSeqRef.current, points: bonusPoints });
    if (paseTimerRef.current !== null) {
      window.clearTimeout(paseTimerRef.current);
    }
    paseTimerRef.current = window.setTimeout(() => {
      setPaseFeedback(null);
      paseTimerRef.current = null;
    }, 700);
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
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className={`glass-card relative flex flex-col justify-between rounded-[28px] select-none ${
        compact
          ? 'min-h-[192px] sm:min-h-[218px]'
          : 'min-h-[248px] sm:min-h-[292px]'
      }`}
    >
      {/* Upper body: header + tappable hero score + progress filament */}
      <div
        className={`flex-1 flex flex-col justify-between ${
          compact
            ? 'px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4'
            : 'px-4 pt-4 pb-3.5 sm:px-6 sm:pt-6 sm:pb-4'
        }`}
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
                onClick={() => setEditing(true)}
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
        <div className="relative flex-1 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              if (editing || suppressScoreClickRef.current) return;
              onAddPoints();
            }}
            aria-label={`Anotar puntos para ${participant.name}, puntaje actual ${score}`}
            className="relative flex-1 w-full flex items-center justify-center py-3 sm:py-4 rounded-2xl cursor-pointer active:scale-[0.98] transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glass-border-strong)]"
          >
            <AnimatedScore
              value={score}
              className={`font-light tracking-[-0.055em] leading-none text-[var(--text-primary)] ${
                compact
                  ? 'text-[clamp(2.85rem,10vw,4.25rem)]'
                  : 'text-[clamp(3.75rem,14vw,6rem)]'
              }`}
            />
          </button>

          <AnimatePresence>
            {paseFeedback && (
              <motion.span
                key={paseFeedback.id}
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: -14, scale: 1 }}
                exit={{ opacity: 0, y: -24, scale: 0.95 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute top-0.5 right-1 text-[13px] font-semibold tabular-nums"
                style={{ color: accent }}
                aria-hidden="true"
              >
                +{paseFeedback.points}
              </motion.span>
            )}
          </AnimatePresence>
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
                <span>
                  {remaining === 0 ? 'Meta alcanzada' : `Faltan ${remaining}`}
                </span>
              </div>
            </>
          ) : (
            <div className="h-[19px]" aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Integrated aligned action footer */}
      <div className="score-card-actions border-t border-[var(--glass-divider)] p-2 sm:p-2.5">
        <div
          className={`grid gap-1.5 sm:gap-2 ${
            bonusesEnabled ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={onAddPoints}
            aria-label={`Anotar puntos para ${participant.name}`}
            className={`glass-card-action ${
              compact ? 'h-[42px] sm:h-[44px]' : 'h-[46px]'
            } px-2.5 rounded-[20px] sm:rounded-[18px] inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[12.5px] sm:text-[13.5px] font-medium tracking-[-0.01em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glass-border-strong)]`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />
            <span>Anotar</span>
          </button>

          {bonusesEnabled && (
            <button
              type="button"
              onClick={handleQuickPase}
              aria-label={`Sumar ${bonusPoints} puntos de pase para ${participant.name}`}
              className={`glass-card-action pase-btn ${
                compact ? 'h-[42px] sm:h-[44px]' : 'h-[46px]'
              } px-2 rounded-[20px] sm:rounded-[18px] inline-flex items-center justify-center tracking-[-0.01em] whitespace-nowrap tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--glass-border-strong)]`}
            >
              <span className="text-[13px] sm:text-[13.5px] font-medium leading-none">
                +{bonusPoints}
              </span>
              <span className="pase-btn-label font-medium text-[var(--text-secondary)]">
                Pase
              </span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
