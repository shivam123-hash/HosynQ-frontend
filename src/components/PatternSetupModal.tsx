import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../units/Colors';
import PatternLock, { PatternStatus } from './PatternLock';
import appLockService, {
  PATTERN_MIN_DOTS,
  isPatternLongEnough,
} from '../units/AppLockService';

/**
 * Full-screen "set a pattern" flow: draw → draw again to confirm → saved.
 * On success the pattern is stored securely and app lock is set to 'pattern'.
 */

export interface PatternSetupModalProps {
  visible: boolean;
  onClose: () => void;
  onDone: () => void;
}

type Step = 'draw' | 'confirm';

const FEEDBACK_MS = 700;

const PatternSetupModal: React.FC<PatternSetupModalProps> = ({
  visible,
  onClose,
  onDone,
}) => {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('draw');
  const [firstPattern, setFirstPattern] = useState<number[] | null>(null);
  const [status, setStatus] = useState<PatternStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearGridLater = (after?: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setStatus('idle');
      setResetKey((k) => k + 1);
      after?.();
    }, FEEDBACK_MS);
  };

  const startOver = () => {
    if (timer.current) clearTimeout(timer.current);
    setStep('draw');
    setFirstPattern(null);
    setStatus('idle');
    setMessage(null);
    setBusy(false);
    setResetKey((k) => k + 1);
  };

  useEffect(() => {
    if (visible) startOver();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleComplete = async (pattern: number[]) => {
    if (busy) return;

    if (!isPatternLongEnough(pattern)) {
      setStatus('error');
      setMessage(`Join at least ${PATTERN_MIN_DOTS} dots. Try again.`);
      clearGridLater();
      return;
    }

    if (step === 'draw') {
      setFirstPattern(pattern);
      setStatus('success');
      setMessage(null);
      clearGridLater(() => setStep('confirm'));
      return;
    }

    if (!firstPattern || firstPattern.join('-') !== pattern.join('-')) {
      setStatus('error');
      setMessage("Patterns didn't match. Draw your pattern again.");
      clearGridLater(() => {
        setStep('draw');
        setFirstPattern(null);
      });
      return;
    }

    setBusy(true);
    setStatus('success');
    try {
      await appLockService.savePattern(pattern);
      await appLockService.setMethod('pattern');
      setMessage('Pattern saved');
      timer.current = setTimeout(onDone, FEEDBACK_MS);
    } catch (error: any) {
      console.log('[PatternSetupModal] save error:', error);
      setBusy(false);
      setStatus('error');
      setMessage("Couldn't save your pattern. Please try again.");
      clearGridLater(() => {
        setStep('draw');
        setFirstPattern(null);
      });
    }
  };

  const title = step === 'draw' ? 'Draw an unlock pattern' : 'Draw it again to confirm';
  const subtitle =
    step === 'draw'
      ? `Join at least ${PATTERN_MIN_DOTS} dots. This pattern is only for HosynQ, not your phone's lock.`
      : 'Draw the same pattern once more.';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={[
          styles.container,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 },
        ]}
      >
        <StatusBar barStyle="light-content" />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Feather name="x" size={22} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.stepText}>Step {step === 'draw' ? 1 : 2} of 2</Text>
        </View>

        <View style={styles.headingSection}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        <View style={styles.gridSection}>
          <PatternLock
            testID="pattern-setup-grid"
            onComplete={handleComplete}
            status={status}
            resetKey={resetKey}
            disabled={busy}
          />
          <Text
            style={[
              styles.message,
              status === 'error' && styles.messageError,
              status === 'success' && styles.messageSuccess,
            ]}
          >
            {message ?? ' '}
          </Text>
        </View>

        {step === 'confirm' && !busy ? (
          <TouchableOpacity onPress={startOver} style={styles.linkButton}>
            <Text style={styles.linkText}>Start over</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.linkButton} />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepText: {
    color: Colors.textSecondary,
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
  },
  headingSection: {
    marginTop: 32,
    alignItems: 'center',
  },
  title: {
    color: Colors.text,
    fontSize: RFValue(22),
    fontFamily: 'Roboto-Bold',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    color: Colors.textSecondary,
    fontSize: RFValue(13),
    lineHeight: RFValue(19),
    textAlign: 'center',
  },
  gridSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  message: {
    marginTop: 24,
    minHeight: RFValue(18),
    color: Colors.textSecondary,
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
    textAlign: 'center',
  },
  messageError: {
    color: '#EF4444',
  },
  messageSuccess: {
    color: '#22C55E',
  },
  linkButton: {
    alignSelf: 'center',
    minHeight: 40,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  linkText: {
    color: Colors.primary,
    fontSize: RFValue(14),
    fontFamily: 'Roboto-Medium',
  },
});

export default PatternSetupModal;
