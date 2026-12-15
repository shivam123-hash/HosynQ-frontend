import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { tokenService } from '../units/TokenServices';
import { getStore } from '../redux/storeRegistry';
import API_ROUTES, { API_BASE_URL } from '../redux/endPoints/endPoints';
import { getDeviceInfo } from '../units/DeviceInfo';

/**
 * Native HTTP stacks send "HosynQ/1 CFNetwork/... Darwin/..." (iOS) or "okhttp/4.x" (Android)
 * as the User-Agent. Where the backend names a session from the User-Agent (email-link
 * sign-in), those show up raw in the device list. Send a readable one instead, e.g.
 * "HosynQ (iPhone; iOS 18.1)" or "HosynQ (Pixel 8; Android 15)".
 */
export const buildUserAgent = (): string => {
  const info = getDeviceInfo();
  const match = info.match(/^(.*?)\s*\((.+)\)$/);
  return match ? `HosynQ (${match[1]}; ${match[2]})` : `HosynQ (${info})`;
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
    'User-Agent': buildUserAgent(),
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request Interceptor: Attach Access Token
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await tokenService.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Logout calls must never trigger a refresh: a 401 there just means the session is already gone.
const NO_REFRESH_ROUTES = [API_ROUTES.AUTH_LOGOUT, API_ROUTES.AUTH_LOGOUT_ALL];

// The server rejected the refresh token itself (expired, revoked, reused), as opposed to a
// network failure, where the user should stay signed in and simply retry later.
const isRefreshRejected = (err: any): boolean => {
  const status = err?.response?.status;
  return status === 400 || status === 401 || status === 403;
};

const endSession = () => {
  // Lazy require to avoid a circular import (sessionManager → authServices → apiClient)
  const { handleSessionExpired } = require('./sessionManager');
  handleSessionExpired();
};

// Response Interceptor: Handle 401 & Automatic Refresh
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<any>) => {
    const originalRequest: any = error.config;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !NO_REFRESH_ROUTES.includes(originalRequest.url)
    ) {
      const storedRefreshToken = await tokenService.getRefreshToken();
      if (!storedRefreshToken) {
        // Nothing to refresh with. End the session only if this device still believed it
        // was signed in; otherwise it is already logged out and there is nothing to do.
        if (await tokenService.getAccessToken()) {
          endSession();
        }
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      isRefreshing = true;

      try {
        const refreshToken = storedRefreshToken;

        // Call refresh endpoint with raw axios to bypass interceptors
        const activeBaseUrl = apiClient.defaults.baseURL || API_BASE_URL;
        const refreshResponse = await axios.post(
          `${activeBaseUrl}/${API_ROUTES.AUTH_REFRESH}`,
          { refreshToken },
          {
            headers: {
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );

        const resData = refreshResponse.data;
        const newAccessToken =
          resData?.accessToken ||
          resData?.data?.accessToken ||
          resData?.tokens?.accessToken;
        const newRefreshToken =
          resData?.refreshToken ||
          resData?.data?.refreshToken ||
          resData?.tokens?.refreshToken ||
          refreshToken;

        if (newAccessToken) {
          await tokenService.setTokens(newAccessToken, newRefreshToken);
          apiClient.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

          const store = getStore();
          if (store?.dispatch) {
            const { setTokens } = require('../redux/features/mobileFlow/authSlice');
            store.dispatch(
              setTokens({
                accessToken: newAccessToken,
                refreshToken: newRefreshToken,
              })
            );
          }

          // Keep the live chat socket on the new token (lazy require: chatSocket → chatServices → apiClient)
          const { default: chatSocket } = require('./chatSocket');
          chatSocket.updateToken(newAccessToken);

          processQueue(null, newAccessToken);
          isRefreshing = false;
          return apiClient(originalRequest);
        } else {
          throw new Error('No access token in refresh response');
        }
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        isRefreshing = false;

        if (isRefreshRejected(refreshErr)) {
          endSession();
        }

        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;

