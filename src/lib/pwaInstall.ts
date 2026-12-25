export const INSTALL_DISMISS_KEY = 'domino-apunto-install-dismissed-at';
export const INSTALL_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const STANDALONE_MEDIA_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: minimal-ui)',
  '(display-mode: window-controls-overlay)',
] as const;

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type InstallPlatform =
  | 'ios-safari'
  | 'ios-other'
  | 'macos-safari'
  | 'android'
  | 'desktop';

export type InstallActionResult = 'accepted' | 'dismissed' | 'manual';

declare global {
  interface Window {
    __dominoInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export interface StandaloneEnv {
  matchMedia?: (query: string) => { matches: boolean };
  navigatorStandalone?: boolean;
  referrer?: string;
}

export function isStandaloneContext(env?: StandaloneEnv): boolean {
  if (!env && typeof window === 'undefined') return false;

  const matchMediaFn =
    env?.matchMedia ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? (q: string) => window.matchMedia(q)
      : undefined);

  if (matchMediaFn) {
    try {
      for (const query of STANDALONE_MEDIA_QUERIES) {
        if (matchMediaFn(query).matches) {
          return true;
        }
      }
    } catch {
      // Ignore matchMedia errors
    }
  }

  const navStandalone =
    env?.navigatorStandalone ??
    (typeof navigator !== 'undefined'
      ? (navigator as Navigator & { standalone?: boolean }).standalone
      : undefined);
  if (navStandalone === true) {
    return true;
  }

  const referrer =
    env?.referrer ?? (typeof document !== 'undefined' ? document.referrer : '');
  if (referrer.startsWith('android-app://')) {
    return true;
  }

  return false;
}

export function detectInstallPlatform(
  userAgent?: string,
  maxTouchPoints?: number,
): InstallPlatform {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const touchPoints =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0);

  const isIos =
    /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
  if (isIos) {
    const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
    if (/Safari/i.test(ua) && !isOtherIosBrowser) {
      return 'ios-safari';
    }
    return 'ios-other';
  }

  if (/Android/i.test(ua)) {
    return 'android';
  }

  if (
    /Macintosh/i.test(ua) &&
    /Safari/i.test(ua) &&
    !/Chrome|Chromium|Edg|Firefox|OPR/i.test(ua)
  ) {
    return 'macos-safari';
  }

  return 'desktop';
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isInstallDismissed(
  now: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(INSTALL_DISMISS_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
    const elapsed = now - timestamp;
    return elapsed >= 0 && elapsed < INSTALL_DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function markInstallDismissed(
  now: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(INSTALL_DISMISS_KEY, String(now));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function shouldShowInstallNotification(params: {
  isStandalone: boolean;
  isInstalled: boolean;
  isDismissed: boolean;
  sessionDismissed: boolean;
}): boolean {
  return (
    !params.isStandalone &&
    !params.isInstalled &&
    !params.isDismissed &&
    !params.sessionDismissed
  );
}
