import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: {
    put: jest.fn(() => Promise.resolve({ data: { success: true, moods: { members: [] } } })),
    delete: jest.fn(),
    get: jest.fn(),
    post: jest.fn(),
  },
}));

import apiClient from '../src/services/apiClient';
import pulseServices from '../src/services/pulseServices';
import { TodayMoodModal } from '../src/screens/mainScreens/familyPulse/TodayMoodModal';
import { FamilyMemberPulse } from '../src/screens/mainScreens/familyPulse/types';

const kid: FamilyMemberPulse = {
  id: 'kid',
  name: 'Aarav',
  displayName: 'Aarav',
  initial: 'A',
  bgColor: '#000',
  textColor: '#fff',
  mood: { type: 'okay', label: 'Okay', note: 'Sleepy' },
};
const me = { ...kid, id: 'me', name: 'Priya', isYou: true, mood: undefined };

const insets = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const render = (props: Partial<React.ComponentProps<typeof TodayMoodModal>>) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={insets}>
        <TodayMoodModal visible asModal={false} onClose={jest.fn()} onSelectMood={jest.fn()} {...props} />
      </SafeAreaProvider>
    );
  });
  return tree;
};
const texts = (tree: ReactTestRenderer.ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const press = (tree: ReactTestRenderer.ReactTestRenderer, label: RegExp) => {
  const btn = tree.root
    .findAllByType(TouchableOpacity)
    .find((b) => label.test(b.props.accessibilityLabel || ''));
  if (!btn) throw new Error(`no button ${label}`);
  act(() => btn.props.onPress());
};

describe('mood for a dependent child', () => {
  it('service sends memberId only for a child', async () => {
    await pulseServices.setTodayMood({ mood: 'HAPPY', note: 'Hi', memberId: 'kid' });
    await pulseServices.setTodayMood({ mood: 'HAPPY', note: '' });
    const calls = (apiClient.put as jest.Mock).mock.calls;
    expect(calls[0][1]).toEqual({ mood: 'HAPPY', note: 'Hi', memberId: 'kid' });
    expect(calls[1][1]).toEqual({ mood: 'HAPPY', note: '' });
  });

  it('without children it opens straight on my own mood', () => {
    const tree = render({});
    expect(texts(tree)).toContain('How are you today?');
  });

  it('with children it asks whose mood first, then sets the child’s with memberId', () => {
    const onSelectMood = jest.fn();
    const tree = render({ actors: [kid], myMember: me, onSelectMood });
    expect(texts(tree)).toContain('Whose mood?');
    expect(texts(tree).join('|')).toContain('Okay · “Sleepy”');

    press(tree, /Aarav/);
    expect(texts(tree)).toContain('How is Aarav today?');

    const great = tree.root
      .findAllByType(TouchableOpacity)
      .find((b) => /great/i.test(b.props.accessibilityLabel || '') || texts({ root: b } as any).some((t) => /Great/.test(t)));
    expect(great).toBeTruthy();
    act(() => great!.props.onPress());
    expect(onSelectMood).toHaveBeenCalledWith('great', 'Sleepy', 'kid');
  });

  it('opens directly on a child when tapped from the moods row', () => {
    const tree = render({ actors: [kid], myMember: me, initialActorId: 'kid' });
    expect(texts(tree)).toContain('How is Aarav today?');
  });
});
