import { AnimatePresence, motion } from 'framer-motion';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0"
            style={{ backgroundColor: 'var(--glass-backdrop)' }}
            onClick={onCancel}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="glass-sheet relative z-10 w-full max-w-[340px] rounded-[28px] p-6 text-center"
          >
            <h3 className="text-[17px] font-medium text-[var(--text-primary)] mb-1.5">
              {title}
            </h3>
            <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed mb-6">
              {description}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="glass-pill h-11 rounded-full text-[14px] font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`h-11 rounded-full text-[14px] font-medium ${
                  destructive ? 'glass-pill' : 'glass-primary'
                }`}
                style={
                  destructive
                    ? {
                        color: 'var(--danger-text)',
                        borderColor: 'var(--danger-border)',
                        background: 'var(--danger-bg)',
                      }
                    : undefined
                }
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
