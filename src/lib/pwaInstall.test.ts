import { describe, expect, it } from 'vitest';
import {
  INSTALL_DISMISS_KEY,
  INSTALL_DISMISS_TTL_MS,
  STANDALONE_MEDIA_QUERIES,
  detectInstallPlatform,
  isInstallDismissed,
  isStandaloneContext,
  markInstallDismissed,
  shouldShowInstallNotification,
  type StorageLike,
} from './pwaInstall';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('pwaInstall helpers', () => {
  describe('isStandaloneContext', () => {
    it('returns true for each standalone display mode media query', () => {
      for (const activeQuery of STANDALONE_MEDIA_QUERIES) {
        expect(
          isStandaloneContext({
            matchMedia: (q) => ({ matches: q === activeQuery }),
            navigatorStandalone: false,
            referrer: '',
          }),
        ).toBe(true);
      }
    });

    it('returns true for iOS navigator.standalone and Android TWA referrer', () => {
      expect(
        isStandaloneContext({
          matchMedia: () => ({ matches: false }),
          navigatorStandalone: true,
          referrer: '',
        }),
      ).toBe(true);

      expect(
        isStandaloneContext({
          matchMedia: () => ({ matches: false }),
          navigatorStandalone: false,
          referrer: 'android-app://com.example.domino',
        }),
      ).toBe(true);
    });

    it('returns false in a regular browser tab', () => {
      expect(
        isStandaloneContext({
          matchMedia: () => ({ matches: false }),
          navigatorStandalone: false,
          referrer: 'https://domino.alonsobrito.xyz/',
        }),
      ).toBe(false);
    });
  });

  describe('detectInstallPlatform', () => {
    it('detects iPhone Safari and iPadOS Safari', () => {
      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
          5,
        ),
      ).toBe('ios-safari');

      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
          5,
        ),
      ).toBe('ios-safari');
    });

    it('detects non-Safari iOS browsers', () => {
      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
          5,
        ),
      ).toBe('ios-other');

      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15',
          5,
        ),
      ).toBe('ios-other');
    });

    it('detects macOS Safari', () => {
      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
          0,
        ),
      ).toBe('macos-safari');
    });

    it('detects Android browsers', () => {
      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
          5,
        ),
      ).toBe('android');

      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0',
          5,
        ),
      ).toBe('android');
    });

    it('detects desktop Chromium and Firefox', () => {
      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          0,
        ),
      ).toBe('desktop');

      expect(
        detectInstallPlatform(
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:131.0) Gecko/20100101 Firefox/131.0',
          0,
        ),
      ).toBe('desktop');
    });
  });

  describe('dismiss persistence', () => {
    it('tracks 7-day dismissal TTL accurately', () => {
      const storage = createMemoryStorage();
      const base = 1_700_000_000_000;

      expect(isInstallDismissed(base, storage)).toBe(false);

      markInstallDismissed(base, storage);
      expect(storage.getItem(INSTALL_DISMISS_KEY)).toBe(String(base));
      expect(isInstallDismissed(base + 1000, storage)).toBe(true);
      expect(
        isInstallDismissed(base + INSTALL_DISMISS_TTL_MS - 1, storage),
      ).toBe(true);
      expect(isInstallDismissed(base + INSTALL_DISMISS_TTL_MS, storage)).toBe(
        false,
      );
    });

    it('handles malformed values, null storage, and throwing storage', () => {
      const storage = createMemoryStorage();
      storage.setItem(INSTALL_DISMISS_KEY, 'not-a-timestamp');
      expect(isInstallDismissed(Date.now(), storage)).toBe(false);

      storage.setItem(INSTALL_DISMISS_KEY, '-100');
      expect(isInstallDismissed(Date.now(), storage)).toBe(false);

      expect(isInstallDismissed(Date.now(), null)).toBe(false);
      markInstallDismissed(Date.now(), null);

      const broken: StorageLike = {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      };
      expect(isInstallDismissed(Date.now(), broken)).toBe(false);
      expect(() => markInstallDismissed(Date.now(), broken)).not.toThrow();
    });
  });

  describe('shouldShowInstallNotification', () => {
    it('returns true only when none of the suppression flags are set', () => {
      expect(
        shouldShowInstallNotification({
          isStandalone: false,
          isInstalled: false,
          isDismissed: false,
          sessionDismissed: false,
        }),
      ).toBe(true);

      expect(
        shouldShowInstallNotification({
          isStandalone: true,
          isInstalled: false,
          isDismissed: false,
          sessionDismissed: false,
        }),
      ).toBe(false);

      expect(
        shouldShowInstallNotification({
          isStandalone: false,
          isInstalled: true,
          isDismissed: false,
          sessionDismissed: false,
        }),
      ).toBe(false);

      expect(
        shouldShowInstallNotification({
          isStandalone: false,
          isInstalled: false,
          isDismissed: true,
          sessionDismissed: false,
        }),
      ).toBe(false);

      expect(
        shouldShowInstallNotification({
          isStandalone: false,
          isInstalled: false,
          isDismissed: false,
          sessionDismissed: true,
        }),
      ).toBe(false);
    });
  });
});
