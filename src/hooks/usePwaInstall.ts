import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  STANDALONE_MEDIA_QUERIES,
  detectInstallPlatform,
  isInstallDismissed,
  isStandaloneContext,
  markInstallDismissed,
  shouldShowInstallNotification,
  type BeforeInstallPromptEvent,
  type InstallActionResult,
  type InstallPlatform,
} from '../lib/pwaInstall';

export interface UsePwaInstallResult {
  visible: boolean;
  canPromptNative: boolean;
  isInstalling: boolean;
  platform: InstallPlatform;
  promptInstall: () => Promise<InstallActionResult>;
  dismiss: () => void;
}

export function usePwaInstall(): UsePwaInstallResult {
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    isStandaloneContext(),
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(() =>
    isInstallDismissed(),
  );
  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() =>
      typeof window !== 'undefined'
        ? (window.__dominoInstallPrompt ?? null)
        : null,
    );
  const [isInstalling, setIsInstalling] = useState(false);
  const [ready, setReady] = useState(false);

  const platform = useMemo(() => detectInstallPlatform(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__dominoInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__dominoInstallPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    const handleDisplayModeChange = () => {
      setIsStandalone(isStandaloneContext());
    };

    const mediaQueryLists: MediaQueryList[] = [];
    if (typeof window.matchMedia === 'function') {
      for (const query of STANDALONE_MEDIA_QUERIES) {
        const mql = window.matchMedia(query);
        mediaQueryLists.push(mql);
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', handleDisplayModeChange);
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(handleDisplayModeChange);
        }
      }
    }

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      for (const mql of mediaQueryLists) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', handleDisplayModeChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(handleDisplayModeChange);
        }
      }
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallActionResult> => {
    const promptEvent =
      deferredPrompt ??
      (typeof window !== 'undefined'
        ? (window.__dominoInstallPrompt ?? null)
        : null);

    if (!promptEvent) {
      return 'manual';
    }

    setIsInstalling(true);
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      window.__dominoInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      setSessionDismissed(true);
      return 'dismissed';
    } catch {
      window.__dominoInstallPrompt = null;
      setDeferredPrompt(null);
      return 'manual';
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt]);

  const dismiss = useCallback(() => {
    markInstallDismissed();
    setIsDismissed(true);
  }, []);

  const visible =
    ready &&
    shouldShowInstallNotification({
      isStandalone,
      isInstalled,
      isDismissed,
      sessionDismissed,
    });

  return {
    visible,
    canPromptNative: deferredPrompt !== null,
    isInstalling,
    platform,
    promptInstall,
    dismiss,
  };
}
