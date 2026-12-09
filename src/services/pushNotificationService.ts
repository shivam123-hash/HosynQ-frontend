import {
  Linking,
  NativeModules,
  PermissionsAndroid,
  Platform,
  TurboModuleRegistry,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notificationServices from './notificationServices';

const PUSH_DEVICE_ID_KEY = '@hosynq_push_device_id';
const PUSH_TOKEN_KEY = '@hosynq_push_fcm_token';
const PUSH_ENABLED_KEY = '@hosynq_push_enabled';
const DEFAULT_CHANNEL_ID = 'hosynq_default';

const isJestEnv = (): boolean =>
  typeof globalThis !== 'undefined' &&
  Boolean((globalThis as any).process?.env?.JEST_WORKER_ID);

let lastRegisteredToken: string | null = null;
let backgroundRegistered = false;
let inFlightRegistration: Promise<string | null> | null = null;

interface MessagingBinding {
  instance: any;
  mod: any;
}

function getNativeMessagingAvailability(): {
  hasMessagingTurbo: boolean;
  hasMessagingLegacy: boolean;
  hasAppTurbo: boolean;
  hasAppLegacy: boolean;
  available: boolean;
} {
  const hasMessagingTurbo = Boolean(
    (TurboModuleRegistry as any)?.get?.('NativeRNFBTurboMessaging') ||
      (TurboModuleRegistry as any)?.get?.('RNFBMessagingModule')
  );
  const hasMessagingLegacy = Boolean(
    NativeModules?.NativeRNFBTurboMessaging || NativeModules?.RNFBMessagingModule
  );
  const hasAppTurbo = Boolean(
    (TurboModuleRegistry as any)?.get?.('NativeRNFBTurboApp') ||
      (TurboModuleRegistry as any)?.get?.('RNFBAppModule')
  );
  const hasAppLegacy = Boolean(
    NativeModules?.NativeRNFBTurboApp || NativeModules?.RNFBAppModule
  );
  return {
    hasMessagingTurbo,
    hasMessagingLegacy,
    hasAppTurbo,
    hasAppLegacy,
    available: hasMessagingTurbo || hasMessagingLegacy,
  };
}

function getMessagingBinding(): MessagingBinding | null {
  if (isJestEnv()) return null;
  try {
    const nativeInfo = getNativeMessagingAvailability();
    if (!nativeInfo.available) {
      console.warn('[Push] Native Firebase Messaging module missing:', nativeInfo);
      return null;
    }

    const mod = require('@react-native-firebase/messaging');
    if (typeof mod?.getMessaging === 'function') {
      const instance = mod.getMessaging();
      return { instance, mod };
    }
    if (typeof mod?.default === 'function') {
      const instance = mod.default();
      return { instance, mod: null };
    }
    if (typeof mod === 'function') {
      const instance = mod();
      return { instance, mod: null };
    }
    console.warn('[Push] @react-native-firebase/messaging loaded but getMessaging is missing:', Object.keys(mod || {}));
    return null;
  } catch (err) {
    console.warn('[Push] @react-native-firebase/messaging unavailable:', err);
    return null;
  }
}

function getNotifeeModule(): {
  notifee: any;
  AndroidImportance: any;
  AndroidGroupAlertBehavior: any;
  AndroidCategory: any;
  EventType: any;
} | null {
  if (isJestEnv()) return null;
  try {
    const hasNative =
      Boolean((TurboModuleRegistry as any)?.get?.('NotifeeApiModule')) ||
      Boolean(NativeModules?.NotifeeApiModule);
    if (!hasNative) {
      console.warn('[Push] Native NotifeeApiModule missing');
      return null;
    }
    const mod = require('@notifee/react-native');
    return {
      notifee: mod?.default || mod,
      AndroidImportance: mod?.AndroidImportance,
      AndroidGroupAlertBehavior: mod?.AndroidGroupAlertBehavior,
      AndroidCategory: mod?.AndroidCategory,
      EventType: mod?.EventType,
    };
  } catch (err) {
    console.warn('[Push] @notifee/react-native unavailable:', err);
    return null;
  }
}

async function callHasPermission(binding: MessagingBinding): Promise<number | null> {
  try {
    if (binding.mod?.hasPermission) {
      return await binding.mod.hasPermission(binding.instance);
    }
    if (typeof binding.instance?.hasPermission === 'function') {
      return await binding.instance.hasPermission();
    }
    return null;
  } catch (err) {
    console.warn('[Push] hasPermission check error:', err);
    return null;
  }
}

async function callRequestPermission(binding: MessagingBinding): Promise<number> {
  if (binding.mod?.requestPermission) {
    return await binding.mod.requestPermission(binding.instance);
  }
  return await binding.instance.requestPermission();
}

async function callRegisterDeviceForRemoteMessages(binding: MessagingBinding): Promise<void> {
  if (binding.mod?.registerDeviceForRemoteMessages) {
    await binding.mod.registerDeviceForRemoteMessages(binding.instance);
    return;
  }
  if (typeof binding.instance?.registerDeviceForRemoteMessages === 'function') {
    await binding.instance.registerDeviceForRemoteMessages();
  }
}

function isRegisteredForRemoteMessages(binding: MessagingBinding): boolean {
  if (binding.mod?.isDeviceRegisteredForRemoteMessages) {
    return Boolean(binding.mod.isDeviceRegisteredForRemoteMessages(binding.instance));
  }
  return Boolean(binding.instance?.isDeviceRegisteredForRemoteMessages);
}

async function callGetToken(binding: MessagingBinding): Promise<string | null> {
  if (binding.mod?.getToken) {
    return await binding.mod.getToken(binding.instance);
  }
  return await binding.instance.getToken();
}

async function callGetAPNSToken(binding: MessagingBinding): Promise<string | null> {
  try {
    if (binding.mod?.getAPNSToken) {
      return await binding.mod.getAPNSToken(binding.instance);
    }
    if (typeof binding.instance?.getAPNSToken === 'function') {
      return await binding.instance.getAPNSToken();
    }
    return null;
  } catch (err) {
    console.warn('[Push] getAPNSToken error:', err);
    return null;
  }
}

export async function getOrCreatePushDeviceId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(PUSH_DEVICE_ID_KEY);
    if (existing) return existing;
    const nextId = `${Platform.OS}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    await AsyncStorage.setItem(PUSH_DEVICE_ID_KEY, nextId);
    return nextId;
  } catch {
    return `${Platform.OS}-${Date.now()}`;
  }
}

export async function setPushPreferenceEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(PUSH_ENABLED_KEY, enabled ? 'true' : 'false');
    console.log('[Push] Local preference saved:', enabled);
  } catch {
    // ignore
  }
}

export async function getPushPreferenceEnabled(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(PUSH_ENABLED_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const nf = getNotifeeModule();
  if (!nf?.notifee) return;
  try {
    await nf.notifee.createChannel({
      id: DEFAULT_CHANNEL_ID,
      name: 'HosynQ Alerts',
      importance: nf.AndroidImportance?.HIGH ?? 4,
      sound: 'default',
      vibration: true,
    });
    console.log('[Push · Notifee] Android notification channel ensured:', DEFAULT_CHANNEL_ID);
  } catch (err) {
    console.warn('[Push] Failed to create Android channel:', err);
  }
}

export async function checkPushSystemPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
      try {
        const granted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
        console.log('[Push · Permission] Android check POST_NOTIFICATIONS:', granted);
        return granted;
      } catch (err) {
        console.warn('[Push · Permission] Android check error:', err);
        return false;
      }
    }
    return true;
  }

  const binding = getMessagingBinding();
  if (!binding) return false;
  const status = await callHasPermission(binding);
  const granted = status === 1 || status === 2 || status === 3;
  console.log('[Push · Permission] iOS hasPermission status:', status, 'granted:', granted);
  return granted;
}

/**
 * granted  – notifications are allowed.
 * denied   – the user just tapped "Don't allow" on the popup.
 * blocked  – the phone won't show the popup any more (denied earlier, or Android
 *            12 and older with notifications switched off); only Settings can fix it.
 */
export type PushPermissionResult = 'granted' | 'denied' | 'blocked';

// Notifee authorizationStatus: -1 not decided, 0 denied, 1 authorized, 2 provisional.
async function getNotifeeAuthorizationStatus(): Promise<number | null> {
  const nf = getNotifeeModule();
  if (!nf?.notifee?.getNotificationSettings) return null;
  try {
    const settings = await nf.notifee.getNotificationSettings();
    return typeof settings?.authorizationStatus === 'number'
      ? settings.authorizationStatus
      : null;
  } catch {
    return null;
  }
}

async function requestPushPermissionAndroid(): Promise<PushPermissionResult> {
  if (Number(Platform.Version) >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    try {
      const already = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      if (already) return 'granted';
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      console.log('[Push · Permission] Android POST_NOTIFICATIONS request result:', result);
      if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
      // NEVER_ASK_AGAIN comes back straight away, with no popup shown.
      return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
    } catch (err) {
      console.warn('[Push] Android POST_NOTIFICATIONS error:', err);
      return 'denied';
    }
  }
  // Android 12 and older have no popup: notifications are on unless switched off in Settings.
  const status = await getNotifeeAuthorizationStatus();
  return status === 0 ? 'blocked' : 'granted';
}

async function requestPushPermissionIOS(): Promise<PushPermissionResult> {
  const binding = getMessagingBinding();
  // Status before asking: iOS shows the popup only while it is still undecided.
  let before: number | null = binding ? await callHasPermission(binding) : null;
  if (before === null) before = await getNotifeeAuthorizationStatus();
  if (before === 1 || before === 2 || before === 3) return 'granted';
  if (before === 0) return 'blocked';

  try {
    let after: number | null = null;
    if (binding) {
      after = await callRequestPermission(binding);
    } else {
      // Firebase Messaging missing from the build: Notifee can still show the popup.
      const nf = getNotifeeModule();
      if (nf?.notifee?.requestPermission) {
        const settings = await nf.notifee.requestPermission();
        after = settings?.authorizationStatus ?? null;
      }
    }
    console.log('[Push · Permission] iOS requestPermission status:', after);
    return after === 1 || after === 2 || after === 3 ? 'granted' : 'denied';
  } catch (err) {
    console.warn('[Push] iOS requestPermission error:', err);
    return 'denied';
  }
}

/** Asks for notification permission and says exactly what happened. */
export async function requestPushPermission(): Promise<PushPermissionResult> {
  if (isJestEnv()) return 'denied';
  return Platform.OS === 'android'
    ? requestPushPermissionAndroid()
    : requestPushPermissionIOS();
}

export async function requestPushSystemPermission(): Promise<boolean> {
  return (await requestPushPermission()) === 'granted';
}

/** Opens HosynQ's notification settings (Android) or its page in the Settings app (iOS). */
export async function openPushSettings(): Promise<void> {
  if (Platform.OS === 'android') {
    const nf = getNotifeeModule();
    if (nf?.notifee?.openNotificationSettings) {
      try {
        await nf.notifee.openNotificationSettings();
        return;
      } catch {
        // fall through
      }
    }
  }
  await Linking.openSettings();
}

export async function displayForegroundNotification(remoteMessage: any): Promise<void> {
  const nf = getNotifeeModule();
  if (!nf?.notifee) {
    console.warn('[Push · Notifee] Cannot display foreground banner (Notifee unavailable)');
    return;
  }

  const title =
    remoteMessage?.notification?.title ||
    remoteMessage?.data?.title ||
    'HosynQ';
  const body =
    remoteMessage?.notification?.body ||
    remoteMessage?.data?.body ||
    remoteMessage?.data?.message ||
    '';

  if (!title && !body) {
    console.log('[Push · Notifee] Skipped empty foreground payload:', remoteMessage);
    return;
  }

  try {
    await ensureAndroidNotificationChannel();
    console.log('[Push · Notifee] Displaying foreground notification:', {
      title,
      body,
      data: remoteMessage?.data || {},
    });
    const uniqueGroupKey = String(
      remoteMessage?.messageId ||
        remoteMessage?.data?.notificationId ||
        `hosynq_${Date.now()}`
    );
    const isChat = remoteMessage?.data?.screen === 'CHAT';
    const notificationId = await nf.notifee.displayNotification({
      title: String(title),
      body: String(body),
      data: remoteMessage?.data || {},
      android: {
        channelId: DEFAULT_CHANNEL_ID,
        importance: nf.AndroidImportance?.HIGH ?? 4,
        sound: 'default',
        onlyAlertOnce: false,
        groupId: uniqueGroupKey,
        groupAlertBehavior: nf.AndroidGroupAlertBehavior?.ALL ?? 0,
        timestamp: Date.now(),
        showTimestamp: true,
        ...(isChat ? { category: nf.AndroidCategory?.MESSAGE ?? 'msg' } : {}),
        smallIcon: 'ic_notification',
        color: '#F0913A',
        largeIcon: 'ic_launcher',
        pressAction: {
          id: 'default',
        },
      },
      ios: {
        sound: 'default',
      },
    });
    console.log('[Push · Notifee] Foreground notification displayed, id:', notificationId);
  } catch (err) {
    console.warn('[Push] Failed to display foreground notification:', err);
  }
}

/**
 * Registers background & quit-state message handlers.
 * Call once from index.js at module level.
 */
export function registerBackgroundPushHandler(): void {
  if (backgroundRegistered || isJestEnv()) return;
  backgroundRegistered = true;

  console.log('[Push] Registering background push handlers...', {
    platform: Platform.OS,
    native: getNativeMessagingAvailability(),
  });

  const binding = getMessagingBinding();
  if (binding) {
    try {
      const handler = async (remoteMessage: any) => {
        console.log('[Push · Background] FCM message received:', {
          messageId: remoteMessage?.messageId,
          notification: remoteMessage?.notification,
          data: remoteMessage?.data,
        });
      };
      if (binding.mod?.setBackgroundMessageHandler) {
        binding.mod.setBackgroundMessageHandler(binding.instance, handler);
      } else {
        binding.instance.setBackgroundMessageHandler(handler);
      }
      console.log('[Push] setBackgroundMessageHandler attached');
    } catch (err) {
      console.warn('[Push] setBackgroundMessageHandler error:', err);
    }
  } else {
    console.warn('[Push] Skipped setBackgroundMessageHandler (binding null)');
  }

  const nf = getNotifeeModule();
  if (nf?.notifee) {
    try {
      nf.notifee.onBackgroundEvent(async ({ type, detail }: any) => {
        if (type === nf.EventType?.PRESS) {
          console.log('[Push · Notifee Background] Pressed:', detail?.notification?.data);
        }
      });
      console.log('[Push] Notifee onBackgroundEvent attached');
    } catch (err) {
      console.warn('[Push] notifee.onBackgroundEvent error:', err);
    }
  }
}

async function runRegisterPushDevice(options?: {
  force?: boolean;
  promptPermission?: boolean;
}): Promise<string | null> {
  if (isJestEnv()) return null;

  console.log('[Push] registerPushDevice started:', {
    platform: Platform.OS,
    force: Boolean(options?.force),
    promptPermission: options?.promptPermission !== false,
    native: getNativeMessagingAvailability(),
  });

  const binding = getMessagingBinding();
  if (!binding) {
    console.log(
      '[Push] Native Firebase Messaging module not in binary yet. Rebuild Android/iOS after installing packages.'
    );
    return null;
  }

  const enabled = await getPushPreferenceEnabled();
  console.log('[Push] Push preference enabled:', enabled);
  if (!enabled && !options?.force) {
    console.log('[Push] Skipping registration because user turned push off locally.');
    return null;
  }

  const granted =
    options?.promptPermission !== false
      ? await requestPushSystemPermission()
      : await checkPushSystemPermission();

  if (!granted) {
    console.log(
      '[Push] Notification permission not granted yet.',
      options?.promptPermission === false
        ? '(promptPermission=false, will prompt once MainTabScreen mounts)'
        : '(user denied or blocked)'
    );
    return null;
  }

  try {
    await ensureAndroidNotificationChannel();

    if (Platform.OS === 'ios') {
      const alreadyRegistered = isRegisteredForRemoteMessages(binding);
      console.log('[Push · iOS] isDeviceRegisteredForRemoteMessages:', alreadyRegistered);
      if (!alreadyRegistered) {
        console.log('[Push · iOS] Calling registerDeviceForRemoteMessages()...');
        await callRegisterDeviceForRemoteMessages(binding);
        console.log('[Push · iOS] registerDeviceForRemoteMessages() completed');
      }
      const apnsToken = await callGetAPNSToken(binding);
      console.log(
        '[Push · iOS] FULL APNs token:',
        apnsToken || 'NULL (expected on iOS Simulator without APNs)'
      );
    }

    console.log('[Push] Fetching FCM token via getToken()...');
    const token: string | null = await callGetToken(binding);
    if (!token) {
      console.warn('[Push] getToken() returned empty/null token.');
      return null;
    }

    console.log(`[Push] FULL FCM TOKEN (${Platform.OS.toUpperCase()}):`, token);

    if (!options?.force && lastRegisteredToken === token) {
      console.log('[Push] Token already registered in this session; skipping duplicate POST.');
      return token;
    }

    const platform: 'IOS' | 'ANDROID' =
      Platform.OS === 'ios' ? 'IOS' : 'ANDROID';

    console.log('[Push API · POST /notifications/devices] Sending:', {
      platform,
      token,
    });

    const apiResponse = await notificationServices.registerDevice({
      token,
      platform,
    });

    console.log('[Push API · POST /notifications/devices] Response:', apiResponse);
    if ((apiResponse as any)?.pushEnabled === false) {
      console.warn(
        '[Push API] Backend returned pushEnabled=false! Check PUSH_DELIVERY=fcm & FIREBASE_SERVICE_ACCOUNT_PATH in backend .env.'
      );
    }

    lastRegisteredToken = token;
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    return token;
  } catch (err: any) {
    console.warn(
      '[Push] registerPushDevice error:',
      err?.response?.status,
      err?.response?.data || err?.code || err?.message || err
    );
    return null;
  }
}

/**
 * Requests permission (if needed), obtains FCM token, and registers
 * the device with POST /api/v1/notifications/devices.
 * Serializes concurrent calls so overlapping boot/mount hooks don't race.
 */
export async function registerPushDevice(options?: {
  force?: boolean;
  promptPermission?: boolean;
}): Promise<string | null> {
  if (isJestEnv()) return null;
  if (inFlightRegistration) {
    console.log('[Push] registerPushDevice already in flight; chaining behind active registration.');
    const previous = inFlightRegistration;
    const next = previous.then(() => runRegisterPushDevice(options));
    inFlightRegistration = next.finally(() => {
      if (inFlightRegistration === next) {
        inFlightRegistration = null;
      }
    });
    return next;
  }

  const current = runRegisterPushDevice(options);
  inFlightRegistration = current.finally(() => {
    if (inFlightRegistration === current) {
      inFlightRegistration = null;
    }
  });
  return current;
}

export function clearCachedPushTokenState(): void {
  console.log('[Push] Clearing cached push token state');
  lastRegisteredToken = null;
}

/**
 * Attaches foreground, background-tap, quit-tap, and token-refresh listeners.
 * Returns a cleanup unsubscribe function.
 */
export function setupPushListeners(callbacks: {
  onMessageReceived?: (remoteMessage: any) => void;
  onNotificationTap?: (data?: Record<string, any> | null) => void;
}): () => void {
  if (isJestEnv()) return () => {};

  console.log('[Push] Setting up foreground/tap/token listeners...', {
    platform: Platform.OS,
    native: getNativeMessagingAvailability(),
  });

  const unsubscribers: Array<() => void> = [];
  const binding = getMessagingBinding();
  const nf = getNotifeeModule();

  if (binding) {
    try {
      const onMessageHandler = async (remoteMessage: any) => {
        console.log('[Push · Foreground] Message received:', {
          messageId: remoteMessage?.messageId,
          notification: remoteMessage?.notification,
          data: remoteMessage?.data,
        });
        await displayForegroundNotification(remoteMessage);
        callbacks.onMessageReceived?.(remoteMessage);
      };
      const unsubOnMessage = binding.mod?.onMessage
        ? binding.mod.onMessage(binding.instance, onMessageHandler)
        : binding.instance.onMessage(onMessageHandler);
      if (typeof unsubOnMessage === 'function') {
        unsubscribers.push(unsubOnMessage);
      }

      const onOpenHandler = (remoteMessage: any) => {
        console.log('[Push · Background Tap] Opened app from notification:', {
          messageId: remoteMessage?.messageId,
          notification: remoteMessage?.notification,
          data: remoteMessage?.data,
        });
        callbacks.onNotificationTap?.(remoteMessage?.data || null);
      };
      const unsubOnOpen = binding.mod?.onNotificationOpenedApp
        ? binding.mod.onNotificationOpenedApp(binding.instance, onOpenHandler)
        : binding.instance.onNotificationOpenedApp(onOpenHandler);
      if (typeof unsubOnOpen === 'function') {
        unsubscribers.push(unsubOnOpen);
      }

      const onRefreshHandler = async (newToken: string) => {
        console.log(`[Push] FULL FCM TOKEN REFRESHED (${Platform.OS.toUpperCase()}):`, newToken);
        try {
          const platform: 'IOS' | 'ANDROID' =
            Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
          const res = await notificationServices.registerDevice({
            token: newToken,
            platform,
          });
          console.log('[Push API · Token Refresh] Registered refreshed token:', res);
          lastRegisteredToken = newToken;
          await AsyncStorage.setItem(PUSH_TOKEN_KEY, newToken);
        } catch (err: any) {
          console.warn(
            '[Push] Token refresh registration error:',
            err?.response?.data || err?.message || err
          );
        }
      };
      const unsubTokenRefresh = binding.mod?.onTokenRefresh
        ? binding.mod.onTokenRefresh(binding.instance, onRefreshHandler)
        : binding.instance.onTokenRefresh(onRefreshHandler);
      if (typeof unsubTokenRefresh === 'function') {
        unsubscribers.push(unsubTokenRefresh);
      }

      const initialPromise = binding.mod?.getInitialNotification
        ? binding.mod.getInitialNotification(binding.instance)
        : binding.instance.getInitialNotification();
      initialPromise
        .then((remoteMessage: any) => {
          if (remoteMessage) {
            console.log('[Push · Quit Tap] Initial notification:', {
              messageId: remoteMessage?.messageId,
              notification: remoteMessage?.notification,
              data: remoteMessage?.data,
            });
            setTimeout(() => {
              callbacks.onNotificationTap?.(remoteMessage?.data || null);
            }, 350);
          } else {
            console.log('[Push · Quit Tap] No initial notification (normal launch)');
          }
        })
        .catch((err: any) => {
          console.warn('[Push · Quit Tap] getInitialNotification error:', err);
        });

      console.log('[Push] Firebase Messaging listeners attached');
    } catch (err) {
      console.warn('[Push] setupPushListeners messaging error:', err);
    }
  } else {
    console.warn('[Push] Skipped Firebase Messaging listeners (binding null)');
  }

  if (nf?.notifee) {
    try {
      const unsubNotifee = nf.notifee.onForegroundEvent(({ type, detail }: any) => {
        console.log('[Push · Notifee Foreground Event]', {
          type,
          notificationId: detail?.notification?.id,
          data: detail?.notification?.data,
        });
        if (type === nf.EventType?.PRESS) {
          console.log('[Push · Foreground Tap] Pressed:', detail?.notification?.data);
          callbacks.onNotificationTap?.(detail?.notification?.data || null);
        }
      });
      if (typeof unsubNotifee === 'function') {
        unsubscribers.push(unsubNotifee);
      }
      console.log('[Push] Notifee foreground listener attached');
    } catch (err) {
      console.warn('[Push] notifee.onForegroundEvent error:', err);
    }
  }

  return () => {
    unsubscribers.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // ignore
      }
    });
  };
}
