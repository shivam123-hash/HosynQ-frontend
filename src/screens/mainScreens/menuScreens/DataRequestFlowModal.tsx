import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import {
  DataRequestApiItem,
  DataRequestKind,
  DataRequestMethod,
} from '../../../services/dataRequestsServices';
import {
  clearDataRequestError,
  clearPendingChallenge,
  confirmDataRequestThunk,
  startDataRequestThunk,
} from '../../../redux/features/dataRequests/dataRequestsSlice';
import { maskPhoneNumber, useOptionalRedux } from './profileHelpers';

export interface DataRequestFlowModalProps {
  visible: boolean;
  kind: DataRequestKind;
  onClose: () => void;
  onRequestCreated?: (request: DataRequestApiItem) => void;
  onDeleteAccountPress?: () => void;
}

const KIND_META: Record<
  DataRequestKind,
  {
    title: string;
    subtitle: string;
    icon: string;
    color: string;
    subjectPlaceholder: string;
    messageLabel: string;
    messagePlaceholder: string;
  }
> = {
  EXPORT: {
    title: 'Export my data',
    subtitle:
      'Verify your identity to generate a downloadable JSON copy of your personal and family data.',
    icon: 'download',
    color: '#4ECDC4',
    subjectPlaceholder: '',
    messageLabel: '',
    messagePlaceholder: '',
  },
  CORRECT: {
    title: 'Correct my data',
    subtitle:
      'Tell us which personal or family details need correcting. We’ll verify by code and review it.',
    icon: 'edit-3',
    color: '#5B9BF1',
    subjectPlaceholder: 'e.g. Correct date of birth',
    messageLabel: 'What needs to be corrected?',
    messagePlaceholder: 'Describe what is wrong and what the correct value is',
  },
  ERASE: {
    title: 'Erase my data',
    subtitle:
      'Ask us to delete specific records, or use Delete Account if you want to permanently close your account.',
    icon: 'trash-2',
    color: '#FF5A5A',
    subjectPlaceholder: 'e.g. Erase health reports',
    messageLabel: 'What would you like us to erase?',
    messagePlaceholder: 'Tell us which records or documents you want erased',
  },
};

export const DataRequestFlowModal: React.FC<DataRequestFlowModalProps> = ({
  visible,
  kind,
  onClose,
  onRequestCreated,
  onDeleteAccountPress,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch } = useOptionalRedux();

  const authUser = reduxState?.auth?.user;
  const drState = (reduxState as any)?.dataRequests;
  const starting: boolean = drState?.starting ?? false;
  const confirming: boolean = drState?.confirming ?? false;
  const pendingChallenge = drState?.pendingChallenge ?? null;

  const hasPhone = Boolean(authUser?.phoneNumber);
  const hasEmail = Boolean(authUser?.email);
  const hideSensitiveNumbers = authUser?.hideSensitiveNumbers ?? true;

  const defaultMethod: DataRequestMethod = hasPhone ? 'PHONE' : 'EMAIL';

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [method, setMethod] = useState<DataRequestMethod>(defaultMethod);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setStep('form');
      setMethod(hasPhone ? 'PHONE' : 'EMAIL');
      setSubject('');
      setMessage('');
      setOtpCode('');
      setLocalError(null);
      dispatch?.(clearDataRequestError());
      dispatch?.(clearPendingChallenge());
    }
  }, [visible, kind, hasPhone, dispatch]);

  const meta = KIND_META[kind];
  const requiresMessage = kind === 'CORRECT' || kind === 'ERASE';
  const noContactAvailable = !hasPhone && !hasEmail;

  const maskedPhone = useMemo(
    () =>
      hasPhone
        ? maskPhoneNumber(authUser?.phoneNumber, hideSensitiveNumbers)
        : 'No mobile number on account',
    [hasPhone, authUser?.phoneNumber, hideSensitiveNumbers]
  );

  const handleClose = () => {
    dispatch?.(clearPendingChallenge());
    dispatch?.(clearDataRequestError());
    onClose();
  };

  const handleSendCode = async () => {
    setLocalError(null);
    if (noContactAvailable) {
      setLocalError('Add a verified phone number or email before submitting.');
      return;
    }
    if (method === 'PHONE' && !hasPhone) {
      setLocalError('No mobile number on account. Please use Email OTP.');
      return;
    }
    if (method === 'EMAIL' && !hasEmail) {
      setLocalError('No email on account. Please use Mobile OTP.');
      return;
    }
    if (requiresMessage && !message.trim()) {
      setLocalError('Tell us what to correct or erase.');
      return;
    }
    if (!dispatch) return;

    try {
      await dispatch(
        startDataRequestThunk({
          kind,
          method,
          ...(subject.trim() ? { subject: subject.trim() } : {}),
          ...(requiresMessage ? { message: message.trim() } : {}),
        })
      ).unwrap();
      setOtpCode('');
      setStep('otp');
    } catch (err: any) {
      setLocalError(
        typeof err === 'string'
          ? err
          : 'Unable to send verification code right now.'
      );
    }
  };

  const handleConfirmOtp = async () => {
    setLocalError(null);
    const cleaned = otpCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setLocalError('Enter the 6-digit verification code.');
      return;
    }
    if (!dispatch) return;

    try {
      const response = await dispatch(confirmDataRequestThunk(cleaned)).unwrap();
      handleClose();
      if (response?.request) {
        onRequestCreated?.(response.request);
      }
    } catch (err: any) {
      setLocalError(
        typeof err === 'string'
          ? err
          : 'That code could not be verified. Please try again.'
      );
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={handleClose}
        />

        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 12 },
          ]}
        >
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.headerRow}>
            {step === 'otp' ? (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => {
                  setLocalError(null);
                  setStep('form');
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Back to request form"
              >
                <Feather name="chevron-left" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={[styles.kindBadge, { borderColor: meta.color }]}>
                <Feather
                  name={meta.icon as any}
                  size={18}
                  color={meta.color}
                />
              </View>
            )}

            <Text style={styles.title} numberOfLines={1}>
              {step === 'otp' ? 'Verify your identity' : meta.title}
            </Text>

            <TouchableOpacity
              style={styles.iconBtn}
              onPress={handleClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
            >
              <Feather name="x" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            {localError ? (
              <View style={styles.errorBanner}>
                <Feather
                  name="alert-circle"
                  size={16}
                  color="#F26B6B"
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorText}>{localError}</Text>
              </View>
            ) : null}

            {step === 'form' ? (
              <>
                <Text style={styles.subtitle}>{meta.subtitle}</Text>

                {requiresMessage ? (
                  <>
                    <Text style={styles.fieldLabel}>Subject (optional)</Text>
                    <TextInput
                      value={subject}
                      onChangeText={(txt) => {
                        setSubject(txt);
                        if (localError) setLocalError(null);
                      }}
                      placeholder={meta.subjectPlaceholder}
                      placeholderTextColor="#5D6C83"
                      maxLength={80}
                      style={styles.input}
                      accessibilityLabel="Request subject input"
                    />

                    <Text style={styles.fieldLabel}>{meta.messageLabel}</Text>
                    <TextInput
                      value={message}
                      onChangeText={(txt) => {
                        setMessage(txt);
                        if (localError) setLocalError(null);
                      }}
                      placeholder={meta.messagePlaceholder}
                      placeholderTextColor="#5D6C83"
                      maxLength={2000}
                      multiline
                      textAlignVertical="top"
                      style={[styles.input, styles.textArea]}
                      accessibilityLabel="Request details input"
                    />
                  </>
                ) : null}

                {kind === 'ERASE' && onDeleteAccountPress ? (
                  <TouchableOpacity
                    style={styles.deleteAccountLink}
                    onPress={() => {
                      handleClose();
                      onDeleteAccountPress();
                    }}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Delete entire account instead"
                  >
                    <Feather
                      name="user-x"
                      size={15}
                      color="#FF5A5A"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.deleteAccountLinkText}>
                      Or delete your whole account permanently
                    </Text>
                    <Feather
                      name="chevron-right"
                      size={15}
                      color="#FF5A5A"
                      style={{ marginLeft: 'auto' }}
                    />
                  </TouchableOpacity>
                ) : null}

                <Text style={styles.sectionLabel}>VERIFY IDENTITY VIA</Text>
                <View style={styles.channelCard}>
                  <TouchableOpacity
                    style={[
                      styles.channelRow,
                      !hasPhone && styles.channelDisabled,
                    ]}
                    disabled={!hasPhone}
                    onPress={() => setMethod('PHONE')}
                    activeOpacity={0.75}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: method === 'PHONE',
                      disabled: !hasPhone,
                    }}
                    accessibilityLabel="Verify with Mobile OTP"
                  >
                    <Feather
                      name="smartphone"
                      size={18}
                      color={hasPhone ? '#FFFFFF' : '#5D6C83'}
                      style={{ marginRight: 12 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.channelTitle,
                          !hasPhone && styles.channelTextMuted,
                        ]}
                      >
                        Mobile OTP
                      </Text>
                      <Text style={styles.channelSubtitle}>{maskedPhone}</Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        method === 'PHONE' && styles.radioOuterActive,
                      ]}
                    >
                      {method === 'PHONE' ? (
                        <View style={styles.radioInner} />
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  <View style={styles.divider} />

                  <TouchableOpacity
                    style={[
                      styles.channelRow,
                      !hasEmail && styles.channelDisabled,
                    ]}
                    disabled={!hasEmail}
                    onPress={() => setMethod('EMAIL')}
                    activeOpacity={0.75}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: method === 'EMAIL',
                      disabled: !hasEmail,
                    }}
                    accessibilityLabel="Verify with Email OTP"
                  >
                    <Feather
                      name="mail"
                      size={18}
                      color={hasEmail ? '#FFFFFF' : '#5D6C83'}
                      style={{ marginRight: 12 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.channelTitle,
                          !hasEmail && styles.channelTextMuted,
                        ]}
                      >
                        Email code
                      </Text>
                      <Text style={styles.channelSubtitle}>
                        {hasEmail ? authUser?.email : 'No email on account'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        method === 'EMAIL' && styles.radioOuterActive,
                      ]}
                    >
                      {method === 'EMAIL' ? (
                        <View style={styles.radioInner} />
                      ) : null}
                    </View>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    kind === 'ERASE' && styles.eraseBtn,
                    (starting || noContactAvailable) && styles.btnDisabled,
                  ]}
                  onPress={handleSendCode}
                  disabled={starting || noContactAvailable}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Send verification code"
                >
                  {starting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      Send verification code
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.subtitle}>
                  {`Enter the 6-digit code sent to ${
                    pendingChallenge?.sentTo || 'your contact'
                  }. Valid for ${pendingChallenge?.expiresInMinutes ?? 10} minutes.`}
                </Text>

                {pendingChallenge?.devCode ? (
                  <TouchableOpacity
                    style={styles.devCodeBanner}
                    onPress={() => setOtpCode(pendingChallenge.devCode!)}
                    activeOpacity={0.75}
                  >
                    <Feather
                      name="terminal"
                      size={14}
                      color="#F0923A"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.devCodeText}>
                      Dev OTP: {pendingChallenge.devCode} (tap to fill)
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <Text style={styles.fieldLabel}>6-digit verification code</Text>
                <TextInput
                  value={otpCode}
                  onChangeText={(txt) => {
                    setOtpCode(txt.replace(/\D/g, '').slice(0, 6));
                    if (localError) setLocalError(null);
                  }}
                  placeholder="• • • • • •"
                  placeholderTextColor="#5D6C83"
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.otpInput}
                  accessibilityLabel="6-digit OTP input"
                />

                <TouchableOpacity
                  style={styles.resendRow}
                  onPress={handleSendCode}
                  disabled={starting}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Resend verification code"
                >
                  <Text style={styles.resendText}>
                    {starting ? 'Sending new code...' : 'Request a new code'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    confirming && styles.btnDisabled,
                  ]}
                  onPress={handleConfirmOtp}
                  disabled={confirming}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Verify and submit request"
                >
                  {confirming ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      Verify & submit request
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 10, 20, 0.72)',
  },
  sheet: {
    backgroundColor: '#0D1D34',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: '#1F3352',
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '88%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2E4363',
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  kindBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 19,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginHorizontal: 12,
  },
  scrollContent: {
    paddingBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#8A97AB',
    lineHeight: 20,
    marginBottom: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(242, 107, 107, 0.14)',
    borderWidth: 1,
    borderColor: '#F26B6B',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#F7A8A8',
    fontFamily: 'Roboto-Medium',
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'Roboto-Medium',
    color: '#8A97AB',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#0B1A2F',
    borderWidth: 1,
    borderColor: '#233856',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: 'Roboto-Medium',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  textArea: {
    minHeight: 100,
    paddingTop: 12,
  },
  deleteAccountLink: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 90, 90, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 90, 90, 0.3)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  deleteAccountLinkText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#FF5A5A',
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: '#5D6C83',
    letterSpacing: 1,
    marginBottom: 10,
  },
  channelCard: {
    backgroundColor: '#122440',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 20,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  channelDisabled: {
    opacity: 0.5,
  },
  channelTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  channelTextMuted: {
    color: '#738299',
  },
  channelSubtitle: {
    fontSize: 12,
    color: '#8A97AB',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 46,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#485A75',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: '#F0923A',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F0923A',
  },
  devCodeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(240, 146, 58, 0.14)',
    borderWidth: 1,
    borderColor: '#F0923A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 14,
  },
  devCodeText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0923A',
  },
  otpInput: {
    backgroundColor: '#0B1A2F',
    borderWidth: 1,
    borderColor: '#233856',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 24,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    letterSpacing: 10,
    textAlign: 'center',
    marginBottom: 12,
  },
  resendRow: {
    alignSelf: 'center',
    paddingVertical: 6,
    marginBottom: 18,
  },
  resendText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0923A',
  },
  primaryBtn: {
    backgroundColor: '#F0923A',
    borderRadius: 16,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eraseBtn: {
    backgroundColor: '#D94E4E',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});

export default DataRequestFlowModal;
