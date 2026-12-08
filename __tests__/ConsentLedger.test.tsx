import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import consentsReducer from '../src/redux/features/consents/consentsSlice';
import authReducer from '../src/redux/features/mobileFlow/authSlice';
import apiClient from '../src/services/apiClient';
import consentsServices, { ConsentApiItem } from '../src/services/consentsServices';
import {
  ConsentLedgerScreen,
  mapConsentApiToItem,
  formatDateIST,
  formatDateTimeIST,
} from '../src/screens/mainScreens/menuScreens/ConsentLedgerScreen';
import { SensitiveDataConsentScreen } from '../src/screens/mainScreens/memberProfile/SensitiveDataConsentScreen';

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

const makeStore = () =>
  configureStore({
    reducer: {
      consents: consentsReducer,
      auth: authReducer,
    } as any,
  });

const SAMPLE_CONSENTS: ConsentApiItem[] = [
  {
    id: 'c-terms',
    kind: 'TERMS',
    version: '1.2',
    member: null,
    asGuardian: false,
    status: 'ACTIVE',
    givenAt: '2026-10-30T03:44:00.000Z',
    withdrawnAt: null,
    canWithdraw: true,
  },
  {
    id: 'c-location',
    kind: 'LOCATION',
    version: '1.0',
    member: null,
    asGuardian: false,
    status: 'ACTIVE',
    givenAt: '2026-10-12T06:00:00.000Z',
    withdrawnAt: null,
    canWithdraw: true,
  },
  {
    id: 'c-health',
    kind: 'HEALTH_AND_ID',
    version: '1.0',
    member: {
      memberId: 'm-aarav',
      fullName: 'Aarav Sharma',
      avatarUrl: null,
      avatarColor: 'olive',
    },
    asGuardian: true,
    status: 'ACTIVE',
    givenAt: '2026-10-28T06:00:00.000Z',
    withdrawnAt: null,
    canWithdraw: true,
  },
  {
    id: 'c-marketing',
    kind: 'MARKETING',
    version: '1.0',
    member: null,
    asGuardian: false,
    status: 'WITHDRAWN',
    givenAt: '2026-10-12T06:00:00.000Z',
    withdrawnAt: '2026-10-20T06:00:00.000Z',
    canWithdraw: false,
  },
];

describe('Consent Ledger APIs & UI', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats IST dates and maps consent rows cleanly with TERMS badge rule', () => {
    expect(formatDateTimeIST('2026-10-30T03:44:00.000Z')).toBe(
      '30 Oct 2026, 9:14 AM'
    );
    expect(formatDateIST('2026-10-28T06:00:00.000Z')).toBe('28 Oct 2026');

    const mappedTerms = mapConsentApiToItem(SAMPLE_CONSENTS[0]);
    expect(mappedTerms.title).toBe('Terms and Privacy Notice v1.2');
    expect(mappedTerms.subtitle).toBe('Accepted 30 Oct 2026, 9:14 AM');
    // TERMS respects server canWithdraw so tapping Active can withdraw it
    expect(mappedTerms.canWithdraw).toBe(true);

    const mappedHealth = mapConsentApiToItem(SAMPLE_CONSENTS[2]);
    expect(mappedHealth.title).toBe('Aarav’s health and ID details');
    expect(mappedHealth.subtitle).toBe('Given as parent · 28 Oct 2026');
    expect(mappedHealth.canWithdraw).toBe(true);

    const mappedMarketing = mapConsentApiToItem(SAMPLE_CONSENTS[3]);
    expect(mappedMarketing.title).toBe('Offers and updates');
    expect(mappedMarketing.subtitle).toBe('Withdrawn 20 Oct 2026');
    expect(mappedMarketing.status).toBe('withdrawn');
    expect(mappedMarketing.canWithdraw).toBe(false);
  });

  it('validates giveConsent payload rules and calls all 4 consent endpoints', async () => {
    const getSpy = jest.spyOn(apiClient, 'get');
    const postSpy = jest.spyOn(apiClient, 'post');

    // HEALTH_AND_ID without memberId is allowed (self consent) and posts kind only
    postSpy.mockResolvedValueOnce({
      data: { success: true, consent: SAMPLE_CONSENTS[2] },
    } as any);
    await consentsServices.giveConsent({ kind: 'HEALTH_AND_ID' });
    expect(postSpy).toHaveBeenLastCalledWith('consents', { kind: 'HEALTH_AND_ID' });

    // HEALTH_AND_ID with memberId forwards memberId
    postSpy.mockResolvedValueOnce({
      data: { success: true, consent: SAMPLE_CONSENTS[2] },
    } as any);
    await consentsServices.giveConsent({ kind: 'HEALTH_AND_ID', memberId: 'm-aarav' });
    expect(postSpy).toHaveBeenLastCalledWith('consents', {
      kind: 'HEALTH_AND_ID',
      memberId: 'm-aarav',
    });

    // Forbidden memberId on TERMS is stripped cleanly
    postSpy.mockResolvedValueOnce({
      data: { success: true, consent: SAMPLE_CONSENTS[0] },
    } as any);
    await consentsServices.giveConsent({
      kind: 'TERMS',
      memberId: 'should-strip',
    });
    expect(postSpy).toHaveBeenCalledWith('consents', { kind: 'TERMS' });

    // listConsents forwards status param
    getSpy.mockResolvedValueOnce({
      data: {
        success: true,
        counts: { all: 4, active: 3, withdrawn: 1 },
        consents: SAMPLE_CONSENTS,
      },
    } as any);
    await consentsServices.listConsents('ACTIVE');
    expect(getSpy).toHaveBeenCalledWith('consents', {
      params: { status: 'ACTIVE' },
    });

    // withdrawConsent hits consents/:id/withdraw
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Consent withdrawn. HosynQ stops using this from now on.',
        consent: {
          id: 'c-location',
          status: 'WITHDRAWN',
          withdrawnAt: '2026-11-30T06:45:00.000Z',
          canWithdraw: false,
        },
      },
    } as any);
    await consentsServices.withdrawConsent('c-location');
    expect(postSpy).toHaveBeenCalledWith('consents/c-location/withdraw');

    // downloadLedgerPdf requests arraybuffer PDF stream
    const pdfBytes = new Uint8Array([37, 80, 68, 70]).buffer; // "%PDF"
    getSpy.mockResolvedValueOnce({ data: pdfBytes } as any);
    const pdfResult = await consentsServices.downloadLedgerPdf();
    expect(getSpy).toHaveBeenCalledWith('consents/ledger.pdf', {
      responseType: 'arraybuffer',
      headers: { Accept: 'application/pdf' },
    });
    expect(pdfResult.success).toBe(true);
    expect(pdfResult.byteLength).toBe(4);
    expect(pdfResult.base64).toBe('JVBERg==');
  });

  it('loads server consents in ConsentLedgerScreen, filters locally, withdraws, and downloads PDF', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        success: true,
        counts: { all: 4, active: 3, withdrawn: 1 },
        consents: SAMPLE_CONSENTS,
      },
    } as any);
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        success: true,
        message: 'Consent withdrawn. HosynQ stops using this from now on.',
        consent: {
          id: 'c-location',
          status: 'WITHDRAWN',
          withdrawnAt: '2026-11-30T06:45:00.000Z',
          canWithdraw: false,
        },
      },
    } as any);

    const store = makeStore();
    let renderer: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <ConsentLedgerScreen />
        </Provider>
      );
    });

    expect(getSpy).toHaveBeenCalledWith('consents', {
      params: { status: 'ALL' },
    });
    const initialCallCount = getSpy.mock.calls.length;

    const textsAll = getAllTexts(renderer!);
    expect(textsAll).toContain('Terms and Privacy Notice v1.2');
    expect(textsAll).toContain('Active');
    expect(textsAll).toContain('Location sharing');
    expect(textsAll).toContain('Aarav’s health and ID details');
    expect(textsAll).toContain('Offers and updates');

    // Filter to Withdrawn without firing another GET request
    const withdrawnChip = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => String(b.props.accessibilityLabel || '').startsWith('Withdrawn'));
    ReactTestRenderer.act(() => {
      withdrawnChip?.props.onPress();
    });
    expect(getSpy.mock.calls.length).toBe(initialCallCount);
    const textsWithdrawn = getAllTexts(renderer!);
    expect(textsWithdrawn).toContain('Offers and updates');
    expect(textsWithdrawn).not.toContain('Location sharing');

    // Back to All
    const allChip = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => String(b.props.accessibilityLabel || '').startsWith('All'));
    ReactTestRenderer.act(() => {
      allChip?.props.onPress();
    });

    // Tap Withdraw on Location sharing -> opens confirm dialog -> confirm hits POST withdraw
    const withdrawBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Withdraw Location sharing');
    ReactTestRenderer.act(() => {
      withdrawBtn?.props.onPress();
    });
    expect(getAllTexts(renderer!)).toContain('Withdraw Location sharing?');

    const confirmWithdrawBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Withdraw');
    await ReactTestRenderer.act(async () => {
      await confirmWithdrawBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledWith('consents/c-location/withdraw');
    expect(getAllTexts(renderer!)).toContain('Consent withdrawn');

    // Close success dialog and test Download ledger button
    const okBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okBtn?.props.onPress();
    });

    // Tap Active pill on TERMS -> confirms withdrawing -> calls POST consents/c-terms/withdraw
    const termsActiveBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find(
        (b) => b.props.accessibilityLabel === 'Withdraw Terms and Privacy Notice v1.2'
      );
    ReactTestRenderer.act(() => {
      termsActiveBtn?.props.onPress();
    });
    expect(getAllTexts(renderer!)).toContain(
      'Withdraw Terms and Privacy Notice v1.2?'
    );
    const confirmTermsWithdrawBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Withdraw');
    await ReactTestRenderer.act(async () => {
      await confirmTermsWithdrawBtn?.props.onPress();
    });
    expect(postSpy).toHaveBeenCalledWith('consents/c-terms/withdraw');

    const okAfterTermsBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okAfterTermsBtn?.props.onPress();
    });

    // Tap Withdrawn pill on Offers and updates -> confirms activating -> calls POST consents { kind: 'MARKETING' }
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        consent: { ...SAMPLE_CONSENTS[3], status: 'ACTIVE', withdrawnAt: null, canWithdraw: true },
      },
    } as any);
    const activateMarketingBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Activate Offers and updates');
    ReactTestRenderer.act(() => {
      activateMarketingBtn?.props.onPress();
    });
    expect(getAllTexts(renderer!)).toContain('Activate Offers and updates?');
    const confirmActivateBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Activate');
    await ReactTestRenderer.act(async () => {
      await confirmActivateBtn?.props.onPress();
    });
    expect(postSpy).toHaveBeenCalledWith('consents', { kind: 'MARKETING' });
    expect(getAllTexts(renderer!)).toContain('Consent active');

    const okAfterActivateBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okAfterActivateBtn?.props.onPress();
    });

    const pdfBytes = new Uint8Array([37, 80, 68, 70]).buffer;
    getSpy.mockResolvedValueOnce({ data: pdfBytes } as any);
    const downloadBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Download ledger');
    await ReactTestRenderer.act(async () => {
      await downloadBtn?.props.onPress();
    });
    expect(getSpy).toHaveBeenCalledWith('consents/ledger.pdf', {
      responseType: 'arraybuffer',
      headers: { Accept: 'application/pdf' },
    });
  });

  it('dispatches POST /consents HEALTH_AND_ID from SensitiveDataConsentScreen on Agree', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: { success: true, consent: SAMPLE_CONSENTS[2] },
    } as any);
    jest.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        success: true,
        counts: { all: 4, active: 3, withdrawn: 1 },
        consents: SAMPLE_CONSENTS,
      },
    } as any);

    const store = makeStore();
    const onAgree = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <SensitiveDataConsentScreen
            memberId="m-aarav"
            memberName="Aarav"
            onAgree={onAgree}
          />
        </Provider>
      );
    });

    const agreeBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Agree and continue');

    await ReactTestRenderer.act(async () => {
      await agreeBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledWith('consents', {
      kind: 'HEALTH_AND_ID',
      memberId: 'm-aarav',
    });
    expect(onAgree).toHaveBeenCalledTimes(1);
  });
});
