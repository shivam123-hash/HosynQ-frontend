import axios from 'axios';
import apiClient from '../src/services/apiClient';
import { tokenService } from '../src/units/TokenServices';
import { handleSessionExpired } from '../src/services/sessionManager';
import chatSocket from '../src/services/chatSocket';

jest.mock('../src/services/sessionManager', () => ({
  handleSessionExpired: jest.fn(() => Promise.resolve()),
  signOut: jest.fn(() => Promise.resolve()),
  clearSessionLocally: jest.fn(() => Promise.resolve()),
}));

jest.mock('../src/services/chatSocket', () => ({
  __esModule: true,
  default: { updateToken: jest.fn() },
  chatSocket: { updateToken: jest.fn() },
}));

type AdapterReply = { status: number; data?: any };

/** Routes every apiClient request through a fake adapter so the real interceptors run. */
const useFakeServer = (reply: (config: any) => AdapterReply) => {
  const calls: any[] = [];
  apiClient.defaults.adapter = async (config: any) => {
    calls.push(config);
    const { status, data } = reply(config);
    const response = { data, status, statusText: '', headers: {}, config };
    if (status >= 400) {
      throw new axios.AxiosError(
        `Request failed with status code ${status}`,
        undefined,
        config,
        null,
        response as any
      );
    }
    return response as any;
  };
  return calls;
};

const refreshRejected = (status: number) =>
  Object.assign(new Error('refresh failed'), { response: { status } });

describe('apiClient token refresh and session end', () => {
  let refreshSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    await tokenService.clearTokens();
    refreshSpy = jest.spyOn(axios, 'post');
  });

  afterEach(() => {
    refreshSpy.mockRestore();
  });

  it('refreshes an expired access token, retries the request and updates the chat socket', async () => {
    await tokenService.setTokens('old-access', 'refresh-1');
    const calls = useFakeServer((config) =>
      config.headers.Authorization === 'Bearer new-access'
        ? { status: 200, data: { ok: true } }
        : { status: 401 }
    );
    refreshSpy.mockResolvedValueOnce({
      data: { accessToken: 'new-access', refreshToken: 'refresh-2' },
    });

    const res = await apiClient.get('tasks');

    expect(res.data).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy.mock.calls[0][1]).toEqual({ refreshToken: 'refresh-1' });
    expect(await tokenService.getAccessToken()).toBe('new-access');
    expect(await tokenService.getRefreshToken()).toBe('refresh-2');
    expect(chatSocket.updateToken).toHaveBeenCalledWith('new-access');
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });

  it('uses a single refresh call for parallel 401s', async () => {
    await tokenService.setTokens('old-access', 'refresh-1');
    useFakeServer((config) =>
      config.headers.Authorization === 'Bearer new-access'
        ? { status: 200, data: config.url }
        : { status: 401 }
    );
    refreshSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ data: { accessToken: 'new-access' } }), 10)
        )
    );

    const results = await Promise.all([
      apiClient.get('a'),
      apiClient.get('b'),
      apiClient.get('c'),
    ]);

    expect(results.map((r) => r.data)).toEqual(['a', 'b', 'c']);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
  });

  it('ends the session once when the refresh token is rejected, without calling logout (no loop)', async () => {
    await tokenService.setTokens('old-access', 'expired-refresh');
    const calls = useFakeServer(() => ({ status: 401 }));
    refreshSpy.mockRejectedValueOnce(refreshRejected(401));

    await expect(apiClient.get('tasks')).rejects.toBeTruthy();

    expect(handleSessionExpired).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
    expect(calls.some((c) => String(c.url).includes('auth/logout'))).toBe(false);
  });

  it('keeps the user signed in when the refresh fails because of the network', async () => {
    await tokenService.setTokens('old-access', 'refresh-1');
    useFakeServer(() => ({ status: 401 }));
    refreshSpy.mockRejectedValueOnce(new Error('Network Error'));

    await expect(apiClient.get('tasks')).rejects.toBeTruthy();

    expect(handleSessionExpired).not.toHaveBeenCalled();
    expect(await tokenService.getRefreshToken()).toBe('refresh-1');
  });

  it('never tries to refresh for a 401 from auth/logout', async () => {
    await tokenService.setTokens('old-access', 'refresh-1');
    useFakeServer(() => ({ status: 401 }));

    await expect(apiClient.post('auth/logout')).rejects.toBeTruthy();

    expect(refreshSpy).not.toHaveBeenCalled();
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });

  it('does nothing extra for a 401 when the device is already signed out', async () => {
    useFakeServer(() => ({ status: 401 }));

    await expect(apiClient.get('auth/me')).rejects.toBeTruthy();

    expect(refreshSpy).not.toHaveBeenCalled();
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });
});
