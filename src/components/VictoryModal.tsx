import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { ACCENT_CSS_VAR } from '../lib/scoring';
import type { CompletedMatch, ThemeMode } from '../types/domino';
import { VictoryBurst } from './VictoryBurst';

interface VictoryModalProps {
  match: CompletedMatch | null;
  open: boolean;
  theme: ThemeMode;
  onNewMatch: () => void;
  onViewHistory: () => void;
  onClose: () => void;
}

export function VictoryModal({
  match,
  open,
  theme,
  onNewMatch,
  onViewHistory,
  onClose,
}: VictoryModalProps) {
  const winnerColor = match
    ? match.scores.find((s) => s.participantId === match.winnerId)?.colorKey
    : undefined;
  const accentKey = winnerColor ?? 'champagne';
  const accent = ACCENT_CSS_VAR[accentKey];

  useEffect(() => {
    if (!open || !match) return;
    try {
      navigator.vibrate?.([16, 45, 24]);
    } catch {
      // Ignore if vibration API unavailable
    }
  }, [open, match]);

  return (
    <AnimatePresence>
      {open && match && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Victoria"
        >
          {/* Soft frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
            style={{
              backgroundColor: 'var(--glass-backdrop)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }}
            onClick={onClose}
          />

          {/* Minimal optical crystal refraction burst behind the modal */}
          <VictoryBurst
            key={match.id}
            accentKey={accentKey}
            theme={theme}
            isZapato={match.isZapato}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.91, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="glass-sheet relative z-10 w-full max-w-[380px] rounded-[32px] p-7 text-center overflow-hidden"
          >
            {/* Upper subtle accent aura — strictly confined to top region */}
            <motion.div
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: [0, 0.22, 0.13], scale: [0.7, 1.05, 1] }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[150px]"
              style={{
                background: `radial-gradient(ellipse 80% 95% at 50% 0%, ${accent}, transparent 72%)`,
              }}
              aria-hidden="true"
            />

            {/* Expanding hairline accent edge at top bevel */}
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-x-0 top-0 h-px origin-center"
              style={{
                background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
              }}
              aria-hidden="true"
            />

            {/* Single diagonal optical glass sheen sweep */}
            <motion.div
              initial={{ x: '-120%', opacity: 0 }}
              animate={{ x: '140%', opacity: [0, 1, 0] }}
              transition={{
                duration: 1.05,
                delay: 0.18,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12"
              style={{
                background:
                  theme === 'light'
                    ? 'linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)'
                    : 'linear-gradient(90deg, transparent, rgba(255,255,255,0.16), transparent)',
              }}
              aria-hidden="true"
            />

            {/* Trophy medallion with expanding refraction halo */}
            <div className="relative mx-auto mb-5 w-14 h-14 flex items-center justify-center">
              <motion.span
                initial={{ scale: 0.72, opacity: 0.65 }}
                animate={{ scale: 1.85, opacity: 0 }}
                transition={{
                  duration: 0.95,
                  delay: 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-none absolute inset-0 rounded-2xl border"
                style={{ borderColor: accent }}
                aria-hidden="true"
              />
              <motion.div
                initial={{ scale: 0.65, rotate: -12, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 400,
                  damping: 22,
                  delay: 0.08,
                }}
                className="relative w-14 h-14 rounded-2xl glass-icon-btn flex items-center justify-center"
              >
                <Trophy
                  className="w-6 h-6"
                  style={{ color: accent }}
                  strokeWidth={1.8}
                />
              </motion.div>
            </div>

            {/* Winner title + Zapato badge */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.38,
                delay: 0.15,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative flex items-center justify-center gap-2 mb-1"
            >
              <h2 className="text-[26px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {match.winnerName}
              </h2>
              {match.isZapato && (
                <span
                  className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border text-[var(--text-primary)]"
                  style={{
                    borderColor: `color-mix(in srgb, ${accent} 45%, transparent)`,
                  }}
                >
                  Zapato
                </span>
              )}
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.36,
                delay: 0.21,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative text-[14px] text-[var(--text-secondary)] tabular-nums mb-6"
            >
              Victoria en {match.handsCount}{' '}
              {match.handsCount === 1 ? 'mano' : 'manos'}
            </motion.p>

            {/* Staggered score breakdown */}
            <div className="relative space-y-2 mb-7">
              {match.scores.map((s, idx) => {
                const isWinner = s.participantId === match.winnerId;
                return (
                  <motion.div
                    key={s.participantId}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.34,
                      delay: 0.27 + idx * 0.06,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex items-center justify-between px-4 py-2.5 rounded-2xl border"
                    style={{
                      backgroundColor: 'var(--segment-track)',
                      borderColor: isWinner
                        ? `color-mix(in srgb, ${accent} 32%, transparent)`
                        : 'var(--glass-divider)',
                    }}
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
                  </motion.div>
                );
              })}
            </div>

            {/* Clean action buttons */}
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.34,
                delay: 0.38,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative grid grid-cols-2 gap-2.5"
            >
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
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
