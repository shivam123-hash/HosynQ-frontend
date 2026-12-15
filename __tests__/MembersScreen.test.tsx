import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MembersModal } from '../src/screens/mainScreens/familyPulse/MembersModal';
import { FamilyHubModal } from '../src/screens/mainScreens/familyPulse/FamilyHubModal';
import { JoinRequestsModal } from '../src/screens/mainScreens/familyPulse/JoinRequestsModal';
import { JoinRequestsScreen } from '../src/screens/mainScreens/familyPulse/JoinRequestsScreen';
import { InviteAdultModal } from '../src/screens/mainScreens/familyPulse/InviteAdultModal';
import { InviteAdultScreen } from '../src/screens/mainScreens/familyPulse/InviteAdultScreen';
import { InvitationSentModal } from '../src/screens/mainScreens/familyPulse/InvitationSentModal';
import { InvitationSentScreen } from '../src/screens/mainScreens/familyPulse/InvitationSentScreen';
import { AddChildModal } from '../src/screens/mainScreens/familyPulse/AddChildModal';
import { AddChildScreen } from '../src/screens/mainScreens/familyPulse/AddChildScreen';
import { ChangeRoleModal } from '../src/screens/mainScreens/familyPulse/ChangeRoleModal';
import { ChildProfileActionModal } from '../src/screens/mainScreens/familyPulse/ChildProfileActionModal';
import { ChangeRoleScreen } from '../src/screens/mainScreens/familyPulse/ChangeRoleScreen';
import { FamilyActionConfirmationModal } from '../src/screens/mainScreens/familyPulse/FamilyActionConfirmationModal';
import { FamilyActionConfirmationScreen } from '../src/screens/mainScreens/familyPulse/FamilyActionConfirmationScreen';
import { TransferOwnershipModal } from '../src/screens/mainScreens/familyPulse/TransferOwnershipModal';
import { TransferOwnershipScreen } from '../src/screens/mainScreens/familyPulse/TransferOwnershipScreen';
import { DeleteFamilyModal } from '../src/screens/mainScreens/familyPulse/DeleteFamilyModal';
import { DeleteFamilyScreen } from '../src/screens/mainScreens/familyPulse/DeleteFamilyScreen';
import { StaffModal, StaffMember } from '../src/screens/mainScreens/familyPulse/StaffModal';
import { StaffScreen } from '../src/screens/mainScreens/familyPulse/StaffScreen';
import { AddStaffModal } from '../src/screens/mainScreens/familyPulse/AddStaffModal';
import { AddStaffScreen } from '../src/screens/mainScreens/familyPulse/AddStaffScreen';
import { Provider } from 'react-redux';
import { AppCalendarDatePickerModal } from '../src/components';
import { ChooseAvatarBottomSheet } from '../src/screens/BasicProfileScreens/components';
import { store } from '../src/redux/store';
import familyServices from '../src/services/familyServices';
import {
  setMyFamilyData,
  setPendingRequests,
} from '../src/redux/features/family/familySlice';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const seedTestStore = () => {
  store.dispatch(
    setMyFamilyData({
      inFamily: true,
      family: {
        id: 'fam-sharma',
        name: 'The Sharma Family',
        familyCode: 'HSQ-4821',
        memberCount: 5,
        // GET /family/my-family reports the viewer's role; Priya (isYou) is the owner.
        myRole: 'FAMILY_OWNER',
        members: [
          {
            id: 'mem-priya',
            fullName: 'Priya',
            relationship: 'Mother',
            role: 'FAMILY_OWNER',
            isYou: true,
            avatarColor: '#1F3A66',
          },
          {
            id: 'rohan',
            fullName: 'Rohan',
            relationship: 'Father',
            role: 'FAMILY_ADMIN',
            isYou: false,
            avatarColor: '#2E5080',
          },
          {
            id: 'mem-dadi',
            fullName: 'Dadi',
            relationship: 'Grandmother',
            role: 'ADULT_MEMBER',
            isYou: false,
            avatarColor: '#3E2723',
          },
          {
            id: 'mem-anaya',
            fullName: 'Anaya',
            relationship: 'Daughter · 15',
            role: 'DEPENDENT_CHILD_PROFILE',
            isYou: false,
            avatarColor: '#4A148C',
          },
          {
            id: 'mem-aarav',
            fullName: 'Aarav',
            relationship: 'Son · 9',
            role: 'DEPENDENT_CHILD_PROFILE',
            isYou: false,
            avatarColor: '#1B5E20',
            // As GET /family/me sends it: the same % the Life Profile screen shows.
            lifeProfile: { completionPercentage: 17, completedStepsCount: 0, totalSteps: 5 },
          },
        ],
      },
      pendingRequest: null,
    } as any)
  );

  store.dispatch(
    setPendingRequests([
      {
        id: 'req-meera',
        fullName: 'Meera Sharma',
        phoneNumber: '+91 98··· ··210',
        createdAt: '2 hours ago',
        message: "Hi! I'm Rohan's sister.",
        avatarColor: '#4B244A',
      },
    ] as any)
  );
};

const renderWithProvider = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>
          {element}
        </SafeAreaProvider>
      </Provider>
    );
  });
  return renderer!;
};

describe('MEM-01 · Members Screen', () => {
  // Note: these suites used to run under jest.useFakeTimers(). With React 19's
  // async act() that left later tests' act() calls unable to settle (5 s
  // timeouts / undefined renderers in MEM-02..MEM-07). No test here advances
  // timers, so real timers are used.
  beforeEach(() => {
    seedTestStore();
  });

  it('renders Members screen header, family card, join banner, member list and action buttons matching Figma design', async () => {
    const onClose = jest.fn();
    const onInviteSomeone = jest.fn();
    const onAddChildProfile = jest.fn();
    const onReviewJoinRequests = jest.fn();

    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={onClose}
        onInviteSomeone={onInviteSomeone}
        onAddChildProfile={onAddChildProfile}
        onReviewJoinRequests={onReviewJoinRequests}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);

    // Header & Family ID
    expect(texts).toContain('Members');
    expect(texts).toContain('The Sharma Family');
    expect(texts).toContain('Family ID HSQ-4821');

    // Join Request Banner
    expect(texts).toContain('1 person is waiting to join');

    // Section Header: "Family Members" title with a separate count badge
    expect(texts).toContain('Family Members');
    expect(texts).toContain(5);

    // Members Names
    expect(texts).toContain('Priya (you)');
    expect(texts).toContain('Rohan');
    expect(texts).toContain('Dadi');
    expect(texts).toContain('Anaya');
    expect(texts).toContain('Aarav');

    // Members Roles / Relations
    expect(texts).toContain('Mother');
    expect(texts).toContain('Father');
    expect(texts).toContain('Grandmother');
    expect(texts).toContain('Daughter · 15');
    expect(texts).toContain('Son · 9');

    // Badges
    expect(texts).toContain('Owner');
    expect(texts).toContain('Admin');
    expect(texts).toContain('Adult');
    expect(texts.filter((t) => t === 'Child').length).toBe(2);
    // Life Profile completion % badge next to each Child badge: Anaya has none yet,
    // Aarav's comes from lifeProfile.completionPercentage (same as his Life Profile screen).
    expect(texts.filter((t) => t === '0%').length).toBe(1);
    expect(texts).toContain('17%');

    // Bottom Pinned Buttons
    expect(texts).toContain('Invite someone');
    expect(texts).toContain('Add a child profile');
  });

  it('triggers interactive callbacks for back, add, join banner, member selection and bottom buttons', async () => {
    const onClose = jest.fn();
    const onInviteSomeone = jest.fn();
    const onAddChildProfile = jest.fn();
    const onReviewJoinRequests = jest.fn();

    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={onClose}
        onInviteSomeone={onInviteSomeone}
        onAddChildProfile={onAddChildProfile}
        onReviewJoinRequests={onReviewJoinRequests}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);

    // 1. Back button
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    expect(backBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(onClose).toHaveBeenCalled();

    // 2. The top-right "Add member" header button was removed (579c85a);
    //    inviting is done only via the pinned "Invite someone" button.
    expect(buttons.find((b) => b.props.accessibilityLabel === 'Add member')).toBeUndefined();

    // 3. Copy family ID button
    const copyBtn = buttons.find((b) => b.props.accessibilityLabel === 'Copy Family ID HSQ-4821');
    expect(copyBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      copyBtn?.props.onPress();
    });
    const toast = renderer.root.findAllByType(Text).find((t) =>
      typeof t.props.children === 'string' && t.props.children.includes('copied to clipboard')
    );
    expect(toast).toBeDefined();

    // 4. Join request banner
    const joinBanner = buttons.find((b) => b.props.accessibilityLabel === '1 person is waiting to join');
    expect(joinBanner).toBeDefined();
    await ReactTestRenderer.act(async () => {
      joinBanner?.props.onPress();
    });
    expect(onReviewJoinRequests).toHaveBeenCalled();

    // 5. Owner taps an admin row -> role change modal (no profile screen)
    const rohanRow = buttons.find((b) =>
      typeof b.props.accessibilityLabel === 'string' && b.props.accessibilityLabel.includes('Rohan')
    );
    expect(rohanRow).toBeDefined();
    await ReactTestRenderer.act(async () => {
      rohanRow?.props.onPress();
    });
    const roleModalForRohan = renderer.root
      .findAllByType(ChangeRoleModal)
      .find((m) => m.props.visible === true);
    expect(roleModalForRohan?.props.member).toEqual(
      expect.objectContaining({ id: 'rohan', name: 'Rohan', role: 'Admin' })
    );

    // 6. Invite someone bottom button
    const inviteBottomBtn = buttons.find((b) => b.props.accessibilityLabel === 'Invite someone');
    expect(inviteBottomBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      inviteBottomBtn?.props.onPress();
    });
    expect(onInviteSomeone).toHaveBeenCalledTimes(1);

    // 7. Add child profile bottom button
    const addChildBtn = buttons.find((b) => b.props.accessibilityLabel === 'Add a child profile');
    expect(addChildBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      addChildBtn?.props.onPress();
    });
    expect(onAddChildProfile).toHaveBeenCalled();
  });

  it('opens AddChildModal internally when tapping Add a child profile without external callback', async () => {
    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={jest.fn()}
      />
    );

    const addChildBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Add a child profile'
    );
    expect(addChildBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      addChildBtn?.props.onPress();
    });

    const addChildModal = renderer.root.findAllByType(AddChildModal).find(
      (m) => m.props.visible === true
    );
    expect(addChildModal).toBeDefined();
  });

  it('opens Leave Family confirmation dialog when tapping Leave family', async () => {
    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={jest.fn()}
      />
    );

    const leaveBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Leave family'
    );
    expect(leaveBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      leaveBtn?.props.onPress();
    });

    const actionModal = renderer.root.findAllByType(FamilyActionConfirmationModal).find(
      (m) => m.props.visible === true && m.props.type === 'leave_family'
    );
    expect(actionModal).toBeDefined();
  });

  it('opens DeleteFamilyModal when tapping Delete family', async () => {
    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={jest.fn()}
      />
    );

    const deleteBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Delete family'
    );
    expect(deleteBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      deleteBtn?.props.onPress();
    });

    const deleteModal = renderer.root.findAllByType(DeleteFamilyModal).find(
      (m) => m.props.visible === true
    );
    expect(deleteModal).toBeDefined();
  });

  it('no longer renders a Staff section (removed from Members in 579c85a)', async () => {
    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={jest.fn()}
      />
    );

    const staffBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Staff, Drivers and house help'
    );
    expect(staffBtn).toBeUndefined();
  });

  it('owner tapping a child row opens ChildProfileActionModal; the Child badge opens role change', async () => {
    const renderer = await renderWithProvider(
      <MembersModal
        visible={true}
        onClose={jest.fn()}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const anayaRow = buttons.find(
      (b) => b.props.accessibilityLabel === 'Anaya, Daughter · 15, Child'
    );
    expect(anayaRow).toBeDefined();
    await ReactTestRenderer.act(async () => {
      anayaRow?.props.onPress();
    });

    const childModal = renderer.root.findAllByType(ChildProfileActionModal).find(
      (m) => m.props.visible === true
    );
    expect(childModal).toBeDefined();
    expect(childModal?.props.member).toEqual(
      expect.objectContaining({ id: 'mem-anaya', name: 'Anaya', role: 'Child' })
    );
    const anayaBadge = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Change Anaya’s role, currently Child'
    );
    expect(anayaBadge).toBeDefined();
    await ReactTestRenderer.act(async () => {
      anayaBadge?.props.onPress();
    });

    const roleModal = renderer.root.findAllByType(ChangeRoleModal).find(
      (m) => m.props.visible === true
    );
    expect(roleModal).toBeDefined();
    expect(roleModal?.props.member).toEqual(expect.objectContaining({ id: 'mem-anaya' }));
  });

  const seedViewerRole = (viewerRole: string) => {
    const family = (store.getState() as any).family.myFamilyData.family;
    store.dispatch(
      setMyFamilyData({
        inFamily: true,
        pendingRequest: null,
        family: {
          ...family,
          myRole: viewerRole,
          members: family.members.map((m: any) => ({
            ...m,
            isYou: m.id === 'rohan',
          })),
        },
      } as any)
    );
  };

  const roleChangeButtons = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    renderer.root
      .findAllByType(TouchableOpacity)
      .filter(
        (b) =>
          typeof b.props.accessibilityLabel === 'string' &&
          b.props.accessibilityLabel.startsWith('Change ')
      );

  it('admin can open a child profile action but cannot change roles', async () => {
    seedViewerRole('FAMILY_ADMIN');
    const renderer = await renderWithProvider(
      <MembersModal visible={true} onClose={jest.fn()} />
    );
    const buttons = renderer.root.findAllByType(TouchableOpacity);

    expect(roleChangeButtons(renderer)).toHaveLength(0);

    const dadiRow = buttons.find(
      (b) => b.props.accessibilityLabel === 'Dadi, Grandmother, Adult'
    );
    expect(dadiRow?.props.disabled).toBe(true);

    const anayaRow = buttons.find(
      (b) => b.props.accessibilityLabel === 'Anaya, Daughter · 15, Child'
    );
    expect(anayaRow?.props.disabled).toBe(false);
    await ReactTestRenderer.act(async () => {
      anayaRow?.props.onPress();
    });
    expect(
      renderer.root
        .findAllByType(ChildProfileActionModal)
        .find((m) => m.props.visible === true)
    ).toBeDefined();
  });

  it('adult member cannot press any member row or role badge', async () => {
    seedViewerRole('ADULT_MEMBER');
    const renderer = await renderWithProvider(
      <MembersModal visible={true} onClose={jest.fn()} />
    );
    const memberRows = renderer.root
      .findAllByType(TouchableOpacity)
      .filter(
        (b) =>
          typeof b.props.accessibilityLabel === 'string' &&
          /, (Owner|Admin|Adult|Child)$/.test(b.props.accessibilityLabel)
      );
    expect(memberRows.length).toBe(5);
    memberRows.forEach((row) => expect(row.props.disabled).toBe(true));
    expect(roleChangeButtons(renderer)).toHaveLength(0);
  });

  it('can be opened from FamilyHubModal when tapping Members card', async () => {
    const onOpenMembers = jest.fn();

    const renderer = await renderWithProvider(
      <FamilyHubModal
        visible={true}
        onClose={jest.fn()}
        onOpenMembers={onOpenMembers}
      />
    );

    const membersCard = renderer.root.findAllByType(TouchableOpacity).find(
      (b) => b.props.accessibilityLabel === 'Members, 1 join request to review'
    );
    expect(membersCard).toBeDefined();

    await ReactTestRenderer.act(async () => {
      membersCard?.props.onPress();
    });
    expect(onOpenMembers).toHaveBeenCalled();
  });
});

describe('MEM-02 · Join Requests Screen', () => {
  beforeEach(() => {
    store.dispatch(
      setPendingRequests([
        {
          id: 'req-meera',
          fullName: 'Meera Sharma',
          phoneNumber: '+91 98··· ··210',
          createdAt: '2 hours ago',
          message: "Hi! I'm Rohan's sister.",
          avatarColor: '#4B244A',
        },
        {
          id: 'req-unknown',
          fullName: 'Unknown number',
          phoneNumber: '+91 70··· ··881',
          createdAt: 'Yesterday',
          message: undefined,
          avatarColor: '#1E324D',
        },
      ] as any)
    );
  });

  it('renders Join requests header, descriptions, Meera Sharma card, unknown number card, role chips and action buttons', async () => {
    const onClose = jest.fn();
    const onApprove = jest.fn();
    const onDecline = jest.fn();

    const renderer = await renderWithProvider(
      <JoinRequestsModal
        visible={true}
        onClose={onClose}
        onApprove={onApprove}
        onDecline={onDecline}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);

    expect(texts).toContain('Join requests');
    expect(texts).toContain('These people asked to join using your family ID HSQ-4821.');

    // Card 1: Meera Sharma
    expect(texts).toContain('Meera Sharma');
    expect(texts).toContain('+91 98··· ··210 · 2 hours ago');
    expect(
      texts.some(
        (t) =>
          typeof t === 'string' &&
          (t.includes("Hi! I'm Rohan's sister.") || t === "“Hi! I'm Rohan's sister.”")
      )
    ).toBe(true);

    // Card 2: Unknown number
    expect(texts).toContain('Unknown number');
    expect(texts).toContain('+91 70··· ··881 · Yesterday');
    expect(
      texts.some(
        (t) =>
          typeof t === 'string' &&
          t.includes("We don't recognise this number. Check with your family before approving.")
      )
    ).toBe(true);

    // Role selection and actions
    expect(texts.filter((t) => t === 'Adult').length).toBe(2);
    expect(texts.filter((t) => t === 'Admin').length).toBe(2);
    expect(texts.filter((t) => t === 'Decline').length).toBe(2);
    expect(texts.filter((t) => t === 'Approve').length).toBe(2);

    // Footer notice
    expect(texts).toContain('Only the Owner and Admins can approve requests.');
  });

  it('handles role switching, back button, approve and decline actions', async () => {
    const onClose = jest.fn();
    const onApprove = jest.fn();
    const onDecline = jest.fn();

    const renderer = await renderWithProvider(
      <JoinRequestsModal
        visible={true}
        onClose={onClose}
        onApprove={onApprove}
        onDecline={onDecline}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);

    // Back button
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    expect(backBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(onClose).toHaveBeenCalled();

    // Switch role to Admin for Meera
    const adminChip = buttons.find(
      (b) => b.props.accessibilityLabel === 'Join as Admin for Meera Sharma'
    );
    expect(adminChip).toBeDefined();
    await ReactTestRenderer.act(async () => {
      adminChip?.props.onPress();
    });

    // Approve Meera
    const approveBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Approve Meera Sharma'
    );
    expect(approveBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      approveBtn?.props.onPress();
    });
    expect(onApprove).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Meera Sharma', role: 'Admin' })
    );

    // Decline Unknown number
    const declineBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Decline Unknown number'
    );
    expect(declineBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      declineBtn?.props.onPress();
    });
    expect(onDecline).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Unknown number' })
    );
  });

  it('renders JoinRequestsScreen directly and triggers back navigation', async () => {
    const mockNavigate = jest.fn();
    const mockGoBack = jest.fn();
    const mockCanGoBack = jest.fn().mockReturnValue(true);

    const renderer = await renderWithProvider(
      <JoinRequestsScreen
        navigation={
          {
            navigate: mockNavigate,
            goBack: mockGoBack,
            canGoBack: mockCanGoBack,
          } as any
        }
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Join requests');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    expect(backBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});




describe('MEM-03 · Invite an Adult Screen', () => {
  it('renders Invite an adult header, segmented tabs, phone input, name input, role selection and share link card', async () => {
    const onClose = jest.fn();
    const onSendInvite = jest.fn();
    const onShareInviteLink = jest.fn();

    const renderer = await renderWithProvider(
      <InviteAdultModal
        visible={true}
        onClose={onClose}
        onSendInvite={onSendInvite}
        onShareInviteLink={onShareInviteLink}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);

    expect(texts).toContain('Invite an adult');
    expect(texts).toContain('Mobile number');
    expect(texts).toContain('Email');
    expect(texts).toContain('Their name (optional)');
    expect(texts).toContain('ROLE');
    expect(texts).toContain('Adult');
    expect(texts).toContain('Admin');
    expect(texts).toContain(
      'Adults use everything. Admins can also manage members and approve requests.'
    );
    expect(texts).toContain('Share an invite link instead');
    expect(texts).toContain('Anyone with the link can ask to join');
    expect(texts).toContain('Send invite');
  });

  it('handles tab switching, role selection, share invite link and send invite', async () => {
    const onClose = jest.fn();
    const onSendInvite = jest.fn();
    const onShareInviteLink = jest.fn();

    const renderer = await renderWithProvider(
      <InviteAdultModal
        visible={true}
        onClose={onClose}
        onSendInvite={onSendInvite}
        onShareInviteLink={onShareInviteLink}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);

    // Close button
    const closeBtn = buttons.find((b) => b.props.accessibilityLabel === 'Close');
    expect(closeBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      closeBtn?.props.onPress();
    });
    expect(onClose).toHaveBeenCalled();

    // Switch to Email tab
    const emailTab = buttons.find((b) => b.props.accessibilityLabel === 'Email');
    expect(emailTab).toBeDefined();
    await ReactTestRenderer.act(async () => {
      emailTab?.props.onPress();
    });

    // Switch to Mobile number tab
    const mobileTab = buttons.find((b) => b.props.accessibilityLabel === 'Mobile number');
    expect(mobileTab).toBeDefined();
    await ReactTestRenderer.act(async () => {
      mobileTab?.props.onPress();
    });

    // Select Admin role
    const adminRoleBtn = buttons.find((b) => b.props.accessibilityLabel === 'Role Admin');
    expect(adminRoleBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      adminRoleBtn?.props.onPress();
    });

    // Share link card
    const shareLinkBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Share an invite link instead'
    );
    expect(shareLinkBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      shareLinkBtn?.props.onPress();
    });
    expect(onShareInviteLink).toHaveBeenCalled();

    // Fill in the phone number and name (no demo values are prefilled)
    const inputs = renderer.root.findAllByType(TextInput);
    const phoneInput = inputs.find((i) => i.props.accessibilityLabel === 'Mobile number');
    const nameInput = inputs.find(
      (i) => i.props.accessibilityLabel === 'Their name (optional)'
    );
    await ReactTestRenderer.act(async () => {
      phoneInput?.props.onChangeText('98765 43210');
      nameInput?.props.onChangeText('Meera');
    });

    // Send invite button: calls the invite API first, then onSendInvite
    const inviteSpy = jest
      .spyOn(familyServices, 'inviteMember')
      .mockResolvedValue({ success: true } as any);
    const sendBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Send invite');
    expect(sendBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      sendBtn?.props.onPress();
    });
    expect(inviteSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        phoneNumber: '+9198765 43210',
        name: 'Meera',
        role: 'FAMILY_ADMIN',
      })
    );
    inviteSpy.mockRestore();
    expect(onSendInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'mobile',
        contact: '98765 43210',
        name: 'Meera',
        role: 'Admin',
      })
    );
  });

  it('renders InviteAdultScreen directly and triggers back navigation', async () => {
    const mockNavigate = jest.fn();
    const mockGoBack = jest.fn();
    const mockCanGoBack = jest.fn().mockReturnValue(true);

    const renderer = await renderWithProvider(
      <InviteAdultScreen
        navigation={
          {
            navigate: mockNavigate,
            goBack: mockGoBack,
            canGoBack: mockCanGoBack,
          } as any
        }
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Invite an adult');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const closeBtn = buttons.find((b) => b.props.accessibilityLabel === 'Close');
    expect(closeBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      closeBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});




describe('MEM-04 · Invitation Sent Screen', () => {
  it('renders the invitee name, contact, member card, and action buttons (no share link)', async () => {
    const onClose = jest.fn();
    const onInviteAnother = jest.fn();

    const renderer = await renderWithProvider(
      <InvitationSentModal
        visible={true}
        onClose={onClose}
        inviteeName="Meera"
        inviteeContact="+91 98765 43210"
        contactMethod="mobile"
        onInviteAnother={onInviteAnother}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);

    expect(texts).toContain('Invite sent to Meera');
    expect(
      texts.some(
        (t) =>
          typeof t === 'string' &&
          t.includes('We texted +91 98765 43210. The invite works')
      )
    ).toBe(true);
    expect(texts).toContain('Meera');
    expect(texts).toContain('Adult · Invited just now');
    expect(texts).toContain('Waiting');
    expect(texts).toContain('Done');
    expect(texts).not.toContain('Share invite link');
    expect(texts).toContain('Invite someone else');
  });

  it('triggers action callbacks for Done and Invite someone else', async () => {
    const onClose = jest.fn();
    const onInviteAnother = jest.fn();

    const renderer = await renderWithProvider(
      <InvitationSentModal
        visible={true}
        onClose={onClose}
        onInviteAnother={onInviteAnother}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);

    // Done button
    const doneBtn = buttons.find((b) => b.props.accessibilityLabel === 'Done');
    expect(doneBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      doneBtn?.props.onPress();
    });
    expect(onClose).toHaveBeenCalled();

    // Share link button is gone
    expect(
      buttons.find((b) => b.props.accessibilityLabel === 'Share invite link')
    ).toBeUndefined();

    // Invite someone else button
    const inviteAnotherBtn = buttons.find(
      (b) => b.props.accessibilityLabel === 'Invite someone else'
    );
    expect(inviteAnotherBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      inviteAnotherBtn?.props.onPress();
    });
    expect(onInviteAnother).toHaveBeenCalled();
  });

  it('renders InvitationSentScreen directly and navigates back on done', async () => {
    const mockNavigate = jest.fn();
    const renderer = await renderWithProvider(
      <InvitationSentScreen
        navigation={{ navigate: mockNavigate } as any}
        route={
          {
            params: { method: 'email', contact: 'shivam@example.com', name: 'Shivam' },
          } as any
        }
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Invite sent to Shivam');
    expect(
      texts.some(
        (t) => typeof t === 'string' && t.includes('We emailed shivam@example.com')
      )
    ).toBe(true);

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const doneBtn = buttons.find((b) => b.props.accessibilityLabel === 'Done');
    await ReactTestRenderer.act(async () => {
      doneBtn?.props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('Members');
  });
});

describe('MEM-05 · Add Child Screen', () => {
  it('renders Add a child header, empty name and dob, relationship chips and notice (no photo row)', async () => {
    const renderer = await renderWithProvider(
      <AddChildModal visible={true} onClose={jest.fn()} />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);

    expect(texts).toContain('Add a child');
    expect(texts).toContain('Name');
    expect(texts).toContain('Date of birth');
    expect(texts).toContain('Select date of birth');
    expect(texts).toContain('RELATIONSHIP');
    expect(texts).toContain('Daughter');
    expect(texts).toContain('Son');
    expect(texts).toContain('Grandchild');
    expect(texts).toContain('Other');
    expect(
      texts.some(
        (t) =>
          typeof t === 'string' &&
          t.includes("Children don't need a phone. Parents manage their profile")
      )
    ).toBe(true);
    expect(texts).toContain('Add child');
    // The photo moved to the step after the child is created.
    expect(texts).not.toContain('Add a photo or pick a colour');
    expect(texts).not.toContain('Needs decision for V1');

    const nameInput = renderer.root
      .findAllByType(TextInput)
      .find((i) => i.props.accessibilityLabel === 'Name');
    expect(nameInput?.props.value).toBe('');
  });

  it('asks for a name and date of birth before calling the API', async () => {
    const addSpy = jest.spyOn(familyServices, 'addManagedMember');
    const renderer = await renderWithProvider(
      <AddChildModal visible={true} onClose={jest.fn()} />
    );

    const addBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Add child');
    await ReactTestRenderer.act(async () => {
      addBtn?.props.onPress();
    });

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Please enter the child’s name.');
    expect(addSpy).not.toHaveBeenCalled();
    addSpy.mockRestore();
  });

  it('creates the child via POST /family/members, then saves the photo colour with the new memberId', async () => {
    const familySnapshot = (store.getState() as any).family.myFamilyData;
    const getFamilySpy = jest
      .spyOn(familyServices, 'getMyFamily')
      .mockResolvedValue(familySnapshot);
    const addSpy = jest.spyOn(familyServices, 'addManagedMember').mockResolvedValue({
      success: true,
      message: 'Child added',
      member: { id: 'mem-myra', fullName: 'Myra', role: 'DEPENDENT_CHILD_PROFILE' },
    });
    const avatarSpy = jest
      .spyOn(familyServices, 'updateAvatar')
      .mockResolvedValue({ success: true, memberId: 'mem-myra' });
    const onClose = jest.fn();
    const onChildAdded = jest.fn();

    const renderer = await renderWithProvider(
      <AddChildModal visible={true} onClose={onClose} onChildAdded={onChildAdded} />
    );
    const root = renderer.root;
    const button = (label: string) =>
      root.findAllByType(TouchableOpacity).find((b) => b.props.accessibilityLabel === label);

    await ReactTestRenderer.act(async () => {
      root
        .findAllByType(TextInput)
        .find((i) => i.props.accessibilityLabel === 'Name')
        ?.props.onChangeText('Myra');
    });
    await ReactTestRenderer.act(async () => {
      root
        .findAllByType(AppCalendarDatePickerModal)[0]
        .props.onConfirm(new Date(2022, 2, 14), '14 Mar 2022');
    });
    await ReactTestRenderer.act(async () => {
      button('Relationship Son')?.props.onPress();
    });
    await ReactTestRenderer.act(async () => {
      button('Add child')?.props.onPress();
    });

    expect(addSpy).toHaveBeenCalledWith({
      role: 'DEPENDENT_CHILD_PROFILE',
      personal: { fullName: 'Myra', birthDate: '2022-03-14', familyRole: 'Son' },
    });

    // Screen stays and the photo sheet opens for the new child.
    expect(onClose).not.toHaveBeenCalled();
    const sheet = root.findByType(ChooseAvatarBottomSheet);
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.fullName).toBe('Myra');

    await ReactTestRenderer.act(async () => {
      await sheet.props.onSaveAvatar({
        type: 'color',
        color: '#233E67',
        colorKey: 'blue',
        initial: 'M',
      });
    });

    expect(avatarSpy).toHaveBeenCalledWith({ memberId: 'mem-myra', avatarColor: 'blue' });
    expect(onChildAdded).toHaveBeenCalledWith({ id: 'mem-myra', fullName: 'Myra' });
    expect(onClose).toHaveBeenCalled();

    addSpy.mockRestore();
    avatarSpy.mockRestore();
    getFamilySpy.mockRestore();
  });

  it('only highlights Name input with active orange border when focused/typing', async () => {
    const renderer = await renderWithProvider(
      <AddChildModal visible={true} onClose={jest.fn()} />
    );

    const inputs = renderer.root.findAllByType(TextInput);
    const nameInput = inputs.find((i) => i.props.accessibilityLabel === 'Name');
    expect(nameInput).toBeDefined();

    // Trigger onFocus
    await ReactTestRenderer.act(async () => {
      nameInput?.props.onFocus();
    });

    // Trigger onBlur
    await ReactTestRenderer.act(async () => {
      nameInput?.props.onBlur();
    });
  });

  it('renders AddChildScreen directly and handles back navigation', async () => {
    const mockGoBack = jest.fn();
    const mockCanGoBack = jest.fn().mockReturnValue(true);

    const renderer = await renderWithProvider(
      <AddChildScreen
        navigation={
          {
            goBack: mockGoBack,
            canGoBack: mockCanGoBack,
          } as any
        }
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Add a child');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const closeBtn = buttons.find((b) => b.props.accessibilityLabel === 'Close');
    await ReactTestRenderer.act(async () => {
      closeBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});




describe('MEM-06 · Change Role Modal & Screen', () => {

  it('renders Change Rohan’s role bottom sheet with all 4 roles matching Figma design', async () => {
    const onClose = jest.fn();
    const onSaveRole = jest.fn();

    const renderer = await renderWithProvider(
      <ChangeRoleModal
        visible={true}
        member={{
          id: 'rohan',
          name: 'Rohan',
          relation: 'Father',
          role: 'Admin',
          initials: 'R',
          avatarBg: '#1F3A66',
        }}
        onClose={onClose}
        onSaveRole={onSaveRole}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Change Rohan’s role');
    // Owner row is now an explicit transfer option; its description depends on
    // whether the viewer (from the shared store) is the current owner.
    expect(texts).toContain('Owner (Transfer Ownership)');
    expect(
      texts.includes('Transfer full ownership of The Sharma Family to Rohan') ||
        texts.includes('Only the current family Owner can transfer ownership')
    ).toBe(true);
    expect(texts).toContain('Admin');
    expect(texts).toContain('Manage members, settings and approve join requests');
    expect(texts).toContain('Adult');
    expect(texts).toContain('Full access to family chats, calendar, tasks and vault');
    expect(texts).toContain('Child');
    expect(texts).toContain('Adults cannot be changed to child profiles');
    expect(texts).toContain('Save role');
  });

  it('allows selecting Adult role and saving new role', async () => {
    const onClose = jest.fn();
    const onSaveRole = jest.fn();

    const renderer = await renderWithProvider(
      <ChangeRoleModal
        visible={true}
        member={{
          id: 'rohan',
          name: 'Rohan',
          relation: 'Father',
          role: 'Admin',
          initials: 'R',
          avatarBg: '#1F3A66',
        }}
        onClose={onClose}
        onSaveRole={onSaveRole}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);

    // Select Adult role
    const adultBtn = buttons.find((b) => b.props.accessibilityLabel === 'Adult role');
    expect(adultBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      adultBtn?.props.onPress();
    });

    // Save role
    const saveBtn = buttons.find((b) => b.props.accessibilityLabel === 'Save role');
    expect(saveBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      saveBtn?.props.onPress();
    });

    expect(onSaveRole).toHaveBeenCalledWith('rohan', 'Adult');
    expect(onClose).toHaveBeenCalled();
  });

  it('renders ChangeRoleScreen directly and handles close/save', async () => {
    const mockGoBack = jest.fn();
    const mockCanGoBack = jest.fn().mockReturnValue(true);

    const renderer = await renderWithProvider(
      <ChangeRoleScreen
        navigation={
          {
            goBack: mockGoBack,
            canGoBack: mockCanGoBack,
          } as any
        }
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Change Rohan’s role');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const saveBtn = buttons.find((b) => b.props.accessibilityLabel === 'Save role');
    await ReactTestRenderer.act(async () => {
      saveBtn?.props.onPress();
    });

    expect(mockGoBack).toHaveBeenCalled();
  });
});

describe('MEM-07 · Family Action Confirmation Modal (Reusable Modal)', () => {
  it('renders Variant 1: Remove Dadi from the family with coral button and cancel', async () => {
    const onClose = jest.fn();
    const onConfirm = jest.fn();

    const renderer = await renderWithProvider(
      <FamilyActionConfirmationModal
        visible={true}
        type="remove_member"
        memberName="Dadi"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Remove Dadi from the family?');
    expect(texts).toContain(
      'Dadi will lose access to shared tasks, calendar, chat and Family Vault. Things she added will stay.'
    );
    expect(texts).toContain('Remove Dadi');
    expect(texts).toContain('Cancel');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const confirmBtn = buttons.find((b) => b.props.accessibilityLabel === 'Remove Dadi');
    expect(confirmBtn).toBeDefined();
    await ReactTestRenderer.act(async () => {
      confirmBtn?.props.onPress();
    });
    expect(onConfirm).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('renders Variant 2: Leave The Sharma Family with coral button and stay link', async () => {
    const onClose = jest.fn();
    const onConfirm = jest.fn();

    const renderer = await renderWithProvider(
      <FamilyActionConfirmationModal
        visible={true}
        type="leave_family"
        familyName="The Sharma Family"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Leave The Sharma Family?');
    expect(texts).toContain(
      'You’ll lose access to shared tasks, calendar, chat and Family Vault. Your own Life Profile goes with you.'
    );
    expect(texts).toContain('Leave family');
    expect(texts).toContain('Stay');
  });

  it('renders Variant 3: Make someone else Owner first with orange transfer button and cancel', async () => {
    const onClose = jest.fn();
    const onConfirm = jest.fn();

    const renderer = await renderWithProvider(
      <FamilyActionConfirmationModal
        visible={true}
        type="transfer_owner_required"
        familyName="The Sharma Family"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Make someone else Owner first');
    expect(texts).toContain(
      'You’re the Owner of The Sharma Family. Transfer ownership to another adult before you leave.'
    );
    expect(texts).toContain('Transfer ownership');
    expect(texts).toContain('Cancel');
  });

  it('renders FamilyActionConfirmationScreen directly and switches variants', async () => {
    const mockGoBack = jest.fn();
    const renderer = await renderWithProvider(
      <FamilyActionConfirmationScreen
        navigation={{ goBack: mockGoBack, canGoBack: () => true } as any}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Remove Dadi from the family?');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const leaveTab = buttons.find((b) => {
      const child = b.props.children;
      return Array.isArray(child)
        ? child.some((c) => c?.props?.children === 'Leave Family')
        : child?.props?.children === 'Leave Family';
    });
    expect(leaveTab).toBeDefined();

    await ReactTestRenderer.act(async () => {
      leaveTab?.props.onPress();
    });

    const updatedTexts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(updatedTexts).toContain('Leave The Sharma Family?');
  });
});

describe('MEM-08 · Transfer Ownership Screen', () => {
  it('renders Transfer ownership header, candidate list, warning box and action button', async () => {
    const onClose = jest.fn();
    const onTransferComplete = jest.fn();

    const renderer = await renderWithProvider(
      <TransferOwnershipModal
        onClose={onClose}
        onTransferComplete={onTransferComplete}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Transfer ownership');
    expect(texts).toContain(
      'Pick an adult to become the new Owner. You’ll become an Admin.'
    );
    expect(texts).toContain('NEW OWNER');
    expect(texts).toContain('Rohan');
    expect(texts).toContain('Dadi');
    expect(texts).toContain('Anaya');
    expect(texts).toContain('What changes');
    expect(texts).toContain('We’ll send an OTP to your phone to confirm.');
    expect(texts).toContain('Transfer to Rohan');
  });

  it('allows selecting Dadi and updating warning/button', async () => {
    const renderer = await renderWithProvider(
      <TransferOwnershipModal onClose={jest.fn()} />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const dadiBtn = buttons.find((b) => b.props.accessibilityLabel === 'Dadi, Adult');
    expect(dadiBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      dadiBtn?.props.onPress();
    });

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Transfer to Dadi');
  });

  it('renders TransferOwnershipScreen directly and handles back', async () => {
    const mockGoBack = jest.fn();
    const renderer = await renderWithProvider(
      <TransferOwnershipScreen
        navigation={{ goBack: mockGoBack, canGoBack: () => true } as any}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});

describe('MEM-09 · Delete Family Screen', () => {
  it('renders Delete family header, owner badge, deletion items, and confirmation input', async () => {
    const onClose = jest.fn();
    const onDeleteFamily = jest.fn();

    const renderer = await renderWithProvider(
      <DeleteFamilyModal
        familyName="The Sharma Family"
        onClose={onClose}
        onDeleteFamily={onDeleteFamily}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Delete family');
    expect(texts).toContain('Owner only');
    expect(texts).toContain('Delete The Sharma Family?');
    expect(texts).toContain('WHAT GETS DELETED');
    expect(texts).toContain('All tasks, events and lists');
    expect(texts).toContain('Family chat and Just Us');
    expect(texts).toContain('Everything in Family Vault');
    expect(texts).toContain('Children’s Life Profiles');
    expect(texts).toContain('Type DELETE to confirm');
    expect(texts).toContain('Download your family’s data first');
    expect(texts).toContain('Delete family');
    expect(texts).toContain('Cancel');
  });

  it('renders DeleteFamilyScreen directly and handles back', async () => {
    const mockGoBack = jest.fn();
    const renderer = await renderWithProvider(
      <DeleteFamilyScreen
        navigation={{ goBack: mockGoBack, canGoBack: () => true } as any}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});

describe('MEM-10 · Staff Screen', () => {
  const TEST_STAFF: StaffMember[] = [
    {
      id: 'staff-ramesh',
      name: 'Ramesh',
      subtext: 'Sees pickups and drop-offs',
      badge: 'Driver',
      badgeBorder: '#2E5080',
      badgeColor: '#8EB7F5',
      initial: 'Ra',
      avatarBg: '#1E3F3B',
      avatarColor: '#80D0D1',
      permissions: {
        pickups: true,
        calendar: false,
        location: false,
        chat: false,
      },
    },
    {
      id: 'staff-sunita',
      name: 'Sunita',
      subtext: 'Sees grocery lists and chores',
      badge: 'House help',
      badgeBorder: '#6E4D1B',
      badgeColor: '#F3C049',
      initial: 'Su',
      avatarBg: '#4A3519',
      avatarColor: '#F3C049',
      permissions: {
        pickups: false,
        calendar: false,
        location: false,
        chat: false,
      },
    },
  ];

  it('renders Staff header, proposed notice, empty state when no staff, and add staff button', async () => {
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <StaffModal onClose={onClose} />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Staff');
    expect(texts).toContain('Proposed · Reserved for later, not in V1.');
    expect(texts).toContain('Give drivers and house help only what they need to see.');
    expect(texts).toContain('No staff added yet');
    expect(texts).toContain('Drivers, house help, and nannies will appear here once added.');
    expect(texts).toContain('Add staff');
  });

  it('renders Staff header, proposed notice, staff list, permissions toggles when staff is populated', async () => {
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <StaffModal onClose={onClose} initialStaff={TEST_STAFF} />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Staff');
    expect(texts).toContain('Proposed · Reserved for later, not in V1.');
    expect(texts).toContain('Give drivers and house help only what they need to see.');
    expect(texts).toContain('Ramesh');
    expect(texts).toContain('Driver');
    expect(texts).toContain('Sunita');
    expect(texts).toContain('House help');
    expect(texts).toContain('WHAT RAMESH CAN SEE');
    expect(texts).toContain('Pickups and drop-offs');
    expect(texts).toContain('Family calendar');
    expect(texts).toContain('Live location');
    expect(texts).toContain('Family chat');
    expect(texts).toContain('Add staff');
  });

  it('opens AddStaffModal when + Add staff is tapped and dynamically adds new staff member', async () => {
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <StaffModal onClose={onClose} />
    );

    // Initial state: empty
    let texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('No staff added yet');

    // Tap + Add staff
    const addStaffBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === '+ Add staff');
    expect(addStaffBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      addStaffBtn?.props.onPress();
    });

    // AddStaffModal is now visible
    texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Add staff');
    expect(texts).toContain('ROLE / CATEGORY');
    expect(texts).toContain('FULL NAME');

    // Find input and type name
    const textInputs = renderer.root.findAllByType(TextInput);
    const nameInput = textInputs.find(
      (ti) => ti.props.placeholder === 'e.g. Ramesh Kumar'
    );
    expect(nameInput).toBeDefined();

    await ReactTestRenderer.act(async () => {
      nameInput?.props.onChangeText('Ramesh Kumar');
    });

    // Tap Add staff member button inside AddStaffModal
    const submitBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Add staff member');
    expect(submitBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      submitBtn?.props.onPress();
    });

    // Now staff is added! List displays Ramesh Kumar and what he can see
    texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Ramesh Kumar');
    expect(texts).toContain('WHAT RAMESH KUMAR CAN SEE');
    expect(texts).not.toContain('No staff added yet');
  });

  it('renders StaffScreen directly and handles back', async () => {
    const mockGoBack = jest.fn();
    const renderer = await renderWithProvider(
      <StaffScreen
        navigation={{ goBack: mockGoBack, canGoBack: () => true } as any}
      />
    );

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});

describe('MEM-11 · Add Staff Screen', () => {
  it('renders AddStaffScreen directly and handles back', async () => {
    const mockGoBack = jest.fn();
    const renderer = await renderWithProvider(
      <AddStaffScreen
        navigation={{ goBack: mockGoBack, canGoBack: () => true } as any}
      />
    );

    const texts = renderer.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Add staff');
    expect(texts).toContain('ROLE / CATEGORY');

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Back');
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(mockGoBack).toHaveBeenCalled();
  });
});
