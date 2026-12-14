import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import reducer, {
  pulseReactionReceived,
  fetchPulseHomeThunk,
} from '../src/redux/features/pulse/pulseSlice';
import { ReactionSummaryPill } from '../src/screens/mainScreens/familyPulse/ReactionSummaryPill';

const baseState = () => {
  const s0 = reducer(undefined, { type: '@@init' });
  return reducer(
    s0,
    fetchPulseHomeThunk.fulfilled(
      {
        latestAppreciation: {
          id: 'a1',
          reactions: { total: 1, counts: [{ reaction: 'FIRE', count: 1 }], mine: 'FIRE', memberIds: ['me'] },
        },
        latestMilestone: {
          id: 'm1',
          reactions: { total: 0, counts: [], mine: null, memberIds: [] },
        },
      } as any,
      'req'
    )
  );
};

describe('live pulse reactions (socket → redux)', () => {
  it('adds another member’s appreciation reaction and keeps my own reaction', () => {
    const next = reducer(
      baseState(),
      pulseReactionReceived({
        kind: 'appreciation',
        id: 'a1',
        actorMemberId: 'prince',
        myMemberId: 'me',
        reactions: {
          total: 2,
          counts: [
            { reaction: 'FIRE', count: 1 },
            { reaction: 'CLAP', count: 1 },
          ],
          memberIds: ['me', 'prince'],
        },
      })
    );
    const r = next.home!.latestAppreciation!.reactions;
    expect(r.total).toBe(2);
    expect(r.counts.map((c) => c.reaction)).toEqual(['FIRE', 'CLAP']);
    expect(r.mine).toBe('FIRE');
  });

  it('updates the milestone and ignores the echo of my own reaction', () => {
    const state = baseState();
    const mine = reducer(
      state,
      pulseReactionReceived({
        kind: 'milestone',
        id: 'm1',
        actorMemberId: 'me',
        myMemberId: 'me',
        reactions: { total: 1, counts: [{ reaction: 'CLAP', count: 1 }] },
      })
    );
    expect(mine).toBe(state);

    const theirs = reducer(
      state,
      pulseReactionReceived({
        kind: 'milestone',
        id: 'm1',
        actorMemberId: 'prince',
        myMemberId: 'me',
        reactions: { total: 1, counts: [{ reaction: 'CLAP', count: 1 }] },
      })
    );
    expect(theirs.home!.latestMilestone!.reactions.total).toBe(1);
    expect(theirs.home!.latestMilestone!.reactions.mine).toBeNull();
    // Untouched parts keep the same reference, so nothing else re-renders.
    expect(theirs.home!.latestAppreciation).toBe(state.home!.latestAppreciation);
  });
});

describe('ReactionSummaryPill', () => {
  it('shows the given reaction (Well done = thumbs-up), not a heart', async () => {
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <ReactionSummaryPill
          reactions={{ total: 2, counts: [{ reaction: 'CLAP', count: 2 }], mine: 'CLAP' }}
          onPress={() => {}}
        />
      );
    });
    const icons = r!.root.findAllByType(Feather).map((i) => i.props.name);
    expect(icons).toEqual(['thumbs-up']);
    expect(r!.root.findAllByType(Text).map((t) => t.props.children)).toContain(2);
  });

  it('shows React when nobody reacted yet', async () => {
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <ReactionSummaryPill reactions={{ total: 0, counts: [], mine: null }} onPress={() => {}} />
      );
    });
    expect(r!.root.findAllByType(Text).map((t) => t.props.children)).toContain('React');
  });
});
