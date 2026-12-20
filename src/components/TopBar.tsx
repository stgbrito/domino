import { AnimatePresence, motion } from 'framer-motion';
import { History, Moon, RotateCcw, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/domino';

interface TopBarProps {
  targetScore: number | null;
  theme: ThemeMode;
  hasRounds: boolean;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onToggleTheme: () => void;
  onResetMatch: () => void;
}

export function TopBar({
  targetScore,
  theme,
  hasRounds,
  onOpenSettings,
  onOpenHistory,
  onToggleTheme,
  onResetMatch,
}: TopBarProps) {
  return (
    <header className="w-full max-w-2xl mx-auto flex items-center justify-between gap-3 pt-1">
      <button
        type="button"
        onClick={onOpenSettings}
        className="flex items-center gap-2.5 group focus:outline-none"
        aria-label="Abrir ajustes"
      >
        <span
          className="glass-icon-btn w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            width="16"
            height="22"
            viewBox="0 0 16 22"
            fill="none"
            className="opacity-90"
          >
            <rect
              x="1"
              y="1"
              width="14"
              height="20"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <line
              x1="3.5"
              y1="11"
              x2="12.5"
              y2="11"
              stroke="currentColor"
              strokeOpacity="0.4"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="8" cy="6" r="1.45" fill="currentColor" />
            <circle cx="5.5" cy="15.8" r="1.3" fill="currentColor" />
            <circle cx="10.5" cy="15.8" r="1.3" fill="currentColor" />
          </svg>
        </span>
        <span className="text-[15px] font-medium tracking-[-0.01em] text-[var(--text-primary)] opacity-90 group-hover:opacity-100 transition-opacity">
          Dominó
        </span>
      </button>

      <nav className="flex items-center gap-2" aria-label="Controles">
        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-pill h-9 px-3.5 rounded-full text-[13px] font-medium tracking-[-0.01em] tabular-nums whitespace-nowrap"
          aria-label="Configurar meta y modalidad"
        >
          {targetScore !== null ? `${targetScore} pts` : 'Libre'}
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="glass-icon-btn relative w-9 h-9 rounded-full flex items-center justify-center"
          aria-label="Historial"
        >
          <History className="w-[17px] h-[17px]" strokeWidth={1.75} />
          {hasRounds && (
            <span
              className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[var(--accent-sapphire)]"
              aria-hidden="true"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="glass-icon-btn w-9 h-9 rounded-full flex items-center justify-center overflow-hidden"
          aria-label={
            theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ opacity: 0, rotate: -35, scale: 0.75 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 35, scale: 0.75 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun className="w-[17px] h-[17px]" strokeWidth={1.75} />
              ) : (
                <Moon className="w-[17px] h-[17px]" strokeWidth={1.75} />
              )}
            </motion.span>
          </AnimatePresence>
        </button>

        <button
          type="button"
          onClick={onResetMatch}
          disabled={!hasRounds}
          className="glass-icon-btn w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-35"
          aria-label="Nueva partida"
        >
          <RotateCcw className="w-[16px] h-[16px]" strokeWidth={1.75} />
        </button>
      </nav>
    </header>
  );
}
