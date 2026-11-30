import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import {
  AccountDeletionMethod,
  ConfirmAccountDeletionResponse,
} from '../../../services/authServices';
import {
  confirmAccountDeletion,
  startAccountDeletion,
} from '../../../redux/features/mobileFlow/authSlice';
import { maskPhoneNumber, useOptionalRedux } from './profileHelpers';

export interface ConfirmDeletionScreenProps {
  onBack?: () => void;
  onConfirmDelete?: (code: string) => void;
  onDeletionConfirmed?: (res: ConfirmAccountDeletionResponse) => void;
  onResendCode?: () => void;
  method?: AccountDeletionMethod;
  sentTo?: string;
  devCode?: string;
  mobileNumber?: string;
  gracePeriodDays?: number;
  initialSeconds?: number;
}

export const ConfirmDeletionScreen: React.FC<ConfirmDeletionScreenProps> = ({
  onBack,
  onConfirmDelete,
  onDeletionConfirmed,
  onResendCode,
  method: methodProp,
  sentTo: sentToProp,
  devCode: devCodeProp,
  mobileNumber: mobileNumberProp,
  gracePeriodDays = 30,
  initialSeconds = 24,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const challenge = reduxState?.auth?.deletionChallenge;
  const authUser = reduxState?.auth?.user;
  const confirming: boolean = reduxState?.auth?.deletionConfirming ?? false;
  const starting: boolean = reduxState?.auth?.deletionStarting ?? false;

  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [activeIndex, setActiveIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const inputRefs = useRef<Array<any>>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleDigitChange = (value: string, index: number) => {
    const cleanDigits = value.replace(/\D/g, '');
    if (inlineError) setInlineError(null);

    if (cleanDigits.length > 1) {
      // Support pasting or SMS OTP autofill across boxes
      const chars = cleanDigits.slice(0, 6 - index).split('');
      setCode((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          next[index + offset] = ch;
        });
        return next;
      });
      const nextIdx = Math.min(5, index + chars.length);
      setActiveIndex(nextIdx);
      inputRefs.current[nextIdx]?.focus();
      return;
    }

    const single = cleanDigits.slice(-1);
    setCode((prev) => {
      const next = [...prev];
      next[index] = single;
      return next;
    });

    if (single && index < 5) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !code[index] && index > 0) {
      setActiveIndex(index - 1);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const fullCode = code.join('');
  const isCodeComplete = /^\d{6}$/.test(fullCode);

  const activeMethod: AccountDeletionMethod =
    methodProp || challenge?.method || (authUser?.phoneNumber ? 'PHONE' : 'EMAIL');

  const displaySentTo =
    sentToProp ||
    mobileNumberProp ||
    challenge?.sentTo ||
    (authUser?.phoneNumber
      ? maskPhoneNumber(
          authUser.phoneNumber,
          authUser.hideSensitiveNumbers ?? true
        )
      : authUser?.email) ||
    (!hasStore ? '+91 98••• ••123' : 'your verified contact');

  const activeDevCode = devCodeProp || challenge?.devCode;

  const handleResend = async () => {
    setInlineError(null);
    setSecondsLeft(30);
    if (onResendCode) {
      onResendCode();
      return;
    }
    if (!dispatch) return;
    try {
      await dispatch(startAccountDeletion(activeMethod)).unwrap();
    } catch (err: any) {
      setInlineError(
        err?.message || 'Unable to resend code right now. Please try again.'
      );
    }
  };

  const handleDeletePress = async () => {
    if (onConfirmDelete && !hasStore) {
      onConfirmDelete(fullCode);
      return;
    }

    if (!isCodeComplete) {
      setInlineError('Please enter all 6 digits of your verification code.');
      return;
    }

    if (onConfirmDelete && !onDeletionConfirmed) {
      onConfirmDelete(fullCode);
      return;
    }

    if (!dispatch) return;
    setInlineError(null);

    try {
      const response = await dispatch(confirmAccountDeletion(fullCode)).unwrap();
      onDeletionConfirmed?.(response);
    } catch (err: any) {
      setInlineError(
        err?.message || 'That code is not right or has expired. Please try again.'
      );
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      {/* Main Inner Content */}
      <View style={styles.innerContent}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onBack}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Feather name="chevron-left" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>Confirm deletion</Text>

          <View style={styles.circlePlaceholder} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.subtitle}>
            Enter the 6-digit code we sent to {displaySentTo}.
          </Text>

          {activeDevCode ? (
            <TouchableOpacity
              style={styles.devCodeBanner}
              onPress={() => {
                const digits = activeDevCode.replace(/\D/g, '').slice(0, 6).split('');
                if (digits.length === 6) {
                  setCode(digits);
                  setInlineError(null);
                }
              }}
              activeOpacity={0.75}
            >
              <Feather
                name="terminal"
                size={14}
                color="#F0913A"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.devCodeText}>
                Dev OTP: {activeDevCode} (tap to fill)
              </Text>
            </TouchableOpacity>
          ) : null}

          {/* 6 OTP Input Boxes */}
          <View style={styles.otpRow}>
            {code.map((digit, idx) => {
              const isFocused = activeIndex === idx;
              return (
                <TouchableOpacity
                  key={idx}
                  style={[
                    styles.otpBox,
                    isFocused && styles.otpBoxFocused,
                  ]}
                  onPress={() => {
                    setActiveIndex(idx);
                    inputRefs.current[idx]?.focus();
                  }}
                  activeOpacity={0.9}
                >
                  <TextInput
                    ref={(ref) => {
                      inputRefs.current[idx] = ref;
                    }}
                    style={styles.otpInput}
                    value={digit}
                    onChangeText={(val) => handleDigitChange(val, idx)}
                    onKeyPress={(e) => handleKeyPress(e, idx)}
                    onFocus={() => setActiveIndex(idx)}
                    keyboardType="number-pad"
                    maxLength={1}
                    selectTextOnFocus
                    selectionColor="#F0913A"
                    accessibilityLabel={`Deletion OTP digit ${idx + 1}`}
                  />
                  {isFocused && !digit && <View style={styles.cursor} />}
                </TouchableOpacity>
              );
            })}
          </View>

          {inlineError ? (
            <View style={styles.inlineErrorRow}>
              <Feather
                name="alert-circle"
                size={15}
                color="#F06A6A"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.inlineErrorText}>{inlineError}</Text>
            </View>
          ) : null}

          {/* Resend Code Section */}
          <View style={styles.resendRow}>
            {secondsLeft > 0 ? (
              <Text style={styles.resendTimerText}>
                Resend code in 0:{secondsLeft < 10 ? `0${secondsLeft}` : secondsLeft}
              </Text>
            ) : (
              <TouchableOpacity
                onPress={handleResend}
                disabled={starting}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Resend code"
              >
                <Text style={styles.resendActiveText}>
                  {starting ? 'Sending...' : 'Resend code'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Warning Banner */}
          <View style={styles.warningBanner}>
            <Feather name="alert-circle" size={18} color="#F06A6A" />
            <Text style={styles.warningText}>
              After {gracePeriodDays} days this can’t be undone.
            </Text>
          </View>
        </ScrollView>
      </View>

      {/* Fixed Bottom Action Container */}
      <View
        style={[
          styles.bottomContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 8 },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.deleteButton,
            hasStore && (!isCodeComplete || confirming) && { opacity: 0.6 },
          ]}
          onPress={handleDeletePress}
          disabled={confirming || (hasStore && !isCodeComplete)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Delete my account"
        >
          {confirming ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.deleteButtonText}>Delete my account</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  innerContent: {
    flex: 1,
    paddingHorizontal: 24,
  },
  topBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0B1A2F',
    borderWidth: 1.5,
    borderColor: '#3A4556',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circlePlaceholder: {
    width: 44,
    height: 44,
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
    paddingBottom: 24,
  },
  subtitle: {
    fontSize: 15,
    color: '#8A97AB',
    lineHeight: 22,
  },
  devCodeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(240, 145, 58, 0.14)',
    borderWidth: 1,
    borderColor: '#F0913A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 12,
  },
  devCodeText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0913A',
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  otpBox: {
    width: 50,
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#1F3352',
    backgroundColor: '#122440',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  otpBoxFocused: {
    borderColor: '#F0913A',
  },
  otpInput: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    textAlign: 'center',
    width: '100%',
    height: '100%',
  },
  cursor: {
    position: 'absolute',
    width: 2,
    height: 22,
    backgroundColor: '#F0913A',
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  inlineErrorText: {
    fontSize: 13,
    fontFamily: 'Roboto-Medium',
    color: '#F06A6A',
    flex: 1,
  },
  resendRow: {
    marginTop: 18,
  },
  resendTimerText: {
    fontSize: 14,
    color: '#8A97AB',
  },
  resendActiveText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0913A',
  },
  warningBanner: {
    backgroundColor: '#22192A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#472A32',
    padding: 16,
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
  },
  warningText: {
    fontSize: 14,
    color: '#E6EBF2',
    fontFamily: 'Roboto-Medium',
    marginLeft: 12,
    flex: 1,
  },
  bottomContainer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
    backgroundColor: '#0B1A2F',
  },
  deleteButton: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F06A6A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});
