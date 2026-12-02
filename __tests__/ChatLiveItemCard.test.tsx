import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import {
  fetchChatMessages,
  setActiveThreadId,
  socketMessageReceived,
} from '../src/redux/features/chat/chatSlice';
import ChatConversationModal from '../src/screens/mainScreens/chatScreen/ChatConversationModal';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const getAllTexts = (renderer: ReactTestRenderer.ReactTestRenderer): string =>
  renderer.root
    .findAllByType(Text)
    .map((n) => {
      const ch = n.props.children;
      if (Array.isArray(ch)) return ch.join('');
      return ch !== undefined && ch !== null ? String(ch) : '';
    })
    .join(' | ');

describe('ChatConversationModal · Live Socket Shared Item Card', () => {
  const THREAD_ID = 'thread-fam-live-1';
  let activeRenderer: ReactTestRenderer.ReactTestRenderer | null = null;

  const renderModal = async () => {
    await ReactTestRenderer.act(async () => {
      activeRenderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            <ChatConversationModal
              visible={true}
              threadId={THREAD_ID}
              onClose={jest.fn()}
            />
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
    store.dispatch(setActiveThreadId(null));
  });

  it('renders loading placeholder instead of empty round bubble when socket ITEM lacks card, then shows full task card once hydrated', async () => {
    const renderer = await renderModal();

    await ReactTestRenderer.act(async () => {
      store.dispatch(
        socketMessageReceived({
          id: 'msg-live-1',
          threadId: THREAD_ID,
          clientId: 'client-live-1',
          kind: 'ITEM',
          sender: { memberId: 'mem-rupesh', fullName: 'Rupesh Sharma' },
          text: null,
          item: { type: 'TASK', id: 'task-101' },
          reactions: [],
          createdAt: new Date().toISOString(),
          isMine: false,
        })
      );
    });

    const beforeHydration = getAllTexts(renderer);
    expect(beforeHydration).toContain('Loading shared task...');
    expect(beforeHydration).not.toContain('This shared item is no longer available.');

    await ReactTestRenderer.act(async () => {
      store.dispatch(
        fetchChatMessages.fulfilled(
          {
            threadId: THREAD_ID,
            response: {
              success: true,
              myLastReadAt: null,
              messages: [
                {
                  id: 'msg-live-1',
                  threadId: THREAD_ID,
                  clientId: 'client-live-1',
                  kind: 'ITEM',
                  sender: { memberId: 'mem-rupesh', fullName: 'Rupesh Sharma' },
                  text: null,
                  item: { type: 'TASK', id: 'task-101' },
                  card: {
                    type: 'TASK',
                    available: true,
                    task: {
                      id: 'task-101',
                      title: 'Market talke vegetables',
                      dueOn: '2026-12-02',
                      done: false,
                      overdue: false,
                      assignees: [{ memberId: 'mem-shiva', fullName: 'Shiva Sharma' }],
                    },
                  },
                  reactions: [],
                  createdAt: new Date().toISOString(),
                  isMine: false,
                },
              ],
              pagination: {
                limit: 30,
                hasMore: false,
                nextCursor: null,
              },
            },
          },
          'req-hydrate-1',
          { threadId: THREAD_ID }
        )
      );
    });

    const afterHydration = getAllTexts(renderer);
    expect(afterHydration).toContain('Market talke vegetables');
    expect(afterHydration).toContain('View task');
  });
});
