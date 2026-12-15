import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

/** The backend accepts at most 100 characters for a session's device label. */
const MAX_LENGTH = 100;

const clean = (value?: string | null): string => {
  const v = (value || '').trim();
  return v && v.toLowerCase() !== 'unknown' ? v : '';
};

const safe = (read: () => string | null | undefined): string => {
  try {
    return clean(read());
  } catch {
    return '';
  }
};

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Returns a human-friendly device label to identify active sessions, e.g.
 * "iPhone 15 Pro (iOS 18.2)" or "Samsung Galaxy S23 (Android 14)".
 * Falls back to React Native's Platform constants when the native module is missing.
 */
export const getDeviceInfo = (): string => {
  let label = 'Mobile Device';

  if (Platform.OS === 'ios') {
    const constants = (Platform.constants as any) || {};
    const osVersion =
      safe(() => DeviceInfo.getSystemVersion()) || constants.osVersion || String(Platform.Version);
    // getModel() maps the hardware id to a marketing name, e.g. "iPhone 15 Pro".
    const model = safe(() => DeviceInfo.getModel()) || (Platform.isPad ? 'iPad' : 'iPhone');
    label = `${model} (iOS ${osVersion})`;
  } else if (Platform.OS === 'android') {
    const constants = (Platform.constants as any) || {};
    const release =
      safe(() => DeviceInfo.getSystemVersion()) || constants.Release || String(Platform.Version);
    const model = safe(() => DeviceInfo.getModel()) || clean(constants.Model);
    const brand = capitalize(safe(() => DeviceInfo.getBrand()) || clean(constants.Brand));
    // The phone's own name from Settings, e.g. "Galaxy S23"; often clearer than "SM-S918B".
    const deviceName = safe(() => DeviceInfo.getDeviceNameSync());
    let name = deviceName || model || 'Android Device';
    if (!deviceName && brand && model && !model.toLowerCase().startsWith(brand.toLowerCase())) {
      name = `${brand} ${model}`;
    }
    label = `${name} (Android ${release})`;
  }

  return label.slice(0, MAX_LENGTH);
};

export default getDeviceInfo;
