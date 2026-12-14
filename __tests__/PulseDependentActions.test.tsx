import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { TouchableOpacity, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: {
    put: jest.fn(() => Promise.resolve({ data: { success: true, reactions: {}, poll: { id: 'p' } } })),
    delete: jest.fn(() => Promise.resolve({ data: { success: true, reactions: {} } })),
    get: jest.fn(),
    post: jest.fn(),
  },
}));

import apiClient from '../src/services/apiClient';
import pulseServices from '../src/services/pulseServices';
import {
  buildPollVoteActors,
  getManagedDependents,
  nextVoteSelection,
} from '../src/screens/mainScreens/familyPulse/pulseApiHelpers';
import { ReactionPackModal } from '../src/screens/mainScreens/familyPulse/ReactionPackModal';
import { FamilyMemberPulse, PollItem } from '../src/screens/mainScreens/familyPulse/types';

const familyState = (myRole: string) => ({
  myFamilyData: {
    family: {
      myRole,
      members: [
        { memberId: 'me', fullName: 'Priya Negi', role: myRole, isYou: true, hasAccount: true },
        { memberId: 'kid', fullName: 'Aarav Negi', role: 'DEPENDENT_CHILD_PROFILE', hasAccount: false },
        { memberId: 'adult', fullName: 'Rohan Negi', role: 'ADULT_MEMBER', hasAccount: true },
      ],
    },
  },
});

describe('dependent child helpers', () => {
  it('owner and admin get their dependent children; others get none', () => {
    expect(getManagedDependents(familyState('FAMILY_OWNER')).map((m) => m.id)).toEqual(['kid']);
    expect(getManagedDependents(familyState('FAMILY_ADMIN')).map((m) => m.id)).toEqual(['kid']);
    expect(getManagedDependents(familyState('ADULT_MEMBER'))).toEqual([]);
  });

  it('next vote: single replaces, multi toggles, never empties', () => {
    expect(nextVoteSelection(false, ['a'], 'b')).toEqual(['b']);
    expect(nextVoteSelection(false, ['a'], 'a')).toBeNull();
    expect(nextVoteSelection(true, ['a'], 'b')).toEqual(['a', 'b']);
    expect(nextVoteSelection(true, ['a'], 'a')).toBe('keep-one');
  });

  it('vote sheet shows each child’s vote, and locks one cast by another admin', () => {
    const poll = {
      id: 'p',
      question: 'Q',
      status: 'active',
      canVote: true,
      voterIds: [],
      lockedVoterIds: ['kid2'],
      options: [
        { id: 'o1', text: 'Pizza', votes: 1, percentage: 50, isUserVoted: true, memberIds: ['me'] },
        { id: 'o2', text: 'Pasta', votes: 2, percentage: 100, memberIds: ['kid', 'kid2'] },
      ],
    } as unknown as PollItem;
    const kids = [
      { id: 'kid', name: 'Aarav', initial: 'A', bgColor: '#000' },
      { id: 'kid2', name: 'Riya', initial: 'R', bgColor: '#000' },
    ] as FamilyMemberPulse[];
    const rows = buildPollVoteActors(poll, undefined, kids);
    expect(rows.map((r) => [r.memberId, r.statusText, r.disabled])).toEqual([
      [undefined, 'Voted · Pizza', false],
      ['kid', 'Voted · Pasta', false],
      ['kid2', 'Voted by another admin · Pasta', true],
    ]);
  });
});

describe('services send memberId only when acting for a child', () => {
  beforeEach(() => jest.clearAllMocks());

  it('react / remove / vote payloads', async () => {
    await pulseServices.reactToAppreciation('a1', 'LOVE');
    await pulseServices.reactToAppreciation('a1', 'LOVE', 'kid');
    await pulseServices.removeMilestoneReaction('m1', 'kid');
    await pulseServices.voteOnPoll('p1', ['o1'], 'kid');
    await pulseServices.voteOnPoll('p1', ['o1']);

    const put = (apiClient.put as jest.Mock).mock.calls;
    expect(put[0][1]).toEqual({ reaction: 'LOVE' });
    expect(put[1][1]).toEqual({ reaction: 'LOVE', memberId: 'kid' });
    expect(put[2][1]).toEqual({ optionIds: ['o1'], memberId: 'kid' });
    expect(put[3][1]).toEqual({ optionIds: ['o1'] });
    expect((apiClient.delete as jest.Mock).mock.calls[0][1]).toEqual({ params: { memberId: 'kid' } });
  });
});

describe('ReactionPackModal: who is reacting', () => {
  const initialMetrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 },
  };
  const kid = { id: 'kid', name: 'Aarav', displayName: 'Aarav', initial: 'A', bgColor: '#123', textColor: '#fff' };
  const me = { id: 'me', name: 'Priya', displayName: 'You', initial: 'P', bgColor: '#00f', textColor: '#fff', isYou: true };

  const press = async (r: ReactTestRenderer.ReactTestRenderer, label: string) => {
    const btn = r.root
      .findAllByType(TouchableOpacity)
      .find((b) => String(b.props.accessibilityLabel || '').startsWith(label))!;
    await ReactTestRenderer.act(async () => btn.props.onPress());
  };

  it('child path sends memberId; my path does not', async () => {
    const onSelect = jest.fn();
    const onRemove = jest.fn();
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={initialMetrics}>
          <ReactionPackModal
            visible
            asModal={false}
            members={[me, kid] as any}
            actors={[kid] as any}
            reactionsSummary={{ total: 1, counts: [{ reaction: 'LOVE', count: 1 }], mine: null, memberIds: ['kid'] }}
            onClose={() => {}}
            onSelectReaction={onSelect}
            onRemoveReaction={onRemove}
          />
        </SafeAreaProvider>
      );
    });
    const texts = () => r!.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts()).toContain('Who’s reacting?');

    await press(r!, 'Aarav');
    expect(texts()).toContain('React as Aarav');
    await press(r!, 'Well done');
    expect(onSelect).toHaveBeenLastCalledWith('welldone', 'CLAP', 'kid');

    await press(r!, 'Back to who');
    await press(r!, 'Aarav');
    await press(r!, "Remove Aarav's reaction");
    expect(onRemove).toHaveBeenLastCalledWith('kid');

    await press(r!, 'Back to who');
    await press(r!, 'You');
    await press(r!, 'So proud');
    expect(onSelect).toHaveBeenLastCalledWith('proud', 'FIRE');
  });
});
