import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import { useNavigation } from '@react-navigation/native';
import Colors from '../../../units/Colors';
import ImagePath from '../../../units/ImagePath';
import CommonBtn from '../../../components/CommonBtn';
import CommonInput from '../../../components/CommonInput';
import KeyboardAvoidingWrapper from '../../../components/KeyboardAvoidingWrapper';
import { useAppDispatch, useAppSelector } from '../../../redux';
import {
  sendEmailLink,
  clearEmailError,
} from '../../../redux/features/emailFlow/authSlice';
import { getDeviceInfo } from '../../../units/DeviceInfo';
import type { AuthNavigationProp } from '../../../navigation/types';
import { Fonts } from '../../../units';

interface EmailScreenProps {
  onBack?: () => void;
  onSendLink?: (response: any) => void;
  /** When given, the screen hands the email over (e.g. to the consent screen) instead of sending the link itself. */
  onSubmitEmail?: (email: string) => void;
  /** Pre-fills the field, e.g. when the user comes back to fix a wrong email. */
  initialEmail?: string;
  /** Epoch ms until which the send button stays disabled with a countdown. */
  resendAvailableAt?: number;
  loading?: boolean;
  errorMessage?: string | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EmailScreen: React.FC<EmailScreenProps> = ({
  onBack,
  onSendLink,
  onSubmitEmail,
  initialEmail,
  resendAvailableAt,
  loading: externalLoading,
  errorMessage: externalErrorMessage,
}) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<AuthNavigationProp<'Email'>>();
  const dispatch = useAppDispatch();
  const { loading: reduxLoading, error: reduxError } = useAppSelector(
    state => state.emailAuth,
  );

  const [email, setEmail] = useState(initialEmail ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const getSecondsLeft = () =>
    resendAvailableAt
      ? Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000))
      : 0;
  const [secondsLeft, setSecondsLeft] = useState(getSecondsLeft);

  // Coming back from "Use a different email": put the old email back so it can be fixed.
  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  // Keep the resend cooldown running here, so a new link can't be requested too soon.
  useEffect(() => {
    setSecondsLeft(getSecondsLeft());
    if (!resendAvailableAt || resendAvailableAt <= Date.now()) return;
    const timer = setInterval(() => {
      const left = getSecondsLeft();
      setSecondsLeft(left);
      if (left <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resendAvailableAt]);

  const loading = externalLoading ?? reduxLoading;
  const errorMessage = externalErrorMessage ?? localError ?? reduxError;
  const trimmed = email.trim();
  const isEmailValid = EMAIL_REGEX.test(trimmed);
  const isCoolingDown = secondsLeft > 0;
  const isButtonDisabled =
    loading || !isEmailValid || Boolean(errorMessage) || isCoolingDown;

  useEffect(() => {
    dispatch(clearEmailError());
    setLocalError(null);
  }, [dispatch]);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (navigation?.canGoBack && navigation.canGoBack()) {
      navigation.goBack();
    } else if (navigation?.navigate) {
      navigation.navigate('AuthMain');
    }
  };

  const handleEmailChange = (text: string) => {
    setEmail(text);
    if (localError || reduxError) {
      setLocalError(null);
      dispatch(clearEmailError());
    }
  };

  const handleSendLink = async () => {
    if (isCoolingDown) return;
    if (!trimmed) {
      setLocalError('Please enter your email address');
      return;
    }

    if (!isEmailValid) {
      setLocalError('Please enter a valid email address');
      return;
    }

    setLocalError(null);
    dispatch(clearEmailError());

    if (onSubmitEmail) {
      onSubmitEmail(trimmed);
      return;
    }

    const payload = {
      email: trimmed,
      consentAccepted: true,
      deviceInfo: getDeviceInfo(),
    };

    console.log('[EmailScreen] Submitting email for sign-in link:', payload);

    try {
      const res = await dispatch(sendEmailLink(payload)).unwrap();
      console.log('[EmailScreen] ✅ Send Email Link Success:', res);

      if (onSendLink) {
        onSendLink(res);
      } else if (navigation?.navigate) {
        navigation.navigate('CheckEmail', {
          email: res.email || trimmed,
          verificationId: res.verificationId,
          devVerifyUrl: res.verifyUrl,
          devToken: res.token,
          resendCooldownSeconds: res.resendCooldownSeconds || 60,
        });
      }
    } catch (err: any) {
      console.log('[EmailScreen] ❌ Send Email Link Error:', err);
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Top Header with Orange Round Back Button */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          activeOpacity={0.7}
          style={styles.backButton}
        >
          <Feather name="chevron-left" size={24} color={Colors.white} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingWrapper contentContainerStyle={styles.scrollContent}>
        {/* Illustration from ImagePath (cuate.webp) */}
        <View style={styles.illustrationWrapper}>
          <Image
            source={ImagePath.cuate}
            style={styles.illustration}
            resizeMode="contain"
          />
        </View>
        <View style={styles.textSection}>
          <Text style={styles.title}>Continue with email</Text>
          <Text style={styles.subtitle}>
            We'll email you a sign-in link. No password needed.
          </Text>
        </View>

        {/* Content Section: Heading, Input & Action Button */}
        <View style={styles.contentSection}>
          {/* Email Input */}
          <CommonInput
            value={email}
            onChangeText={handleEmailChange}
            placeholder="priya.sharma@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            activeBackgroundColor={Colors.cardBackground}
            inactiveBackgroundColor="transparent"
            activeBorderColor={
              errorMessage ? Colors.authError : Colors.inputActiveBorder
            }
            inactiveBorderColor={errorMessage ? Colors.authError : Colors.border}
            textColor={Colors.text}
            placeholderTextColor={Colors.textSecondary}
            containerStyle={styles.inputWrapperCustom}
            inputContainerStyle={styles.inputContainerCustom}
          />

          {/* Error Message if any */}
          {errorMessage ? (
            <View style={styles.errorRow}>
              <Feather
                name="alert-circle"
                size={16}
                color={Colors.authError}
                style={styles.errorIcon}
              />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Send sign-in link Button */}
          <CommonBtn
            title={
              isCoolingDown
                ? `Send sign-in link (${secondsLeft}s)`
                : 'Send sign-in link'
            }
            onPress={handleSendLink}
            loading={loading}
            disabled={isButtonDisabled}
            backgroundColor={!isButtonDisabled ? Colors.primary : Colors.authButtonDisabledBg}
            textColor={!isButtonDisabled ? Colors.white : Colors.authButtonDisabledText}
            height={56}
            borderRadius={28}
            marginTop={errorMessage ? 14 : 20}
            fontSize={RFValue(14)}
          />
        </View>
      </KeyboardAvoidingWrapper>
    </View>
  );
};

export default EmailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 8,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    justifyContent: 'space-around',
  },
  illustrationWrapper: {
    width: '100%',
    height: 240,
  },
  illustration: {
    width: '100%',
    height: '100%',
  },
  contentSection: {
    width: '100%',
  },
  textSection: {
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: Platform.OS === 'ios' ? RFValue(20) : RFValue(18),
    fontFamily: Fonts.bold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: Platform.OS === 'ios' ? RFValue(12) : RFValue(11),
    fontFamily: Fonts.light,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: RFValue(18),
  },
  inputWrapperCustom: {
    marginVertical: 0,
    marginTop: 4,
    width: '100%',
  },
  inputContainerCustom: {
    height: 56,
    borderRadius: 28,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  errorIcon: {
    marginRight: 6,
  },
  errorText: {
    fontSize: RFValue(12),
    color: Colors.authError,
    flex: 1,
  },
});
