import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockSaveMyMemberId = jest.fn(async (_id: string) => {});
jest.mock('../src/units/AsyncStorageManager', () => ({
  ...jest.requireActual('../src/units/AsyncStorageManager'),
  saveMyMemberId: (id: string) => mockSaveMyMemberId(id),
  getMyMemberId: async () => OWNER_MEMBER,
}));

import authReducer from '../src/redux/features/mobileFlow/authSlice';
import familyReducer from '../src/redux/features/family/familySlice';
import lifeProfileReducer from '../src/redux/features/lifeProfile/lifeProfileSlice';
import baseProfileReducer from '../src/redux/features/baseProfileSet/baseProfileSlice';
import PersonalInfoScreen from '../src/screens/completeProfileScreens/innerScreens/PersonalInfoScreen';
import PersonalInfoInputScreen from '../src/screens/completeProfileScreens/innerScreens/PersonalInfoInputScreen';
import lifeProfileServices from '../src/services/lifeProfileServices';
import { isAdultBirthDate } from '../src/utils/validation';

const OWNER_MEMBER = '11111111-1111-4111-8111-111111111111';
const CHILD_MEMBER = '22222222-2222-4222-8222-222222222222';

const init = (reducer: any) => reducer(undefined, { type: '@@init' });

const makeStore = (memberId: string, member: any, personal: any) =>
  configureStore({
    reducer: combineReducers({
      auth: authReducer,
      family: familyReducer,
      lifeProfile: lifeProfileReducer,
      baseProfile: baseProfileReducer,
    }),
    preloadedState: {
      auth: {
        ...init(authReducer),
        user: { id: 'user-priya', fullName: 'Priya negi', email: 'priyanegi@gmail.com', phoneNumber: '+919999999999', memberId: OWNER_MEMBER },
      },
      family: { ...init(familyReducer), myMemberId: OWNER_MEMBER },
      lifeProfile: {
        ...init(lifeProfileReducer),
        full: { member: { memberId, ...member }, data: { personal } },
      },
      baseProfile: { ...init(baseProfileReducer), fullName: 'Priya negi' },
    } as any,
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  });

const render = async (store: any, memberId: string, initialMode: 'details' | 'input') => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider
          initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
        >
          <PersonalInfoScreen memberId={memberId} initialMode={initialMode} />
        </SafeAreaProvider>
      </Provider>,
    );
  });
  return r;
};

const yuviStore = () =>
  makeStore(
    CHILD_MEMBER,
    { fullName: 'Yuvi', userId: null, hasAccount: false },
    { familyRole: 'Son', birthDate: '2012-12-21', email: null, phoneNumber: null },
  );

describe('A child’s Life Profile shows the child, not the signed-in owner', () => {
  beforeEach(() => mockSaveMyMemberId.mockClear());

  it('Personal information shows the child’s name and none of the owner’s details', async () => {
    const r = await render(yuviStore(), CHILD_MEMBER, 'details');
    const text = JSON.stringify(r.toJSON());
    expect(text).toContain('Yuvi');
    expect(text).not.toContain('Priya');
    expect(text).not.toContain('priyanegi@gmail.com');
  });

  it('saving the child’s section keeps the child’s name and leaves the owner untouched', async () => {
    const spy = jest
      .spyOn(lifeProfileServices, 'updateLifeProfile')
      .mockResolvedValue({ success: true } as any);
    jest.spyOn(lifeProfileServices, 'getLifeProfile' as any).mockResolvedValue({ success: true } as any);
    const store = yuviStore();
    const r = await render(store, CHILD_MEMBER, 'input');
    const input = r.root.findByType(PersonalInfoInputScreen);
    expect(input.props.initialData.fullName).toBe('Yuvi');
    expect(input.props.initialData.email).toBe('');

    await ReactTestRenderer.act(async () => {
      await input.props.onSave({ ...input.props.initialData, workMode: 'Work from home' });
    });

    expect(spy).toHaveBeenCalledWith(CHILD_MEMBER, expect.anything());
    const payload: any = spy.mock.calls[0][1];
    expect(payload.personal.fullName).toBe('Yuvi');
    expect(payload.personal.email).toBeUndefined();
    // The child's id is never stored as "my member id", and the owner's name stays.
    expect(mockSaveMyMemberId).not.toHaveBeenCalledWith(CHILD_MEMBER);
    expect((store.getState() as any).baseProfile.fullName).toBe('Priya negi');
    spy.mockRestore();
  });

  it('the owner’s own profile still fills in their name and email', async () => {
    const store = makeStore(
      OWNER_MEMBER,
      { fullName: 'Priya negi', userId: 'user-priya', hasAccount: true },
      { familyRole: 'Mother', email: null },
    );
    const r = await render(store, OWNER_MEMBER, 'input');
    const input = r.root.findByType(PersonalInfoInputScreen);
    expect(input.props.initialData.fullName).toBe('Priya negi');
    expect(input.props.initialData.email).toBe('priyanegi@gmail.com');
  });

  it('another member’s profile left in the store is not shown for the child', async () => {
    const store = makeStore(
      OWNER_MEMBER,
      { fullName: 'Priya negi', userId: 'user-priya', hasAccount: true },
      { familyRole: 'Mother', email: 'priyanegi@gmail.com' },
    );
    const r = await render(store, CHILD_MEMBER, 'details');
    const text = JSON.stringify(r.toJSON());
    expect(text).not.toContain('priyanegi@gmail.com');
    expect(text).not.toContain('Mother');
  });
});

describe('Add child · adult hint', () => {
  it('18 or older is an adult, younger is not', () => {
    const today = new Date(2026, 11, 15);
    expect(isAdultBirthDate(new Date(2008, 11, 15), today)).toBe(true);
    expect(isAdultBirthDate(new Date(2008, 11, 16), today)).toBe(false);
    expect(isAdultBirthDate(new Date(2012, 11, 21), today)).toBe(false);
    expect(isAdultBirthDate(null, today)).toBe(false);
  });
});
