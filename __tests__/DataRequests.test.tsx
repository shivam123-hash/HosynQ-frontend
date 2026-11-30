import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import dataRequestsReducer from '../src/redux/features/dataRequests/dataRequestsSlice';
import authReducer from '../src/redux/features/mobileFlow/authSlice';
import apiClient from '../src/services/apiClient';
import dataRequestsServices, {
  DataRequestApiItem,
} from '../src/services/dataRequestsServices';
import {
  DataRequestsScreen,
  RequestStatusScreen,
  getDataRequestStatusBadge,
} from '../src/screens/mainScreens/menuScreens';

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

const SAMPLE_USER = {
  id: 'usr-1',
  phoneNumber: '+919876543123',
  email: 'rupesh@example.com',
  fullName: 'Rupesh Sharma',
  hideSensitiveNumbers: true,
};

const makeStore = (user: any = SAMPLE_USER) =>
  configureStore({
    reducer: {
      dataRequests: dataRequestsReducer,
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
        inFamily: true,
        nextStep: null,
        loading: false,
        profileLoading: false,
        profileError: null,
        error: null,
        resendCooldownSeconds: 60,
      },
    } as any,
  });

const EXPORT_READY: DataRequestApiItem = {
  id: '11111111-1111-1111-1111-111111111111',
  requestId: 'DR-20261130-0001',
  kind: 'EXPORT',
  subject: null,
  message: null,
  status: 'READY',
  receivedAt: '2026-11-30T07:25:00.000Z',
  identityCheckedAt: '2026-11-30T07:25:42.000Z',
  identityMethod: 'PHONE',
  readyAt: '2026-11-30T07:25:42.000Z',
  downloadExpiresAt: '2026-12-07T07:25:42.000Z',
  doneAt: null,
  cancelledAt: null,
  canDownload: true,
  canCancel: true,
  downloadValidDays: 7,
};

const CORRECT_IN_PROGRESS: DataRequestApiItem = {
  id: '22222222-2222-2222-2222-222222222222',
  requestId: 'DR-20261130-0002',
  kind: 'CORRECT',
  subject: 'Correct date of birth',
  message: 'It should be 8 Aug 1988.',
  status: 'IN_PROGRESS',
  receivedAt: '2026-11-30T07:30:00.000Z',
  identityCheckedAt: '2026-11-30T07:31:00.000Z',
  identityMethod: 'EMAIL',
  readyAt: null,
  downloadExpiresAt: null,
  doneAt: null,
  cancelledAt: null,
  canDownload: false,
  canCancel: true,
  downloadValidDays: 7,
};

describe('Data Export & Privacy Requests APIs (MNU-07 / MNU-08)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('calls all 7 data request service endpoints and enforces client validation', async () => {
    const postSpy = jest.spyOn(apiClient, 'post');
    const getSpy = jest.spyOn(apiClient, 'get');
    const delSpy = jest.spyOn(apiClient, 'delete');

    // Validation: CORRECT requires message
    await expect(
      dataRequestsServices.startRequest({ kind: 'CORRECT', method: 'PHONE' })
    ).rejects.toThrow('Tell us what to correct or erase.');
    expect(postSpy).not.toHaveBeenCalled();

    // 1. startRequest
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        method: 'PHONE',
        sentTo: '+91******3123',
        expiresInMinutes: 10,
      },
    } as any);
    await dataRequestsServices.startRequest({
      kind: 'EXPORT',
      method: 'PHONE',
    });
    expect(postSpy).toHaveBeenCalledWith('data-requests/start', {
      kind: 'EXPORT',
      method: 'PHONE',
    });

    // 2. confirmRequest
    postSpy.mockResolvedValueOnce({
      data: { success: true, request: EXPORT_READY },
    } as any);
    await dataRequestsServices.confirmRequest('740613');
    expect(postSpy).toHaveBeenCalledWith('data-requests/confirm', {
      code: '740613',
    });

    // 3. listRequests omits before on page 1
    getSpy.mockResolvedValueOnce({
      data: {
        success: true,
        replyWithinDays: 30,
        requests: [EXPORT_READY, CORRECT_IN_PROGRESS],
        pagination: { limit: 20, hasMore: false, nextCursor: null },
      },
    } as any);
    await dataRequestsServices.listRequests({ limit: 20 });
    expect(getSpy).toHaveBeenCalledWith('data-requests', {
      params: { limit: 20 },
    });

    // 4. getRequestStatus by UUID
    getSpy.mockResolvedValueOnce({
      data: { success: true, request: EXPORT_READY },
    } as any);
    await dataRequestsServices.getRequestStatus(EXPORT_READY.id);
    expect(getSpy).toHaveBeenCalledWith(`data-requests/${EXPORT_READY.id}`);

    // 5. downloadData
    getSpy.mockResolvedValueOnce({
      data: '{"user":"Rupesh"}',
    } as any);
    const dl = await dataRequestsServices.downloadData(
      EXPORT_READY.id,
      EXPORT_READY.requestId
    );
    expect(getSpy).toHaveBeenCalledWith(
      `data-requests/${EXPORT_READY.id}/download`,
      {
        responseType: 'text',
        headers: { Accept: 'application/json' },
      }
    );
    expect(dl.fileName).toBe('hosynq-data-DR-20261130-0001.json');

    // 6. cancelRequest
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Request cancelled.',
        request: { ...CORRECT_IN_PROGRESS, status: 'CANCELLED', canCancel: false },
      },
    } as any);
    await dataRequestsServices.cancelRequest(CORRECT_IN_PROGRESS.id);
    expect(postSpy).toHaveBeenCalledWith(
      `data-requests/${CORRECT_IN_PROGRESS.id}/cancel`
    );

    // 7. deleteRequest
    delSpy.mockResolvedValueOnce({
      data: { success: true, message: 'Request removed.' },
    } as any);
    await dataRequestsServices.deleteRequest(CORRECT_IN_PROGRESS.id);
    expect(delSpy).toHaveBeenCalledWith(
      `data-requests/${CORRECT_IN_PROGRESS.id}`
    );

    expect(getDataRequestStatusBadge('READY').label).toBe('Ready');
    expect(getDataRequestStatusBadge('EXPIRED').label).toBe('Expired');
  });

  it('loads list in DataRequestsScreen, completes Correct OTP modal flow, and navigates by UUID', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        replyWithinDays: 30,
        requests: [EXPORT_READY, CORRECT_IN_PROGRESS],
        pagination: { limit: 20, hasMore: false, nextCursor: null },
      },
    } as any);
    const postSpy = jest.spyOn(apiClient, 'post');

    const store = makeStore();
    const onRequestDetail = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <DataRequestsScreen onRequestDetail={onRequestDetail} />
        </Provider>
      );
    });

    expect(getSpy).toHaveBeenCalledWith('data-requests', {
      params: { limit: 20 },
    });
    const texts = getAllTexts(renderer!);
    expect(texts).toContain('We reply to every request within 30 days.');
    expect(texts).toContain('Export my data');
    expect(texts).toContain('Correct date of birth');
    expect(texts).toContain('Ready');
    expect(texts).toContain('In progress');

    // Tapping a request row passes UUID item.id (not DR-...)
    const firstRow = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Export my data, Ready');
    ReactTestRenderer.act(() => {
      firstRow?.props.onPress();
    });
    expect(onRequestDetail).toHaveBeenCalledWith(EXPORT_READY.id);

    // Tap "Correct my data" -> opens DataRequestFlowModal
    const correctBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Correct my data');
    ReactTestRenderer.act(() => {
      correctBtn?.props.onPress();
    });

    const subjectInput = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Request subject input');
    const detailsInput = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Request details input');
    const sendBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Send verification code');

    // Empty message blocks API call
    await ReactTestRenderer.act(async () => {
      await sendBtn?.props.onPress();
    });
    expect(postSpy).not.toHaveBeenCalled();
    expect(getAllTexts(renderer!)).toContain(
      'Tell us what to correct or erase.'
    );

    // Fill details & start OTP challenge
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        method: 'PHONE',
        sentTo: '+91******3123',
        expiresInMinutes: 10,
      },
    } as any);
    ReactTestRenderer.act(() => {
      subjectInput?.props.onChangeText('Correct DOB');
      detailsInput?.props.onChangeText('Should be 8 Aug 1988');
    });
    await ReactTestRenderer.act(async () => {
      await sendBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledWith('data-requests/start', {
      kind: 'CORRECT',
      method: 'PHONE',
      subject: 'Correct DOB',
      message: 'Should be 8 Aug 1988',
    });

    // Enter OTP and confirm -> refreshes list & navigates to created UUID
    const createdItem: DataRequestApiItem = {
      ...CORRECT_IN_PROGRESS,
      id: '33333333-3333-3333-3333-333333333333',
      subject: 'Correct DOB',
    };
    postSpy.mockResolvedValueOnce({
      data: { success: true, request: createdItem },
    } as any);

    const otpInput = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === '6-digit OTP input');
    const confirmBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Verify and submit request');

    ReactTestRenderer.act(() => {
      otpInput?.props.onChangeText('740613');
    });
    await ReactTestRenderer.act(async () => {
      await confirmBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledWith('data-requests/confirm', {
      code: '740613',
    });
    expect(onRequestDetail).toHaveBeenCalledWith(createdItem.id);
  });

  it('renders RequestStatusScreen actions dynamically for READY export, Cancel, and Delete', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: { success: true, request: EXPORT_READY },
    } as any);
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Request cancelled.',
        request: {
          ...EXPORT_READY,
          status: 'CANCELLED',
          cancelledAt: '2026-11-30T08:00:00.000Z',
          canDownload: false,
          canCancel: false,
        },
      },
    } as any);
    const delSpy = jest.spyOn(apiClient, 'delete').mockResolvedValueOnce({
      data: { success: true, message: 'Request removed.' },
    } as any);

    const store = makeStore();
    const onBack = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <RequestStatusScreen requestId={EXPORT_READY.id} onBack={onBack} />
        </Provider>
      );
    });

    expect(getSpy).toHaveBeenCalledWith(`data-requests/${EXPORT_READY.id}`);
    const textsReady = getAllTexts(renderer!);
    expect(textsReady).toContain('Ready');
    expect(textsReady).toContain('Request ID DR-20261130-0001');
    expect(textsReady).toContain('Download my data');
    expect(textsReady).toContain('Cancel request');

    // Tap Download my data
    getSpy.mockResolvedValueOnce({ data: '{"ok":true}' } as any);
    const dlBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Download my data');
    await ReactTestRenderer.act(async () => {
      await dlBtn?.props.onPress();
    });
    expect(getSpy).toHaveBeenCalledWith(
      `data-requests/${EXPORT_READY.id}/download`,
      {
        responseType: 'text',
        headers: { Accept: 'application/json' },
      }
    );

    const okBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okBtn?.props.onPress();
    });

    // Cancel request -> transitions to CANCELLED -> shows Remove from list -> deletes
    const cancelBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Cancel request');
    ReactTestRenderer.act(() => {
      cancelBtn?.props.onPress();
    });
    // AppDialog confirm button has accessibilityLabel 'Cancel request' (2nd match or last match)
    const cancelButtons = renderer!.root
      .findAllByType(TouchableOpacity)
      .filter((b) => b.props.accessibilityLabel === 'Cancel request');
    await ReactTestRenderer.act(async () => {
      await cancelButtons[cancelButtons.length - 1]?.props.onPress();
    });
    expect(postSpy).toHaveBeenCalledWith(
      `data-requests/${EXPORT_READY.id}/cancel`
    );

    const okAfterCancel = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okAfterCancel?.props.onPress();
    });

    expect(getAllTexts(renderer!)).toContain('Remove from list');
    const removeBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Remove request');
    ReactTestRenderer.act(() => {
      removeBtn?.props.onPress();
    });

    const removeButtons = renderer!.root
      .findAllByType(TouchableOpacity)
      .filter((b) => b.props.accessibilityLabel === 'Remove request');
    await ReactTestRenderer.act(async () => {
      await removeButtons[removeButtons.length - 1]?.props.onPress();
    });

    expect(delSpy).toHaveBeenCalledWith(`data-requests/${EXPORT_READY.id}`);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
