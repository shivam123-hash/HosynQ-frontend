import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import FamilyPollsModal from '../src/screens/mainScreens/familyPulse/FamilyPollsModal';
import PollResultsModal from '../src/screens/mainScreens/familyPulse/PollResultsModal';
import { PollItem } from '../src/screens/mainScreens/familyPulse/types';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const render = async (el: React.ReactElement) => {
  let r: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>{el}</SafeAreaProvider>
      </Provider>
    );
  });
  return r!;
};

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((t) => (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children));

const option = (r: ReactTestRenderer.ReactTestRenderer, label: string) =>
  r.root
    .findAllByType(TouchableOpacity)
    .find((b) => b.props.accessibilityLabel?.startsWith(`${label},`))!;

const makePoll = (over: Partial<PollItem> = {}): PollItem => ({
  id: 'local-poll-1',
  question: 'How can be strongest',
  authorName: 'you',
  authorInitial: 'P',
  authorColor: '#123',
  timeText: 'Today',
  status: 'active',
  hasUserVoted: true,
  allowMultiple: false,
  eligibleCount: 5,
  totalVotes: 2,
  closesText: 'Closes Tue',
  canVote: true,
  options: [
    { id: 'a', text: 'Shivam', votes: 1, percentage: 50, isUserVoted: true },
    { id: 'b', text: 'Prince sir', votes: 1, percentage: 50, isUserVoted: false },
    { id: 'c', text: 'Rohit', votes: 0, percentage: 0, isUserVoted: false },
  ],
  ...over,
});

describe('poll voting (WhatsApp style)', () => {
  it('lets you change your vote after voting', async () => {
    const r = await render(<FamilyPollsModal visible onClose={jest.fn()} polls={[makePoll()]} />);
    expect(option(r, 'Shivam').props.accessibilityState.checked).toBe(true);

    await ReactTestRenderer.act(async () => option(r, 'Rohit').props.onPress());

    expect(option(r, 'Shivam').props.accessibilityState.checked).toBe(false);
    expect(option(r, 'Rohit').props.accessibilityState.checked).toBe(true);
    expect(option(r, 'Shivam').props.accessibilityLabel).toBe('Shivam, 0 votes');
    expect(option(r, 'Rohit').props.accessibilityLabel).toBe('Rohit, 1 vote');
  });

  it('multi-choice toggles options but keeps at least one', async () => {
    const r = await render(
      <FamilyPollsModal visible onClose={jest.fn()} polls={[makePoll({ allowMultiple: true })]} />
    );
    await ReactTestRenderer.act(async () => option(r, 'Rohit').props.onPress());
    expect(option(r, 'Shivam').props.accessibilityState.checked).toBe(true);
    expect(option(r, 'Rohit').props.accessibilityState.checked).toBe(true);

    await ReactTestRenderer.act(async () => option(r, 'Rohit').props.onPress());
    await ReactTestRenderer.act(async () => option(r, 'Shivam').props.onPress());
    expect(option(r, 'Shivam').props.accessibilityState.checked).toBe(true);
    expect(texts(r)).toContain('Keep at least one choice selected.');
  });

  it('closed polls cannot be voted on', async () => {
    const r = await render(
      <FamilyPollsModal
        visible
        onClose={jest.fn()}
        polls={[makePoll({ status: 'closed', canVote: false })]}
      />
    );
    // Switch to the Closed tab.
    const closedTab = r.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.findAllByType(Text).some((t) => String(t.props.children).startsWith('Closed')))!;
    await ReactTestRenderer.act(async () => closedTab.props.onPress());
    expect(option(r, 'Rohit').props.disabled).toBe(true);
  });
});

describe('poll results', () => {
  it('shows a tie when two options share the top count', async () => {
    const r = await render(<PollResultsModal visible poll={makePoll()} onClose={jest.fn()} />);
    const t = texts(r);
    expect(t).toContain('IT’S A TIE · 2 OPTIONS');
    expect(t).not.toContain('MOST VOTES');
  });

  it('shows one winner when one option leads', async () => {
    const poll = makePoll({
      options: [
        { id: 'a', text: 'Shivam', votes: 1, percentage: 33, isUserVoted: true },
        { id: 'b', text: 'Prince sir', votes: 2, percentage: 67, isUserVoted: false },
      ],
    });
    const r = await render(<PollResultsModal visible poll={poll} onClose={jest.fn()} />);
    expect(texts(r)).toContain('MOST VOTES');
  });
});
