import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Link2, RefreshCw, X } from 'lucide-react';
import type { SyncStatus } from '../lib/persistence';
import type { GameMode, GameSettings } from '../types/domino';

const TARGET_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: '100', value: 100 },
  { label: '150', value: 150 },
  { label: '200', value: 200 },
  { label: 'Libre', value: null },
];

const BONUS_VALUES = [25, 30, 50];
const PLAYER_COUNTS: Array<2 | 3 | 4> = [2, 3, 4];

interface SettingsSheetProps {
  open: boolean;
  settings: GameSettings;
  hasSeriesData: boolean;
  tableLabel: string;
  roomId: string;
  canAddTable: boolean;
  syncStatus: SyncStatus;
  onClose: () => void;
  onRequestModeChange: (mode: GameMode, playerCount?: 2 | 3 | 4) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onAddTable: () => void;
  onResetSeries: () => void;
}

export function SettingsSheet({
  open,
  settings,
  hasSeriesData,
  tableLabel,
  roomId,
  canAddTable,
  syncStatus,
  onClose,
  onRequestModeChange,
  onUpdateSettings,
  onAddTable,
  onResetSeries,
}: SettingsSheetProps) {
  const [customTarget, setCustomTarget] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopyLink = async () => {
    try {
      const shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set('m', roomId);
      await navigator.clipboard.writeText(shareUrl.toString());
      setCopied(true);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const syncLabel =
    syncStatus === 'synced'
      ? 'Sincronizado · 7 días'
      : syncStatus === 'saving'
        ? 'Guardando…'
        : syncStatus === 'offline'
          ? 'Solo en este dispositivo'
          : 'Auto-respaldo activo';

  const syncDotColor =
    syncStatus === 'synced'
      ? 'var(--accent-jade)'
      : syncStatus === 'saving'
        ? 'var(--accent-champagne)'
        : 'var(--text-tertiary)';

  const isPreset = TARGET_PRESETS.some(
    (p) => p.value === settings.targetScore,
  );

  const applyCustomTarget = () => {
    const parsed = Number.parseInt(customTarget, 10);
    if (!Number.isNaN(parsed) && parsed >= 10 && parsed <= 999) {
      onUpdateSettings({ targetScore: parsed });
      setCustomTarget('');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ajustes"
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
            className="glass-sheet relative z-10 w-full max-w-[440px] max-h-[85dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-6"
          >
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-medium text-[var(--text-primary)]">
                Ajustes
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

            {/* Mode */}
            <div className="space-y-2.5">
              <div className="text-[12px] font-medium text-[var(--text-tertiary)] uppercase tracking-[0.06em]">
                Modalidad
              </div>
              <div className="glass-segment-track p-1 rounded-full grid grid-cols-2 gap-1">
                {(
                  [
                    { id: 'pairs', label: 'Parejas' },
                    { id: 'individual', label: 'Individual' },
                  ] as const
                ).map((item) => {
                  const active = settings.mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (settings.mode !== item.id) {
                          onRequestModeChange(
                            item.id,
                            item.id === 'individual' ? 4 : 2,
                          );
                        }
                      }}
                      className={`relative h-9 rounded-full text-[13px] font-medium transition-colors ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="settings-mode-pill"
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

              {settings.mode === 'individual' && (
                <div className="glass-segment-track p-1 rounded-full grid grid-cols-3 gap-1">
                  {PLAYER_COUNTS.map((count) => {
                    const active = settings.playerCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          if (settings.playerCount !== count) {
                            onRequestModeChange('individual', count);
                          }
                        }}
                        className={`relative h-8 rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                          active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-count-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 420,
                              damping: 34,
                            }}
                            className="glass-segment-thumb absolute inset-0 rounded-full"
                          />
                        )}
                        <span className="relative z-10">{count} jugadores</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Target Score */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[var(--text-tertiary)] uppercase tracking-[0.06em]">
                  Meta
                </span>
                {!isPreset && settings.targetScore !== null && (
                  <span className="text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
                    {settings.targetScore} pts
                  </span>
                )}
              </div>
              <div className="glass-segment-track p-1 rounded-full grid grid-cols-4 gap-1">
                {TARGET_PRESETS.map((preset) => {
                  const active = settings.targetScore === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ targetScore: preset.value })
                      }
                      className={`relative h-9 rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="settings-target-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="glass-segment-thumb absolute inset-0 rounded-full"
                        />
                      )}
                      <span className="relative z-10">{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={10}
                  max={999}
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyCustomTarget();
                  }}
                  placeholder="Otra meta (ej. 120)"
                  className="flex-1 h-9 px-3.5 rounded-full text-[13px] tabular-nums bg-transparent border border-[var(--glass-border)] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--glass-border-strong)]"
                />
                <button
                  type="button"
                  disabled={!customTarget}
                  onClick={applyCustomTarget}
                  className="glass-pill h-9 px-4 rounded-full text-[13px] font-medium disabled:opacity-35"
                >
                  Aplicar
                </button>
              </div>
            </div>

            {/* Bonuses */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[14px] font-medium text-[var(--text-primary)]">
                  Bonos rápidos
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.bonusesEnabled}
                  aria-label="Activar bonos rápidos"
                  onClick={() =>
                    onUpdateSettings({
                      bonusesEnabled: !settings.bonusesEnabled,
                    })
                  }
                  className="w-12 h-7 rounded-full p-0.5 transition-colors flex items-center"
                  style={{
                    backgroundColor: settings.bonusesEnabled
                      ? 'var(--toggle-on)'
                      : 'var(--toggle-off)',
                    justifyContent: settings.bonusesEnabled
                      ? 'flex-end'
                      : 'flex-start',
                  }}
                >
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    className="w-6 h-6 rounded-full shadow-sm"
                    style={{
                      backgroundColor: settings.bonusesEnabled
                        ? 'var(--toggle-knob-on)'
                        : 'var(--toggle-knob-off)',
                    }}
                  />
                </button>
              </div>

              {settings.bonusesEnabled && (
                <div className="glass-segment-track p-1 rounded-full grid grid-cols-3 gap-1">
                  {BONUS_VALUES.map((val) => {
                    const active = settings.bonusPoints === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onUpdateSettings({ bonusPoints: val })}
                        className={`relative h-8 rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                          active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="settings-bonus-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 420,
                              damping: 34,
                            }}
                            className="glass-segment-thumb absolute inset-0 rounded-full"
                          />
                        )}
                        <span className="relative z-10">+{val}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Keep awake */}
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--glass-divider)]">
              <span className="text-[14px] font-medium text-[var(--text-primary)] pt-3">
                Mantener pantalla activa
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.keepAwake}
                aria-label="Mantener pantalla activa"
                onClick={() =>
                  onUpdateSettings({ keepAwake: !settings.keepAwake })
                }
                className="w-12 h-7 mt-3 rounded-full p-0.5 transition-colors flex items-center"
                style={{
                  backgroundColor: settings.keepAwake
                    ? 'var(--toggle-on)'
                    : 'var(--toggle-off)',
                  justifyContent: settings.keepAwake
                    ? 'flex-end'
                    : 'flex-start',
                }}
              >
                <motion.span
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                  className="w-6 h-6 rounded-full shadow-sm"
                  style={{
                    backgroundColor: settings.keepAwake
                      ? 'var(--toggle-knob-on)'
                      : 'var(--toggle-knob-off)',
                  }}
                />
              </button>
            </div>

            {/* Room Backup (Local-First + Cloudflare KV TTL) */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--glass-divider)]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] font-medium text-[var(--text-tertiary)] uppercase tracking-[0.06em]">
                  Respaldo de mesa
                </span>
                <span className="text-[12px] font-mono tracking-[0.08em] text-[var(--text-secondary)]">
                  {tableLabel.toUpperCase()} · {roomId.toUpperCase()}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: syncDotColor }}
                  aria-hidden="true"
                />
                <span>{syncLabel}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="glass-pill h-10 px-3 rounded-full inline-flex items-center justify-center gap-2 text-[13px] font-medium"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                      <span>Copiar enlace</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={!canAddTable}
                  onClick={() => {
                    onAddTable();
                    onClose();
                  }}
                  className="glass-pill h-10 px-3 rounded-full inline-flex items-center justify-center gap-2 text-[13px] font-medium disabled:opacity-35"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.85} />
                  <span>Agregar mesa</span>
                </button>
              </div>
            </div>

            {/* Reset series */}
            <div className="pt-2">
              <button
                type="button"
                disabled={!hasSeriesData}
                onClick={onResetSeries}
                className="glass-pill w-full h-11 rounded-full text-[14px] font-medium disabled:opacity-35"
                style={
                  hasSeriesData
                    ? {
                        color: 'var(--danger-text)',
                        borderColor: 'var(--danger-border)',
                        background: 'var(--danger-bg)',
                      }
                    : undefined
                }
              >
                Reiniciar serie
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
