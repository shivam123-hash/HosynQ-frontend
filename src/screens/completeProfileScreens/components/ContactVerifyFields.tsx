/**
 * Phone and email inputs for Personal info, each with small "Verify" and
 * "Clear" buttons underneath. Verifying is optional: the form saves the same
 * way whether or not the user verifies.
 *
 * Phone: POST auth/phone/attach -> OTP + verificationId -> POST auth/verify-otp.
 * Email: POST auth/email/attach -> link sent -> poll auth/email/status/:id.
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  LayoutChangeEvent,
} from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';
import { Fonts } from '../../../units';
import { authServices } from '../../../services';
import { useAppDispatch, useAppSelector } from '../../../redux';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import {
  INDIA_COUNTRY_CODE,
  isValidIndianMobile,
  stripIndiaCountryCode,
  toIndianE164,
  validateEmail,
  validateIndianMobile,
} from '../../../utils/validation';

const OTP_LENGTH = 6;
const EMAIL_POLL_MS = 3000;

const apiError = (error: any, fallback: string): string => {
  const message = error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(message) ? message.join(', ') : message;
};

/** Seconds left before "Resend" is allowed again. */
const useCooldown = () => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds] as const;
};

interface ActionRowProps {
  verified: boolean;
  verifyLabel: string;
  canVerify: boolean;
  verifying: boolean;
  canClear: boolean;
  onVerify: () => void;
  onClear: () => void;
}

/** The two small buttons under an input: Verify (or a Verified badge) and Clear. */
const ActionRow: React.FC<ActionRowProps> = ({
  verified,
  verifyLabel,
  canVerify,
  verifying,
  canClear,
  onVerify,
  onClear,
}) => (
  <View style={styles.actionRow}>
    {verified ? (
      <View style={styles.verifiedBadge}>
        <Feather name="check-circle" size={12} color={Colors.success} />
        <Text style={styles.verifiedText}>Verified</Text>
      </View>
    ) : (
      <TouchableOpacity
        activeOpacity={0.7}
        style={[styles.pill, styles.verifyPill, (!canVerify || verifying) && styles.pillDisabled]}
        disabled={!canVerify || verifying}
        onPress={() => {
          Keyboard.dismiss();
          onVerify();
        }}
      >
        {verifying ? (
          <ActivityIndicator size="small" color={Colors.white} />
        ) : (
          <Text style={styles.verifyText}>{verifyLabel}</Text>
        )}
      </TouchableOpacity>
    )}
    <TouchableOpacity
      activeOpacity={0.7}
      style={[styles.pill, styles.clearPill, !canClear && styles.pillDisabled]}
      disabled={!canClear}
      onPress={onClear}
    >
      <Text style={styles.clearText}>Clear</Text>
    </TouchableOpacity>
  </View>
);

// ---------------------------------------------------------------------------

export interface PhoneVerifyFieldProps {
  /** 10 digits, without +91. */
  value: string;
  onChangeText: (digits: string) => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}

export const PhoneVerifyField: React.FC<PhoneVerifyFieldProps> = ({
  value,
  onChangeText,
  onLayout,
}) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth?.user);

  const [step, setStep] = useState<'idle' | 'otp' | 'verified'>('idle');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useCooldown();

  const savedVerified =
    Boolean(value) &&
    Boolean(user?.phoneVerifiedAt) &&
    stripIndiaCountryCode(user?.phoneNumber) === value;
  const verified = step === 'verified' || savedVerified;
  const inputError = value ? validateIndianMobile(value, { partial: true }) : null;

  const reset = () => {
    setStep('idle');
    setVerificationId(null);
    setOtp('');
    setDevOtp(null);
    setError(null);
    setCooldown(0);
  };

  const handleChange = (text: string) => {
    const digits = stripIndiaCountryCode(text).slice(0, 10);
    if (digits !== value) reset();
    onChangeText(digits);
  };

  const sendCode = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await authServices.attachPhone({ phoneNumber: toIndianE164(value) });
      setVerificationId(res.verificationId);
      // Dev builds get the OTP in the response; fill it in like the login OTP screen.
      setDevOtp(res.otp || null);
      setOtp(res.otp || '');
      setCooldown(res.resendCooldownSeconds || 60);
      setStep('otp');
    } catch (e) {
      setError(apiError(e, 'Could not send the code. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const confirmOtp = async () => {
    if (!verificationId || otp.length !== OTP_LENGTH) return;
    Keyboard.dismiss();
    setConfirming(true);
    setError(null);
    try {
      await authServices.verifyAttachedPhoneOtp({ verificationId, otp });
      setStep('verified');
      setOtp('');
      setDevOtp(null);
      dispatch(getProfile());
    } catch (e) {
      setError(apiError(e, 'Invalid or expired code. Please try again.'));
    } finally {
      setConfirming(false);
    }
  };

  const verifyLabel =
    step === 'otp' ? (cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code') : 'Verify';

  return (
    <View style={styles.fieldGroup} onLayout={onLayout}>
      <Text style={styles.fieldLabel}>Phone number</Text>
      <View style={[styles.inputBox, styles.phoneBox, (inputError || error) && styles.inputError]}>
        <Text style={styles.prefix}>{INDIA_COUNTRY_CODE}</Text>
        <TextInput
          style={styles.phoneInput}
          value={value}
          onChangeText={handleChange}
          placeholder="Enter mobile number"
          placeholderTextColor="#64748B"
          keyboardType="phone-pad"
        />
        <Feather
          name={verified ? 'check-circle' : 'phone'}
          size={18}
          color={verified ? Colors.success : '#64748B'}
        />
      </View>

      <ActionRow
        verified={verified}
        verifyLabel={verifyLabel}
        canVerify={isValidIndianMobile(value) && (step !== 'otp' || cooldown === 0)}
        verifying={sending}
        canClear={Boolean(value)}
        onVerify={sendCode}
        onClear={() => {
          reset();
          onChangeText('');
        }}
      />

      {step === 'otp' ? (
        <View style={styles.subBlock}>
          <Text style={styles.helperText}>
            Enter the {OTP_LENGTH}-digit code sent to {INDIA_COUNTRY_CODE} {value}
          </Text>
          <View style={styles.otpRow}>
            <TextInput
              style={[styles.inputBox, styles.otpInput]}
              value={otp}
              onChangeText={(t) => {
                setOtp(t.replace(/\D/g, '').slice(0, OTP_LENGTH));
                setError(null);
              }}
              placeholder="000000"
              placeholderTextColor="#64748B"
              keyboardType="number-pad"
              maxLength={OTP_LENGTH}
            />
            <TouchableOpacity
              activeOpacity={0.7}
              style={[
                styles.pill,
                styles.verifyPill,
                styles.confirmPill,
                (otp.length !== OTP_LENGTH || confirming) && styles.pillDisabled,
              ]}
              disabled={otp.length !== OTP_LENGTH || confirming}
              onPress={confirmOtp}
            >
              {confirming ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Text style={styles.verifyText}>Confirm</Text>
              )}
            </TouchableOpacity>
          </View>
          {devOtp ? <Text style={styles.devText}>Dev mode: OTP {devOtp} filled in</Text> : null}
        </View>
      ) : null}

      {error || inputError ? <Text style={styles.errorText}>{error || inputError}</Text> : null}
    </View>
  );
};

// ---------------------------------------------------------------------------

export interface EmailVerifyFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  /** Validation error from the form (e.g. "Email is required"). */
  error?: string | null;
  onLayout?: (e: LayoutChangeEvent) => void;
}

export const EmailVerifyField: React.FC<EmailVerifyFieldProps> = ({
  value,
  onChangeText,
  onBlur,
  error: formError,
  onLayout,
}) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth?.user);

  const [step, setStep] = useState<'idle' | 'pending' | 'verified'>('idle');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState('');
  const [devToken, setDevToken] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useCooldown();

  const trimmed = value.trim();
  const savedVerified =
    Boolean(trimmed) &&
    Boolean(user?.emailVerifiedAt) &&
    (user?.email || '').trim().toLowerCase() === trimmed.toLowerCase();
  const verified = step === 'verified' || savedVerified;

  // While the link is pending, check every few seconds whether it was opened.
  useEffect(() => {
    if (step !== 'pending' || !verificationId) return;
    let active = true;

    const finishVerified = () => {
      setStep('verified');
      setDevToken(null);
      dispatch(getProfile());
    };

    const tick = async () => {
      try {
        const res = await authServices.getEmailStatus(verificationId);
        if (!active) return;
        if (res.status === 'verified') {
          finishVerified();
        } else if (res.status === 'expired') {
          setStep('idle');
          setError('The link expired. Tap Verify to get a new one.');
        } else if (res.status === 'claimed') {
          // The link was used; trust the account record to say whether this email is now verified.
          const me: any = await dispatch(getProfile()).unwrap();
          if (!active) return;
          const ok =
            Boolean(me?.emailVerifiedAt) &&
            (me?.email || '').trim().toLowerCase() === sentTo.toLowerCase();
          if (ok) {
            finishVerified();
          } else {
            setStep('idle');
            setError('This link was already used. Tap Verify to get a new one.');
          }
        }
      } catch {
        // Network blip: keep polling.
      }
    };

    const timer = setInterval(tick, EMAIL_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [step, verificationId, sentTo, dispatch]);

  const reset = () => {
    setStep('idle');
    setVerificationId(null);
    setSentTo('');
    setDevToken(null);
    setError(null);
    setCooldown(0);
  };

  const handleChange = (text: string) => {
    if (text.trim() !== trimmed) reset();
    onChangeText(text);
  };

  const sendLink = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await authServices.attachEmail({ email: trimmed });
      setVerificationId(res.verificationId);
      setSentTo(res.email || trimmed);
      setDevToken(res.token || null);
      setCooldown(res.resendCooldownSeconds || 60);
      setStep('pending');
    } catch (e) {
      setError(apiError(e, 'Could not send the link. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  // Dev builds get the link token in the response; open the link for the user.
  const verifyWithDevToken = async () => {
    if (!devToken) return;
    try {
      await authServices.consumeEmailLink(devToken);
    } catch (e) {
      setError(apiError(e, 'Could not verify the link.'));
    }
  };

  const shownError = error || formError;
  const verifyLabel =
    step === 'pending' ? (cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend link') : 'Verify';

  return (
    <View style={styles.fieldGroup} onLayout={onLayout}>
      <Text style={styles.fieldLabel}>Email</Text>
      <View style={styles.inputWithIcon}>
        <TextInput
          style={[styles.inputBox, styles.inputFlex, shownError && styles.inputError]}
          value={value}
          onChangeText={handleChange}
          onBlur={onBlur}
          placeholder="Enter email"
          placeholderTextColor="#64748B"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Feather
          name={verified ? 'check-circle' : 'mail'}
          size={18}
          color={verified ? Colors.success : '#64748B'}
          style={styles.rightIcon}
        />
      </View>

      <ActionRow
        verified={verified}
        verifyLabel={verifyLabel}
        canVerify={!validateEmail(trimmed) && (step !== 'pending' || cooldown === 0)}
        verifying={sending}
        canClear={Boolean(value)}
        onVerify={sendLink}
        onClear={() => {
          reset();
          onChangeText('');
        }}
      />

      {step === 'pending' ? (
        <View style={styles.subBlock}>
          <View style={styles.pendingRow}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={[styles.helperText, styles.pendingText]}>
              We sent a link to {sentTo}. Open it to verify. Waiting…
            </Text>
          </View>
          {devToken ? (
            <TouchableOpacity activeOpacity={0.7} onPress={verifyWithDevToken}>
              <Text style={[styles.devText, styles.devLink]}>Dev mode: verify link now</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {shownError ? <Text style={styles.errorText}>{shownError}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  // Field styles match PersonalInfoInputScreen.
  fieldGroup: {
    marginBottom: 16,
  },
  fieldLabel: {
    color: '#94A3B8',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Medium',
    marginBottom: 6,
  },
  inputBox: {
    height: 50,
    borderRadius: 14,
    backgroundColor: '#121C2F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  inputFlex: {
    flex: 1,
    paddingRight: 42,
  },
  rightIcon: {
    position: 'absolute',
    right: 14,
  },
  inputError: {
    borderColor: Colors.danger,
  },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 14,
  },
  prefix: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
    marginRight: 8,
  },
  phoneInput: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
    paddingVertical: 0,
  },
  errorText: {
    color: Colors.danger,
    fontSize: RFValue(10.5),
    fontFamily: Fonts.regular,
    marginTop: 4,
    lineHeight: 15,
  },
  helperText: {
    color: '#64748B',
    fontSize: RFValue(10.5),
    lineHeight: 15,
  },

  // Small Verify / Clear buttons
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  pill: {
    height: 30,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyPill: {
    backgroundColor: Colors.primary,
  },
  clearPill: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  pillDisabled: {
    opacity: 0.45,
  },
  verifyText: {
    color: Colors.white,
    fontSize: RFValue(11),
    fontFamily: Fonts.medium,
  },
  clearText: {
    color: '#94A3B8',
    fontSize: RFValue(11),
    fontFamily: Fonts.medium,
  },
  verifiedBadge: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.successBg,
  },
  verifiedText: {
    color: Colors.success,
    fontSize: RFValue(11),
    fontFamily: Fonts.medium,
  },

  // OTP / pending link area
  subBlock: {
    marginTop: 10,
  },
  otpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 8,
  },
  otpInput: {
    flex: 1,
    height: 44,
    letterSpacing: 6,
  },
  confirmPill: {
    height: 44,
    borderRadius: 14,
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingText: {
    flex: 1,
  },
  devText: {
    color: Colors.primary,
    fontSize: RFValue(10.5),
    marginTop: 6,
  },
  devLink: {
    textDecorationLine: 'underline',
  },
});
