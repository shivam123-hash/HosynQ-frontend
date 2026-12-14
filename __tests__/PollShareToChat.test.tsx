import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/services/chatServices', () => {
  const actual = jest.requireActual('../src/services/chatServices');
  return {
    __esModule: true,
    ...actual,
    default: {
      ...actual.default,
      getThreads: jest.fn(() =>
        Promise.resolve({ familyChat: { id: 'family-thread' }, justUs: [], canStartJustUs: false })
      ),
      sendMessage: jest.fn((threadId: string, payload: any) =>
        Promise.resolve({ success: true, message: { id: 'm1', threadId, kind: 'ITEM', item: { type: payload.itemType, id: payload.itemId }, reactions: [] } })
      ),
      getTasksForShare: jest.fn(() => Promise.resolve({ tasks: [] })),
      getEventsForShare: jest.fn(() => Promise.resolve({ events: [] })),
      getListsForShare: jest.fn(() => Promise.resolve({ lists: [] })),
    },
  };
});

jest.mock('../src/services/pulseServices', () => {
  const actual = jest.requireActual('../src/services/pulseServices');
  return {
    __esModule: true,
    ...actual,
    default: {
      ...actual.default,
      listPolls: jest.fn(({ status }: any) =>
        Promise.resolve({
          success: true,
          nextCursor: null,
          polls:
            status === 'CLOSED'
              ? [{ id: 'p2', question: 'Old poll', status: 'CLOSED', voterCount: 5, eligibleCount: 5 }]
              : [{ id: 'p1', question: 'Pizza or pasta?', status: 'ACTIVE', voterCount: 2, eligibleCount: 5 }],
        })
      ),
    },
  };
});

import chatServices from '../src/services/chatServices';
import chatReducer, { sharePollToFamilyChat } from '../src/redux/features/chat/chatSlice';
import { store } from '../src/redux/store';
import ShareItemModal, { formatShareDate } from '../src/screens/mainScreens/chatScreen/ShareItemModal';

describe('share a poll into Family chat', () => {
  it('finds the Family chat thread and posts itemType POLL with the poll id', async () => {
    const testStore = configureStore({ reducer: { chat: chatReducer } });
    const res = await testStore.dispatch(sharePollToFamilyChat({ pollId: 'poll-1' }) as any);

    expect(sharePollToFamilyChat.fulfilled.match(res)).toBe(true);
    expect(chatServices.getThreads).toHaveBeenCalled();
    const [threadId, payload] = (chatServices.sendMessage as jest.Mock).mock.calls[0];
    expect(threadId).toBe('family-thread');
    expect(payload).toMatchObject({ itemType: 'POLL', itemId: 'poll-1' });
    expect(typeof payload.clientId).toBe('string');
    expect(payload.text).toBeUndefined();
  });
});

describe('ShareItemModal', () => {
  it('formats due dates as a day, not a raw ISO string', () => {
    const year = new Date().getFullYear();
    expect(formatShareDate(`${year}-12-14T00:00:00.000Z`)).toMatch(/^[A-Z][a-z]{2}, Dec 14$/);
    expect(formatShareDate('2031-04-10')).toBe('Thu, Apr 10, 2031');
  });

  it('has a Polls tab that lists active and closed polls, in a fixed-height list', async () => {
    const onShare = jest.fn();
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 0, left: 0, right: 0, bottom: 0 },
            }}
          >
            <ShareItemModal visible onClose={() => {}} onShareItem={onShare} />
          </SafeAreaProvider>
        </Provider>
      );
    });

    const listStyle = [r!.root.findByType(ScrollView).props.style].flat();
    expect(listStyle.some((st: any) => typeof st?.height === 'number')).toBe(true);

    const tab = r!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.findAllByType(Text).some((t) => t.props.children === 'Polls'))!;
    await ReactTestRenderer.act(async () => tab.props.onPress());

    const texts = r!.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Pizza or pasta?');
    expect(texts).toContain('Active · 2 of 5 voted');
    expect(texts).toContain('Closed · 5 of 5 voted');

    const shareBtn = r!.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.findAllByType(Text).some((t) => t.props.children === 'Share 1 poll'))!;
    await ReactTestRenderer.act(async () => shareBtn.props.onPress());
    expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', type: 'poll' }));
  });
});
