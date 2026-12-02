import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Modal, Text, TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import { fetchMyInvitesThunk } from '../src/redux/features/family/familySlice';
import familyServices from '../src/services/familyServices';
import { SetUpFamilyScreen } from '../src/screens/familyConnectionCreateScreens';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const getAllTextValues = (renderer: ReactTestRenderer.ReactTestRenderer): string => {
  return renderer.root
    .findAllByType(Text)
    .map((node) => {
      const ch = node.props.children;
      if (Array.isArray(ch)) return ch.join('');
      return ch !== undefined && ch !== null ? String(ch) : '';
    })
    .join(' | ');
};

describe('SetUpFamilyScreen · Pending Member Invites (APIs 9, 10, 11)', () => {
  const MOCK_INVITE = {
    id: 'inv-101',
    familyName: 'The Sharma Family',
    memberCount: 3,
    invitedBy: 'Rohan Sharma',
    role: 'ADULT_MEMBER',
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    createdAt: new Date().toISOString(),
  };

  let activeRenderer: ReactTestRenderer.ReactTestRenderer | null = null;

  const renderScreen = async (element: React.ReactElement) => {
    await ReactTestRenderer.act(async () => {
      activeRenderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            {element}
          </SafeAreaProvider>
        </Provider>
      );
    });
    return activeRenderer!;
  };

  afterEach(async () => {
    if (activeRenderer) {
      await ReactTestRenderer.act(async () => {
        activeRenderer?.unmount();
      });
      activeRenderer = null;
    }
    jest.restoreAllMocks();
    store.dispatch(
      fetchMyInvitesThunk.fulfilled(
        { success: true, invites: [] },
        'reset-invites',
        undefined
      )
    );
  });

  it('shows pending invite modal with family details when API 9 invite exists', async () => {
    store.dispatch(
      fetchMyInvitesThunk.fulfilled(
        { success: true, invites: [MOCK_INVITE] },
        'req-invites-1',
        undefined
      )
    );

    const renderer = await renderScreen(<SetUpFamilyScreen />);
    const modal = renderer.root.findByType(Modal);
    expect(modal.props.visible).toBe(true);

    const allText = getAllTextValues(renderer);
    expect(allText).toContain('The Sharma Family');
    expect(allText).toContain('Rohan Sharma');
    expect(allText).toContain('Adult member');
    expect(allText).toContain('3');
  });

  it('accepts invite (API 10) and navigates via onInviteAccepted with memberId', async () => {
    jest.spyOn(familyServices, 'getMyFamily').mockResolvedValue({
      success: true,
      inFamily: true,
      family: {
        id: 'fam-1',
        name: 'The Sharma Family',
        familyCode: 'HSQ-1111',
        memberCount: 4,
        myRole: 'ADULT_MEMBER',
        myMemberId: 'mem-new-99',
        members: [],
      },
    } as any);

    const acceptSpy = jest
      .spyOn(familyServices, 'acceptMemberInvite')
      .mockResolvedValue({
        success: true,
        message: 'Accepted',
        family: { id: 'fam-1', name: 'The Sharma Family', familyCode: 'HSQ-1111' },
        memberId: 'mem-new-99',
        role: 'ADULT_MEMBER',
      });

    store.dispatch(
      fetchMyInvitesThunk.fulfilled(
        { success: true, invites: [MOCK_INVITE] },
        'req-invites-2',
        undefined
      )
    );

    const onInviteAccepted = jest.fn();
    const renderer = await renderScreen(
      <SetUpFamilyScreen onInviteAccepted={onInviteAccepted} />
    );

    const acceptBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Accept invite');
    expect(acceptBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      await acceptBtn?.props.onPress();
    });

    expect(acceptSpy).toHaveBeenCalledWith('inv-101');
    expect(onInviteAccepted).toHaveBeenCalledWith({
      memberId: 'mem-new-99',
      familyName: 'The Sharma Family',
    });
    expect(store.getState().family.myMemberId).toBe('mem-new-99');
    expect(store.getState().family.myInvites).toHaveLength(0);
  });

  it('declines invite (API 11), closes modal, and keeps Create/Join family flow', async () => {
    const declineSpy = jest
      .spyOn(familyServices, 'declineMemberInvite')
      .mockResolvedValue({
        success: true,
        message: 'Invite declined.',
      });

    store.dispatch(
      fetchMyInvitesThunk.fulfilled(
        { success: true, invites: [MOCK_INVITE] },
        'req-invites-3',
        undefined
      )
    );

    const onInviteAccepted = jest.fn();
    const renderer = await renderScreen(
      <SetUpFamilyScreen onInviteAccepted={onInviteAccepted} />
    );

    const declineBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Decline invite');
    expect(declineBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      await declineBtn?.props.onPress();
    });

    expect(declineSpy).toHaveBeenCalledWith('inv-101');
    expect(onInviteAccepted).not.toHaveBeenCalled();
    expect(store.getState().family.myInvites).toHaveLength(0);

    const modal = renderer.root.findByType(Modal);
    expect(modal.props.visible).toBe(false);
    expect(getAllTextValues(renderer)).toContain('Set up your family');
  });
});
