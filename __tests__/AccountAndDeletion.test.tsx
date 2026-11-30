import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../src/redux/features/mobileFlow/authSlice';
import apiClient from '../src/services/apiClient';
import authServices from '../src/services/authServices';
import {
  AccountScreen,
  DeleteAccountScreen,
  ConfirmDeletionScreen,
  AccountDeletedScreen,
} from '../src/screens/mainScreens/menuScreens';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
  clear: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/units/AsyncStorageManager', () => ({
  saveUserData: jest.fn().mockResolvedValue(undefined),
  getUserData: jest.fn().mockResolvedValue(null),
  clearUserData: jest.fn().mockResolvedValue(undefined),
}));

const renderWithSafeArea = (ui: React.ReactElement) =>
  ReactTestRenderer.create(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      {ui}
    </SafeAreaProvider>
  );

const getAllTexts = (renderer: ReactTestRenderer.ReactTestRenderer): string[] =>
  renderer.root.findAllByType(Text).map((node) =>
    Array.isArray(node.props.children)
      ? node.props.children.join('')
      : String(node.props.children ?? '')
  );

const REAL_USER = {
  id: 'a1b2c3d4-9999-4444-8888-000011112222',
  phoneNumber: '+919988998899',
  phoneVerifiedAt: '2026-01-01T10:00:00.000Z',
  email: 'rupesh.sharma@example.com',
  emailVerifiedAt: '2026-01-02T10:00:00.000Z',
  fullName: 'Rupesh Sharma',
  hideSensitiveNumbers: true,
  family: {
    id: 'fam-1',
    name: 'Sharma Family',
    myRole: 'FAMILY_OWNER',
    myMemberId: 'mem-1',
  },
};

const makeStore = (user: any = REAL_USER) =>
  configureStore({
    reducer: {
      auth: authReducer,
    } as any,
    preloadedState: {
      auth: {
        isLoggedIn: true,
        user,
        accessToken: 'tok',
        refreshToken: 'ref',
        verificationId: null,
        activePhoneNumber: null,
        devPlaintextOtp: null,
        inFamily: !!user?.family,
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
      },
    } as any,
  });

describe('Account Screen, Logout & Account Deletion Flow', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('calls logout and account deletion APIs with correct paths and payloads', async () => {
    const postSpy = jest.spyOn(apiClient, 'post');

    postSpy.mockResolvedValueOnce({
      data: { success: true, message: 'Logged out successfully. Session invalidated.' },
    } as any);
    await authServices.logout();
    expect(postSpy).toHaveBeenCalledWith('auth/logout');

    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        method: 'PHONE',
        sentTo: '+91 99••• ••899',
        expiresInMinutes: 10,
      },
    } as any);
    await authServices.startAccountDeletion('PHONE');
    expect(postSpy).toHaveBeenCalledWith('auth/account/delete/start', {
      method: 'PHONE',
    });

    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Your account is deleted.',
        deletionScheduledFor: '2026-12-30T08:45:00.000Z',
      },
    } as any);
    await authServices.confirmAccountDeletion('482113');
    expect(postSpy).toHaveBeenCalledWith('auth/account/delete/confirm', {
      code: '482113',
    });
  });

  it('hydrates AccountScreen dynamically from Redux auth.user (never Priya Sharma defaults)', async () => {
    jest.spyOn(apiClient, 'get').mockResolvedValue({ data: REAL_USER } as any);

    const store = makeStore(REAL_USER);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <AccountScreen />
        </Provider>
      );
    });

    const texts = getAllTexts(renderer!);
    expect(texts).toContain('+91 99••• ••899');
    expect(texts).toContain('rupesh.sharma@example.com');
    expect(texts).toContain('Sharma Family · Owner');
    expect(texts).toContain('Account ID HSQ-U-A1B2C3D4');
    expect(texts).not.toContain('priya.sharma@example.com');
    expect(texts).not.toContain('Account ID HSQ-U-30981');
  });

  it('shows No family yet and Not added on AccountScreen when user has null fields', async () => {
    const bareUser = {
      id: '99887766-1111-2222-3333-444455556666',
      phoneNumber: null,
      email: null,
      family: null,
    };
    jest.spyOn(apiClient, 'get').mockResolvedValue({ data: bareUser } as any);

    const store = makeStore(bareUser);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <AccountScreen />
        </Provider>
      );
    });

    const texts = getAllTexts(renderer!);
    expect(texts).toContain('Not added');
    expect(texts).toContain('No family yet');
    expect(texts).toContain('Account ID HSQ-U-99887766');
  });

  it('handles OWNER_MUST_TRANSFER & successful deletion start on DeleteAccountScreen', async () => {
    const store = makeStore(REAL_USER);
    const onTransferOwnership = jest.fn();
    const onDeletionStarted = jest.fn();

    const postSpy = jest.spyOn(apiClient, 'post').mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          code: 'OWNER_MUST_TRANSFER',
          message:
            "You're the Owner of Sharma Family. Transfer ownership to another adult before you leave.",
        },
      },
    });

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <DeleteAccountScreen
            onTransferOwnership={onTransferOwnership}
            onDeletionStarted={onDeletionStarted}
          />
        </Provider>
      );
    });

    const continueBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Continue');

    await ReactTestRenderer.act(async () => {
      await continueBtn?.props.onPress();
    });

    expect(getAllTexts(renderer!)).toContain('Transfer ownership first');
    const transferBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Transfer ownership');
    // Second Transfer button inside dialog triggers navigation to TransferOwnership
    const allTransferBtns = renderer!.root
      .findAllByType(TouchableOpacity)
      .filter((b) => b.props.accessibilityLabel === 'Transfer ownership');
    ReactTestRenderer.act(() => {
      allTransferBtns[allTransferBtns.length - 1]?.props.onPress();
    });
    expect(onTransferOwnership).toHaveBeenCalled();

    // Now succeed start deletion
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        method: 'PHONE',
        sentTo: '+91 99••• ••899',
        expiresInMinutes: 10,
      },
    } as any);
    await ReactTestRenderer.act(async () => {
      await continueBtn?.props.onPress();
    });

    expect(onDeletionStarted).toHaveBeenCalledWith({
      success: true,
      method: 'PHONE',
      sentTo: '+91 99••• ••899',
      expiresInMinutes: 10,
    });
  });

  it('starts ConfirmDeletionScreen with blank OTP boxes, confirms code, and renders real deadline on AccountDeletedScreen', async () => {
    const store = makeStore(REAL_USER);
    const onDeletionConfirmed = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <ConfirmDeletionScreen
            method="PHONE"
            sentTo="+91 99••• ••899"
            initialSeconds={0}
            onDeletionConfirmed={onDeletionConfirmed}
          />
        </Provider>
      );
    });

    const inputs = renderer!.root.findAllByType(TextInput);
    expect(inputs.map((i) => i.props.value)).toEqual(['', '', '', '', '', '']);
    expect(getAllTexts(renderer!)).toContain(
      'Enter the 6-digit code we sent to +91 99••• ••899.'
    );

    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Your account is deleted.',
        deletionScheduledFor: '2026-12-30T08:45:00.000Z',
      },
    } as any);

    const digits = ['4', '8', '2', '1', '1', '3'];
    ReactTestRenderer.act(() => {
      digits.forEach((d, idx) => {
        inputs[idx].props.onChangeText(d);
      });
    });

    const deleteBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Delete my account');
    await ReactTestRenderer.act(async () => {
      await deleteBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledWith('auth/account/delete/confirm', {
      code: '482113',
    });
    expect(onDeletionConfirmed).toHaveBeenCalledWith({
      success: true,
      message: 'Your account is deleted.',
      deletionScheduledFor: '2026-12-30T08:45:00.000Z',
    });
    expect(store.getState().auth.isLoggedIn).toBe(false);
    expect(store.getState().auth.user).toBeNull();

    // Render AccountDeletedScreen with server deletionScheduledFor
    let deletedRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      deletedRenderer = renderWithSafeArea(
        <AccountDeletedScreen
          deletionScheduledFor="2026-12-30T08:45:00.000Z"
          gracePeriodDays={30}
        />
      );
    });
    const deletedTexts = getAllTexts(deletedRenderer!);
    expect(
      deletedTexts.some((t) => t.includes('Sign in before 30 Dec 2026 to restore it.'))
    ).toBe(true);
  });
});
