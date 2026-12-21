import { AnimatePresence, motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import type { TableSummary } from '../hooks/useDominoStore';

interface TableBarProps {
  tableSummaries: TableSummary[];
  activeRoomId: string;
  canAddTable: boolean;
  onSelectTable: (roomId: string) => void;
  onAddTable: () => void;
  onManageTables: () => void;
}

export function TableBar({
  tableSummaries,
  activeRoomId,
  canAddTable,
  onSelectTable,
  onAddTable,
  onManageTables,
}: TableBarProps) {
  const showBar = tableSummaries.length >= 2;

  return (
    <AnimatePresence initial={false}>
      {showBar && (
        <motion.div
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-2xl mx-auto overflow-hidden"
        >
          <div className="pt-3 flex items-center gap-2">
            <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
              <div className="glass-segment-track inline-flex items-center gap-1 p-1 rounded-full min-w-min">
                {tableSummaries.map(({ table, summary }) => {
                  const active = table.roomId === activeRoomId;
                  return (
                    <button
                      key={table.roomId}
                      type="button"
                      onClick={() => {
                        if (active) {
                          onManageTables();
                        } else {
                          onSelectTable(table.roomId);
                        }
                      }}
                      className={`relative h-8 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="active-table-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="glass-segment-thumb absolute inset-0 rounded-full"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5 tabular-nums">
                        <span>{table.label}</span>
                        {summary && (
                          <span className="opacity-60 font-normal">
                            · {summary}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {canAddTable && (
              <button
                type="button"
                onClick={onAddTable}
                className="glass-icon-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                aria-label="Agregar mesa"
              >
                <Plus className="w-4 h-4" strokeWidth={1.9} />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
