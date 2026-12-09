import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import { useNavigation } from '@react-navigation/native';
import Colors from '../../../units/Colors';
import { Fonts } from '../../../units';
import CommonBtn from '../../../components/CommonBtn';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import { useAppDispatch, useAppSelector, loadInitialState } from '../../../redux';
import {
  pollEmailStatus,
  sendEmailLink,
  simulateDevEmailClick,
} from '../../../redux/features/emailFlow/authSlice';
import { fetchLifeProfileSummaryThunk } from '../../../redux/features/lifeProfile/lifeProfileSlice';
import { getMyFamilyThunk } from '../../../redux/features/family/familySlice';
import { authServices } from '../../../services';
import { saveMyMemberId } from '../../../units/AsyncStorageManager';
import { openEmailApp } from '../../../units/openEmailApp';
import { getDeviceInfo } from '../../../units/DeviceInfo';
import type {
  AuthNavigationProp,
  RootNavigationProp,
} from '../../../navigation/types';

interface CheckEmailScreenProps {
  email?: string;
  verificationId?: string;
  devVerifyUrl?: string;
  devToken?: string;
  resendCooldownSeconds?: number;
  /** Called with the seconds left on the resend cooldown. */
  onBack?: (remainingCooldownSeconds: number) => void;
  onOpenEmailApp?: () => void;
  onResendLink?: () => void;
  /** Called with the seconds left on the resend cooldown, so the email screen can keep counting. */
  onUseDifferentEmail?: (remainingCooldownSeconds: number) => void;
  onVerified?: (data: any) => void;
}

const CheckEmailScreen: React.FC<CheckEmailScreenProps> = ({
  email = 'priya.sharma@gmail.com',
  verificationId: propVerificationId,
  devVerifyUrl: propDevVerifyUrl,
  devToken: propDevToken,
  resendCooldownSeconds: propCooldown = 60,
  onBack,
  onOpenEmailApp,
  onResendLink,
  onUseDifferentEmail,
  onVerified,
}) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<AuthNavigationProp<'CheckEmail'>>();
  const rootNav = useNavigation<RootNavigationProp>();
  const dispatch = useAppDispatch();
  const {
    verificationId: reduxVerificationId,
    devToken: reduxDevToken,
    devVerifyUrl: reduxDevVerifyUrl,
    loading: resendLoading,
  } = useAppSelector((state) => state.emailAuth);

  const [activeVerificationId, setActiveVerificationId] = useState<string | null>(
    propVerificationId || reduxVerificationId || null
  );
  const [cooldown, setCooldown] = useState(propCooldown);
  const [isExpired, setIsExpired] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const devToken = propDevToken || reduxDevToken;
  const devVerifyUrl = propDevVerifyUrl || reduxDevVerifyUrl;

  // 1. Resend Cooldown Countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // 2. Poll Email Status every 2 seconds
  useEffect(() => {
    if (!activeVerificationId || isVerified || isExpired) return;

    console.log(
      '[CheckEmailScreen] 🔄 Starting 2-second polling for verificationId:',
      activeVerificationId
    );

    const poll = async () => {
      try {
        const res = await dispatch(
          pollEmailStatus(activeVerificationId)
        ).unwrap();

        console.log('[CheckEmailScreen] Poll tick response:', res);

        if (res.status === 'verified') {
          console.log('[CheckEmailScreen] ✅ Email Verified by User Click!', res);
          setIsVerified(true);
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }

          if (onVerified) {
            onVerified(res);
          } else {
            // Check if user is an existing registered member (already in family / home ready)
            try {
              const meData = await authServices.getProfile();
              const isExistingUser =
                meData?.inFamily ||
                meData?.nextStep === 'HOME' ||
                res?.inFamily ||
                res?.nextStep === 'HOME' ||
                Boolean(meData?.lifeProfile?.memberId);

              if (isExistingUser) {
                console.log(
                  '[CheckEmailScreen] Existing user detected. Resolving memberId & pre-fetching life profile...'
                );
                const resolvedMemberId =
                  meData?.lifeProfile?.memberId ||
                  meData?.memberId ||
                  res?.user?.memberId ||
                  null;

                if (resolvedMemberId) {
                  await saveMyMemberId(resolvedMemberId);
                  try {
                    await dispatch(
                      fetchLifeProfileSummaryThunk({ memberId: resolvedMemberId })
                    ).unwrap();
                  } catch (fetchErr) {
                    console.log(
                      '[CheckEmailScreen] Error pre-fetching life profile:',
                      fetchErr
                    );
                  }
                  try {
                    await dispatch(getMyFamilyThunk()).unwrap();
                  } catch (famErr) {
                    console.log(
                      '[CheckEmailScreen] Error pre-fetching family:',
                      famErr
                    );
                  }
                }

                dispatch(loadInitialState());

                console.log(
                  '[CheckEmailScreen] Navigating directly to MyLifeProfile with memberId:',
                  resolvedMemberId
                );
                rootNav.navigate('Profile', {
                  screen: 'MyLifeProfile',
                  params: { memberId: resolvedMemberId || undefined },
                });
                return;
              }
            } catch (authMeErr) {
              console.log(
                '[CheckEmailScreen] Error verifying existing user status via /auth/me:',
                authMeErr
              );
            }

            // First-time user onboarding flow:
            if (res.needsPhone) {
              console.log('[CheckEmailScreen] First-time user: Navigating to AddMobileNumber');
              navigation.replace('AddMobileNumber', { email });
            } else if (res.nextStep === 'CREATE_OR_JOIN_FAMILY') {
              console.log('[CheckEmailScreen] First-time user: Navigating to SetUpFamily');
              navigation.replace('SetUpFamily');
            } else {
              console.log('[CheckEmailScreen] First-time user: Navigating to BasicProfile');
              navigation.replace('BasicProfile');
            }
          }
        } else if (res.status === 'expired') {
          console.log('[CheckEmailScreen] ⚠️ Email link expired');
          setIsExpired(true);
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
        }
      } catch (err) {
        console.log('[CheckEmailScreen] Polling tick error:', err);
      }
    };

    // Immediate first tick
    poll();

    // Set 2000ms recurring interval
    pollIntervalRef.current = setInterval(poll, 2000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [activeVerificationId, isVerified, isExpired, dispatch, email, navigation, rootNav, onVerified]);

  const handleBack = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }
    if (onBack) {
      onBack(cooldown);
    } else if (navigation?.canGoBack && navigation.canGoBack()) {
      navigation.goBack();
    } else if (navigation?.navigate) {
      navigation.navigate('Email');
    }
  };

  const handleUseDifferentEmail = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }
    if (onUseDifferentEmail) {
      onUseDifferentEmail(cooldown);
    } else if (navigation?.popTo) {
      navigation.popTo('Email', {
        prefillEmail: email,
        resendAvailableAt: Date.now() + cooldown * 1000,
        consentAccepted: true,
      });
    }
  };

  const handleOpenEmail = () => {
    if (onOpenEmailApp) {
      onOpenEmailApp();
    } else {
      openEmailApp('Open email app')
        .then((result) => {
          if (result === 'no-app') {
            Alert.alert(
              'No email app found',
              `Open your email on any device and tap the link we sent to ${email}.`
            );
          }
        })
        .catch((err) => {
          console.log('[CheckEmailScreen] open email app error:', err);
          Alert.alert(
            "Couldn't open email app",
            `Open your email and tap the link we sent to ${email}.`
          );
        });
    }
  };

  const handleResendLink = async () => {
    if (cooldown > 0 || resendLoading) return;

    console.log('[CheckEmailScreen] Resending sign-in link to:', email);
    try {
      const res = await dispatch(
        sendEmailLink({
          email,
          consentAccepted: true,
          deviceInfo: getDeviceInfo(),
        })
      ).unwrap();

      console.log('[CheckEmailScreen] ✅ Resend Link Success:', res);
      setActiveVerificationId(res.verificationId);
      setIsExpired(false);
      setIsVerified(false);
      setCooldown(res.resendCooldownSeconds || 60);

      onResendLink?.();
    } catch (err) {
      console.log('[CheckEmailScreen] ❌ Resend Link Error:', err);
    }
  };

  const handleSimulateDevClick = async () => {
    if (!devToken) return;
    try {
      console.log('[CheckEmailScreen] Simulating link click with dev token:', devToken);
      await dispatch(simulateDevEmailClick(devToken)).unwrap();
      console.log('[CheckEmailScreen] ✅ Token consumed! Next poll tick will verify.');
    } catch (err) {
      console.log('[CheckEmailScreen] ❌ Simulate click error:', err);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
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

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Central Graphic: Concentric circle badge with mail icon */}
        <View style={styles.centerSection}>
          <View style={styles.outerCircle}>
            <View style={styles.innerCircle}>
              <Feather name="mail" size={32} color={Colors.primary} />
            </View>
          </View>

          <Text style={styles.title}>Check you Email</Text>
          <Text style={styles.subtitle}>
            We sent a sign-in link to{'\n'}
            <Text style={styles.emailHighlight}>{email}</Text>. Open it on this{'\n'}
            phone. The link works for 15 minutes.
          </Text>

          {/* Real-time Polling Status Indicator */}
          {!isExpired && !isVerified ? (
            <View style={styles.pollingStatusRow}>
              <CircleThreeDotsLoader size={18} dotSize={3.5} color={Colors.primary} style={{ marginRight: 8 }} />
              <Text style={styles.pollingText}>
                Checking email verification every 2s...
              </Text>
            </View>
          ) : isExpired ? (
            <View style={styles.expiredBanner}>
              <Feather name="alert-circle" size={16} color={Colors.authError} style={{ marginRight: 6 }} />
              <Text style={styles.expiredBannerText}>
                This link has expired. Tap 'Resend link' to get a new one.
              </Text>
            </View>
          ) : null}

          {/* Dev Mode Helper (only when token/verifyUrl is available in dev mode) */}
          {devToken ? (
            <TouchableOpacity
              onPress={handleSimulateDevClick}
              activeOpacity={0.7}
              style={styles.devSimulateButton}
            >
              <Feather name="terminal" size={14} color={Colors.primary} style={{ marginRight: 6 }} />
              <Text style={styles.devSimulateText}>
                [Dev Mode] Click Link to Verify
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Action Buttons Stack */}
        <View style={styles.actionSection}>
          {/* Open email app Button */}
          <CommonBtn
            title="Open email app"
            onPress={handleOpenEmail}
            backgroundColor={Colors.primary}
            textColor={Colors.white}
            height={56}
            borderRadius={28}
            fontSize={RFValue(14)}
          />

          {/* Resend link Button */}
          <CommonBtn
            title={
              resendLoading
                ? 'Sending...'
                : cooldown > 0
                ? `Resend link (${cooldown}s)`
                : 'Resend link'
            }
            onPress={handleResendLink}
            disabled={cooldown > 0 || resendLoading}
            backgroundColor={Colors.background}
            borderColor={cooldown > 0 ? Colors.authBorderDisabled : Colors.border}
            textColor={cooldown > 0 ? Colors.authTextDisabled : Colors.white}
            height={56}
            borderRadius={28}
            marginTop={14}
            fontSize={RFValue(14)}
          />

          {/* Use a different email Link */}
          <TouchableOpacity
            onPress={handleUseDifferentEmail}
            activeOpacity={0.7}
            style={styles.differentEmailLink}
          >
            <Text style={styles.differentEmailText}>Use a different email</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

export default CheckEmailScreen;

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
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  centerSection: {
    alignItems: 'center',
    marginTop: 50,
  },
  outerCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1.5,
    borderColor: Colors.authStatusCircleBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  innerCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.authStatusCircleBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: RFValue(21),
    fontFamily: Fonts.bold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: RFValue(12.5),
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: RFValue(18),
    paddingHorizontal: 16,
  },
  actionSection: {
    width: '100%',
    alignItems: 'center',
    marginTop: 'auto',
  },
  differentEmailLink: {
    paddingVertical: 18,
    marginTop: 4,
  },
  differentEmailText: {
    color: Colors.primary,
    fontSize: RFValue(13.5),
    fontFamily: Fonts.semiBold,
    textAlign: 'center',
  },
  emailHighlight: {
    color: Colors.text,
    fontFamily: Fonts.semiBold,
  },
  pollingStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    backgroundColor: Colors.authStatusRowBg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceNavyDeep,
  },
  pollingText: {
    color: Colors.textSecondary,
    fontSize: RFValue(11.5),
  },
  expiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    backgroundColor: Colors.authErrorBg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.authError,
  },
  expiredBannerText: {
    color: Colors.authError,
    fontSize: RFValue(11.5),
    textAlign: 'center',
  },
  devSimulateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.authDevBannerBg,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 14,
  },
  devSimulateText: {
    color: Colors.primary,
    fontSize: RFValue(11.5),
    fontFamily: Fonts.semiBold,
  },
});
