import {
  Alert,
  Linking,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

export type PermKey =
  | 'location'
  | 'camera'
  | 'photos'
  | 'notifications'
  | 'microphone';

export type PermStatus =
  | 'always'
  | 'when_in_use'
  | 'allowed'
  | 'denied'
  | 'not_asked'
  | 'limited';

export interface PermState {
  location: PermStatus;
  camera: PermStatus;
  photos: PermStatus;
  notifications: PermStatus;
  microphone: PermStatus;
}

const DEFAULT_PERMS: PermState = {
  location: 'not_asked',
  camera: 'not_asked',
  photos: 'not_asked',
  notifications: 'not_asked',
  microphone: 'not_asked',
};

export function normalizePermStatus(value: unknown): PermStatus {
  switch (value) {
    case 'always':
    case 'when_in_use':
    case 'allowed':
    case 'denied':
    case 'limited':
    case 'not_asked':
      return value;
    default:
      return 'not_asked';
  }
}

export function isPermissionGranted(status: PermStatus): boolean {
  return (
    status === 'allowed' ||
    status === 'always' ||
    status === 'when_in_use' ||
    status === 'limited'
  );
}

async function checkAndroidPermissions(): Promise<PermState> {
  const check = PermissionsAndroid.check.bind(PermissionsAndroid);
  const P = PermissionsAndroid.PERMISSIONS;
  const postNotif = (P as any).POST_NOTIFICATIONS;

  const [locFine, locCoarse, cam, readImg, readExt, notif, mic] =
    await Promise.all([
      check(P.ACCESS_FINE_LOCATION),
      check(P.ACCESS_COARSE_LOCATION),
      check(P.CAMERA),
      check((P as any).READ_MEDIA_IMAGES ?? P.READ_EXTERNAL_STORAGE),
      check(P.READ_EXTERNAL_STORAGE),
      postNotif ? check(postNotif) : Promise.resolve(true),
      check(P.RECORD_AUDIO),
    ]);

  return {
    location: locFine || locCoarse ? 'allowed' : 'not_asked',
    camera: cam ? 'allowed' : 'not_asked',
    photos: readImg || readExt ? 'allowed' : 'not_asked',
    notifications: notif ? 'allowed' : 'not_asked',
    microphone: mic ? 'allowed' : 'not_asked',
  };
}

async function checkIOSPermissions(): Promise<PermState> {
  const bridge = NativeModules.HosynQPermissions;
  if (bridge && typeof bridge.getPermissionsStatus === 'function') {
    const raw = await bridge.getPermissionsStatus();
    return {
      location: normalizePermStatus(raw?.location),
      camera: normalizePermStatus(raw?.camera),
      photos: normalizePermStatus(raw?.photos),
      notifications: normalizePermStatus(raw?.notifications),
      microphone: normalizePermStatus(raw?.microphone),
    };
  }
  return { ...DEFAULT_PERMS };
}

export async function queryAllPermissions(): Promise<PermState> {
  if (Platform.OS === 'android') {
    try {
      return await checkAndroidPermissions();
    } catch {
      return { ...DEFAULT_PERMS };
    }
  }
  if (Platform.OS === 'ios') {
    try {
      return await checkIOSPermissions();
    } catch {
      return { ...DEFAULT_PERMS };
    }
  }
  return { ...DEFAULT_PERMS };
}

export async function requestSinglePermission(key: PermKey): Promise<PermStatus> {
  if (Platform.OS === 'ios') {
    const bridge = NativeModules.HosynQPermissions;
    if (bridge && typeof bridge.requestPermission === 'function') {
      try {
        const res = await bridge.requestPermission(key);
        return normalizePermStatus(res);
      } catch {
        return 'not_asked';
      }
    }
    return 'not_asked';
  }

  if (Platform.OS === 'android') {
    const P = PermissionsAndroid.PERMISSIONS;
    const permissionMap: Partial<Record<PermKey, string>> = {
      location: P.ACCESS_FINE_LOCATION,
      camera: P.CAMERA,
      photos: (P as any).READ_MEDIA_IMAGES ?? P.READ_EXTERNAL_STORAGE,
      notifications: (P as any).POST_NOTIFICATIONS,
      microphone: P.RECORD_AUDIO,
    };
    const androidPerm = permissionMap[key];
    if (!androidPerm) return 'allowed';
    try {
      const result = await PermissionsAndroid.request(androidPerm as any);
      if (result === PermissionsAndroid.RESULTS.GRANTED) {
        return 'allowed';
      }
      if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        return 'denied';
      }
      return 'not_asked';
    } catch {
      return 'not_asked';
    }
  }

  return 'allowed';
}

const DEFAULT_RATIONALE: Record<PermKey, { title: string; message: string }> = {
  location: {
    title: 'Location Permission Required',
    message:
      'HosynQ needs location access. Please enable Location in Settings.',
  },
  camera: {
    title: 'Camera Permission Required',
    message:
      'HosynQ needs camera access to take photos. Please enable Camera in Settings.',
  },
  photos: {
    title: 'Photo Library Permission Required',
    message:
      'HosynQ needs access to your Photos to attach images. Please enable Photos in Settings.',
  },
  notifications: {
    title: 'Notification Permission Required',
    message:
      'HosynQ needs notification permission to send alerts. Please enable Notifications in Settings.',
  },
  microphone: {
    title: 'Microphone Permission Required',
    message:
      'HosynQ needs microphone access. Please enable Microphone in Settings.',
  },
};

/**
 * Ensures a device permission is granted before running a feature/API.
 * - If already granted, returns true.
 * - If not asked yet, triggers the native permission prompt.
 * - If denied, prompts the user to open OS Settings.
 */
export async function ensurePermission(
  key: PermKey,
  rationale?: { title: string; message: string },
): Promise<boolean> {
  // If the native iOS permissions bridge isn't compiled into the running binary yet,
  // allow the caller to proceed so the underlying native picker/camera can still prompt.
  if (
    Platform.OS === 'ios' &&
    (!NativeModules.HosynQPermissions ||
      typeof NativeModules.HosynQPermissions.getPermissionsStatus !== 'function')
  ) {
    return true;
  }

  const all = await queryAllPermissions();
  const current = all[key];

  if (isPermissionGranted(current)) {
    return true;
  }

  if (current === 'not_asked') {
    const next = await requestSinglePermission(key);
    if (isPermissionGranted(next)) {
      return true;
    }
    if (next === 'denied') {
      const copy = rationale ?? DEFAULT_RATIONALE[key];
      Alert.alert(copy.title, copy.message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
    }
    return false;
  }

  const copy = rationale ?? DEFAULT_RATIONALE[key];
  Alert.alert(copy.title, copy.message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
  return false;
}

/**
 * On Android API < 29, writing downloaded files to public Downloads requires
 * WRITE_EXTERNAL_STORAGE. On Android 10+ and iOS, returns true immediately.
 */
export async function ensureAndroidLegacyStoragePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (Number(Platform.Version) >= 29) return true;

  const perm = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  if (!perm) return true;

  try {
    const already = await PermissionsAndroid.check(perm);
    if (already) return true;
    const res = await PermissionsAndroid.request(perm);
    if (res === PermissionsAndroid.RESULTS.GRANTED) return true;
    if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      Alert.alert(
        'Storage Permission Required',
        'HosynQ needs storage access to save files to your Downloads folder. Please enable it in Settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ],
      );
    }
    return false;
  } catch {
    return false;
  }
}
