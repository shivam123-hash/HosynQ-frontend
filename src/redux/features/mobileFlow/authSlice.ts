import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import authServices, {
  AccountDeletionMethod,
  ConfirmAccountDeletionResponse,
  SendOtpPayload,
  SendOtpResponse,
  StartAccountDeletionResponse,
  VerifyOtpPayload,
  VerifyOtpResponse,
  GoogleLoginPayload,
  AppleLoginPayload,
  SocialLoginResponse,
} from '../../../services/authServices';
import { getUserData, clearUserData } from '../../../units/AsyncStorageManager';

export interface AccountDeletionErrorPayload {
  status?: number;
  code?: string;
  message: string;
}

export interface DeletionChallenge {
  method: AccountDeletionMethod;
  sentTo: string;
  expiresInMinutes: number;
  devCode?: string;
}

export interface AuthState {
  isLoggedIn: boolean;
  user: any | null;
  accessToken: string | null;
  refreshToken: string | null;
  verificationId: string | null;
  activePhoneNumber: string | null;
  devPlaintextOtp: string | null;
  inFamily: boolean;
  nextStep: string | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  deletionChallenge: DeletionChallenge | null;
  deletionStarting: boolean;
  deletionConfirming: boolean;
  deletionScheduledFor: string | null;
  deletionError: AccountDeletionErrorPayload | null;
  error: string | null;
  resendCooldownSeconds: number;
}

const initialState: AuthState = {
  isLoggedIn: false,
  user: null,
  accessToken: null,
  refreshToken: null,
  verificationId: null,
  activePhoneNumber: null,
  devPlaintextOtp: null,
  inFamily: false,
  nextStep: null,
  loading: false,
  profileLoading: false,
  profileError: null,
  deletionChallenge: null,
  deletionStarting: false,
  deletionConfirming: false,
  deletionScheduledFor: null,
  deletionError: null,
  error: null,
  resendCooldownSeconds: 60,
};


export const sendOtp = createAsyncThunk<
  SendOtpResponse,
  SendOtpPayload,
  { rejectValue: string }
>('auth/sendOtp', async (payload, { rejectWithValue }) => {
  try {
    console.log('[sendOtp API] Requesting OTP for payload:', payload);
    const response = await authServices.sendOtp(payload);
    console.log('[sendOtp API] Success Response:', response);
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to send OTP. Please try again.';
    console.log('[sendOtp API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});

export const verifyOtp = createAsyncThunk<
  VerifyOtpResponse,
  VerifyOtpPayload,
  { rejectValue: string }
>('auth/verifyOtp', async (payload, { rejectWithValue, dispatch }) => {
  try {
    console.log('[verifyOtp API] Submitting payload:', payload);
    const response = await authServices.verifyOtp(payload);
    console.log('[verifyOtp API] Success Response:', response);
    dispatch(getProfile());
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to verify OTP. Please try again.';
    console.log('[verifyOtp API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});

export const googleLogin = createAsyncThunk<
  SocialLoginResponse,
  GoogleLoginPayload,
  { rejectValue: string }
>('auth/googleLogin', async (payload, { rejectWithValue, dispatch }) => {
  try {
    console.log('[googleLogin API] Submitting payload:', payload);
    const response = await authServices.googleLogin(payload);
    console.log('[googleLogin API] Success Response:', response);
    dispatch(getProfile());
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to sign in with Google. Please try again.';
    console.log('[googleLogin API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});

export const appleLogin = createAsyncThunk<
  SocialLoginResponse,
  AppleLoginPayload,
  { rejectValue: string }
>('auth/appleLogin', async (payload, { rejectWithValue, dispatch }) => {
  try {
    console.log('[appleLogin API] Submitting payload:', payload);
    const response = await authServices.appleLogin(payload);
    console.log('[appleLogin API] Success Response:', response);
    dispatch(getProfile());
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to sign in with Apple. Please try again.';
    console.log('[appleLogin API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});

export const loadInitialState = createAsyncThunk(
  'auth/loadInitialState',
  async (_, { dispatch }) => {
    try {
      const stored = await getUserData();
      if (stored?.accessToken || stored?.refreshToken) {
        dispatch(getProfile());
        return {
          user: stored,
          accessToken: stored.accessToken || null,
          refreshToken: stored.refreshToken || null,
          isLoggedIn: true,
        };
      }
      return {
        user: null,
        accessToken: null,
        refreshToken: null,
        isLoggedIn: false,
      };
    } catch {
      return {
        user: null,
        accessToken: null,
        refreshToken: null,
        isLoggedIn: false,
      };
    }
  }
);

export const getProfile = createAsyncThunk<any, void, { rejectValue: string }>(
  'auth/getProfile',
  async (_, { rejectWithValue }) => {
    try {
      const data = await authServices.getProfile();
      return data;
    } catch (error: any) {
      return rejectWithValue(
        error?.response?.data?.message || 'Failed to fetch profile'
      );
    }
  }
);

export const logout = createAsyncThunk('auth/logout', async () => {
  await authServices.logout();
  await clearUserData();
  return null;
});

export const startAccountDeletion = createAsyncThunk<
  StartAccountDeletionResponse,
  AccountDeletionMethod,
  { rejectValue: AccountDeletionErrorPayload }
>('auth/startAccountDeletion', async (method, { rejectWithValue }) => {
  try {
    return await authServices.startAccountDeletion(method);
  } catch (error: any) {
    const data = error?.response?.data;
    const rawMsg = data?.message || error?.message || 'Unable to start account deletion.';
    return rejectWithValue({
      status: error?.response?.status,
      code: data?.code,
      message: Array.isArray(rawMsg) ? rawMsg.join(', ') : String(rawMsg),
    });
  }
});

export const confirmAccountDeletion = createAsyncThunk<
  ConfirmAccountDeletionResponse,
  string,
  { rejectValue: AccountDeletionErrorPayload }
>('auth/confirmAccountDeletion', async (code, { rejectWithValue }) => {
  try {
    const res = await authServices.confirmAccountDeletion(code);
    await clearUserData();
    return res;
  } catch (error: any) {
    const data = error?.response?.data;
    const rawMsg = data?.message || error?.message || 'Invalid verification code.';
    return rejectWithValue({
      status: error?.response?.status,
      code: data?.code,
      message: Array.isArray(rawMsg) ? rawMsg.join(', ') : String(rawMsg),
    });
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError: (state) => {
      state.error = null;
    },
    clearDeletionState: (state) => {
      state.deletionChallenge = null;
      state.deletionStarting = false;
      state.deletionConfirming = false;
      state.deletionError = null;
    },
    setActivePhoneNumber: (state, action: PayloadAction<string>) => {
      state.activePhoneNumber = action.payload;
    },
    setVerificationId: (state, action: PayloadAction<string>) => {
      state.verificationId = action.payload;
    },
    setTokens: (
      state,
      action: PayloadAction<{ accessToken: string; refreshToken?: string }>
    ) => {
      state.accessToken = action.payload.accessToken;
      if (action.payload.refreshToken) {
        state.refreshToken = action.payload.refreshToken;
      }
      state.isLoggedIn = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendOtp.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(sendOtp.fulfilled, (state, action) => {
        state.loading = false;
        state.verificationId = action.payload.verificationId;
        state.activePhoneNumber = action.payload.phoneNumber;
        state.devPlaintextOtp = action.payload.otp || null;
        state.resendCooldownSeconds =
          action.payload.resendCooldownSeconds || 60;
      })
      .addCase(sendOtp.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to send OTP';
      });

    builder
      .addCase(verifyOtp.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(verifyOtp.fulfilled, (state, action) => {
        state.loading = false;
        state.isLoggedIn = true;
        state.accessToken = action.payload.accessToken || null;
        state.refreshToken = action.payload.refreshToken || null;
        state.user = action.payload.user || null;
        state.inFamily = action.payload.inFamily || false;
        state.nextStep = action.payload.nextStep || null;
      })
      .addCase(verifyOtp.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to verify OTP';
      });

    builder
      .addCase(googleLogin.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(googleLogin.fulfilled, (state, action) => {
        state.loading = false;
        state.isLoggedIn = true;
        state.accessToken = action.payload.accessToken || null;
        state.refreshToken = action.payload.refreshToken || null;
        state.user = action.payload.user || null;
        state.inFamily = action.payload.inFamily || false;
        state.nextStep = action.payload.nextStep || null;
      })
      .addCase(googleLogin.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to sign in with Google';
      });

    builder
      .addCase(appleLogin.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(appleLogin.fulfilled, (state, action) => {
        state.loading = false;
        state.isLoggedIn = true;
        state.accessToken = action.payload.accessToken || null;
        state.refreshToken = action.payload.refreshToken || null;
        state.user = action.payload.user || null;
        state.inFamily = action.payload.inFamily || false;
        state.nextStep = action.payload.nextStep || null;
      })
      .addCase(appleLogin.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to sign in with Apple';
      });

    builder.addCase(loadInitialState.fulfilled, (state, action) => {
      state.isLoggedIn = action.payload.isLoggedIn;
      state.accessToken = action.payload.accessToken || null;
      state.refreshToken = action.payload.refreshToken || null;
      state.user = action.payload.user || null;
    });

    builder
      .addCase(getProfile.pending, (state) => {
        state.profileLoading = true;
        state.profileError = null;
      })
      .addCase(getProfile.fulfilled, (state, action) => {
        state.profileLoading = false;
        state.profileError = null;
        state.user = action.payload;
        state.inFamily = !!action.payload?.family;
      })
      .addCase(getProfile.rejected, (state, action) => {
        state.profileLoading = false;
        state.profileError = action.payload || 'Failed to fetch profile';
      });

    builder.addCase(logout.fulfilled, (state) => {
      state.isLoggedIn = false;
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.verificationId = null;
      state.activePhoneNumber = null;
      state.devPlaintextOtp = null;
      state.deletionChallenge = null;
      state.deletionError = null;
      state.error = null;
    });

    builder
      .addCase(startAccountDeletion.pending, (state) => {
        state.deletionStarting = true;
        state.deletionError = null;
      })
      .addCase(startAccountDeletion.fulfilled, (state, action) => {
        state.deletionStarting = false;
        state.deletionError = null;
        state.deletionChallenge = {
          method: action.payload.method,
          sentTo: action.payload.sentTo,
          expiresInMinutes: action.payload.expiresInMinutes ?? 10,
          devCode: action.payload.code,
        };
      })
      .addCase(startAccountDeletion.rejected, (state, action) => {
        state.deletionStarting = false;
        state.deletionError = action.payload || {
          message: 'Unable to start account deletion.',
        };
      });

    builder
      .addCase(confirmAccountDeletion.pending, (state) => {
        state.deletionConfirming = true;
        state.deletionError = null;
      })
      .addCase(confirmAccountDeletion.fulfilled, (state, action) => {
        state.deletionConfirming = false;
        state.deletionError = null;
        state.deletionChallenge = null;
        state.deletionScheduledFor = action.payload.deletionScheduledFor || null;
        state.isLoggedIn = false;
        state.user = null;
        state.accessToken = null;
        state.refreshToken = null;
        state.verificationId = null;
        state.activePhoneNumber = null;
        state.devPlaintextOtp = null;
      })
      .addCase(confirmAccountDeletion.rejected, (state, action) => {
        state.deletionConfirming = false;
        state.deletionError = action.payload || {
          message: 'Invalid verification code.',
        };
      });

    builder.addMatcher(
      (action): action is PayloadAction<any> =>
        action.type === 'baseProfile/updateBasicProfile/fulfilled' ||
        action.type === 'baseProfile/uploadAvatar/fulfilled',
      (state, action) => {
        const updatedUser = action.payload?.user;
        if (updatedUser) {
          const prevLifeProfile = state.user?.lifeProfile;
          const nextBirthDate =
            updatedUser.birthDate !== undefined
              ? updatedUser.birthDate
              : prevLifeProfile?.birthDate;
          state.user = {
            ...(state.user || {}),
            ...updatedUser,
            family: updatedUser.family ?? state.user?.family ?? null,
            lifeProfile: prevLifeProfile
              ? {
                  ...prevLifeProfile,
                  ...(updatedUser.lifeProfile || {}),
                  birthDate: nextBirthDate,
                }
              : updatedUser.lifeProfile ?? null,
          };
        }
      }
    );
  },
});

export const {
  clearAuthError,
  clearDeletionState,
  setActivePhoneNumber,
  setVerificationId,
  setTokens,
} = authSlice.actions;

export default authSlice.reducer;

