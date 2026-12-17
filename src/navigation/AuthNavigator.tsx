import React from 'react';
import { Alert, AppState, Platform } from 'react-native';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import type {
  AuthStackParamList,
  AuthScreenProps,
  RootNavigationProp,
} from './types';
import { useAppDispatch, useAppSelector } from '../redux';
import {
  sendOtp,
  verifyOtp,
  googleLogin,
  appleLogin,
  clearAuthError,
} from '../redux/features/mobileFlow/authSlice';
import {
  attachPhone,
  verifyAttachedPhone,
  clearPhoneError,
} from '../redux/features/emailFlow/authSlice';
import { fetchLifeProfileSummaryThunk } from '../redux/features/lifeProfile/lifeProfileSlice';
import { getDeviceInfo } from '../units/DeviceInfo';
import {
  signInWithGoogle,
  signInWithApple,
  signOutGoogle,
  authServices,
} from '../services';
import {
  registerPushDevice,
  requestPushPermission,
  checkPushSystemPermission,
  openPushSettings,
  setPushPreferenceEnabled,
} from '../services/pushNotificationService';
import { saveMyMemberId } from '../units/AsyncStorageManager';
import appLockService from '../units/AppLockService';
// Onboarding Screens
import OnboardingScreen from '../screens/onBordingScreens/OnboardingScreen';
// Auth Screens
import {
  AuthCreateAccountScreen,
  MobileNumberScreen,
  BeforeAccountSetupScreen,
  OtpScreen,
  TooManyAttemptsScreen,
  EmailScreen,
  CheckEmailScreen,
  AddMobileNumberScreen,
} from '../screens/authScreens';
// Basic Profile Screens
import {
  BasicProfileScreen,
  DeviceSecurityScreen,
  NotificationPermissionScreen,
} from '../screens/BasicProfileScreens';
// Family Connection Create Screens
import {
  SetUpFamilyScreen,
  CreateFamilyScreen,
  FamilyCreatedScreen,
  JoinFamilyIdScreen,
  FamilyInviteFoundScreen,
  WaitingForApprovalScreen,
  RequestRejectedScreen,
  WelcomeFamilyScreen,
  LifeProfileIntroScreen,
} from '../screens/familyConnectionCreateScreens';

const Stack = createNativeStackNavigator<AuthStackParamList>();


const OnboardingWrapper: React.FC<AuthScreenProps<'Onboarding'>> = ({
  navigation,
}) => (
  <OnboardingScreen
    onFinish={() => navigation.replace('AuthMain')}
    onSkip={() => navigation.replace('AuthMain')}
  />
);

/**
 * After a successful login (Google / Apple), send the user to the right place
 * based on the backend's `nextStep`.
 */
const usePostAuthNavigation = (
  navigation: NativeStackNavigationProp<AuthStackParamList>
) => {
  const dispatch = useAppDispatch();
  const rootNav = useNavigation<RootNavigationProp>();

  return async (
    res: any,
    fallbackName?: string
  ) => {
    if (res?.nextStep === 'HOME') {
      try {
        const meData = await authServices.getProfile();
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
          } catch {
          }
        }
        rootNav.navigate('Profile', {
          screen: 'MyLifeProfile',
          params: { memberId: resolvedMemberId || undefined },
        });
      } catch {
        rootNav.navigate('Home');
      }
    } else if (
      res?.nextStep === 'CREATE_OR_JOIN_FAMILY' ||
      res?.nextStep === 'FAMILY_SETUP'
    ) {
      navigation.replace('SetUpFamily');
    } else if (
      res?.nextStep === 'WAITING_FOR_APPROVAL' ||
      res?.nextStep === 'FAMILY_PENDING'
    ) {
      navigation.replace('WaitingForApproval');
    } else {
      navigation.replace('BasicProfile', {
        initialData: {
          fullName:
            res?.user?.fullName ||
            res?.user?.name ||
            fallbackName ||
            undefined,
        },
      });
    }
  };
};

const AuthMainWrapper: React.FC<AuthScreenProps<'AuthMain'>> = ({
  navigation,
}) => {
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [appleLoading, setAppleLoading] = React.useState(false);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      const res = await signInWithGoogle();
      if (res.success && res.idToken) {
        // Ask for consent first; the login itself happens on "Agree and continue".
        navigation.navigate('BeforeAccountSetup', {
          flow: 'google',
          idToken: res.idToken,
          name: res.user?.name || undefined,
        });
      } else if (!res.cancelled) {
        Alert.alert(
          'Google Sign-In Error',
          res.error || 'Failed to sign in with Google'
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Google Sign-In Error',
        err?.message || (typeof err === 'string' ? err : 'Something went wrong')
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    try {
      setAppleLoading(true);
      const res = await signInWithApple();
      if (res.success && res.identityToken) {
        // Ask for consent first; the login itself happens on "Agree and continue".
        navigation.navigate('BeforeAccountSetup', {
          flow: 'apple',
          identityToken: res.identityToken,
          name: res.user?.name || undefined,
        });
      } else if (!res.cancelled) {
        Alert.alert(
          'Apple Sign-In Error',
          res.error || 'Failed to sign in with Apple'
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Apple Sign-In Error',
        err?.message || (typeof err === 'string' ? err : 'Something went wrong')
      );
    } finally {
      setAppleLoading(false);
    }
  };

  return (
    <AuthCreateAccountScreen
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        }
      }}
      onContinueMobile={() => navigation.navigate('MobileNumber')}
      onUseEmail={() => navigation.navigate('Email')}
      onContinueGoogle={handleGoogleSignIn}
      onContinueApple={handleAppleSignIn}
      isGoogleLoading={googleLoading}
      isAppleLoading={appleLoading}
    />
  );
};

const MobileNumberWrapper: React.FC<AuthScreenProps<'MobileNumber'>> = ({
  navigation,
}) => (
  <MobileNumberScreen
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('AuthMain');
      }
    }}
    onGetOtp={(res) => {
      const mobileNumber = res.phoneNumber || res.mobileNumber;
      // send-otp says whether this number has an account. Only a new one sees
      // "Agree and continue" first; a returning user goes straight to the code.
      if (res.isNewUser === false) {
        navigation.navigate('Otp', {
          mobileNumber,
          verificationId: res.verificationId,
          devOtp: res.otp,
          resendCooldownSeconds: res.resendCooldownSeconds || 60,
          consentAccepted: false,
          deviceInfo: getDeviceInfo(),
        });
        return;
      }
      navigation.navigate('BeforeAccountSetup', {
        flow: 'mobile',
        mobileNumber,
        verificationId: res.verificationId,
        devOtp: res.otp,
        resendCooldownSeconds: res.resendCooldownSeconds || 60,
      });
    }}
  />
);

const BeforeAccountSetupWrapper: React.FC<
  AuthScreenProps<'BeforeAccountSetup'>
> = ({ navigation, route }) => {
  const dispatch = useAppDispatch();
  const handlePostAuthNavigation = usePostAuthNavigation(navigation);
  const params = route.params;
  const flow = params?.flow ?? 'mobile';
  const [loading, setLoading] = React.useState(false);
  // Set once the login went through, so leaving the screen doesn't sign out of Google.
  const completedRef = React.useRef(false);

  // Leaving the consent screen without agreeing (back button or swipe) cancels a Google login.
  React.useEffect(() => {
    if (flow !== 'google') return;
    return () => {
      if (!completedRef.current) {
        signOutGoogle();
      }
    };
  }, [flow]);

  const handleBack = () => {
    if (params?.flow === 'email') {
      // The link is already sent: back to the field with the address and its cooldown.
      navigation.popTo('Email', {
        prefillEmail: params.email,
        resendAvailableAt: Date.now() + (params.resendCooldownSeconds || 60) * 1000,
      });
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(flow === 'mobile' ? 'MobileNumber' : 'AuthMain');
    }
  };

  const handleAgree = async (consentAccepted: boolean) => {
    if (!params || params.flow === undefined || params.flow === 'mobile') {
      const p = params as Extract<
        AuthStackParamList['BeforeAccountSetup'],
        { mobileNumber: string }
      >;
      navigation.navigate('Otp', {
        mobileNumber: p?.mobileNumber || '',
        verificationId: p?.verificationId,
        devOtp: p?.devOtp,
        resendCooldownSeconds: p?.resendCooldownSeconds || 60,
        consentAccepted,
        deviceInfo: getDeviceInfo(),
      });
      return;
    }

    setLoading(true);
    try {
      const deviceInfo = getDeviceInfo();
      if (params.flow === 'google') {
        const authRes = await dispatch(
          googleLogin({ idToken: params.idToken, consentAccepted, deviceInfo })
        ).unwrap();
        completedRef.current = true;
        await handlePostAuthNavigation(authRes, params.name);
      } else if (params.flow === 'apple') {
        const authRes = await dispatch(
          appleLogin({
            identityToken: params.identityToken,
            fullName: params.name,
            consentAccepted,
            deviceInfo,
          })
        ).unwrap();
        completedRef.current = true;
        await handlePostAuthNavigation(authRes, params.name);
      } else if (params.flow === 'email') {
        // The link went out already (send-link); record the consent against it.
        await authServices.acceptEmailConsent(params.verificationId);
        completedRef.current = true;
        // Replace the consent screen, so going back from "Check your email" lands on the email field.
        navigation.replace('CheckEmail', {
          email: params.email,
          verificationId: params.verificationId,
          devVerifyUrl: params.devVerifyUrl,
          devToken: params.devToken,
          resendCooldownSeconds: params.resendCooldownSeconds || 60,
        });
      }
    } catch (err: any) {
      const title =
        flow === 'google'
          ? 'Google Sign-In Error'
          : flow === 'apple'
          ? 'Apple Sign-In Error'
          : "Couldn't continue";
      const apiMessage = err?.response?.data?.message;
      const message =
        (Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage) ||
        err?.message ||
        (typeof err === 'string' ? err : 'Something went wrong. Please try again.');
      Alert.alert(title, message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <BeforeAccountSetupScreen
      onBack={handleBack}
      onAgreeAndContinue={handleAgree}
      loading={loading}
    />
  );
};

const OtpWrapper: React.FC<AuthScreenProps<'Otp'>> = ({
  navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const dispatch = useAppDispatch();
  const {
    loading,
    error,
    verificationId: reduxVerificationId,
    activePhoneNumber,
    devPlaintextOtp,
  } = useAppSelector((state) => state.auth);

  const verificationId = route.params?.verificationId || reduxVerificationId;
  const mobileNumber =
    route.params?.mobileNumber || activePhoneNumber || '458-465-6466';
  const devOtp = route.params?.devOtp || devPlaintextOtp;
  const cooldown = route.params?.resendCooldownSeconds || 60;
  const consentAccepted = route.params?.consentAccepted ?? true;
  const deviceInfo = route.params?.deviceInfo || getDeviceInfo();

  React.useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  const handleVerify = async (code: string) => {
    if (!verificationId) {
      Alert.alert(
        'Session Expired',
        'Verification session expired. Please request a new OTP.'
      );
      navigation.navigate('MobileNumber');
      return;
    }

    try {
      const res = await dispatch(
        verifyOtp({
          verificationId,
          otp: code,
          deviceInfo,
          consentAccepted,
        })
      ).unwrap();

      // Navigate using replace so OTP screen is removed from backstack
      if (res.nextStep === 'HOME') {
        try {
          const meData = await authServices.getProfile();
          const resolvedMemberId =
            meData?.lifeProfile?.memberId ||
            meData?.memberId ||
            (res as any)?.user?.memberId ||
            null;
          if (resolvedMemberId) {
            await saveMyMemberId(resolvedMemberId);
            try {
              await dispatch(
                fetchLifeProfileSummaryThunk({ memberId: resolvedMemberId })
              ).unwrap();
            } catch {
            }
          }
          rootNav.navigate('Profile', {
            screen: 'MyLifeProfile',
            params: { memberId: resolvedMemberId || undefined },
          });
        } catch {
          rootNav.navigate('Home');
        }
      } else if (res.nextStep === 'CREATE_OR_JOIN_FAMILY' || res.nextStep === 'FAMILY_SETUP') {
        navigation.replace('SetUpFamily');
      } else if (res.nextStep === 'WAITING_FOR_APPROVAL' || res.nextStep === 'FAMILY_PENDING') {
        navigation.replace('WaitingForApproval');
      } else {
        navigation.replace('BasicProfile');
      }
    } catch {
    }
  };

  const handleResendOtp = async () => {
    try {
      await dispatch(sendOtp({ phoneNumber: mobileNumber })).unwrap();
    } catch {
    }
  };

  return (
    <OtpScreen
      mobileNumber={mobileNumber}
      devOtp={devOtp}
      resendCooldownSeconds={cooldown}
      loading={loading}
      errorMessage={error}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('MobileNumber');
        }
      }}
      onChangeNumber={() => {
        navigation.navigate('MobileNumber');
      }}
      onVerify={handleVerify}
      onResendOtp={handleResendOtp}
      onSendNewCode={handleResendOtp}
    />
  );
};

const TooManyAttemptsWrapper: React.FC<AuthScreenProps<'TooManyAttempts'>> = ({
  navigation,
  route,
}) => (
  <TooManyAttemptsScreen
    mobileNumber={`+91\n${route.params?.mobileNumber || '458-465-6466'}`}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('MobileNumber');
      }
    }}
    onSignInAnotherWay={() => navigation.replace('AuthMain')}
    onContactSupport={() => {}}
  />
);

const EmailWrapper: React.FC<AuthScreenProps<'Email'>> = ({
  navigation,
  route,
}) => {
  // Agreed earlier in this sign-in (came back to fix the address): don't ask again.
  const consentAlreadyGiven = route.params?.consentAccepted === true;
  return (
    <EmailScreen
      initialEmail={route.params?.prefillEmail}
      resendAvailableAt={route.params?.resendAvailableAt}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('AuthMain');
        }
      }}
      // The link is sent first (send-link); its reply says whether the address is new.
      onSendLink={async (res) => {
        const checkEmailParams = {
          email: res?.email,
          verificationId: res?.verificationId,
          devVerifyUrl: res?.verifyUrl,
          devToken: res?.token,
          resendCooldownSeconds: res?.resendCooldownSeconds || 60,
        };
        if (res?.isNewUser !== false && res?.verificationId) {
          if (consentAlreadyGiven) {
            try {
              await authServices.acceptEmailConsent(res.verificationId);
              navigation.navigate('CheckEmail', checkEmailParams);
              return;
            } catch {
              // Fall through and ask on the consent screen.
            }
          }
          navigation.navigate('BeforeAccountSetup', {
            flow: 'email',
            email: res.email,
            verificationId: res.verificationId,
            devVerifyUrl: res.verifyUrl,
            devToken: res.token,
            resendCooldownSeconds: res.resendCooldownSeconds || 60,
          });
          return;
        }
        navigation.navigate('CheckEmail', checkEmailParams);
      }}
    />
  );
};

const CheckEmailWrapper: React.FC<AuthScreenProps<'CheckEmail'>> = ({
  navigation,
  route,
}) => {
  const email = route.params?.email || 'priya.sharma@gmail.com';
  // Back to the email field (never to the consent screen), with the old email
  // filled in and the resend cooldown still counting down.
  const backToEmail = (remainingCooldownSeconds = 0) => {
    navigation.popTo('Email', {
      prefillEmail: email,
      resendAvailableAt:
        remainingCooldownSeconds > 0
          ? Date.now() + remainingCooldownSeconds * 1000
          : undefined,
      consentAccepted: true,
    });
  };
  return (
    <CheckEmailScreen
      email={email}
      verificationId={route.params?.verificationId}
      devVerifyUrl={route.params?.devVerifyUrl}
      devToken={route.params?.devToken}
      resendCooldownSeconds={route.params?.resendCooldownSeconds || 60}
      onBack={backToEmail}
      onUseDifferentEmail={backToEmail}
      onResendLink={() => {
      }}
    />
  );
};

const AddMobileNumberWrapper: React.FC<AuthScreenProps<'AddMobileNumber'>> = ({
  navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const dispatch = useAppDispatch();

  return (
    <AddMobileNumberScreen
      email={route.params?.email}
      defaultPhoneNumber={route.params?.defaultPhoneNumber}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('CheckEmail', {
            email: route.params?.email || 'team@gmail.com',
          });
        }
      }}
      onSendCode={(res) => {
        navigation.navigate('AttachPhoneOtp', {
          phoneNumber: res?.phoneNumber || '',
          verificationId: res?.verificationId || '',
          devOtp: res?.otp,
          resendCooldownSeconds: res?.resendCooldownSeconds || 60,
          email: route.params?.email,
        });
      }}
      onSkip={async () => {
        try {
          const meData = await authServices.getProfile();
          if (
            meData?.inFamily ||
            meData?.nextStep === 'HOME' ||
            Boolean(meData?.lifeProfile?.memberId)
          ) {
            const resolvedMemberId =
              meData?.lifeProfile?.memberId || meData?.memberId || null;
            if (resolvedMemberId) {
              await saveMyMemberId(resolvedMemberId);
              try {
                await dispatch(
                  fetchLifeProfileSummaryThunk({ memberId: resolvedMemberId })
                ).unwrap();
              } catch {}
            }
            rootNav.navigate('Profile', {
              screen: 'MyLifeProfile',
              params: { memberId: resolvedMemberId || undefined },
            });
            return;
          }
        } catch {
        }
        navigation.replace('BasicProfile');
      }}
      onContinueWithGoogle={() => navigation.replace('AuthMain')}
    />
  );
};

const AttachPhoneOtpWrapper: React.FC<AuthScreenProps<'AttachPhoneOtp'>> = ({
  navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const dispatch = useAppDispatch();
  const {
    phoneLoading,
    phoneError,
    phoneVerificationId,
    attachedPhoneNumber,
    devPhoneOtp,
  } = useAppSelector((state) => state.emailAuth);

  const verificationId = route.params?.verificationId || phoneVerificationId;
  const phoneNumber = route.params?.phoneNumber || attachedPhoneNumber || '';
  const devOtp = route.params?.devOtp || devPhoneOtp;
  const cooldown = route.params?.resendCooldownSeconds || 60;
  const email = route.params?.email;

  React.useEffect(() => {
    dispatch(clearPhoneError());
  }, [dispatch]);

  const handleVerify = async (code: string) => {
    if (!verificationId) {
      Alert.alert(
        'Session Expired',
        'Verification session expired. Please request a new OTP.'
      );
      navigation.navigate('AddMobileNumber', { email });
      return;
    }

    try {
      await dispatch(
        verifyAttachedPhone({
          verificationId,
          otp: code,
          deviceInfo: getDeviceInfo(),
        })
      ).unwrap();

      try {
        const meData = await authServices.getProfile();
        if (
          meData?.inFamily ||
          meData?.nextStep === 'HOME' ||
          Boolean(meData?.lifeProfile?.memberId)
        ) {
          const resolvedMemberId =
            meData?.lifeProfile?.memberId || meData?.memberId || null;
          if (resolvedMemberId) {
            await saveMyMemberId(resolvedMemberId);
            try {
              await dispatch(
                fetchLifeProfileSummaryThunk({ memberId: resolvedMemberId })
              ).unwrap();
            } catch {}
          }
          rootNav.navigate('Profile', {
            screen: 'MyLifeProfile',
            params: { memberId: resolvedMemberId || undefined },
          });
          return;
        }
      } catch {
      }

      // Navigate to BasicProfile for new users
      navigation.replace('BasicProfile');
    } catch {
    }
  };

  const handleResendOtp = async () => {
    if (!phoneNumber) return;
    try {
      await dispatch(attachPhone({ phoneNumber })).unwrap();
    } catch {
    }
  };

  return (
    <OtpScreen
      mobileNumber={phoneNumber}
      devOtp={devOtp}
      resendCooldownSeconds={cooldown}
      loading={phoneLoading}
      errorMessage={phoneError}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('AddMobileNumber', { email });
        }
      }}
      onChangeNumber={() => {
        navigation.navigate('AddMobileNumber', { email });
      }}
      onVerify={handleVerify}
      onResendOtp={handleResendOtp}
      onSendNewCode={handleResendOtp}
    />
  );
};

const BasicProfileWrapper: React.FC<AuthScreenProps<'BasicProfile'>> = ({
  navigation,
  route,
}) => (
  <BasicProfileScreen
    initialData={route.params?.initialData}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('AuthMain');
      }
    }}
    onContinue={() => {
      navigation.navigate('DeviceSecurity');
    }}
  />
);

const DeviceSecurityWrapper: React.FC<AuthScreenProps<'DeviceSecurity'>> = ({
  navigation,
  route,
}) => (
  <DeviceSecurityScreen
    initialOption={route.params?.initialOption}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('BasicProfile');
      }
    }}
    onContinue={() => {
      navigation.navigate('NotificationPermission');
    }}
  />
);

const NotificationPermissionWrapper: React.FC<
  AuthScreenProps<'NotificationPermission'>
> = ({ navigation }) => {
  // Set while the user is in Settings turning notifications on; checked on return.
  const awaitingSettings = React.useRef(false);

  const finish = React.useCallback(
    async (granted: boolean) => {
      await setPushPreferenceEnabled(granted);
      if (granted) {
        registerPushDevice({ force: true, promptPermission: false });
      }
      navigation.navigate('SetUpFamily');
    },
    [navigation]
  );

  // Back from Settings: if notifications are now allowed, carry on by itself.
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !awaitingSettings.current) return;
      awaitingSettings.current = false;
      if (await checkPushSystemPermission()) {
        await finish(true);
      }
    });
    return () => sub.remove();
  }, [finish]);

  const handleTurnOn = async () => {
    const result = await requestPushPermission();

    if (result === 'blocked') {
      // The phone won't show its popup again; only Settings can turn them on.
      Alert.alert(
        'Notifications are off for HosynQ',
        Platform.OS === 'ios'
          ? 'Turn them on in Settings → HosynQ → Notifications, then come back.'
          : 'Turn them on in Settings → Notifications for HosynQ, then come back.',
        [
          { text: 'Not now', style: 'cancel', onPress: () => finish(false) },
          {
            text: 'Open Settings',
            onPress: () => {
              awaitingSettings.current = true;
              appLockService.skipNextLock();
              openPushSettings().catch(() => {
                awaitingSettings.current = false;
              });
            },
          },
        ]
      );
      return;
    }

    // 'granted', or 'denied' when the user tapped "Don't allow" on the popup.
    await finish(result === 'granted');
  };

  return (
    <NotificationPermissionScreen
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('DeviceSecurity');
        }
      }}
      onTurnOnNotifications={handleTurnOn}
      onNotNow={async () => {
        await setPushPreferenceEnabled(false);
        navigation.navigate('SetUpFamily');
      }}
    />
  );
};

const SetUpFamilyWrapper: React.FC<AuthScreenProps<'SetUpFamily'>> = ({
  navigation,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  return (
    <SetUpFamilyScreen
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('NotificationPermission');
        }
      }}
      onContinue={(selectedType) => {
        if (selectedType === 'join') {
          navigation.navigate('JoinFamilyId');
        } else {
          navigation.navigate('CreateFamily');
        }
      }}
      onJoinFamily={() => {
        navigation.navigate('JoinFamilyId');
      }}
      onInviteAccepted={({ memberId }) => {
        rootNav.navigate('Profile', {
          screen: 'MyLifeProfile',
          params: { memberId },
        });
      }}
    />
  );
};

const JoinFamilyIdWrapper: React.FC<AuthScreenProps<'JoinFamilyId'>> = ({
  navigation,
  route,
}) => (
  <JoinFamilyIdScreen
    initialFamilyId={route.params?.familyId || 'HSQ- 4821'}
    initialShowError={route.params?.showError || false}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('SetUpFamily');
      }
    }}
    onSendJoinRequest={(data) => {
      const targetFamilyId =
        typeof data === 'string' ? data : data.familyCode || data.familyId;
      const targetFamilyName =
        typeof data === 'string' ? 'The Sharma Family' : data.familyName;

      navigation.navigate('WaitingForApproval', {
        familyId: targetFamilyId,
        familyName: targetFamilyName,
        requestedTime: 'Just now',
      });
    }}
  />
);

const FamilyInviteFoundWrapper: React.FC<AuthScreenProps<'FamilyInviteFound'>> = ({
  navigation,
  route,
}) => {
  return (
    <FamilyInviteFoundScreen
      familyId={route.params?.familyId || 'HSQ-4821'}
      familyName={route.params?.familyName || 'The Sharma Family'}
      inviterName={route.params?.inviterName || 'Priya'}
      memberCount={route.params?.memberCount || '5 people'}
      sentTime={route.params?.sentTime || 'Today, 10:48 AM'}
      inviteToken={route.params?.inviteToken}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('JoinFamilyId');
        }
      }}
      onAskToJoin={(res) => {
        navigation.navigate('WaitingForApproval', {
          familyId:
            res?.familyCode ||
            res?.familyId ||
            route.params?.familyId ||
            'HSQ-4821',
          familyName:
            res?.familyName ||
            route.params?.familyName ||
            'The Sharma Family',
          requestedTime: 'Just now',
        });
      }}
      onNotMyFamily={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('JoinFamilyId');
        }
      }}
    />
  );
};

const WaitingForApprovalWrapper: React.FC<AuthScreenProps<'WaitingForApproval'>> = ({
  navigation,
  route,
}) => (
  <WaitingForApprovalScreen
    familyId={route.params?.familyId || 'HSQ-4821'}
    familyName={route.params?.familyName || 'The Sharma Family'}
    requestedTime={route.params?.requestedTime || 'Today, 11:02 AM'}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('SetUpFamily');
      }
    }}
    onRemindAdmin={() => {
      navigation.navigate('WelcomeFamily', {
        familyName: route.params?.familyName || 'The Sharma Family',
      });
    }}
    onCancelRequest={() => {
      navigation.navigate('RequestRejected', {
        familyName: route.params?.familyName || 'The Sharma Family',
      });
    }}
    onApproved={(familyData) => {
      navigation.navigate('WelcomeFamily', {
        familyName:
          familyData?.name ||
          route.params?.familyName ||
          'The Sharma Family',
      });
    }}
    onRejected={() => {
      navigation.navigate('RequestRejected', {
        familyName: route.params?.familyName || 'The Sharma Family',
      });
    }}
  />
);

const RequestRejectedWrapper: React.FC<AuthScreenProps<'RequestRejected'>> = ({
  navigation,
  route,
}) => (
  <RequestRejectedScreen
    familyName={route.params?.familyName || 'The Sharma Family'}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('SetUpFamily');
      }
    }}
    onJoinDifferentFamily={() => {
      navigation.navigate('JoinFamilyId');
    }}
    onCreateOwnFamily={() => {
      navigation.navigate('CreateFamily');
    }}
  />
);

const WelcomeFamilyWrapper: React.FC<AuthScreenProps<'WelcomeFamily'>> = ({
  navigation,
  route,
}) => {
  const familyState = useAppSelector((state) => state.family);
  const authUser = useAppSelector((state) => state.auth?.user);
  const memberId =
    familyState.myMemberId ||
    familyState.family?.myMemberId ||
    authUser?.memberId;

  return (
    <WelcomeFamilyScreen
      familyName={route.params?.familyName || 'The Sharma Family'}
      approverName={route.params?.approverName || 'Priya'}
      userInitial={route.params?.userInitial || 'R'}
      roleTitle={route.params?.roleTitle || 'Adult member'}
      buttonText="Next"
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('SetUpFamily');
        }
      }}
      onContinue={() => {
        navigation.navigate('LifeProfileIntro', { memberId });
      }}
    />
  );
};

const LifeProfileIntroWrapper: React.FC<AuthScreenProps<'LifeProfileIntro'>> = ({
  navigation: _navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const familyState = useAppSelector((state) => state.family);
  const authUser = useAppSelector((state) => state.auth?.user);
  const memberId =
    route.params?.memberId ||
    familyState.myMemberId ||
    familyState.family?.myMemberId ||
    authUser?.memberId;

  return (
    <LifeProfileIntroScreen
      completedSections={0}
      totalSections={6}
      onStartPersonalInformation={() => {
        rootNav.navigate('Profile', {
          screen: 'Step1',
          params: { memberId, initialMode: 'input' },
        });
      }}
      onDoThisLater={() => {
        rootNav.navigate('Profile', {
          screen: 'MyLifeProfile',
          params: { memberId },
        });
      }}
      onSectionPress={(sectionId) => {
        if (sectionId === 'personal') {
          rootNav.navigate('Profile', {
            screen: 'Step1',
            params: { memberId, initialMode: 'input' },
          });
        } else {
          rootNav.navigate('Profile', {
            screen: 'MyLifeProfile',
            params: { memberId },
          });
        }
      }}
    />
  );
};

const CreateFamilyWrapper: React.FC<AuthScreenProps<'CreateFamily'>> = ({
  navigation,
  route,
}) => (
  <CreateFamilyScreen
    initialData={{
      familyName: route.params?.familyName || '',
    }}
    onBack={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('SetUpFamily');
      }
    }}
    onCreateFamily={(data) => {
      const memberId =
        data.memberId ||
        data.family?.myMemberId ||
        data.family?.members?.[0]?.id;
      navigation.navigate('FamilyCreated', {
        familyName: data.familyName,
        familyId: data.familyCode || 'HSQ-4821',
        memberId,
      });
    }}
  />
);

const FamilyCreatedWrapper: React.FC<AuthScreenProps<'FamilyCreated'>> = ({
  navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const familyState = useAppSelector((state) => state.family);

  const displayFamilyName =
    route.params?.familyName ||
    familyState.family?.name ||
    'The Sharma Family';

  const displayFamilyId =
    route.params?.familyId ||
    familyState.familyCode ||
    familyState.family?.familyCode ||
    'HSQ-4821';

  const memberId =
    route.params?.memberId ||
    familyState.myMemberId ||
    familyState.family?.myMemberId;

  return (
    <FamilyCreatedScreen
      familyName={displayFamilyName}
      familyId={displayFamilyId}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate('SetUpFamily');
        }
      }}
      onShareInvite={() => {
      }}
      onGoToProfileComplete={() => {
        navigation.navigate('LifeProfileIntro', { memberId });
      }}
      onGoHome={() => {
        navigation.navigate('LifeProfileIntro', { memberId });
      }}
    />
  );
};

// --- Auth Navigator ---

export interface AuthNavigatorProps {
  initialRouteName?: keyof AuthStackParamList;
}

const AuthNavigator: React.FC<AuthNavigatorProps> = ({
  initialRouteName = 'Onboarding',
}) => {
  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        animation: Platform.OS === 'ios' ? 'fade' : 'slide_from_right',
      }}
    >
      <Stack.Screen name="Onboarding" component={OnboardingWrapper} />
      <Stack.Screen name="AuthMain" component={AuthMainWrapper} />
      <Stack.Screen name="MobileNumber" component={MobileNumberWrapper} />
      <Stack.Screen
        name="BeforeAccountSetup"
        component={BeforeAccountSetupWrapper}
      />
      <Stack.Screen name="Otp" component={OtpWrapper} />
      <Stack.Screen name="TooManyAttempts" component={TooManyAttemptsWrapper} />
      <Stack.Screen name="Email" component={EmailWrapper} />
      <Stack.Screen name="CheckEmail" component={CheckEmailWrapper} />
      <Stack.Screen name="AddMobileNumber" component={AddMobileNumberWrapper} />
      <Stack.Screen name="AttachPhoneOtp" component={AttachPhoneOtpWrapper} />
      <Stack.Screen name="BasicProfile" component={BasicProfileWrapper} />
      <Stack.Screen name="DeviceSecurity" component={DeviceSecurityWrapper} />
      <Stack.Screen
        name="NotificationPermission"
        component={NotificationPermissionWrapper}
      />
      <Stack.Screen name="SetUpFamily" component={SetUpFamilyWrapper} />
      <Stack.Screen name="JoinFamilyId" component={JoinFamilyIdWrapper} />
      <Stack.Screen
        name="FamilyInviteFound"
        component={FamilyInviteFoundWrapper}
      />
      <Stack.Screen
        name="WaitingForApproval"
        component={WaitingForApprovalWrapper}
      />
      <Stack.Screen
        name="RequestRejected"
        component={RequestRejectedWrapper}
      />
      <Stack.Screen
        name="WelcomeFamily"
        component={WelcomeFamilyWrapper}
      />
      <Stack.Screen
        name="LifeProfileIntro"
        component={LifeProfileIntroWrapper}
      />
      <Stack.Screen name="CreateFamily" component={CreateFamilyWrapper} />
      <Stack.Screen name="FamilyCreated" component={FamilyCreatedWrapper} />
    </Stack.Navigator>
  );
};

export default AuthNavigator;

/** Only for tests: the sign-in wrappers whose routing depends on isNewUser. */
export const __authWrappersForTests = {
  MobileNumberWrapper,
  BeforeAccountSetupWrapper,
  EmailWrapper,
};
