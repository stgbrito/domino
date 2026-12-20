import { AnimatePresence, motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { ACCENT_CSS_VAR } from '../lib/scoring';
import type { CompletedMatch } from '../types/domino';

interface VictoryModalProps {
  match: CompletedMatch | null;
  open: boolean;
  onNewMatch: () => void;
  onViewHistory: () => void;
  onClose: () => void;
}

export function VictoryModal({
  match,
  open,
  onNewMatch,
  onViewHistory,
  onClose,
}: VictoryModalProps) {
  const winnerColor = match
    ? match.scores.find((s) => s.participantId === match.winnerId)?.colorKey
    : undefined;
  const accent = winnerColor
    ? ACCENT_CSS_VAR[winnerColor]
    : 'var(--accent-champagne)';

  return (
    <AnimatePresence>
      {open && match && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Victoria"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0"
            style={{ backgroundColor: 'var(--glass-backdrop)' }}
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="glass-sheet relative z-10 w-full max-w-[380px] rounded-[32px] p-7 text-center overflow-hidden"
          >
            <div
              className="absolute inset-x-0 top-0 h-px"
              style={{
                background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
              }}
              aria-hidden="true"
            />

            <div className="mx-auto mb-4 w-12 h-12 rounded-2xl glass-icon-btn flex items-center justify-center">
              <Trophy
                className="w-5 h-5"
                style={{ color: accent }}
                strokeWidth={1.85}
              />
            </div>

            <div className="flex items-center justify-center gap-2 mb-1">
              <h2 className="text-[26px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {match.winnerName}
              </h2>
              {match.isZapato && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-[var(--glass-border-strong)] text-[var(--text-primary)]">
                  Zapato
                </span>
              )}
            </div>

            <p className="text-[14px] text-[var(--text-secondary)] tabular-nums mb-6">
              Victoria en {match.handsCount}{' '}
              {match.handsCount === 1 ? 'mano' : 'manos'}
            </p>

            <div className="space-y-2 mb-7">
              {match.scores.map((s) => {
                const isWinner = s.participantId === match.winnerId;
                return (
                  <div
                    key={s.participantId}
                    className="flex items-center justify-between px-4 py-2.5 rounded-2xl border border-[var(--glass-divider)]"
                    style={{ backgroundColor: 'var(--segment-track)' }}
                  >
                    <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--text-primary)]">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: ACCENT_CSS_VAR[s.colorKey] }}
                      />
                      {s.name}
                    </span>
                    <span
                      className={`text-[18px] tabular-nums ${
                        isWinner
                          ? 'font-medium text-[var(--text-primary)]'
                          : 'font-light text-[var(--text-secondary)]'
                      }`}
                    >
                      {s.score}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onViewHistory}
                className="glass-pill h-12 rounded-full text-[14px] font-medium"
              >
                Ver historial
              </button>
              <button
                type="button"
                onClick={onNewMatch}
                className="glass-primary h-12 rounded-full text-[14px] font-medium"
              >
                Nueva partida
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
