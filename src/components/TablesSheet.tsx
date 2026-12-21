import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Link2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { TableSummary } from '../hooks/useDominoStore';
import { ACCENT_CSS_VAR } from '../lib/scoring';

interface TablesSheetProps {
  open: boolean;
  tableSummaries: TableSummary[];
  activeRoomId: string;
  canAddTable: boolean;
  onClose: () => void;
  onSelectTable: (roomId: string) => void;
  onAddTable: () => void;
  onRenameTable: (roomId: string, label: string) => void;
  onRequestDeleteTable: (roomId: string, label: string) => void;
}

export function TablesSheet({
  open,
  tableSummaries,
  activeRoomId,
  canAddTable,
  onClose,
  onSelectTable,
  onAddTable,
  onRenameTable,
  onRequestDeleteTable,
}: TablesSheetProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const startEdit = (roomId: string, currentLabel: string) => {
    setEditingId(roomId);
    setDraftLabel(currentLabel);
  };

  const commitEdit = (roomId: string) => {
    const trimmed = draftLabel.trim();
    if (trimmed) {
      onRenameTable(roomId, trimmed);
    }
    setEditingId(null);
  };

  const handleCopyLink = async (roomId: string) => {
    try {
      const shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set('m', roomId);
      await navigator.clipboard.writeText(shareUrl.toString());
      setCopiedId(roomId);
    } catch {
      // Ignore clipboard failures
    }
  };

  const canDelete = tableSummaries.length > 1;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mesas"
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
            className="glass-sheet relative z-10 w-full max-w-[440px] max-h-[82dvh] flex flex-col rounded-t-[32px] sm:rounded-[32px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-[15px] font-medium text-[var(--text-primary)]">
                Mesas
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

            <div className="flex-1 overflow-y-auto glass-scroll -mx-1 px-1 space-y-2 mb-5">
              {tableSummaries.map(({ table, state, scores, handsCount }) => {
                const isActive = table.roomId === activeRoomId;
                const isEditing = editingId === table.roomId;
                const isCopied = copiedId === table.roomId;

                return (
                  <div
                    key={table.roomId}
                    onClick={() => {
                      if (!isEditing) {
                        onSelectTable(table.roomId);
                        onClose();
                      }
                    }}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[var(--glass-border-strong)]'
                        : 'border-[var(--glass-divider)] hover:border-[var(--glass-border)]'
                    }`}
                    style={{
                      backgroundColor: isActive
                        ? 'rgba(255, 255, 255, 0.06)'
                        : 'var(--segment-track)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          value={draftLabel}
                          maxLength={18}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          onBlur={() => commitEdit(table.roomId)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') commitEdit(table.roomId);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          aria-label="Editar nombre de mesa"
                          className="w-full max-w-[160px] bg-transparent border-b border-[var(--glass-border-strong)] text-[14px] font-medium text-[var(--text-primary)] outline-none pb-0.5"
                        />
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                            {table.label}
                          </span>
                          <span className="text-[11px] font-mono tracking-[0.06em] text-[var(--text-tertiary)] shrink-0">
                            {table.roomId.toUpperCase()}
                          </span>
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {handsCount === 0 ? (
                          <span className="text-[var(--text-tertiary)]">
                            Sin manos
                          </span>
                        ) : (
                          state.participants.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: ACCENT_CSS_VAR[p.colorKey],
                                }}
                                aria-hidden="true"
                              />
                              <span className="truncate max-w-[84px]">
                                {p.name}
                              </span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {scores[p.id] ?? 0}
                              </span>
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isEditing ? (
                        <button
                          type="button"
                          onClick={() => commitEdit(table.roomId)}
                          className="glass-icon-btn w-8 h-8 rounded-full flex items-center justify-center"
                          aria-label="Guardar nombre"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(table.roomId)}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                            aria-label="Copiar enlace de mesa"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-[var(--accent-jade)]" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              startEdit(table.roomId, table.label)
                            }
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                            aria-label="Renombrar mesa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canDelete}
                            onClick={() =>
                              onRequestDeleteTable(table.roomId, table.label)
                            }
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger-text)] transition-colors disabled:opacity-25"
                            aria-label="Eliminar mesa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!canAddTable}
              onClick={() => {
                onAddTable();
                onClose();
              }}
              className="glass-primary w-full h-12 rounded-full inline-flex items-center justify-center gap-2 text-[14px] font-medium"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              <span>{canAddTable ? 'Agregar mesa' : 'Máximo 8 mesas'}</span>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
