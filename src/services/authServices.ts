import axios from 'axios';
import apiClient from './apiClient';
import API_ROUTES, { API_BASE_URL } from '../redux/endPoints/endPoints';
import { saveUserData } from '../units/AsyncStorageManager';
import { tokenService } from '../units/TokenServices';

export interface SendOtpPayload {
  phoneNumber: string;
}

export interface SendOtpResponse {
  success: boolean;
  message: string;
  verificationId: string;
  phoneNumber: string;
  otp?: string;
  expiresInMinutes?: number;
  resendCooldownSeconds?: number;
}

export interface VerifyOtpPayload {
  verificationId: string;
  otp: string;
  deviceInfo?: string;
  consentAccepted?: boolean;
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  isNewUser?: boolean;
  accessToken?: string;
  refreshToken?: string;
  inFamily?: boolean;
  nextStep?:
    | 'BASIC_PROFILE'
    | 'HOME'
    | 'CREATE_OR_JOIN_FAMILY'
    | 'FAMILY_SETUP'
    | 'WAITING_FOR_APPROVAL'
    | 'FAMILY_PENDING'
    | string;
  user?: any;
}

export interface GoogleLoginPayload {
  idToken: string;
  consentAccepted?: boolean;
  deviceInfo?: string;
}

export interface AppleLoginPayload {
  identityToken: string;
  nonce?: string;
  fullName?: string;
  consentAccepted?: boolean;
  deviceInfo?: string;
}

export interface SocialLoginResponse {
  success: boolean;
  message: string;
  isNewUser?: boolean;
  accessToken?: string;
  refreshToken?: string;
  inFamily?: boolean;
  nextStep?:
    | 'BASIC_PROFILE'
    | 'HOME'
    | 'CREATE_OR_JOIN_FAMILY'
    | 'FAMILY_SETUP'
    | 'WAITING_FOR_APPROVAL'
    | 'FAMILY_PENDING'
    | string;
  user?: any;
}

export interface AuthMeFamily {
  id?: string;
  name?: string;
  myRole?: string;
  myMemberId?: string;
  [key: string]: any;
}

export interface AuthMeLifeProfile {
  memberId?: string;
  completionPercentage?: number;
  birthDate?: string | null;
  [key: string]: any;
}

export interface AuthMeUser {
  id: string;
  phoneNumber?: string | null;
  phoneVerifiedAt?: string | null;
  email?: string | null;
  emailVerifiedAt?: string | null;
  needsPhone?: boolean;
  needsEmail?: boolean;
  signInMethods?: string[];
  fullName?: string | null;
  gender?: string | null;
  familyRole?: string | null;
  birthDate?: string | null;
  avatarUrl?: string | null;
  avatarColor?: string | null;
  hideSensitiveNumbers?: boolean;
  family?: AuthMeFamily | null;
  lifeProfile?: AuthMeLifeProfile | null;
  [key: string]: any;
}

export interface UpdateProfilePayload {
  fullName?: string;
  gender?: string;
  familyRole?: string;
  birthDate?: string;
  hideSensitiveNumbers?: boolean;
}

export interface UpdateProfileResponse {
  success: boolean;
  message: string;
  user: AuthMeUser;
}

export type AccountDeletionMethod = 'PHONE' | 'EMAIL';

export interface StartAccountDeletionResponse {
  success: boolean;
  method: AccountDeletionMethod;
  sentTo: string;
  expiresInMinutes: number;
  code?: string;
}

export interface ConfirmAccountDeletionResponse {
  success: boolean;
  message: string;
  deletionScheduledFor: string;
}

export interface UploadAvatarResponse {
  success: boolean;
  message: string;
  user: any;
}

export interface SendEmailLinkPayload {
  email: string;
  deviceInfo?: string;
  consentAccepted?: boolean;
}

export interface SendEmailLinkResponse {
  success: boolean;
  message: string;
  verificationId: string;
  email: string;
  token?: string;
  verifyUrl?: string;
  expiresInMinutes?: number;
  resendCooldownSeconds?: number;
}

export interface EmailStatusResponse {
  status: 'pending' | 'verified' | 'expired' | 'claimed';
  email: string;
  accessToken?: string;
  refreshToken?: string;
  inFamily?: boolean;
  nextStep?: 'BASIC_PROFILE' | 'HOME' | 'CREATE_OR_JOIN_FAMILY' | 'WAITING_FOR_APPROVAL' | string;
  user?: any;
  needsPhone?: boolean;
  emailAttached?: boolean;
}

export interface AttachPhonePayload {
  phoneNumber: string;
}

export interface AttachPhoneResponse {
  success: boolean;
  message: string;
  verificationId: string;
  phoneNumber: string;
  otp?: string;
  expiresInMinutes?: number;
  resendCooldownSeconds?: number;
}

export interface VerifyAttachedPhonePayload {
  verificationId: string;
  otp: string;
  deviceInfo?: string;
}

export interface VerifyAttachedPhoneResponse {
  success: boolean;
  message: string;
  phoneAttached?: boolean;
  user?: any;
}

export interface ActiveSession {
  id: string;
  deviceInfo: string;
  isCurrent: boolean;
  loginAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface RevokeSessionResponse {
  success: boolean;
  message: string;
  isCurrentDevice: boolean;
}

export interface LogoutOthersResponse {
  success: boolean;
  message: string;
  signedOut: number;
}

export const authServices = {
  sendOtp: async (payload: SendOtpPayload): Promise<SendOtpResponse> => {
    try {
      const response = await apiClient.post<SendOtpResponse>(
        API_ROUTES.AUTH_SEND_OTP,
        payload
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  verifyOtp: async (payload: VerifyOtpPayload): Promise<VerifyOtpResponse> => {
    try {
      const response = await apiClient.post<VerifyOtpResponse>(
        API_ROUTES.AUTH_VERIFY_OTP,
        payload
      );

      const data: any = response.data;
      const accessToken =
        data?.accessToken || data?.data?.accessToken;
      const refreshToken =
        data?.refreshToken || data?.data?.refreshToken;
      const user = data?.user || data?.data?.user;

      if (accessToken) {
        await saveUserData({
          user,
          accessToken,
          refreshToken,
        });
      }

      return data;
    } catch (error) {
      throw error;
    }
  },

  googleLogin: async (payload: GoogleLoginPayload): Promise<SocialLoginResponse> => {
    try {
      const response = await apiClient.post<SocialLoginResponse>(
        API_ROUTES.AUTH_GOOGLE,
        payload
      );

      const data: any = response.data;
      const accessToken =
        data?.accessToken || data?.data?.accessToken;
      const refreshToken =
        data?.refreshToken || data?.data?.refreshToken;
      const user = data?.user || data?.data?.user;

      if (accessToken) {
        await saveUserData({
          user,
          accessToken,
          refreshToken,
        });
      }

      return data;
    } catch (error) {
      throw error;
    }
  },

  appleLogin: async (payload: AppleLoginPayload): Promise<SocialLoginResponse> => {
    try {
      const response = await apiClient.post<SocialLoginResponse>(
        API_ROUTES.AUTH_APPLE,
        payload
      );

      const data: any = response.data;
      const accessToken =
        data?.accessToken || data?.data?.accessToken;
      const refreshToken =
        data?.refreshToken || data?.data?.refreshToken;
      const user = data?.user || data?.data?.user;

      if (accessToken) {
        await saveUserData({
          user,
          accessToken,
          refreshToken,
        });
      }

      return data;
    } catch (error) {
      throw error;
    }
  },

  /** Refresh / Rotate Tokens */
  refreshToken: async (
    token?: string
  ): Promise<{ accessToken: string; refreshToken?: string }> => {
    try {
      const currentRefreshToken =
        token || (await tokenService.getRefreshToken());
      if (!currentRefreshToken) {
        throw new Error('No refresh token available');
      }

      const response = await axios.post(
        `${API_BASE_URL}/${API_ROUTES.AUTH_REFRESH}`,
        { refreshToken: currentRefreshToken },
        {
          headers: { 'Content-Type': 'application/json' },
        }
      );

      const resData = response.data;
      const accessToken =
        resData?.accessToken ||
        resData?.data?.accessToken ||
        resData?.tokens?.accessToken;
      const refreshToken =
        resData?.refreshToken ||
        resData?.data?.refreshToken ||
        resData?.tokens?.refreshToken ||
        currentRefreshToken;

      if (accessToken) {
        await tokenService.setTokens(accessToken, refreshToken);
      }
      return { accessToken, refreshToken };
    } catch (error) {
      throw error;
    }
  },

  /** 3. Get current authenticated user details (GET /api/v1/auth/me) */
  getProfile: async (): Promise<AuthMeUser> => {
    try {
      console.log('[Profile API · GET /auth/me] Fetching user profile...');
      const response = await apiClient.get(API_ROUTES.AUTH_ME);
      const userData = response.data?.user || response.data;
      console.log('[Profile API · GET /auth/me] Success:', {
        id: userData?.id,
        fullName: userData?.fullName,
        familyRole: userData?.familyRole,
        hideSensitiveNumbers: userData?.hideSensitiveNumbers,
        hasFamily: !!userData?.family,
        lifeProfileCompletion: userData?.lifeProfile?.completionPercentage,
      });
      if (userData) {
        await saveUserData({ user: userData });
      }
      return userData;
    } catch (error: any) {
      console.log('[Profile API · GET /auth/me] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 4. Update user basic profile (PATCH /api/v1/auth/profile) */
  updateProfile: async (
    payload: UpdateProfilePayload
  ): Promise<UpdateProfileResponse> => {
    try {
      console.log('[Profile API · PATCH /auth/profile] Request:', payload);
      const response = await apiClient.patch<UpdateProfileResponse>(
        API_ROUTES.AUTH_PROFILE,
        payload
      );
      const data: any = response.data;
      console.log('[Profile API · PATCH /auth/profile] Success:', {
        success: data?.success,
        message: data?.message,
        userId: data?.user?.id,
        birthDate: data?.user?.birthDate,
        hideSensitiveNumbers: data?.user?.hideSensitiveNumbers,
      });
      if (data?.user) {
        await saveUserData({ user: data.user });
      }
      return data;
    } catch (error: any) {
      console.log('[Profile API · PATCH /auth/profile] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 5. Upload profile picture or avatar color (POST /auth/avatar) */
  uploadAvatar: async (
    formData: FormData
  ): Promise<UploadAvatarResponse> => {
    try {
      const response = await apiClient.post<UploadAvatarResponse>(
        API_ROUTES.AUTH_AVATAR,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      const data: any = response.data;
      if (data?.user) {
        await saveUserData({ user: data.user });
      }
      return data;
    } catch (error) {
      throw error;
    }
  },

  /** 6. Send Magic Link to Email */
  sendEmailLink: async (
    payload: SendEmailLinkPayload
  ): Promise<SendEmailLinkResponse> => {
    try {
      const response = await apiClient.post<SendEmailLinkResponse>(
        API_ROUTES.AUTH_EMAIL_SEND_LINK,
        payload
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /** 6. Poll Email Link Verification Status */
  getEmailStatus: async (
    verificationId: string
  ): Promise<EmailStatusResponse> => {
    try {
      const response = await apiClient.get<EmailStatusResponse>(
        API_ROUTES.AUTH_EMAIL_STATUS(verificationId)
      );
      const data: any = response.data;
      if (data?.status === 'verified' && data.accessToken) {
        await saveUserData({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
      }
      return data;
    } catch (error) {
      throw error;
    }
  },

  /** 7. Consume Email Magic Link (direct link click or dev mode verification) */
  consumeEmailLink: async (token: string): Promise<any> => {
    try {
      const response = await apiClient.post(API_ROUTES.AUTH_EMAIL_VERIFY, {
        token,
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /** 8. Attach phone number to authenticated account */
  attachPhone: async (
    payload: AttachPhonePayload
  ): Promise<AttachPhoneResponse> => {
    try {
      const response = await apiClient.post<AttachPhoneResponse>(
        API_ROUTES.AUTH_PHONE_ATTACH,
        payload
      );
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /** 9. Verify OTP for attached phone */
  verifyAttachedPhoneOtp: async (
    payload: VerifyAttachedPhonePayload
  ): Promise<VerifyAttachedPhoneResponse> => {
    try {
      const response = await apiClient.post<VerifyAttachedPhoneResponse>(
        API_ROUTES.AUTH_VERIFY_OTP,
        payload
      );
      const data: any = response.data;
      if (data?.user) {
        await saveUserData({ user: data.user });
      }
      return data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * 10. Log out current device (POST /api/v1/auth/logout).
   * Only invalidates the session on the server; local cleanup is done by sessionManager.
   */
  logout: async (): Promise<void> => {
    await apiClient.post(API_ROUTES.AUTH_LOGOUT);
  },

  /** Log out from ALL devices, including this one (POST /api/v1/auth/logout-all) */
  logoutAll: async (): Promise<void> => {
    await apiClient.post(API_ROUTES.AUTH_LOGOUT_ALL);
  },

  /** Sign out every other device, keeping this one signed in (POST /api/v1/auth/logout-others) */
  logoutOthers: async (): Promise<LogoutOthersResponse> => {
    const response = await apiClient.post<LogoutOthersResponse>(
      API_ROUTES.AUTH_LOGOUT_OTHERS
    );
    return response.data;
  },

  /** List active device sessions (GET /api/v1/auth/sessions) */
  getSessions: async (): Promise<ActiveSession[]> => {
    const response = await apiClient.get<ActiveSession[]>(API_ROUTES.AUTH_SESSIONS);
    return Array.isArray(response.data) ? response.data : [];
  },

  /** Revoke one device session (DELETE /api/v1/auth/sessions/:id) */
  revokeSession: async (sessionId: string): Promise<RevokeSessionResponse> => {
    const response = await apiClient.delete<RevokeSessionResponse>(
      API_ROUTES.AUTH_REVOKE_SESSION(sessionId)
    );
    return response.data;
  },

  /** 11. Start account deletion flow (POST /api/v1/auth/account/delete/start) */
  startAccountDeletion: async (
    method: AccountDeletionMethod
  ): Promise<StartAccountDeletionResponse> => {
    try {
      console.log('[Auth API · POST /auth/account/delete/start] Method:', method);
      const response = await apiClient.post<StartAccountDeletionResponse>(
        API_ROUTES.AUTH_DELETE_START,
        { method }
      );
      console.log('[Auth API · POST /auth/account/delete/start] Success:', {
        method: response.data?.method,
        sentTo: response.data?.sentTo,
        expiresInMinutes: response.data?.expiresInMinutes,
      });
      return response.data;
    } catch (error: any) {
      console.log('[Auth API · POST /auth/account/delete/start] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 12. Confirm 6-digit OTP to schedule account deletion (POST /api/v1/auth/account/delete/confirm) */
  confirmAccountDeletion: async (
    code: string
  ): Promise<ConfirmAccountDeletionResponse> => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter a valid 6-digit verification code.');
    }
    try {
      console.log('[Auth API · POST /auth/account/delete/confirm] Confirming...');
      const response = await apiClient.post<ConfirmAccountDeletionResponse>(
        API_ROUTES.AUTH_DELETE_CONFIRM,
        { code: cleanCode }
      );
      console.log('[Auth API · POST /auth/account/delete/confirm] Success:', {
        deletionScheduledFor: response.data?.deletionScheduledFor,
      });
      return response.data;
    } catch (error: any) {
      console.log('[Auth API · POST /auth/account/delete/confirm] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },
};

export default authServices;

