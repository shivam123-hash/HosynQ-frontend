import AsyncStorage from '@react-native-async-storage/async-storage';
import appLockService, {
  PATTERN_MAX_ATTEMPTS,
  isPatternLongEnough,
} from '../src/units/AppLockService';

const Keychain = require('react-native-keychain');

describe('appLockService', () => {
  beforeEach(async () => {
    Keychain.__reset();
    await AsyncStorage.clear();
  });

  it('starts with no lock method and no pattern', async () => {
    expect(await appLockService.getMethod()).toBeNull();
    expect(await appLockService.hasPattern()).toBe(false);
  });

  it('needs at least 4 dots', async () => {
    expect(isPatternLongEnough([0, 1, 2])).toBe(false);
    expect(isPatternLongEnough([0, 1, 2, 5])).toBe(true);
    await expect(appLockService.savePattern([0, 1])).rejects.toThrow();
  });

  it('saves a pattern securely and verifies it', async () => {
    await appLockService.savePattern([0, 1, 2, 5, 8]);
    await appLockService.setMethod('pattern');

    expect(await appLockService.getMethod()).toBe('pattern');
    expect(await appLockService.hasPattern()).toBe(true);
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      expect.any(String),
      '0-1-2-5-8',
      expect.objectContaining({ accessible: 'AccessibleWhenUnlockedThisDeviceOnly' }),
    );

    expect((await appLockService.verifyPattern([0, 1, 2, 5, 8])).success).toBe(true);
    expect((await appLockService.verifyPattern([8, 5, 2, 1, 0])).success).toBe(false);
  });

  it('counts wrong tries and resets them on success', async () => {
    await appLockService.savePattern([0, 3, 6, 7]);

    const first = await appLockService.verifyPattern([1, 2, 3, 4]);
    expect(first).toEqual({ success: false, attemptsLeft: PATTERN_MAX_ATTEMPTS - 1 });
    await appLockService.verifyPattern([1, 2, 3, 4]);
    expect(await appLockService.getFailedAttempts()).toBe(2);

    await appLockService.verifyPattern([0, 3, 6, 7]);
    expect(await appLockService.getFailedAttempts()).toBe(0);
  });

  it('runs out of tries after the limit', async () => {
    await appLockService.savePattern([0, 3, 6, 7]);
    let last = { success: true, attemptsLeft: PATTERN_MAX_ATTEMPTS };
    for (let i = 0; i < PATTERN_MAX_ATTEMPTS; i++) {
      last = await appLockService.verifyPattern([2, 4, 6, 8]);
    }
    expect(last).toEqual({ success: false, attemptsLeft: 0 });
  });

  it('clear() removes the method and the pattern (used on logout)', async () => {
    await appLockService.savePattern([0, 1, 2, 5]);
    await appLockService.setMethod('pattern');
    await appLockService.clear();
    expect(await appLockService.getMethod()).toBeNull();
    expect(await appLockService.hasPattern()).toBe(false);
  });
});
