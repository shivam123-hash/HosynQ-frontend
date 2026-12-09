import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  AppStateStatus,
  Modal,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Ionicons from '@react-native-vector-icons/ionicons';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../units/Colors';
import CommonBtn from './CommonBtn';
import PatternLock, { PatternStatus } from './PatternLock';
import appLockService, {
  APP_LOCK_GRACE_MS,
  AppLockMethod,
  PATTERN_MAX_ATTEMPTS,
} from '../units/AppLockService';
import biometricService from '../units/BiometricService';
import { getUserData } from '../units/AsyncStorageManager';
import { signOut } from '../services/sessionManager';

/**
 * Shows the HosynQ lock screen over the whole app:
 * - on a cold start, when the user is signed in and has set an unlock method;
 * - when the app comes back after more than APP_LOCK_GRACE_MS in the background.
 */

export const biometricLabel = (method: AppLockMethod): string => {
  if (method === 'device') {
    return 'your phone lock';
  }
  if (method === 'facelock') {
    return Platform.OS === 'ios' ? 'Face ID' : 'Face unlock';
  }
  return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
};

const isSignedIn = async (): Promise<boolean> => {
  const stored = await getUserData();
  return Boolean(stored?.accessToken || stored?.refreshToken);
};

interface AppLockGateProps {
  children: React.ReactNode;
  /** Method to lock with right away (cold start), or null to start unlocked. */
  initialLockMethod?: AppLockMethod | null;
  /**
   * True while the native video splash is still playing. A Modal would show
   * above the video, so the lock screen waits; a plain cover keeps the app hidden.
   */
  deferLockScreen?: boolean;
}

export const AppLockGate: React.FC<AppLockGateProps> = ({
  children,
  initialLockMethod = null,
  deferLockScreen = false,
}) => {
  const [lockMethod, setLockMethod] = useState<AppLockMethod | null>(
    initialLockMethod,
  );
  const backgroundAt = useRef<number | null>(null);
  const lockedRef = useRef(Boolean(initialLockMethod));
  lockedRef.current = Boolean(lockMethod);

  useEffect(() => {
    const onChange = async (next: AppStateStatus) => {
      // Only a real trip to the background counts; 'inactive' also fires for
      // the Face ID prompt, Control Centre, etc.
      if (next === 'background') {
        if (!lockedRef.current) backgroundAt.current = Date.now();
        return;
      }
      if (next !== 'active' || lockedRef.current || backgroundAt.current === null) {
        return;
      }
      const away = Date.now() - backgroundAt.current;
      backgroundAt.current = null;
      if (appLockService.consumeSkipNextLock()) return;
      if (away < APP_LOCK_GRACE_MS) return;

      const [method, signedIn] = await Promise.all([
        appLockService.getMethod(),
        isSignedIn(),
      ]);
      if (method && signedIn) setLockMethod(method);
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  return (
    <>
      {children}
      {lockMethod && deferLockScreen ? (
        <View style={styles.cover} pointerEvents="auto" testID="app-lock-cover" />
      ) : lockMethod ? (
        <AppLockScreen method={lockMethod} onUnlocked={() => setLockMethod(null)} />
      ) : null}
    </>
  );
};

/** Decides at app start whether to open locked. */
export const getStartupLockMethod = async (): Promise<AppLockMethod | null> => {
  const [method, signedIn] = await Promise.all([
    appLockService.getMethod(),
    isSignedIn(),
  ]);
  return method && signedIn ? method : null;
};

// ---------------------------------------------------------------------------

interface AppLockScreenProps {
  method: AppLockMethod;
  onUnlocked: () => void;
}

const FEEDBACK_MS = 700;

const AppLockScreen: React.FC<AppLockScreenProps> = ({ method, onUnlocked }) => {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'biometric' | 'pattern'>(
    method === 'pattern' ? 'pattern' : 'biometric',
  );
  const [hasPattern, setHasPattern] = useState(method === 'pattern');
  const [status, setStatus] = useState<PatternStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [lockedOut, setLockedOut] = useState(false);
  const [prompting, setPrompting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    appLockService.hasPattern().then(setHasPattern);
    appLockService.getFailedAttempts().then((n) => {
      if (n >= PATTERN_MAX_ATTEMPTS) setLockedOut(true);
    });
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const promptBiometric = useCallback(async () => {
    setPrompting(true);
    const result = await biometricService.authenticate('Unlock HosynQ');
    setPrompting(false);
    if (result.success) {
      onUnlocked();
    }
  }, [onUnlocked]);

  // Ask for Face ID / fingerprint straight away when the lock screen appears.
  useEffect(() => {
    if (mode === 'biometric') {
      promptBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handlePattern = async (pattern: number[]) => {
    const { success, attemptsLeft } = await appLockService.verifyPattern(pattern);
    if (success) {
      setStatus('success');
      setMessage(null);
      timer.current = setTimeout(onUnlocked, 250);
      return;
    }
    setStatus('error');
    if (attemptsLeft <= 0) {
      setLockedOut(true);
      setMessage(null);
    } else {
      setMessage(
        `Wrong pattern. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`,
      );
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setStatus('idle');
      setResetKey((k) => k + 1);
    }, FEEDBACK_MS);
  };

  const signInAgain = async () => {
    setSigningOut(true);
    try {
      // Clears the session and the app lock, then shows the sign-in screens.
      await signOut();
    } finally {
      setSigningOut(false);
      onUnlocked();
    }
  };

  const confirmSignInAgain = () => {
    Alert.alert(
      'Sign in again?',
      "You'll be signed out on this phone. After you sign in, you can set a new unlock method.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign in again', onPress: signInAgain },
      ],
    );
  };

  // If Face ID / fingerprint was removed from the phone after setup, the prompt
  // falls back to the phone passcode, so say that instead of "Face ID".
  const [biometricGone, setBiometricGone] = useState(false);
  useEffect(() => {
    if (method === 'fingerprint' || method === 'facelock') {
      biometricService.checkEnrollment().then((status) => {
        setBiometricGone(status !== 'enrolled');
      });
    }
  }, [method]);

  const effectiveMethod: AppLockMethod = biometricGone ? 'device' : method;
  const label = method === 'pattern' ? 'Pattern' : biometricLabel(effectiveMethod);
  const iconName =
    effectiveMethod === 'facelock'
      ? 'scan-outline'
      : effectiveMethod === 'fingerprint'
      ? 'finger-print-outline'
      : 'phone-portrait-outline';

  return (
    <Modal visible animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <View
        style={[
          styles.container,
          { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 },
        ]}
        testID="app-lock-screen"
      >
        <StatusBar barStyle="light-content" />
        <View style={styles.lockBadge}>
          <Feather name="lock" size={26} color={Colors.primary} />
        </View>
        <Text style={styles.title}>HosynQ is locked</Text>

        {lockedOut ? (
          <View style={styles.body}>
            <Text style={styles.subtitle}>
              Too many wrong patterns. Sign in again to keep using HosynQ on this phone.
            </Text>
            <View style={styles.spacer} />
            <CommonBtn
              title="Sign in again"
              onPress={signInAgain}
              loading={signingOut}
              disabled={signingOut}
              backgroundColor={Colors.primary}
              textColor="#FFFFFF"
              height={56}
              borderRadius={28}
              fontSize={RFValue(15)}
            />
          </View>
        ) : mode === 'pattern' ? (
          <View style={styles.body}>
            <Text style={styles.subtitle}>Draw your pattern to unlock.</Text>
            <View style={styles.gridSection}>
              <PatternLock
                testID="app-lock-pattern"
                onComplete={handlePattern}
                status={status}
                resetKey={resetKey}
              />
              <Text style={[styles.message, status === 'error' && styles.messageError]}>
                {message ?? ' '}
              </Text>
            </View>
            {method !== 'pattern' ? (
              <TouchableOpacity onPress={() => setMode('biometric')} style={styles.link}>
                <Text style={styles.linkText}>Use {label} instead</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={confirmSignInAgain} style={styles.link}>
              <Text style={styles.linkMuted}>Forgot pattern?</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.body}>
            <Text style={styles.subtitle}>
              {biometricGone
                ? `${method === 'facelock' ? 'Face ID' : 'Fingerprint'} is off on this phone. Use your phone passcode to open the app.`
                : `Use ${label} to open the app.`}
            </Text>
            <View style={styles.biometricIconWrap}>
              <Ionicons
                name={iconName}
                size={64}
                color={Colors.primary}
              />
            </View>
            <CommonBtn
              title={`Unlock with ${label}`}
              onPress={promptBiometric}
              loading={prompting}
              disabled={prompting}
              backgroundColor={Colors.primary}
              textColor="#FFFFFF"
              height={56}
              borderRadius={28}
              fontSize={RFValue(15)}
            />
            {hasPattern ? (
              <TouchableOpacity onPress={() => setMode('pattern')} style={styles.link}>
                <Text style={styles.linkText}>Use pattern instead</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={confirmSignInAgain} style={styles.link}>
              <Text style={styles.linkMuted}>Having trouble? Sign in again</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  lockBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    marginTop: 18,
    color: Colors.text,
    fontSize: RFValue(22),
    fontFamily: 'Roboto-Bold',
    textAlign: 'center',
  },
  body: {
    flex: 1,
    width: '100%',
  },
  subtitle: {
    marginTop: 8,
    color: Colors.textSecondary,
    fontSize: RFValue(13.5),
    lineHeight: RFValue(19),
    textAlign: 'center',
  },
  spacer: {
    flex: 1,
  },
  gridSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  message: {
    marginTop: 20,
    minHeight: RFValue(18),
    color: Colors.textSecondary,
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
    textAlign: 'center',
  },
  messageError: {
    color: '#EF4444',
  },
  biometricIconWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  link: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  linkText: {
    color: Colors.primary,
    fontSize: RFValue(14),
    fontFamily: 'Roboto-Medium',
  },
  linkMuted: {
    color: Colors.textSecondary,
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
  },
});

export default AppLockGate;
