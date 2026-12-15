import { Platform } from 'react-native';
import { prettifyDeviceLabel, mapSessionToDevice } from '../src/screens/mainScreens/menuScreens/DevicesSessionsScreen';
import { buildUserAgent } from '../src/services/apiClient';

describe('session device labels', () => {
  it('turns native iOS and Android user agents into readable names', () => {
    expect(prettifyDeviceLabel('HosynQ/1 CFNetwork/3860.600.12 Darwin/25.0.0')).toBe('iPhone (iOS)');
    expect(prettifyDeviceLabel('okhttp/4.9.2')).toBe('Android phone (Android)');
    expect(prettifyDeviceLabel('HosynQ (Pixel 8; Android 15)')).toBe('Pixel 8 (Android 15)');
    expect(prettifyDeviceLabel('iPhone (iOS 18.1)')).toBe('iPhone (iOS 18.1)');
  });

  it('splits the prettified label into name and OS', () => {
    const d = mapSessionToDevice({
      id: 's1',
      deviceInfo: 'okhttp/4.9.2',
      isCurrent: false,
      loginAt: '2026-12-01T00:00:00Z',
      lastActiveAt: '2026-12-01T00:00:00Z',
      expiresAt: '2027-01-01T00:00:00Z',
    } as any);
    expect(d.name).toBe('Android phone');
    expect(d.os).toBe('Android');
    expect(d.type).toBe('phone');
  });

  it('sends a readable User-Agent built from the device info', () => {
    const ua = buildUserAgent();
    expect(ua.startsWith('HosynQ (')).toBe(true);
    expect(ua).not.toMatch(/CFNetwork|okhttp/);
    if (Platform.OS === 'ios') {
      expect(ua).toMatch(/iPhone|iPad/);
    }
  });
});

describe('getDeviceInfo', () => {
  const DeviceInfo = require('react-native-device-info');
  const { getDeviceInfo } = require('../src/units/DeviceInfo');

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the marketing model name on iOS', () => {
    const os = Platform.OS;
    (Platform as any).OS = 'ios';
    jest.spyOn(DeviceInfo, 'getModel').mockReturnValue('iPhone 15 Pro');
    jest.spyOn(DeviceInfo, 'getSystemVersion').mockReturnValue('18.2');
    expect(getDeviceInfo()).toBe('iPhone 15 Pro (iOS 18.2)');
    (Platform as any).OS = os;
  });

  it('prefers the phone name, else brand + model, on Android', () => {
    const os = Platform.OS;
    (Platform as any).OS = 'android';
    jest.spyOn(DeviceInfo, 'getSystemVersion').mockReturnValue('14');
    jest.spyOn(DeviceInfo, 'getModel').mockReturnValue('SM-S918B');
    jest.spyOn(DeviceInfo, 'getBrand').mockReturnValue('samsung');
    jest.spyOn(DeviceInfo, 'getDeviceNameSync').mockReturnValue('Galaxy S23 Ultra');
    expect(getDeviceInfo()).toBe('Galaxy S23 Ultra (Android 14)');

    jest.spyOn(DeviceInfo, 'getDeviceNameSync').mockReturnValue('unknown');
    expect(getDeviceInfo()).toBe('Samsung SM-S918B (Android 14)');
    (Platform as any).OS = os;
  });
});
