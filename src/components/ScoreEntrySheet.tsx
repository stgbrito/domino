import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Delete, X } from 'lucide-react';
import { ACCENT_CSS_VAR, BONUS_LABELS } from '../lib/scoring';
import type { BonusType, Participant } from '../types/domino';

const BONUS_OPTIONS: BonusType[] = ['pase', 'capicua', 'chuchazo'];
const NUMPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'BACK'];

interface ScoreEntrySheetProps {
  open: boolean;
  participants: Participant[];
  scores: Record<string, number>;
  initialParticipantId: string;
  bonusesEnabled: boolean;
  bonusPoints: number;
  onClose: () => void;
  onSubmit: (participantId: string, points: number, bonus?: BonusType) => void;
}

export function ScoreEntrySheet({
  open,
  participants,
  scores,
  initialParticipantId,
  bonusesEnabled,
  bonusPoints,
  onClose,
  onSubmit,
}: ScoreEntrySheetProps) {
  const [selectedId, setSelectedId] = useState(initialParticipantId);
  const [digits, setDigits] = useState('');
  const [bonus, setBonus] = useState<BonusType | undefined>(undefined);

  useEffect(() => {
    if (open) {
      setSelectedId(initialParticipantId);
      setDigits('');
      setBonus(undefined);
    }
  }, [open, initialParticipantId]);

  const typedValue = digits ? Number.parseInt(digits, 10) : 0;
  const totalPoints = typedValue + (bonus ? bonusPoints : 0);
  const currentScore = scores[selectedId] ?? 0;

  const handleDigit = (key: string) => {
    if (key === 'C') {
      setDigits('');
      setBonus(undefined);
      return;
    }
    if (key === 'BACK') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }
    setDigits((prev) => {
      if (prev.length >= 3) return prev;
      if (prev === '' && key === '0') return '';
      return prev + key;
    });
  };

  const handleSubmit = () => {
    if (totalPoints <= 0) return;
    onSubmit(selectedId, totalPoints, bonus);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter' && totalPoints > 0) {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Backspace') {
        setDigits((prev) => prev.slice(0, -1));
      } else if (/^[0-9]$/.test(e.key)) {
        handleDigit(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const activeParticipant =
    participants.find((p) => p.id === selectedId) ?? participants[0];

  return (
    <AnimatePresence>
      {open && activeParticipant && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Anotar mano"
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
            className="glass-sheet relative z-10 w-full max-w-[420px] rounded-t-[32px] sm:rounded-[32px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <span className="text-[14px] font-medium text-[var(--text-secondary)]">
                Anotar mano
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

            {/* Participant selector with liquid sliding highlight */}
            <div className="glass-segment-track p-1 rounded-full flex items-center gap-1 mb-5">
              {participants.map((p) => {
                const isSelected = p.id === selectedId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`relative flex-1 h-9 px-2 rounded-full text-[13px] font-medium transition-colors truncate ${
                      isSelected
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="entry-active-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 34,
                        }}
                        className="glass-segment-thumb absolute inset-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5 truncate max-w-full">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: ACCENT_CSS_VAR[p.colorKey] }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{p.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Live display */}
            <div className="flex flex-col items-center justify-center py-3 mb-4 min-h-[104px]">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-[28px] font-light text-[var(--text-tertiary)]">
                  +
                </span>
                <span className="text-[56px] font-light tracking-[-0.05em] leading-none text-[var(--text-primary)]">
                  {totalPoints}
                </span>
              </div>

              <div className="mt-2.5 flex items-center gap-2 text-[13px] font-medium tabular-nums text-[var(--text-tertiary)]">
                <span>
                  {currentScore} → {currentScore + totalPoints}
                </span>
                {bonus && (
                  <button
                    type="button"
                    onClick={() => setBonus(undefined)}
                    className="glass-pill h-6 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-primary)]"
                    aria-label={`Quitar bono ${BONUS_LABELS[bonus]}`}
                  >
                    <span>
                      {BONUS_LABELS[bonus]} +{bonusPoints}
                    </span>
                    <X className="w-3 h-3 opacity-70" />
                  </button>
                )}
              </div>
            </div>

            {/* Optional quick bonuses */}
            {bonusesEnabled && (
              <div className="grid grid-cols-3 gap-2 mb-4">
                {BONUS_OPTIONS.map((type) => {
                  const active = bonus === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setBonus(active ? undefined : type)}
                      className={`h-9 px-2 rounded-full text-[12px] font-medium whitespace-nowrap transition-all ${
                        active ? 'glass-primary' : 'glass-pill text-[var(--text-secondary)]'
                      }`}
                    >
                      +{bonusPoints} {BONUS_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Liquid Glass Numpad */}
            <div className="grid grid-cols-3 gap-2.5 mb-4">
              {NUMPAD_KEYS.map((key) => {
                const isAction = key === 'C' || key === 'BACK';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleDigit(key)}
                    className={`glass-key h-[54px] rounded-2xl flex items-center justify-center tabular-nums ${
                      isAction
                        ? 'text-[16px] font-medium text-[var(--text-secondary)]'
                        : 'text-[22px] font-normal'
                    }`}
                    aria-label={
                      key === 'BACK'
                        ? 'Borrar dígito'
                        : key === 'C'
                          ? 'Limpiar'
                          : key
                    }
                  >
                    {key === 'BACK' ? (
                      <Delete className="w-5 h-5" strokeWidth={1.65} />
                    ) : (
                      key
                    )}
                  </button>
                );
              })}
            </div>

            {/* Primary confirm */}
            <button
              type="button"
              disabled={totalPoints <= 0}
              onClick={handleSubmit}
              className="glass-primary w-full h-[54px] rounded-full text-[15px] font-medium tracking-[-0.01em] tabular-nums"
            >
              {totalPoints > 0 ? `Anotar +${totalPoints}` : 'Anotar'}
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
