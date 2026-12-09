import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import biometricService from '../units/BiometricService';
import appLockService, { AppLockMethod } from '../units/AppLockService';

/**
 * Turns on Face ID / fingerprint / phone-lock unlock for HosynQ.
 *
 * If the chosen biometric isn't set up on the phone, it offers:
 *   1. Use phone passcode  – the phone's own screen lock unlocks HosynQ;
 *   2. Set up Face ID / fingerprint – opens the phone's settings. When the user
 *      comes back, it checks again and carries on by itself.
 *
 * Used by the onboarding "Lock HosynQ" screen and Settings → Unlock method.
 */

type BiometricMethod = 'fingerprint' | 'facelock';

export const biometricName = (method: BiometricMethod): string => {
  if (method === 'facelock') {
    return Platform.OS === 'ios' ? 'Face ID' : 'face unlock';
  }
  return Platform.OS === 'ios' ? 'Touch ID' : 'fingerprint';
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Opens the place where the user can add a face / fingerprint.
 * Android: straight to the enrol screen (falls back to Security settings).
 * iOS: Apple only lets apps open the Settings app, not the Face ID page.
 */
export const openBiometricSettings = async (): Promise<void> => {
  if (Platform.OS === 'ios') {
    await Linking.openSettings();
    return;
  }
  const version = typeof Platform.Version === 'number' ? Platform.Version : 0;
  const intents = [
    ...(version >= 30 ? ['android.settings.BIOMETRIC_ENROLL'] : []),
    ...(version >= 28 ? ['android.settings.FINGERPRINT_ENROLL'] : []),
    'android.settings.SECURITY_SETTINGS',
    'android.settings.SETTINGS',
  ];
  for (const action of intents) {
    try {
      await Linking.sendIntent(action);
      return;
    } catch {
      // Not on this phone; try the next one.
    }
  }
};

const settingsHint = (name: string) =>
  Platform.OS === 'ios'
    ? `Open Settings → ${name === 'Face ID' ? 'Face ID' : 'Touch ID'} & Passcode to set it up, then come back to HosynQ.`
    : `Add your ${name} in your phone's settings, then come back to HosynQ.`;

interface Options {
  /** Called once the method is saved. */
  onConfigured: (method: AppLockMethod) => void;
}

export const useLockMethodSetup = ({ onConfigured }: Options) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Biometric the user went to Settings to set up; checked again on return.
  const pendingSetup = useRef<BiometricMethod | null>(null);
  const onConfiguredRef = useRef(onConfigured);
  onConfiguredRef.current = onConfigured;

  const verifyAndSave = useCallback(
    async (method: AppLockMethod, promptMessage: string): Promise<boolean> => {
      const result = await biometricService.authenticate(promptMessage);
      if (!result.success) {
        if (!result.cancelled) {
          setError(result.error || 'Verification failed. Please try again.');
        }
        return false;
      }
      await appLockService.setMethod(method);
      onConfiguredRef.current(method);
      return true;
    },
    [],
  );

  /** Use the phone's own screen lock (passcode / PIN / pattern) for HosynQ. */
  const choosePhoneLock = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const { available } = await biometricService.checkAvailability();
      if (!available) {
        Alert.alert(
          'No screen lock on this phone',
          'Your phone has no passcode or screen lock. Choose Pattern to lock HosynQ instead.',
        );
        return;
      }
      await verifyAndSave('device', 'Use your phone lock to unlock HosynQ');
    } finally {
      setBusy(false);
    }
  }, [verifyAndSave]);

  const askForSetup = useCallback(
    (method: BiometricMethod) => {
      const name = biometricName(method);
      Alert.alert(
        `${capitalize(name)} isn't set up`,
        `This phone has no ${name} saved yet. Use your phone passcode for now, or set up ${name}.\n\n${settingsHint(name)}`,
        [
          { text: 'Use phone passcode', onPress: () => choosePhoneLock() },
          {
            text: `Set up ${name}`,
            onPress: () => {
              pendingSetup.current = method;
              // Coming back from Settings shouldn't show the lock screen on top of this setup.
              appLockService.skipNextLock();
              openBiometricSettings().catch(() => {
                pendingSetup.current = null;
              });
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ],
      );
    },
    [choosePhoneLock],
  );

  /** Turn on Face ID / fingerprint, helping the user set it up if needed. */
  const setUpBiometric = useCallback(
    async (method: BiometricMethod) => {
      setError(null);
      setBusy(true);
      try {
        const status = await biometricService.checkEnrollment();
        if (status === 'enrolled') {
          await verifyAndSave(
            method,
            method === 'facelock'
              ? 'Scan your face to set up HosynQ lock'
              : 'Touch the sensor to set up HosynQ lock',
          );
          return;
        }
        if (status === 'not_enrolled') {
          askForSetup(method);
          return;
        }
        const name = biometricName(method);
        Alert.alert(
          `${capitalize(name)} isn't available`,
          Platform.OS === 'ios'
            ? `This phone can't use ${name} for HosynQ. If you turned it off for HosynQ, allow it in Settings → HosynQ. Or use your phone passcode or a pattern.`
            : `This phone can't use ${name}. Use your phone passcode or a pattern instead.`,
          [
            { text: 'Use phone passcode', onPress: () => choosePhoneLock() },
            { text: 'OK', style: 'cancel' },
          ],
        );
      } finally {
        setBusy(false);
      }
    },
    [askForSetup, choosePhoneLock, verifyAndSave],
  );

  // Back from Settings: if the face / fingerprint is now saved, carry on.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      const method = pendingSetup.current;
      if (state !== 'active' || !method) return;
      pendingSetup.current = null;
      const status = await biometricService.checkEnrollment();
      if (status === 'enrolled') {
        setBusy(true);
        try {
          await verifyAndSave(
            method,
            method === 'facelock'
              ? 'Scan your face to set up HosynQ lock'
              : 'Touch the sensor to set up HosynQ lock',
          );
        } finally {
          setBusy(false);
        }
      } else {
        setError(
          `${capitalize(biometricName(method))} still isn't set up. Set it up in Settings, or use your phone passcode.`,
        );
      }
    });
    return () => sub.remove();
  }, [verifyAndSave]);

  return {
    setUpBiometric,
    choosePhoneLock,
    busy,
    error,
    clearError: () => setError(null),
  };
};

export default useLockMethodSetup;
