import { CommonActions } from '@react-navigation/native';
import { authServices } from './authServices';
import { clearCachedPushTokenState } from './pushNotificationService';
import { teardownChatSocketBridge } from '../redux/features/chat/chatSocketBridge';
import { getStore } from '../redux/storeRegistry';
import { sessionCleared } from '../redux/sessionActions';
import { navigationRef } from '../navigation/navigationRef';
import { clearUserData } from '../units/AsyncStorageManager';
import appLockService from '../units/AppLockService';
import { clearChatKey } from './justUsCrypto';

/**
 * Single place that ends a user session. Every logout path in the app goes through here
 * so the socket, push token cache, stored credentials and Redux state are always cleared
 * together and in the same order.
 */

let isEndingSession = false;

/** Removes everything this device knows about the signed-in user. */
const clearLocalSession = async (): Promise<void> => {
  teardownChatSocketBridge();
  clearCachedPushTokenState();
  await clearUserData();
  // App lock belongs to the signed-in user; the next person to sign in sets their own.
  await appLockService.clear();
  // Just Us key belongs to this user; the next person makes their own.
  await clearChatKey();
  getStore()?.dispatch(sessionCleared());
};

const resetToAuth = (screen: 'Onboarding' | 'AuthMain'): void => {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'Auth', params: { screen } }],
    })
  );
};

/**
 * User-initiated logout. Tells the backend first, while the access token is still valid,
 * then clears local state even if that call fails (e.g. no network).
 *
 * @param allDevices true → POST auth/logout-all (every device), false → POST auth/logout (this device)
 * @param sessionIds other devices chosen in the logout list → DELETE auth/sessions/:id each, then this device
 */
export const signOut = async ({
  allDevices = false,
  sessionIds = [],
}: { allDevices?: boolean; sessionIds?: string[] } = {}): Promise<void> => {
  if (isEndingSession) {
    return;
  }
  isEndingSession = true;
  try {
    try {
      if (allDevices) {
        await authServices.logoutAll();
      } else {
        // Devices picked in the logout list go first, while this device's token still works;
        // one that fails (e.g. already signed out) doesn't stop the rest or this logout.
        if (sessionIds.length) {
          await Promise.allSettled(sessionIds.map((id) => authServices.revokeSession(id)));
        }
        await authServices.logout();
      }
    } catch {
    }
    await clearLocalSession();
    resetToAuth('Onboarding');
  } finally {
    isEndingSession = false;
  }
};

/**
 * Forced logout when the refresh token is rejected (expired, revoked from another device,
 * or logged out everywhere). No backend call: there is no valid token left to make one.
 * Safe to call many times at once, e.g. when several requests fail together.
 */
export const handleSessionExpired = async (): Promise<void> => {
  if (isEndingSession) {
    return;
  }
  isEndingSession = true;
  try {
    await clearLocalSession();
    resetToAuth('AuthMain');
  } finally {
    isEndingSession = false;
  }
};

/**
 * Local-only cleanup for flows where the backend has already ended the session
 * (account deletion). The caller handles navigation.
 */
export const clearSessionLocally = async (): Promise<void> => {
  await clearLocalSession();
};
