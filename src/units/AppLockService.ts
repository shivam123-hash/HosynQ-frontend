import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import biometricService from './BiometricService';

/**
 * App lock: how HosynQ is unlocked each time it is opened on this phone.
 *
 * - The chosen method lives in AsyncStorage (it is not a secret).
 * - The pattern lives in the phone's secure storage (iOS Keychain / Android Keystore),
 *   only on this device, never sent to the server.
 * - Wrong pattern attempts are counted across app restarts, so killing the app
 *   does not reset the limit.
 */

/** 'device' = the phone's own screen lock (passcode / PIN / pattern / password). */
export type AppLockMethod = 'fingerprint' | 'facelock' | 'pattern' | 'device';

const LOCK_METHOD_KEY = '@hosynq_app_lock_method';
const FAILED_ATTEMPTS_KEY = '@hosynq_app_lock_failed_attempts';
const PATTERN_SERVICE = 'com.hosynq.applock.pattern';
const PATTERN_USERNAME = 'hosynq-pattern';

/** A pattern must join at least this many dots. */
export const PATTERN_MIN_DOTS = 4;
/** Wrong pattern tries before the user has to sign in again. */
export const PATTERN_MAX_ATTEMPTS = 5;
/** Coming back from the background after this long asks to unlock again. */
export const APP_LOCK_GRACE_MS = 60 * 1000;

const serializePattern = (pattern: number[]): string => pattern.join('-');

export const isPatternLongEnough = (pattern: number[]): boolean =>
  pattern.length >= PATTERN_MIN_DOTS;

let skipNextLockFlag = false;

export const appLockService = {
  /** The next return from the background won't lock (e.g. user went to Settings on purpose). */
  skipNextLock: (): void => {
    skipNextLockFlag = true;
  },

  /** True once after skipNextLock() was called. */
  consumeSkipNextLock: (): boolean => {
    const skip = skipNextLockFlag;
    skipNextLockFlag = false;
    return skip;
  },

  /** The method the user chose, or null when app lock was never set up. */
  getMethod: async (): Promise<AppLockMethod | null> => {
    try {
      const value = await AsyncStorage.getItem(LOCK_METHOD_KEY);
      return value === 'fingerprint' ||
        value === 'facelock' ||
        value === 'pattern' ||
        value === 'device'
        ? value
        : null;
    } catch {
      return null;
    }
  },

  setMethod: async (method: AppLockMethod): Promise<void> => {
    await AsyncStorage.setItem(LOCK_METHOD_KEY, method);
    if (method === 'fingerprint' || method === 'facelock') {
      // Keep the old biometric preference keys in step for screens that still read them.
      await biometricService.savePreference(true, method);
    }
  },

  hasPattern: async (): Promise<boolean> => {
    try {
      const creds = await Keychain.getGenericPassword({ service: PATTERN_SERVICE });
      return Boolean(creds && creds.password);
    } catch {
      return false;
    }
  },

  savePattern: async (pattern: number[]): Promise<void> => {
    if (!isPatternLongEnough(pattern)) {
      throw new Error(`Join at least ${PATTERN_MIN_DOTS} dots`);
    }
    await Keychain.setGenericPassword(PATTERN_USERNAME, serializePattern(pattern), {
      service: PATTERN_SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(FAILED_ATTEMPTS_KEY);
  },

  /** Checks a drawn pattern and keeps count of wrong tries. */
  verifyPattern: async (
    pattern: number[],
  ): Promise<{ success: boolean; attemptsLeft: number }> => {
    let stored: string | null = null;
    try {
      const creds = await Keychain.getGenericPassword({ service: PATTERN_SERVICE });
      stored = creds ? creds.password : null;
    } catch {
      stored = null;
    }

    if (stored && stored === serializePattern(pattern)) {
      await AsyncStorage.removeItem(FAILED_ATTEMPTS_KEY);
      return { success: true, attemptsLeft: PATTERN_MAX_ATTEMPTS };
    }

    const failed = (await appLockService.getFailedAttempts()) + 1;
    await AsyncStorage.setItem(FAILED_ATTEMPTS_KEY, String(failed));
    return { success: false, attemptsLeft: Math.max(0, PATTERN_MAX_ATTEMPTS - failed) };
  },

  getFailedAttempts: async (): Promise<number> => {
    try {
      const raw = await AsyncStorage.getItem(FAILED_ATTEMPTS_KEY);
      const n = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  },

  /** Removes app lock completely (used on logout, so the next user starts fresh). */
  clear: async (): Promise<void> => {
    try {
      await AsyncStorage.removeItem(LOCK_METHOD_KEY);
      await AsyncStorage.removeItem(FAILED_ATTEMPTS_KEY);
      await Keychain.resetGenericPassword({ service: PATTERN_SERVICE });
      await biometricService.clearPreference();
    } catch (error) {
      console.log('[appLockService] clear error:', error);
    }
  },
};

export default appLockService;
