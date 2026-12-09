import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  StatusBar,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { Provider } from 'react-redux';
import RootNavigator from './src/navigation/RootNavigator';
import {
  navigationRef,
  navigateFromNotification,
} from './src/navigation/navigationRef';
import { store, loadInitialState } from './src/redux';
import { fetchUnreadCountThunk } from './src/redux/features/notifications/notificationsSlice';
import {
  registerPushDevice,
  setupPushListeners,
} from './src/services/pushNotificationService';
import {
  fetchLifeProfileSummaryThunk,
  loadCachedLifeProfileThunk,
} from './src/redux/features/lifeProfile/lifeProfileSlice';
import {
  getMyFamilyThunk,
  getMyFamilyBasicThunk,
} from './src/redux/features/family/familySlice';
import { configureGoogleSignIn, authServices } from './src/services';
import {
  getUserData,
  getMyMemberId,
  saveMyMemberId,
  clearUserData,
} from './src/units/AsyncStorageManager';
import { AppLockGate, getStartupLockMethod } from './src/components/AppLockGate';
import type { AppLockMethod } from './src/units/AppLockService';
import { AppAlertHost } from './src/components/AppAlert';
import {
  SPLASH_BACKGROUND,
  hideSplashVideo,
  playSplashVideo,
} from './src/components/VideoSplashScreen';

// If the first screen still isn't ready this long after the video ends (slow
// network on /auth/me), take the video down and show the loader instead.
const APP_READY_SAFETY_MS = 8000;

function AppContent() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  // The native video splash plays above the app while the session check and the
  // first screen render underneath. It holds its last frame until the app is ready.
  const [videoDone, setVideoDone] = useState(false);
  const [appReady, setAppReady] = useState(false);
  const readyFrame = useRef<number | null>(null);
  const handleNavigationReady = useCallback(() => {
    // One frame later, so the first screen has actually been drawn.
    readyFrame.current = requestAnimationFrame(() => setAppReady(true));
  }, []);
  // undefined = not checked yet; null = open unlocked; a method = open on the lock screen.
  const [startupLock, setStartupLock] = useState<AppLockMethod | null | undefined>(
    undefined
  );
  const [initialTarget, setInitialTarget] = useState<{
    root: 'Auth' | 'Profile' | 'Home';
    authScreen?: any;
    memberId?: string;
  }>({
    root: 'Auth',
    authScreen: 'Onboarding',
  });

  useEffect(() => {
    let cancelled = false;
    playSplashVideo().then(() => {
      if (!cancelled) setVideoDone(true);
    });
    // Whether the app opens locked doesn't depend on /auth/me: read it now.
    getStartupLockMethod()
      .catch(() => null)
      .then((method) => {
        if (!cancelled) setStartupLock(method);
      });
    return () => {
      cancelled = true;
      if (readyFrame.current !== null) cancelAnimationFrame(readyFrame.current);
    };
  }, []);

  // Take the video down once it has played AND the first screen is drawn.
  useEffect(() => {
    if (!videoDone) return;
    if (appReady) {
      hideSplashVideo();
      return;
    }
    const safety = setTimeout(hideSplashVideo, APP_READY_SAFETY_MS);
    return () => clearTimeout(safety);
  }, [videoDone, appReady]);

  useEffect(() => {
    configureGoogleSignIn();
    const unsubscribePush = setupPushListeners({
      onMessageReceived: () => {
        store.dispatch(fetchUnreadCountThunk());
      },
      onNotificationTap: (data) => {
        store.dispatch(fetchUnreadCountThunk());
        navigateFromNotification(data);
      },
    });

    const bootstrapAuth = async () => {
      try {
        console.log('[AppBootstrap] Initializing app authentication state...');
        // Hydrate cached life profile from AsyncStorage immediately
        await store.dispatch(loadCachedLifeProfileThunk());

        const stored = await getUserData();
        const storedMemberId = await getMyMemberId();

        console.log('[AppBootstrap] Stored User Credentials:', {
          hasAccessToken: !!stored?.accessToken,
          hasRefreshToken: !!stored?.refreshToken,
          storedMemberId,
        });

        if (stored?.accessToken || stored?.refreshToken) {
          try {
            console.log('[AppBootstrap] Validating session with GET api/v1/auth/me ...');
            const meData = await authServices.getProfile();
            console.log(
              '[AppBootstrap] GET api/v1/auth/me Success Response:\n',
              JSON.stringify(meData, null, 2)
            );

            // Also dispatch loadInitialState to hydrate redux store
            store.dispatch(loadInitialState());

            const resolvedMemberId =
              meData?.lifeProfile?.memberId ||
              meData?.memberId ||
              storedMemberId ||
              null;

            if (resolvedMemberId) {
              await saveMyMemberId(resolvedMemberId);
              // Profile progress for Home's banner, in the background: Home doesn't wait for it
              // (it has PROFILE_CARD meanwhile), and each Complete profile screen loads its own section.
              store.dispatch(
                fetchLifeProfileSummaryThunk({ memberId: resolvedMemberId })
              );
            }

            // Decide landing screen based on backend response:
            if (
              meData?.inFamily ||
              meData?.lifeProfile ||
              meData?.nextStep === 'HOME'
            ) {
              console.log(
                '[AppBootstrap] User in family. Navigating directly to Home/Dashboard!'
              );
              // Pre-fetch family details immediately so all screens have members available
              store.dispatch(getMyFamilyThunk());
              store.dispatch(getMyFamilyBasicThunk());
              registerPushDevice({ promptPermission: false });

              setInitialTarget({
                root: 'Home',
                memberId: resolvedMemberId || undefined,
              });
              setIsCheckingAuth(false);
              return;
            } else if (meData?.nextStep === 'FAMILY_SETUP' || !meData?.inFamily) {
              console.log(
                '[AppBootstrap] User needs family setup. Navigating to SetUpFamily.'
              );
              setInitialTarget({
                root: 'Auth',
                authScreen: 'SetUpFamily',
                memberId: resolvedMemberId || undefined,
              });
              setIsCheckingAuth(false);
              return;
            }
          } catch (meError: any) {
            console.log(
              '[AppBootstrap] GET api/v1/auth/me error:',
              meError?.response?.status,
              meError?.message
            );
            if (meError?.response?.status === 401) {
              console.log('[AppBootstrap] Session expired. Clearing stored data.');
              await clearUserData();
              // Signed out now: no lock screen to show.
              setStartupLock(null);
            } else if (storedMemberId) {
              console.log(
                '[AppBootstrap] Network unavailable. Offline fallback to Home.'
              );
              setInitialTarget({
                root: 'Home',
                memberId: storedMemberId,
              });
              setIsCheckingAuth(false);
              return;
            }
          }
        }
      } catch (err) {
        console.log('[AppBootstrap] Error bootstrapping auth:', err);
      } finally {
        setIsCheckingAuth(false);
      }
    };

    bootstrapAuth();
    return () => {
      unsubscribePush();
    };
  }, []);

  if (isCheckingAuth || startupLock === undefined) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color="#F0913A" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <AppLockGate initialLockMethod={startupLock} deferLockScreen={!videoDone}>
        <NavigationContainer ref={navigationRef} onReady={handleNavigationReady}>
          <RootNavigator
            initialRouteName={initialTarget.root}
            authInitialRouteName={initialTarget.authScreen || 'Onboarding'}
            initialMemberId={initialTarget.memberId}
          />
        </NavigationContainer>
      </AppLockGate>
      {/* The app's own alerts (appAlert), shown above every screen. */}
      <AppAlertHost />
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: SPLASH_BACKGROUND,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
