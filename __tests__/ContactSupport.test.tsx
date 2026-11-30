import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Switch, Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../src/redux/features/mobileFlow/authSlice';
import apiClient from '../src/services/apiClient';
import supportServices, {
  MAX_SUPPORT_SCREENSHOT_BYTES,
  validateSupportScreenshot,
} from '../src/services/supportServices';
import { ContactSupportScreen } from '../src/screens/mainScreens/menuScreens/ContactSupportScreen';
import { AppImagePickerBottomSheet } from '../src/components';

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

const makeStore = (email: string | null = 'rupesh@example.com') =>
  configureStore({
    reducer: {
      auth: authReducer,
    } as any,
    preloadedState: {
      auth: {
        isLoggedIn: true,
        user: {
          id: 'usr-1',
          fullName: 'Rupesh Sharma',
          email,
          phoneNumber: '+919988998899',
        },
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

describe('Contact Support API & Restrictions (MNU-35)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('enforces all DTO restrictions (topic, message, max 3 screenshots, <= 8MB, image mime)', async () => {
    const postSpy = jest.spyOn(apiClient, 'post');

    await expect(
      supportServices.createSupportRequest({ topic: '  ', message: 'Help' })
    ).rejects.toThrow('Please choose a topic.');

    await expect(
      supportServices.createSupportRequest({
        topic: 'x'.repeat(41),
        message: 'Help',
      })
    ).rejects.toThrow('Topic must be 40 characters or fewer.');

    await expect(
      supportServices.createSupportRequest({ topic: 'Billing', message: '   ' })
    ).rejects.toThrow('Please tell us what happened before sending.');

    await expect(
      supportServices.createSupportRequest({
        topic: 'Billing',
        message: 'a'.repeat(2001),
      })
    ).rejects.toThrow('Message must be 2000 characters or fewer.');

    await expect(
      supportServices.createSupportRequest({
        topic: 'Billing',
        message: 'Help',
        screenshots: [
          { uri: 'file:///1.jpg' },
          { uri: 'file:///2.jpg' },
          { uri: 'file:///3.jpg' },
          { uri: 'file:///4.jpg' },
        ],
      })
    ).rejects.toThrow('Attach up to 3 screenshots.');

    expect(
      validateSupportScreenshot({
        uri: 'file:///big.png',
        type: 'image/png',
        size: MAX_SUPPORT_SCREENSHOT_BYTES + 1,
      })
    ).toContain('larger than 8 MB');

    expect(
      validateSupportScreenshot({
        uri: 'file:///doc.pdf',
        type: 'application/pdf',
        size: 1024,
      })
    ).toContain('not a supported image');

    expect(postSpy).not.toHaveBeenCalled();

    // Valid multipart submission
    postSpy.mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Thanks, we got your message.',
        request: {
          id: 'req-1',
          topic: 'Billing',
          status: 'OPEN',
          replyEmail: 'rupesh@example.com',
          screenshotCount: 1,
          createdAt: '2026-11-30T09:20:00.000Z',
        },
      },
    } as any);

    await supportServices.createSupportRequest({
      topic: 'Billing',
      message: 'Charged twice',
      deviceInfo: 'iPhone (iOS 18.1)',
      appVersion: '1.0.0',
      screenshots: [{ uri: 'file:///1.png', type: 'image/png', name: '1.png', size: 2048 }],
    });

    expect(postSpy).toHaveBeenCalledWith(
      'support/requests',
      expect.any(FormData),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  });

  it('hydrates ContactSupportScreen cleanly, enforces max 3 screenshots & >8MB guard, and submits FormData', async () => {
    const store = makeStore('rupesh@example.com');
    const onSubmit = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <ContactSupportScreen onSubmit={onSubmit} />
        </Provider>
      );
    });

    const textsInitial = getAllTexts(renderer!);
    expect(textsInitial).toContain('We’ll reply to rupesh@example.com');
    expect(textsInitial).toContain('Optional · 0/3');

    const input = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Tell us what happened input');
    expect(input?.props.value).toBe('');
    expect(input?.props.maxLength).toBe(2000);

    // Trigger image picker validations via AppImagePickerBottomSheet callback
    const picker = renderer!.root.findByType(AppImagePickerBottomSheet);
    ReactTestRenderer.act(() => {
      picker.props.onSelectImage({
        path: 'file:///too-big.jpg',
        mime: 'image/jpeg',
        size: MAX_SUPPORT_SCREENSHOT_BYTES + 100,
      });
    });
    expect(getAllTexts(renderer!)).toContain('Cannot attach screenshot');
    const okWarning = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okWarning?.props.onPress();
    });

    // Attach 3 valid screenshots -> + button hides at 3/3 -> remove 1 -> + returns
    ReactTestRenderer.act(() => {
      picker.props.onSelectImage({ path: 'file:///a.jpg', mime: 'image/jpeg', size: 1000 });
      picker.props.onSelectImage({ path: 'file:///b.png', mime: 'image/png', size: 1000 });
      picker.props.onSelectImage({ path: 'file:///c.webp', mime: 'image/webp', size: 1000 });
    });
    expect(getAllTexts(renderer!)).toContain('Optional · 3/3');
    expect(
      renderer!.root
        .findAllByType(TouchableOpacity)
        .some((b) => b.props.accessibilityLabel === 'Add screenshot')
    ).toBe(false);

    const removeFirst = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Remove screenshot 1');
    ReactTestRenderer.act(() => {
      removeFirst?.props.onPress();
    });
    expect(getAllTexts(renderer!)).toContain('Optional · 2/3');
    expect(
      renderer!.root
        .findAllByType(TouchableOpacity)
        .some((b) => b.props.accessibilityLabel === 'Add screenshot')
    ).toBe(true);

    // Toggle device info OFF & fill topic + description
    const billingChip = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Billing');
    const deviceSwitch = renderer!.root
      .findAllByType(Switch)
      .find((s) => s.props.accessibilityLabel === 'Include device and app info switch');

    ReactTestRenderer.act(() => {
      billingChip?.props.onPress();
      deviceSwitch?.props.onValueChange(false);
      input?.props.onChangeText('Double charge on monthly invoice');
    });

    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Thanks, we got your message.',
        request: {
          id: 'req-9',
          topic: 'Billing',
          status: 'OPEN',
          replyEmail: 'rupesh@example.com',
          screenshotCount: 2,
          createdAt: '2026-11-30T09:20:00.000Z',
        },
      },
    } as any);

    const sendBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Send');
    await ReactTestRenderer.act(async () => {
      await sendBtn?.props.onPress();
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const submittedForm = postSpy.mock.calls[0][1] as any;
    const parts: Array<[string, any]> = Array.isArray(submittedForm?._parts)
      ? submittedForm._parts
      : typeof submittedForm?.entries === 'function'
        ? Array.from(submittedForm.entries())
        : [];
    const fieldMap = new Map<string, any[]>();
    for (const [k, v] of parts) {
      const list = fieldMap.get(k) || [];
      list.push(v);
      fieldMap.set(k, list);
    }

    expect(fieldMap.get('topic')?.[0]).toBe('Billing');
    expect(fieldMap.get('message')?.[0]).toBe('Double charge on monthly invoice');
    expect(fieldMap.has('deviceInfo')).toBe(false);
    expect(fieldMap.has('appVersion')).toBe(false);
    expect(fieldMap.get('screenshots')).toHaveLength(2);

    expect(getAllTexts(renderer!)).toContain('Message sent');
    const okSuccess = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'OK');
    ReactTestRenderer.act(() => {
      okSuccess?.props.onPress();
    });
    expect(onSubmit).toHaveBeenCalledWith({
      category: 'Billing',
      description: 'Double charge on monthly invoice',
      includeDeviceInfo: false,
      hasScreenshots: true,
    });
  });

  it('shows fallback prompt when user has no email on account', async () => {
    const store = makeStore(null);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <ContactSupportScreen />
        </Provider>
      );
    });

    expect(getAllTexts(renderer!)).toContain(
      'Add an email in Account settings so we can reply to you.'
    );
  });
});
