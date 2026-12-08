import { store } from '../src/redux';
import { setTokens } from '../src/redux/features/mobileFlow/authSlice';
import { authServices } from '../src/services/authServices';
import { signOut, handleSessionExpired } from '../src/services/sessionManager';
import { teardownChatSocketBridge } from '../src/redux/features/chat/chatSocketBridge';
import { tokenService } from '../src/units/TokenServices';
import { saveMyMemberId, getMyMemberId } from '../src/units/AsyncStorageManager';

jest.mock('../src/redux/features/chat/chatSocketBridge', () => ({
  teardownChatSocketBridge: jest.fn(),
  initChatSocketBridge: jest.fn(),
}));

const seedSignedInState = async () => {
  await tokenService.setTokens('access', 'refresh');
  await saveMyMemberId('member-1');
  store.dispatch(setTokens({ accessToken: 'access', refreshToken: 'refresh' }));
};

const expectSignedOut = async () => {
  expect(await tokenService.getAccessToken()).toBeNull();
  expect(await tokenService.getRefreshToken()).toBeNull();
  expect(await getMyMemberId()).toBeNull();
  expect(store.getState().auth.accessToken).toBeNull();
  expect(teardownChatSocketBridge).toHaveBeenCalled();
};

describe('sessionManager', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    await seedSignedInState();
  });

  it('signOut() logs out this device on the backend, then clears everything locally', async () => {
    const logoutSpy = jest.spyOn(authServices, 'logout').mockResolvedValue();
    const logoutAllSpy = jest.spyOn(authServices, 'logoutAll').mockResolvedValue();

    await signOut();

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(logoutAllSpy).not.toHaveBeenCalled();
    await expectSignedOut();
  });

  it('signOut({ allDevices: true }) calls logout-all instead', async () => {
    const logoutSpy = jest.spyOn(authServices, 'logout').mockResolvedValue();
    const logoutAllSpy = jest.spyOn(authServices, 'logoutAll').mockResolvedValue();

    await signOut({ allDevices: true });

    expect(logoutAllSpy).toHaveBeenCalledTimes(1);
    expect(logoutSpy).not.toHaveBeenCalled();
    await expectSignedOut();
  });

  it('signOut() still clears local data when the backend call fails', async () => {
    jest.spyOn(authServices, 'logout').mockRejectedValue(new Error('Network Error'));

    await signOut();

    await expectSignedOut();
  });

  it('handleSessionExpired() clears local data without calling the backend', async () => {
    const logoutSpy = jest.spyOn(authServices, 'logout').mockResolvedValue();

    await handleSessionExpired();

    expect(logoutSpy).not.toHaveBeenCalled();
    await expectSignedOut();
  });
});
