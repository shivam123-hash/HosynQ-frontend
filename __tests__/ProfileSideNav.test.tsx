import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Switch, Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../src/redux/features/mobileFlow/authSlice';
import baseProfileReducer from '../src/redux/features/baseProfileSet/baseProfileSlice';
import apiClient from '../src/services/apiClient';
import {
  MyProfileScreen,
  EditProfileScreen,
  SecurityScreen,
  SideMenuModal,
  maskPhoneNumber,
  formatProfileDob,
  mapFamilyAccountRole,
  resolveAvatarBgColor,
} from '../src/screens/mainScreens/menuScreens';

jest.mock('../src/units/AsyncStorageManager', () => ({
  saveUserData: jest.fn().mockResolvedValue(undefined),
  getUserData: jest.fn().mockResolvedValue(null),
  clearUserData: jest.fn().mockResolvedValue(undefined),
}));

const renderWithSafeArea = (ui: React.ReactElement) => {
  return ReactTestRenderer.create(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      {ui}
    </SafeAreaProvider>
  );
};

const getAllTexts = (renderer: ReactTestRenderer.ReactTestRenderer): string[] =>
  renderer.root.findAllByType(Text).map((node) =>
    Array.isArray(node.props.children)
      ? node.props.children.join('')
      : String(node.props.children ?? '')
  );

const makeStore = (preloadedUser: any = null, profileLoading = false) =>
  configureStore({
    reducer: {
      auth: authReducer,
      baseProfile: baseProfileReducer,
    } as any,
    preloadedState: {
      auth: {
        isLoggedIn: true,
        user: preloadedUser,
        accessToken: 'tok',
        refreshToken: 'ref',
        verificationId: null,
        activePhoneNumber: null,
        devPlaintextOtp: null,
        inFamily: !!preloadedUser?.family,
        nextStep: null,
        loading: false,
        profileLoading,
        profileError: null,
        error: null,
        resendCooldownSeconds: 60,
      },
    } as any,
  });

const SAMPLE_ME_USER = {
  id: 'usr-1',
  phoneNumber: '+919876543123',
  phoneVerifiedAt: '2026-01-01T10:00:00.000Z',
  email: 'rupesh@example.com',
  emailVerifiedAt: null,
  fullName: 'Rupesh Sharma',
  gender: 'Male',
  familyRole: 'Father',
  birthDate: '1988-08-08',
  avatarUrl: null,
  avatarColor: 'amber',
  hideSensitiveNumbers: true,
  family: {
    id: 'fam-1',
    name: 'Sharma Family',
    myRole: 'OWNER',
    myMemberId: 'mem-1',
  },
  lifeProfile: {
    memberId: 'mem-1',
    completionPercentage: 75,
    birthDate: '1988-08-08',
  },
};

describe('Profile & Side Navigator API Integration', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats DOB, roles, avatar colors, and masks sensitive phone numbers accurately', () => {
    expect(maskPhoneNumber('+919876543123', true)).toBe('+91 98••• ••123');
    expect(maskPhoneNumber('+919876543123', false)).toBe('+919876543123');
    expect(maskPhoneNumber(null, true)).toBe('Not added');

    expect(formatProfileDob('1988-08-08')).toBe('8 Aug 1988');
    expect(formatProfileDob('1992-12-03T00:00:00.000Z')).toBe('3 Dec 1992');
    expect(formatProfileDob(null)).toBe('');

    expect(mapFamilyAccountRole('OWNER')).toBe('Owner');
    expect(mapFamilyAccountRole('FAMILY_OWNER')).toBe('Owner');
    expect(mapFamilyAccountRole('ADMIN')).toBe('Admin');
    expect(mapFamilyAccountRole('FAMILY_ADMIN')).toBe('Admin');
    expect(mapFamilyAccountRole('ADULT')).toBe('Member');
    expect(mapFamilyAccountRole('FAMILY_MEMBER')).toBe('Member');
    expect(mapFamilyAccountRole('CHILD')).toBe('Child');

    expect(resolveAvatarBgColor('amber')).toBe('#4E2F1D');
    expect(resolveAvatarBgColor('#123456')).toBe('#123456');
  });

  it('renders MyProfileScreen dynamically from Redux auth.user and respects hideSensitiveNumbers', async () => {
    const getSpy = jest
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ data: SAMPLE_ME_USER } as any);

    const store = makeStore(SAMPLE_ME_USER);
    const onOpenLifeProfile = jest.fn();
    const onEdit = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <MyProfileScreen
            onEdit={onEdit}
            onOpenLifeProfile={onOpenLifeProfile}
          />
        </Provider>
      );
    });

    expect(getSpy).toHaveBeenCalledWith('auth/me');
    const texts = getAllTexts(renderer!);
    expect(texts).toContain('Rupesh Sharma');
    expect(texts).toContain('Owner · Sharma Family');
    expect(texts).toContain('+91 98••• ••123 · Verified');
    expect(texts).toContain('rupesh@example.com');
    expect(texts).toContain('8 Aug 1988');
    expect(texts).toContain('Father');
    expect(texts).toContain('Health, documents and more · 75% complete');

    // Profile detail rows and avatar camera badge should NOT exist on MyProfileScreen
    const buttons = renderer!.root.findAllByType(TouchableOpacity);
    expect(
      buttons.some((b) => b.props.accessibilityLabel === 'Change photo')
    ).toBe(false);
    expect(
      buttons.some((b) => String(b.props.accessibilityLabel || '').startsWith('Name:'))
    ).toBe(false);
    expect(
      buttons.some((b) =>
        String(b.props.accessibilityLabel || '').startsWith('Mobile number:')
      )
    ).toBe(false);
    const editBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Edit profile'
    );
    ReactTestRenderer.act(() => {
      editBtn?.props.onPress();
    });
    expect(onEdit).toHaveBeenCalledTimes(1);

    // Open Life Profile forwards live memberId
    const lifeBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Open My Life Profile'
    );
    ReactTestRenderer.act(() => {
      lifeBtn?.props.onPress();
    });
    expect(onOpenLifeProfile).toHaveBeenCalledWith('mem-1');

    // When hideSensitiveNumbers is false, full phone is displayed
    const unmaskedStore = makeStore({
      ...SAMPLE_ME_USER,
      hideSensitiveNumbers: false,
    });
    jest
      .spyOn(apiClient, 'get')
      .mockResolvedValue({
        data: { ...SAMPLE_ME_USER, hideSensitiveNumbers: false },
      } as any);

    let unmaskedRenderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      unmaskedRenderer = renderWithSafeArea(
        <Provider store={unmaskedStore}>
          <MyProfileScreen />
        </Provider>
      );
    });
    expect(getAllTexts(unmaskedRenderer!)).toContain('+919876543123 · Verified');
  });

  it('renders EditProfileScreen, validates empty fullName, and dispatches PATCH /auth/profile + GET /auth/me', async () => {
    const patchSpy = jest.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        success: true,
        message: 'Profile updated successfully',
        user: {
          ...SAMPLE_ME_USER,
          fullName: 'Rupesh K. Sharma',
          familyRole: 'Parent',
          birthDate: '1988-08-08',
        },
      },
    } as any);
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        ...SAMPLE_ME_USER,
        fullName: 'Rupesh K. Sharma',
        familyRole: 'Parent',
        birthDate: '1988-08-08',
      },
    } as any);

    const store = makeStore(SAMPLE_ME_USER);
    const onBack = jest.fn();
    const onSaved = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <EditProfileScreen onBack={onBack} onSaved={onSaved} />
        </Provider>
      );
    });

    const nameInput = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Full name input');
    const roleInput = renderer!.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'In the family role input');
    const saveBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Save changes');

    expect(nameInput?.props.value).toBe('Rupesh Sharma');
    expect(roleInput?.props.value).toBe('Father');

    // Empty name validation blocks API call
    ReactTestRenderer.act(() => {
      nameInput?.props.onChangeText('   ');
    });
    await ReactTestRenderer.act(async () => {
      await saveBtn?.props.onPress();
    });
    expect(patchSpy).not.toHaveBeenCalled();
    expect(getAllTexts(renderer!)).toContain('Please enter your full name.');

    // Update name and role, then save
    ReactTestRenderer.act(() => {
      nameInput?.props.onChangeText('Rupesh K. Sharma');
      roleInput?.props.onChangeText('Parent');
    });
    await ReactTestRenderer.act(async () => {
      await saveBtn?.props.onPress();
    });

    expect(patchSpy).toHaveBeenCalledWith('auth/profile', {
      fullName: 'Rupesh K. Sharma',
      gender: 'Male',
      familyRole: 'Parent',
      birthDate: '1988-08-08',
    });
    expect(getSpy).toHaveBeenCalledWith('auth/me');
    expect(onSaved).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
  });

  it('shows family hint and omits birthDate on EditProfileScreen when user has no family', async () => {
    const patchSpy = jest.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        success: true,
        message: 'Profile updated successfully',
        user: { ...SAMPLE_ME_USER, family: null, birthDate: null },
      },
    } as any);
    jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: { ...SAMPLE_ME_USER, family: null, birthDate: null },
    } as any);

    const store = makeStore({ ...SAMPLE_ME_USER, family: null });

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <EditProfileScreen />
        </Provider>
      );
    });

    expect(getAllTexts(renderer!)).toContain(
      'Join or create a family before adding a date of birth.'
    );

    const saveBtn = renderer!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Save changes');

    await ReactTestRenderer.act(async () => {
      await saveBtn?.props.onPress();
    });

    expect(patchSpy).toHaveBeenCalledWith('auth/profile', {
      fullName: 'Rupesh Sharma',
      gender: 'Male',
      familyRole: 'Father',
    });
  });

  it('wires SecurityScreen Hide sensitive numbers switch to PATCH /auth/profile', async () => {
    const patchSpy = jest.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        success: true,
        message: 'Profile updated successfully',
        user: { ...SAMPLE_ME_USER, hideSensitiveNumbers: false },
      },
    } as any);
    jest.spyOn(apiClient, 'get').mockResolvedValue({
      data: { ...SAMPLE_ME_USER, hideSensitiveNumbers: false },
    } as any);

    const store = makeStore(SAMPLE_ME_USER);

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = renderWithSafeArea(
        <Provider store={store}>
          <SecurityScreen />
        </Provider>
      );
    });

    const switches = renderer!.root.findAllByType(Switch);
    const hideSwitch = switches.find(
      (s) => s.props.accessibilityLabel === 'Hide sensitive numbers'
    );
    expect(hideSwitch?.props.value).toBe(true);

    await ReactTestRenderer.act(async () => {
      await hideSwitch?.props.onValueChange(false);
    });

    expect(patchSpy).toHaveBeenCalledWith('auth/profile', {
      hideSensitiveNumbers: false,
    });
    expect(store.getState().auth.user?.hideSensitiveNumbers).toBe(false);
  });

  it('renders SideMenuModal dynamically with userName, familyRole, and familyName', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = renderWithSafeArea(
        <SideMenuModal
          visible={true}
          onClose={jest.fn()}
          userName="Rupesh Sharma"
          familyRole="Owner"
          familyName="Sharma Family"
          avatarColor="blue"
        />
      );
    });

    const texts = getAllTexts(renderer!);
    expect(texts).toContain('Rupesh Sharma');
    expect(texts).toContain('Owner · Sharma Family');
    expect(texts).toContain('R');
  });
});
