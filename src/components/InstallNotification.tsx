import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Download,
  MonitorDown,
  MoreVertical,
  PlusSquare,
  Share,
  X,
} from 'lucide-react';
import type { InstallActionResult, InstallPlatform } from '../lib/pwaInstall';

interface InstallNotificationProps {
  visible: boolean;
  suppressed: boolean;
  canPromptNative: boolean;
  isInstalling: boolean;
  platform: InstallPlatform;
  onInstall: () => Promise<InstallActionResult>;
  onDismiss: () => void;
}

interface GuideStep {
  icon: ReactNode;
  content: ReactNode;
}

function getGuideSteps(platform: InstallPlatform): GuideStep[] {
  const iconClass = 'w-4 h-4 text-[var(--text-primary)] opacity-85';
  switch (platform) {
    case 'ios-safari':
      return [
        {
          icon: <Share className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Toca <strong>Compartir</strong> en la barra inferior de Safari.
            </>
          ),
        },
        {
          icon: <PlusSquare className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Elige <strong>Añadir a pantalla de inicio</strong> y pulsa{' '}
              <strong>Añadir</strong>.
            </>
          ),
        },
      ];
    case 'ios-other':
      return [
        {
          icon: <Share className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Toca <strong>Compartir</strong> en la barra del navegador (o
              ábrela en Safari).
            </>
          ),
        },
        {
          icon: <PlusSquare className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Selecciona <strong>Añadir a pantalla de inicio</strong>.
            </>
          ),
        },
      ];
    case 'macos-safari':
      return [
        {
          icon: <Share className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Haz clic en <strong>Compartir</strong> en la barra de Safari (o
              menú <strong>Archivo</strong>).
            </>
          ),
        },
        {
          icon: <PlusSquare className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Elige <strong>Añadir al Dock</strong> y confirma.
            </>
          ),
        },
      ];
    case 'android':
      return [
        {
          icon: <MoreVertical className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Abre el menú <strong>⋮</strong> en la esquina del navegador.
            </>
          ),
        },
        {
          icon: <Download className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Toca <strong>Instalar aplicación</strong> o{' '}
              <strong>Añadir a pantalla de inicio</strong>.
            </>
          ),
        },
      ];
    case 'desktop':
    default:
      return [
        {
          icon: <MonitorDown className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Haz clic en el icono de instalar en la barra de direcciones o abre
              el menú del navegador.
            </>
          ),
        },
        {
          icon: <Download className={iconClass} strokeWidth={1.85} />,
          content: (
            <>
              Selecciona <strong>Instalar Dominó</strong> para abrirla como app.
            </>
          ),
        },
      ];
  }
}

export function InstallNotification({
  visible,
  suppressed,
  canPromptNative,
  isInstalling,
  platform,
  onInstall,
  onDismiss,
}: InstallNotificationProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!visible && guideOpen) {
      setGuideOpen(false);
    }
  }, [visible, guideOpen]);

  useEffect(() => {
    if (!guideOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuideOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [guideOpen]);

  const handleInstallClick = async () => {
    const result = await onInstall();
    if (result === 'manual') {
      setGuideOpen(true);
    } else if (result === 'accepted') {
      setGuideOpen(false);
    }
  };

  const steps = getGuideSteps(platform);
  const showBanner = visible && !suppressed && !guideOpen;

  return (
    <>
      <AnimatePresence>
        {showBanner && (
          <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 pointer-events-none flex justify-center">
            <motion.aside
              role="region"
              aria-label="Instalar aplicación"
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="glass-sheet pointer-events-auto w-full max-w-[420px] rounded-[24px] px-3.5 py-3 flex items-center gap-3"
            >
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                className="w-10 h-10 rounded-[12px] shrink-0 border border-[var(--glass-border)]"
              />

              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)] leading-tight truncate">
                  Instalar Dominó
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] leading-snug truncate mt-0.5">
                  Úsala como app
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isInstalling}
                  onClick={() => void handleInstallClick()}
                  className="glass-primary h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-medium tracking-[-0.01em] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />
                  <span>Instalar</span>
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="glass-icon-btn w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Descartar aviso de instalación"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.9} />
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {guideOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Instalar Dominó"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0"
              style={{ backgroundColor: 'var(--glass-backdrop)' }}
              onClick={() => setGuideOpen(false)}
            />

            <motion.div
              initial={{ opacity: 0, y: 44, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 36, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="glass-sheet relative z-10 w-full max-w-[400px] rounded-t-[32px] sm:rounded-[32px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/icon.svg"
                    alt=""
                    aria-hidden="true"
                    className="w-10 h-10 rounded-[12px] shrink-0 border border-[var(--glass-border)]"
                  />
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-medium tracking-[-0.01em] text-[var(--text-primary)] truncate">
                      Instalar Dominó
                    </h3>
                    <p className="text-[12px] text-[var(--text-secondary)] truncate">
                      Ábrela sin barra del navegador
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="glass-icon-btn w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                  aria-label="Cerrar"
                >
                  <X className="w-4 h-4" strokeWidth={1.85} />
                </button>
              </div>

              <ol className="space-y-2.5 mb-5">
                {steps.map((step, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 px-3.5 py-3 rounded-2xl border"
                    style={{
                      backgroundColor: 'var(--segment-track)',
                      borderColor: 'var(--glass-divider)',
                    }}
                  >
                    <span className="glass-icon-btn w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
                      {step.icon}
                    </span>
                    <p className="text-[13.5px] leading-snug text-[var(--text-secondary)] [&_strong]:font-medium [&_strong]:text-[var(--text-primary)] pt-1">
                      {step.content}
                    </p>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                disabled={isInstalling}
                onClick={
                  canPromptNative
                    ? () => void handleInstallClick()
                    : () => setGuideOpen(false)
                }
                className="glass-primary w-full h-11 rounded-full text-[14px] font-medium"
              >
                {canPromptNative ? 'Instalar ahora' : 'Entendido'}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
