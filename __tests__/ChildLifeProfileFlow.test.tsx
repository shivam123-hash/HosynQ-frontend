import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { Provider } from 'react-redux';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import authReducer from '../src/redux/features/mobileFlow/authSlice';
import familyReducer from '../src/redux/features/family/familySlice';
import lifeProfileReducer, {
  fetchLifeProfileSectionThunk,
} from '../src/redux/features/lifeProfile/lifeProfileSlice';
import baseProfileReducer from '../src/redux/features/baseProfileSet/baseProfileSlice';
import MyLifeProfileScreen from '../src/screens/completeProfileScreens/MyLifeProfileScreen';
import lifeProfileServices from '../src/services/lifeProfileServices';
import { useMemberName } from '../src/hooks/useMemberName';

const OWNER = '11111111-1111-4111-8111-111111111111';
const CHILD = '22222222-2222-4222-8222-222222222222';

const init = (reducer: any) => reducer(undefined, { type: '@@init' });

const ownerProfile = {
  member: { memberId: OWNER, fullName: 'Priya negi', userId: 'user-priya', hasAccount: true },
  progress: { completionPercentage: 40, completedStepsCount: 2, totalSteps: 5, steps: {} },
  data: { personal: { familyRole: 'Mother', email: 'priyanegi@gmail.com' } },
};
const childResponse = (data?: any) => ({
  success: true,
  member: { memberId: CHILD, fullName: 'Rohan', userId: null, hasAccount: false },
  progress: { completionPercentage: 6, completedStepsCount: 0, totalSteps: 5, steps: {} },
  ...(data ? { data } : {}),
});

const makeStore = (full: any = ownerProfile) =>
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
        user: { id: 'user-priya', fullName: 'Priya negi', email: 'priyanegi@gmail.com', memberId: OWNER },
      },
      family: { ...init(familyReducer), myMemberId: OWNER },
      lifeProfile: {
        ...init(lifeProfileReducer),
        full,
        health: { member: { memberId: OWNER }, data: { health: { primaryDoctor: 'Dr. Owner' } } },
        interests: { member: { memberId: OWNER }, data: { interests: { interests: ['Yoga'] } } },
      },
      baseProfile: { ...init(baseProfileReducer), fullName: 'Priya negi' },
    } as any,
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  });

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

const renderScreen = async (store: any, memberId?: string) => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider
          initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
        >
          <MyLifeProfileScreen memberId={memberId} onSectionPress={() => {}} />
        </SafeAreaProvider>
      </Provider>,
    );
  });
  return r;
};

describe('Owner opens a child’s Life Profile', () => {
  afterEach(() => jest.restoreAllMocks());

  it('asking for another member drops the previous member’s data at once', () => {
    const store = makeStore();
    store.dispatch({
      type: fetchLifeProfileSectionThunk.pending.type,
      meta: { arg: { memberId: CHILD, section: 'personal' }, requestId: 'r1', requestStatus: 'pending' },
    });
    const lp: any = (store.getState() as any).lifeProfile;
    expect(lp.full).toBeNull();
    expect(lp.health).toBeNull();
    expect(lp.interests).toBeNull();
  });

  it('shows a loader, never the owner, until the child’s profile arrives, then the child', async () => {
    let resolveSummary!: (v: any) => void;
    jest.spyOn(lifeProfileServices, 'getSummary').mockImplementation(
      () => new Promise((res) => { resolveSummary = res; }) as any,
    );
    jest
      .spyOn(lifeProfileServices, 'getLifeProfile')
      .mockResolvedValue(childResponse({ personal: { familyRole: 'Son', birthDate: '2012-12-21' } }) as any);

    const store = makeStore();
    const r = await renderScreen(store, CHILD);

    // Owner's data in the store is not shown for the child.
    expect(texts(r).join('|')).not.toContain('Priya');

    await ReactTestRenderer.act(async () => {
      resolveSummary(childResponse());
    });

    const shown = texts(r).join('|');
    expect(shown).toContain('Rohan');
    expect(shown).toContain('Rohan’s Life Profile');
    expect(shown).not.toContain('Priya');
    // Logging out belongs to the owner's own profile, not the child's.
    expect(shown).not.toContain('Log Out');
  });

  it('does not reload when the store’s profile changes — only when its member does (no blinking)', async () => {
    const summarySpy = jest
      .spyOn(lifeProfileServices, 'getSummary')
      .mockResolvedValue(childResponse() as any);
    jest.spyOn(lifeProfileServices, 'getLifeProfile').mockResolvedValue(childResponse() as any);

    const store = makeStore(null);
    await renderScreen(store, CHILD);
    const callsAfterOpen = summarySpy.mock.calls.length;

    // Another screen loads the owner's profile into the store.
    await ReactTestRenderer.act(async () => {
      store.dispatch({
        type: fetchLifeProfileSectionThunk.fulfilled.type,
        payload: { section: 'personal', data: { ...ownerProfile, data: { personal: ownerProfile.data.personal } } },
        meta: { arg: { memberId: OWNER, section: 'personal' }, requestId: 'r2', requestStatus: 'fulfilled' },
      });
    });

    expect(summarySpy.mock.calls.length).toBe(callsAfterOpen);
    expect(summarySpy.mock.calls.every((c) => c[0] === CHILD)).toBe(true);
  });

  it('the owner’s own profile still shows their name and Log Out', async () => {
    jest.spyOn(lifeProfileServices, 'getSummary').mockResolvedValue({ success: true, ...ownerProfile } as any);
    jest.spyOn(lifeProfileServices, 'getLifeProfile').mockResolvedValue({ success: true, ...ownerProfile } as any);
    const r = await renderScreen(makeStore(), undefined);
    const shown = texts(r).join('|');
    expect(shown).toContain('Priya negi');
    expect(shown).toContain('My Life Profile');
    expect(shown).toContain('Log Out');
  });
});

describe('useMemberName', () => {
  const Probe = ({ memberId }: { memberId?: string }) => {
    const { fullName } = useMemberName(memberId, '');
    return <Text>{`name:${fullName}`}</Text>;
  };

  it('a child not in the family list is never given the owner’s name', async () => {
    const store = makeStore(null);
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <Provider store={store}>
          <Probe memberId={CHILD} />
        </Provider>,
      );
    });
    expect(texts(r)).toEqual(['name:']);
  });
});
