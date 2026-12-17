import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import {
  AddMilestoneModal,
  FamilyPulseModal,
  PollResultsModal,
  WriteAppreciationModal,
} from '../src/screens/mainScreens/familyPulse';
import { mapApiPollToUi } from '../src/screens/mainScreens/familyPulse/pulseApiHelpers';
import DueDateTimeModal from '../src/screens/mainScreens/tasksScreen/components/DueDateTimeModal';
import { pulseParamsFromNotification } from '../src/navigation/pulseNotificationRoute';
import { navigateFromNotification, navigationRef } from '../src/navigation/navigationRef';
import { mapNotificationDataToItem } from '../src/screens/mainScreens/notificationsScreen/NotificationsScreen';
import {
  TEST_POLLS,
  TEST_PULSE_HOME_DATA,
  TEST_PULSE_MEMBERS,
} from '../src/__test_fixtures__/pulseFixtures';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderWithProvider = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>{element}</SafeAreaProvider>
      </Provider>,
    );
  });
  return renderer!;
};

describe('Pulse notifications open their own screen', () => {
  it('maps each Pulse notification the backend sends', () => {
    expect(pulseParamsFromNotification('PULSE_POLL', { screen: 'PULSE_POLL', pollId: 'p1' })).toEqual({
      view: 'poll',
      pollId: 'p1',
    });
    expect(pulseParamsFromNotification('PULSE_POLL', { screen: 'PULSE_POLL' })).toEqual({ view: 'polls' });
    expect(
      pulseParamsFromNotification('PULSE_MILESTONE', { screen: 'PULSE_MILESTONE', milestoneId: 'm1' }),
    ).toEqual({ view: 'milestones', milestoneId: 'm1' });
    expect(
      pulseParamsFromNotification('MILESTONE_TARGET', { screen: 'PULSE_MILESTONE', milestoneId: 'm2', on: '2026-12-20' }),
    ).toEqual({ view: 'milestones', milestoneId: 'm2' });
    expect(
      pulseParamsFromNotification('PULSE_APPRECIATION', { screen: 'PULSE_APPRECIATIONS', appreciationId: 'a1' }),
    ).toEqual({ view: 'appreciations' });
    expect(pulseParamsFromNotification('MOOD_NUDGE', { screen: 'PULSE_MOOD' })).toEqual({ view: 'home' });
    // Type alone (older rows without data.screen).
    expect(pulseParamsFromNotification('PULSE_APPRECIATION', undefined)).toEqual({ view: 'appreciations' });
  });

  it('leaves other notifications to the existing routing', () => {
    expect(pulseParamsFromNotification('TASK_ASSIGNED', { screen: 'TASK', taskId: 't1' })).toBeNull();
    expect(pulseParamsFromNotification('JOIN_REQUEST', { screen: 'JOIN_REQUESTS' })).toBeNull();
    // A poll shared into chat is a chat message, not a Pulse notification.
    expect(pulseParamsFromNotification('CHAT_MESSAGE', { screen: 'CHAT', threadId: 'c1' })).toBeNull();
    expect(pulseParamsFromNotification(undefined, undefined)).toBeNull();
  });

  it('a push tap on a poll notification opens that poll in Family Pulse', () => {
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    const navigate = jest.spyOn(navigationRef, 'navigate').mockImplementation(() => {});

    navigateFromNotification({ type: 'PULSE_POLL', screen: 'PULSE_POLL', pollId: 'poll-9' });
    expect(navigate).toHaveBeenCalledWith(
      'FamilyPulse',
      expect.objectContaining({ view: 'poll', pollId: 'poll-9', launchId: expect.any(Number) }),
    );

    navigate.mockClear();
    navigateFromNotification({ type: 'TASK_ASSIGNED', screen: 'TASK' });
    expect(navigate).toHaveBeenCalledWith('Home', { initialTab: 'tasks' });

    jest.restoreAllMocks();
  });

  it('keeps the type and data on in-app notification rows', () => {
    const item = mapNotificationDataToItem({
      id: 'n1',
      type: 'PULSE_MILESTONE',
      title: 'Mehak won a match',
      body: 'Won basketball match',
      data: { screen: 'PULSE_MILESTONE', milestoneId: 'm1' },
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    expect(item.type).toBe('PULSE_MILESTONE');
    expect(pulseParamsFromNotification(item.type, item.data)).toEqual({
      view: 'milestones',
      milestoneId: 'm1',
    });
  });
});

describe('Family poll on Pulse home', () => {
  it('an option with 0% shows no filled bar at all', async () => {
    const homeData = {
      ...TEST_PULSE_HOME_DATA,
      openPoll: {
        ...TEST_PULSE_HOME_DATA.openPoll!,
        options: [
          ...(TEST_PULSE_HOME_DATA.openPoll!.options ?? []),
          { id: 'opt-3', label: 'Any suggestion you guys have', votes: 0, percent: 0, memberIds: [] },
        ],
      },
    };
    const renderer = await renderWithProvider(
      <FamilyPulseModal visible onClose={jest.fn()} initialHomeData={homeData as any} />,
    );

    const widths = renderer.root
      .findAllByType(View)
      .map((v) => StyleSheet.flatten(v.props.style)?.width)
      .filter((w): w is string => typeof w === 'string' && w.endsWith('%'));

    expect(widths).toEqual(expect.arrayContaining(['67%', '33%', '0%']));
    expect(widths).not.toContain('3%');
  });
});

describe('Write an appreciation: quick messages', () => {
  const pressChip = async (renderer: ReactTestRenderer.ReactTestRenderer, label: string) => {
    const chip = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.findAll((n) => n.props.children === label).length > 0);
    await ReactTestRenderer.act(async () => {
      chip!.props.onPress();
    });
  };
  const noteValue = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    renderer.root.findByType(TextInput).props.value;

  it('tapping a quick message writes it in the note box, and it can be posted straight away', async () => {
    const onPost = jest.fn();
    const renderer = await renderWithProvider(
      <WriteAppreciationModal
        visible
        onClose={jest.fn()}
        members={TEST_PULSE_MEMBERS}
        familyName="Negi family"
        onPostAppreciation={onPost}
      />,
    );

    await pressChip(renderer, 'Proud of you');
    expect(noteValue(renderer)).toBe('Proud of you');

    // Another quick message replaces the first one.
    await pressChip(renderer, 'Well done');
    expect(noteValue(renderer)).toBe('Well done');

    const post = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Post appreciation');
    await ReactTestRenderer.act(async () => {
      await post!.props.onPress();
    });
    expect(onPost).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Well done', tag: 'Well done' }),
    );
  });

  it("does not overwrite a note the user typed", async () => {
    const renderer = await renderWithProvider(
      <WriteAppreciationModal
        visible
        onClose={jest.fn()}
        members={TEST_PULSE_MEMBERS}
        familyName="Negi family"
      />,
    );
    await ReactTestRenderer.act(async () => {
      renderer.root.findByType(TextInput).props.onChangeText('You made our weekend!');
    });
    await pressChip(renderer, 'High five');
    expect(noteValue(renderer)).toBe('You made our weekend!');
  });
});

describe('Only the person who asked can close a poll', () => {
  const ME = '00000000-0000-4000-8000-000000000002';
  const SOMEONE_ELSE = '00000000-0000-4000-8000-000000000009';
  const apiPoll = (askedBy: string) => ({
    ...TEST_PULSE_HOME_DATA.openPoll!,
    id: '20000000-0000-4000-8000-0000000000aa',
    status: 'ACTIVE',
    canManage: true, // the backend also lets owners/admins manage it
    askedBy: { memberId: askedBy, fullName: 'Priya Negi' },
  });

  it('canClose is true only for the creator, even when canManage is true', () => {
    const lookup = new Map();
    expect(mapApiPollToUi(apiPoll(ME) as any, lookup, ME).canClose).toBe(true);
    expect(mapApiPollToUi(apiPoll(SOMEONE_ELSE) as any, lookup, ME).canClose).toBe(false);
    expect(mapApiPollToUi(apiPoll(SOMEONE_ELSE) as any, lookup, ME).canManage).toBe(true);
  });

  it('Poll results hides "Close poll" from an admin who did not ask, and shows it to the creator', async () => {
    const base = { ...TEST_POLLS[0], id: '20000000-0000-4000-8000-0000000000bb', status: 'active' as const, canManage: true };
    const closeText = 'Close poll & finalize winner';
    const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
      r.root.findAllByType(Text).map((t) => String(t.props.children));

    const adminView = await renderWithProvider(
      <PollResultsModal visible onClose={jest.fn()} poll={{ ...base, canClose: false }} />,
    );
    expect(texts(adminView)).not.toContain(closeText);

    const creatorView = await renderWithProvider(
      <PollResultsModal visible onClose={jest.fn()} poll={{ ...base, canClose: true }} />,
    );
    expect(texts(creatorView)).toContain(closeText);
  });
});

describe('New milestone sheet', () => {
  it('has no "First" category and saves as Other by default', async () => {
    const onSave = jest.fn();
    const renderer = await renderWithProvider(
      <AddMilestoneModal
        visible
        onClose={jest.fn()}
        members={TEST_PULSE_MEMBERS}
        onSaveMilestone={onSave}
      />,
    );
    const labels = renderer.root.findAllByType(Text).map((t) => String(t.props.children));
    expect(labels).not.toContain('First');
    expect(labels).toEqual(expect.arrayContaining(['Other', 'Physical', 'Learning', 'Social']));

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(TextInput)[0].props.onChangeText('Got good grades');
    });
    const save = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.findAll((n) => n.props.children === 'Save milestone').length > 0);
    await ReactTestRenderer.act(async () => {
      await save!.props.onPress();
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ type: 'OTHER' }));
  });

  it('the date sheet is titled "Milestone date", while tasks keep "When is it due?"', async () => {
    const titleOf = async (el: React.ReactElement) => {
      const r = await renderWithProvider(el);
      return r.root.findAllByType(Text).map((t) => String(t.props.children));
    };
    expect(
      await titleOf(<DueDateTimeModal visible title="Milestone date" onClose={jest.fn()} onSave={jest.fn()} />),
    ).toContain('Milestone date');
    expect(await titleOf(<DueDateTimeModal visible onClose={jest.fn()} onSave={jest.fn()} />)).toContain(
      'When is it due?',
    );
  });
});
