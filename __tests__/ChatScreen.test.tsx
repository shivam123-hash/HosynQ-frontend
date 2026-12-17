import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import chatReducer from '../src/redux/features/chat/chatSlice';
import familyReducer from '../src/redux/features/family/familySlice';
import baseProfileReducer from '../src/redux/features/baseProfileSet/baseProfileSlice';
import tasksReducer from '../src/redux/features/tasks/tasksSlice';
import listsReducer from '../src/redux/features/lists/listsSlice';
import calendarReducer from '../src/redux/features/calendar/calendarSlice';
import apiClient from '../src/services/apiClient';
import nacl from 'tweetnacl';
import { base64ToBytes, bytesToBase64, utf8Decode } from '../src/services/justUsCrypto';
import chatServices from '../src/services/chatServices';
import {
  ChatsScreen,
  ChatConversationModal,
  ShareItemModal,
  QuickMessagesModal,
  SmartReactionsModal,
  ImageViewerModal,
  JustUsModal,
  EmptyChatScreen,
} from '../src/screens/mainScreens/chatScreen';

// Chat screens are now Redux + API driven. Mock the chat API layer and the
// Socket.IO bridge so each test feeds data through the real thunks/reducers.
jest.mock('../src/services/chatServices', () => ({
  __esModule: true,
  default: {
    getThreads: jest.fn(),
    getMessages: jest.fn(),
    markRead: jest.fn(),
    getQuickMessages: jest.fn(),
    searchMessages: jest.fn(),
    getTasksForShare: jest.fn(),
    getEventsForShare: jest.fn(),
    getListsForShare: jest.fn(),
    sendMessage: jest.fn(),
  },
}));

jest.mock('../src/redux/features/chat/chatSocketBridge', () => ({
  initChatSocketBridge: jest.fn(),
}));

const mockedChat = chatServices as jest.Mocked<typeof chatServices>;

const makeStore = () =>
  configureStore({
    reducer: combineReducers({
      chat: chatReducer,
      family: familyReducer,
      baseProfile: baseProfileReducer,
      tasks: tasksReducer,
      lists: listsReducer,
      calendar: calendarReducer,
    }),
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderWithProvider = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  const store = makeStore();
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>
          {element}
        </SafeAreaProvider>
      </Provider>
    );
  });
  // Flush pending thunk promises (mocked API responses)
  await ReactTestRenderer.act(async () => {
    await Promise.resolve();
  });
  return renderer!;
};

const sender = (memberId: string, fullName: string, avatarColor = '#253F2D') => ({
  memberId,
  fullName,
  avatarUrl: null,
  avatarColor,
});

const NOW = new Date();
const at = (minutesAgo: number) =>
  new Date(NOW.getTime() - minutesAgo * 60 * 1000).toISOString();

const messagesResponse = (messages: any[]) => ({
  success: true,
  myLastReadAt: null,
  messages,
  pagination: { limit: 30, hasMore: false, nextCursor: null },
});

beforeEach(() => {
  jest.clearAllMocks();
  // Any non-chat API call (e.g. family fetches) must never hit the network
  jest.spyOn(apiClient, 'get').mockRejectedValue(new Error('offline in tests'));
  jest.spyOn(apiClient, 'post').mockRejectedValue(new Error('offline in tests'));
  // Just Us key upload (PUT /chat/key)
  jest.spyOn(apiClient, 'put').mockResolvedValue({ data: { success: true } } as any);
  jest.spyOn(console, 'log').mockImplementation(() => {});

  mockedChat.getThreads.mockResolvedValue({
    success: true,
    familyChat: null as any,
    justUs: [],
    canStartJustUs: false,
  });
  mockedChat.getMessages.mockResolvedValue(messagesResponse([]) as any);
  mockedChat.markRead.mockResolvedValue({ success: true, lastReadAt: null } as any);
  mockedChat.getQuickMessages.mockResolvedValue({ success: true, quickMessages: [] });
  mockedChat.searchMessages.mockResolvedValue({ success: true, messages: [] } as any);
  mockedChat.getTasksForShare.mockResolvedValue({ success: true, tasks: [] });
  mockedChat.getEventsForShare.mockResolvedValue({ success: true, events: [] } as any);
  mockedChat.getListsForShare.mockResolvedValue({ success: true, lists: [] });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Chat Flow & Screens (CHT-01 through CHT-11)', () => {
  it('renders ChatsScreen (CHT-01) with threads, search, private pill, and shared items', async () => {
    const onProfilePress = jest.fn();
    const onNotificationsPress = jest.fn();

    mockedChat.getThreads.mockResolvedValue({
      success: true,
      familyChat: {
        id: 'thread-family',
        kind: 'FAMILY',
        title: 'Family chat',
        unreadCount: 2,
        lastReadAt: null,
        lastMessage: {
          id: 'm-last',
          kind: 'TEXT',
          sender: sender('anaya', 'Anaya'),
          text: 'Can someone pick me up after badminton?',
          createdAt: at(5),
          isMine: false,
        },
      },
      justUs: [
        {
          id: 'thread-ju',
          kind: 'JUST_US',
          unreadCount: 0,
          lastReadAt: null,
          partner: { memberId: 'rohan', fullName: 'Rohan' },
          lastMessage: {
            id: 'm-ju-last',
            kind: 'TEXT',
            sender: sender('rohan', 'Rohan'),
            text: null,
            ciphertext: 'Qm9va2VkIHRoZSB0YWJsZQ==',
            createdAt: at(10),
            isMine: false,
          },
        },
      ],
      canStartJustUs: true,
    });

    const renderer = await renderWithProvider(
      <ChatsScreen
        onProfilePress={onProfilePress}
        onNotificationsPress={onNotificationsPress}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(mockedChat.getThreads).toHaveBeenCalled();

    // Verify Title & Threads (threads now come from GET /chat/threads)
    expect(texts).toContain('Chats');
    expect(texts).toContain('Family chat');
    expect(texts).toContain('Just Us · Rohan');
    expect(texts).toContain('Private');

    // Verify Subtitles (Just Us previews are ciphertext, so shown as encrypted)
    expect(texts).toContain('Anaya: Can someone pick me up after badminton?');
    expect(texts).toContain('Encrypted message');
    expect(texts).toContain(2); // unread badge

    // Search bar is present
    const searchInput = renderer.root.findAll(
      (n) => n.props.placeholder === 'Search messages' && typeof n.type !== 'string'
    );
    expect(searchInput.length).toBeGreaterThan(0);

    // "Shared in Family chat" section was intentionally removed from ChatsScreen;
    // a Just Us thread exists, so the "start another" entry point is shown instead.
    expect(texts).not.toContain('Shared in Family chat');
    expect(texts).toContain('Start another Just Us chat');
  });

  it('renders ChatConversationModal (CHT-02) in populated state with message bubbles and image', async () => {
    const onClose = jest.fn();

    // Messages are fetched per thread (newest first) via GET /chat/threads/:id/messages
    const base = { threadId: 'thread-family', reactions: [] };
    mockedChat.getMessages.mockResolvedValue(
      messagesResponse([
        { ...base, id: 'm6', kind: 'TEXT', sender: sender('me', 'Priya'), isMine: true,
          text: 'I’ll ask Papa. He leaves office at 7.', createdAt: at(1) },
        { ...base, id: 'm5', kind: 'TEXT', sender: sender('anaya', 'Anaya'), isMine: false,
          text: 'Can someone pick me up after badminton? Done by 7:30', createdAt: at(2) },
        { ...base, id: 'm4', kind: 'TEXT', sender: sender('me', 'Priya'), isMine: true,
          text: 'Thanks! I’ll meet you at the gate.', createdAt: at(3) },
        { ...base, id: 'm3', kind: 'TEXT', sender: sender('rohan', 'Rohan'), isMine: false,
          text: 'I’ll be at the PTM by 2:55', createdAt: at(4) },
        { ...base, id: 'm2', kind: 'PHOTO', sender: sender('dadi', 'Dadi'), isMine: false,
          photoUrl: 'https://example.com/diyas.jpg',
          text: 'Diyas for tonight. Anaya, help me light them at 7?', createdAt: at(5) },
      ]) as any
    );

    const renderer = await renderWithProvider(
      <ChatConversationModal
        visible={true}
        onClose={onClose}
        threadId="thread-family"
        title="Family chat"
        memberCountText="5 members"
      />
    );

    expect(mockedChat.getMessages).toHaveBeenCalledWith('thread-family', 30);
    expect(mockedChat.markRead).toHaveBeenCalledWith('thread-family');

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Family chat');
    expect(texts).toContain('5 members');
    expect(texts).toContain('Dadi');
    expect(texts).toContain('Diyas for tonight. Anaya, help me light them at 7?');
    expect(texts).toContain('Rohan');
    expect(texts).toContain('I’ll be at the PTM by 2:55');
    expect(texts).toContain('Thanks! I’ll meet you at the gate.');
    expect(texts).toContain('Anaya');
    expect(texts).toContain('Can someone pick me up after badminton? Done by 7:30');
    expect(texts).toContain('I’ll ask Papa. He leaves office at 7.');
  });

  it('renders ChatConversationModal (CHT-04) with rich shared cards for lists, events and tasks', async () => {
    const onClose = jest.fn();

    // Shared items now arrive as ITEM messages with a server-built `card`
    const base = { threadId: 'thread-family', reactions: [] };
    mockedChat.getMessages.mockResolvedValue(
      messagesResponse([
        {
          ...base, id: 'c-3', kind: 'ITEM', sender: sender('rohan', 'Rohan'), isMine: false,
          text: null, createdAt: at(1), item: { type: 'TASK', id: 'task-1' },
          card: {
            type: 'TASK', available: true,
            task: {
              title: 'Pay school bus fee', dueOn: '2026-10-28', overdue: true, done: false,
              assignees: [{ fullName: 'Rohan' }],
            },
          },
        },
        {
          ...base, id: 'c-2', kind: 'ITEM', sender: sender('me', 'Priya'), isMine: true,
          text: null, createdAt: at(2), item: { type: 'EVENT', id: 'event-1' },
          card: {
            type: 'EVENT', available: true,
            event: {
              title: 'Aarav’s PTM', startsOn: '2026-11-06', startTime: '3:00 PM',
              location: 'St. Mary’s School',
            },
          },
        },
        {
          ...base, id: 'c-1', kind: 'ITEM', sender: sender('dadi', 'Dadi'), isMine: false,
          text: null, createdAt: at(3), item: { type: 'LIST', id: 'list-1' },
          card: {
            type: 'LIST', available: true,
            list: { name: 'Diwali shopping', doneCount: 6, totalCount: 14 },
          },
        },
      ]) as any
    );

    const renderer = await renderWithProvider(
      <ChatConversationModal
        visible={true}
        onClose={onClose}
        threadId="thread-family"
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    // Verify Cards
    expect(texts).toContain('LIST');
    expect(texts).toContain('Diwali shopping');
    expect(texts).toContain('Open list');

    // Event card CTA is now "View in calendar" (opens event detail in-chat)
    expect(texts).toContain('EVENT');
    expect(texts).toContain('Aarav’s PTM');
    expect(texts).toContain('View in calendar');

    // Task card CTA is now "View task" (opens task detail in-chat)
    expect(texts).toContain('TASK');
    expect(texts).toContain('Overdue');
    expect(texts).toContain('Pay school bus fee');
    expect(texts).toContain('View task');
  });

  it('renders ChatConversationModal (CHT-08) in empty state with concentric circles and starters', async () => {
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <ChatConversationModal
        visible={true}
        onClose={onClose}
        isEmpty={true}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Say hello to your family');
    expect(texts).toContain('Good morning, everyone!');
    expect(texts).toContain('What’s for dinner?');
    expect(texts).toContain('Who’s home tonight?');
  });

  it('renders EmptyChatScreen (CHT-08 · Empty chat) standalone screen with exact UI elements and callbacks', async () => {
    const onBack = jest.fn();
    const onOptionsPress = jest.fn();
    const onSendMessage = jest.fn();
    const onPlusPress = jest.fn();
    const onCameraPress = jest.fn();
    const onMicPress = jest.fn();

    const renderer = await renderWithProvider(
      <EmptyChatScreen
        onBack={onBack}
        onOptionsPress={onOptionsPress}
        onSendMessage={onSendMessage}
        onPlusPress={onPlusPress}
        onCameraPress={onCameraPress}
        onMicPress={onMicPress}
        title="Family chat"
        memberCountText="5 members"
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    // Verify Header
    expect(texts).toContain('Family chat');
    expect(texts).toContain('5 members');

    // Verify Title & Subtitle & Chips
    expect(texts).toContain('Say hello to your family');
    expect(texts).toContain('Good morning, everyone!');
    expect(texts).toContain('What’s for dinner?');
    expect(texts).toContain('Who’s home tonight?');

    // Test tapping a chip sends the message
    const chipButtons = renderer.root.findAllByType(TouchableOpacity).filter((btn) => {
      const btnTexts = btn.findAllByType(Text).map((t) => t.props.children).flat();
      return btnTexts.includes('Good morning, everyone!');
    });
    expect(chipButtons.length).toBeGreaterThan(0);
    await ReactTestRenderer.act(async () => {
      chipButtons[0].props.onPress();
    });
    expect(onSendMessage).toHaveBeenCalledWith('Good morning, everyone!');

    // Test back button
    const backBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (btn) => btn.props.accessibilityLabel === 'Back'
    );
    expect(backBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });
    expect(onBack).toHaveBeenCalled();

    // Test plus button
    const plusBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (btn) => btn.props.accessibilityLabel === 'Share options'
    );
    expect(plusBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      plusBtn?.props.onPress();
    });
    expect(onPlusPress).toHaveBeenCalled();

    // Test camera button
    const cameraBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (btn) => btn.props.accessibilityLabel === 'Camera'
    );
    expect(cameraBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      cameraBtn?.props.onPress();
    });
    expect(onCameraPress).toHaveBeenCalled();

    // Test mic button
    const micBtn = renderer.root.findAllByType(TouchableOpacity).find(
      (btn) => btn.props.accessibilityLabel === 'Voice message'
    );
    expect(micBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      micBtn?.props.onPress();
    });
    expect(onMicPress).toHaveBeenCalled();
  });

  it('renders ChatConversationModal (CHT-09) with offline banner and retry link', async () => {
    const onClose = jest.fn();
    mockedChat.getMessages.mockResolvedValue(messagesResponse([]) as any);
    // No HTTP response at all = the phone is offline.
    mockedChat.sendMessage.mockRejectedValueOnce(new Error('Network Error'));

    const renderer = await renderWithProvider(
      <ChatConversationModal visible={true} onClose={onClose} threadId="thread-family" />
    );

    const textsNow = () =>
      renderer.root
        .findAllByType(Text)
        .map((t) => t.props.children)
        .flat();

    // Type and send a message.
    const { TextInput } = require('react-native');
    const input = renderer.root.findByType(TextInput);
    await ReactTestRenderer.act(async () => {
      input.props.onChangeText('I’ll be home by 8:30. Keep mine warm please.');
    });
    await ReactTestRenderer.act(async () => {
      input.props.onSubmitEditing();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    // The bubble stays, marked "Not sent", with the offline banner on top.
    expect(textsNow()).toContain('I’ll be home by 8:30. Keep mine warm please.');
    expect(textsNow()).toContain('No internet. Messages will send when you’re back online.');
    expect(textsNow()).toContain('Not sent. ');
    expect(textsNow()).toContain('Tap to retry');

    // Retry re-sends the same message (same clientId) and clears the failure.
    const firstCall = mockedChat.sendMessage.mock.calls[0];
    mockedChat.sendMessage.mockResolvedValueOnce({
      message: {
        id: 'server-1',
        threadId: 'thread-family',
        clientId: (firstCall[1] as any).clientId,
        kind: 'TEXT',
        sender: sender('me', 'Priya'),
        isMine: true,
        text: 'I’ll be home by 8:30. Keep mine warm please.',
        reactions: [],
        createdAt: at(0),
      },
    } as any);
    const retry = renderer.root.findByProps({ accessibilityLabel: 'Message not sent. Tap to retry' });
    await ReactTestRenderer.act(async () => {
      retry.props.onPress();
    });
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    expect(mockedChat.sendMessage).toHaveBeenCalledTimes(2);
    expect((mockedChat.sendMessage.mock.calls[1][1] as any).clientId).toBe(
      (firstCall[1] as any).clientId
    );
    expect(textsNow()).not.toContain('Tap to retry');
    expect(textsNow()).not.toContain('No internet. Messages will send when you’re back online.');
  });

  it('renders ShareItemModal (CHT-03) and handles sharing items', async () => {
    const onClose = jest.fn();
    const onShareItem = jest.fn();

    // Shareable items are loaded from the API when the sheet opens
    mockedChat.getTasksForShare.mockResolvedValue({
      success: true,
      tasks: [{ id: 'task-1', title: 'Pay school bus fee', dueOn: '2026-10-28', assignees: [{ fullName: 'Rohan' }] }],
    });
    mockedChat.getEventsForShare.mockResolvedValue({
      success: true,
      events: [{ id: 'event-1', title: 'Aarav’s PTM', startsOn: '2026-11-06', startTime: '3:00 PM', location: 'St. Mary’s School' }],
    } as any);
    mockedChat.getListsForShare.mockResolvedValue({
      success: true,
      lists: [{ id: 'list-1', name: 'Diwali shopping', counts: { done: 6, total: 14 } }],
    });

    const renderer = await renderWithProvider(
      <ShareItemModal
        visible={true}
        onClose={onClose}
        onShareItem={onShareItem}
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Share in Family chat');
    expect(texts).toContain('Tasks');
    expect(texts).toContain('Events');
    expect(texts).toContain('Lists');

    // Sheet now opens on the Tasks tab; switch to Events
    expect(texts).toContain('Pay school bus fee');
    expect(texts).toContain('Share 1 task');
    const eventsTab = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.findAllByType(Text).some((t) => t.props.children === 'Events'));
    expect(eventsTab).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      eventsTab?.props.onPress();
    });

    texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();
    expect(texts).toContain('Aarav’s PTM');
    expect(texts).toContain('Share 1 event');

    const shareBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => {
        const textNodes = btn.findAllByType(Text);
        return textNodes.some((t) => t.props.children === 'Share 1 event');
      });

    expect(shareBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      shareBtn?.props.onPress();
    });

    expect(onShareItem).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'event-1', type: 'event', title: 'Aarav’s PTM' })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('renders QuickMessagesModal (CHT-05) and handles selection', async () => {
    const onClose = jest.fn();
    const onSelectQuickMessage = jest.fn();

    const renderer = await renderWithProvider(
      <QuickMessagesModal
        visible={true}
        onClose={onClose}
        onSelectQuickMessage={onSelectQuickMessage}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Quick messages');
    expect(texts).toContain('On my way');
    expect(texts).toContain('Running 10 minutes late');
    expect(texts).toContain('Reached safely');
    expect(texts).toContain('Can someone pick me up?');
    expect(texts).toContain('Call me when you’re free');
    expect(texts).toContain('Dinner’s ready');
    expect(texts).toContain('Edit quick messages');

    // Click "On my way"
    const onMyWayBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => {
        const textNodes = btn.findAllByType(Text);
        return textNodes.some((t) => t.props.children === 'On my way');
      });

    expect(onMyWayBtn).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      onMyWayBtn?.props.onPress();
    });

    expect(onSelectQuickMessage).toHaveBeenCalledWith('On my way');
  });

  it('renders SmartReactionsModal (CHT-06) with emoji bar, quick replies, and AI conversions', async () => {
    const onClose = jest.fn();
    const onSelectReaction = jest.fn();
    const onSelectQuickReply = jest.fn();
    const onTurnIntoTask = jest.fn();
    const onTurnIntoReminder = jest.fn();
    const onReply = jest.fn();

    const sampleMessage: any = {
      id: 'sm-1',
      senderName: 'Anaya',
      text: 'Can someone pick me up after badminton? Done by 7:30',
      timeText: '2:40 PM',
      isYou: false,
    };

    const renderer = await renderWithProvider(
      <SmartReactionsModal
        visible={true}
        message={sampleMessage}
        onClose={onClose}
        onSelectReaction={onSelectReaction}
        onSelectQuickReply={onSelectQuickReply}
        onTurnIntoTask={onTurnIntoTask}
        onTurnIntoReminder={onTurnIntoReminder}
        onReply={onReply}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Smart reactions');
    // Quick replies and "Turn into" sections were intentionally removed
    // (commits cb8c2d9, e1236c9); the sheet is now emoji bar + Reply / Copy.
    expect(texts).not.toContain('QUICK REPLIES');
    expect(texts).not.toContain('TURN INTO');
    ['❤️', '👍', '😊', '✅'].forEach((emoji) => expect(texts).toContain(emoji));
    expect(texts).toContain('Reply');
    expect(texts).toContain('Copy');

    // Tapping an emoji reacts and closes
    const heartBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.findAllByType(Text).some((t) => t.props.children === '❤️'));
    await ReactTestRenderer.act(async () => {
      heartBtn?.props.onPress();
    });
    expect(onSelectReaction).toHaveBeenCalledWith('❤️');
    expect(onClose).toHaveBeenCalled();

    // Reply passes the message back
    const replyBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.findAllByType(Text).some((t) => t.props.children === 'Reply'));
    await ReactTestRenderer.act(async () => {
      replyBtn?.props.onPress();
    });
    expect(onReply).toHaveBeenCalledWith(sampleMessage);
  });

  it('renders ImageViewerModal (CHT-07) with caption and action buttons', async () => {
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <ImageViewerModal
        visible={true}
        onClose={onClose}
        senderName="Dadi"
        timestamp="Today, 1:15 PM"
        caption="Diyas for tonight. Anaya, help me light them at 7?"
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Dadi');
    expect(texts).toContain('Today, 1:15 PM');
    expect(texts).toContain('Diyas for tonight. Anaya, help me light them at 7?');
    expect(texts).toContain('Save to Vault');
    expect(texts).toContain('Share');
    expect(texts).toContain('Reply');
    expect(texts).toContain('Save to phone');
  });

  it('renders JustUsModal (CHT-10) in available private conversation mode', async () => {
    const onClose = jest.fn();

    // Just Us messages are fetched for the thread (newest first)
    const base = { threadId: 'thread-ju', reactions: [] };
    const rohan = sender('rohan', 'Rohan');
    const me = sender('me', 'Priya');
    mockedChat.getMessages.mockResolvedValue(
      messagesResponse([
        { ...base, id: 'j4', kind: 'TEXT', sender: me, isMine: true,
          text: 'Perfect. I’ll ask Dadi to babysit.', createdAt: at(1) },
        { ...base, id: 'j3', kind: 'TEXT', sender: rohan, isMine: false,
          text: 'Booked the table for Saturday. Don’t tell the kids!', createdAt: at(2) },
        { ...base, id: 'j2', kind: 'TEXT', sender: me, isMine: true,
          text: 'Yes! Lonavala for the weekend?', createdAt: at(3) },
        { ...base, id: 'j1', kind: 'TEXT', sender: rohan, isMine: false,
          text: 'Anniversary is on the 21st. Should we plan something?', createdAt: at(4) },
      ]) as any
    );

    const renderer = await renderWithProvider(
      <JustUsModal
        visible={true}
        onClose={onClose}
        threadId="thread-ju"
        partner={{ memberId: 'rohan', fullName: 'Rohan' }}
        isAvailable={true}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Just Us');
    expect(mockedChat.getMessages).toHaveBeenCalledWith('thread-ju', 30);
    const headerSubtitles = renderer.root
      .findAllByType(Text)
      .map((t) => [].concat(t.props.children).join(''));
    expect(headerSubtitles).toContain('You and Rohan · Private');
    expect(texts).toContain('Private and encrypted. Children can’t see this chat, and it never appears in Pulse.');
    expect(texts).toContain('Anniversary is on the 21st. Should we plan something?');
    expect(texts).toContain('Yes! Lonavala for the weekend?');
    expect(texts).toContain('Booked the table for Saturday. Don’t tell the kids!');
    expect(texts).toContain('Perfect. I’ll ask Dadi to babysit.');
  });

  it('JustUsModal: lock button sends a quick message encrypted, shield opens an in-app sheet', async () => {
    mockedChat.getMessages.mockResolvedValue(messagesResponse([]) as any);
    mockedChat.sendMessage.mockResolvedValue({ success: true, message: null } as any);
    const rohanPhone = nacl.box.keyPair();
    const rohanKey = bytesToBase64(rohanPhone.publicKey);

    const renderer = await renderWithProvider(
      <JustUsModal
        visible={true}
        onClose={jest.fn()}
        threadId="thread-ju"
        partner={{ memberId: 'rohan', fullName: 'Rohan', publicKey: rohanKey }}
        isAvailable={true}
      />
    );
    const button = (label: string) =>
      renderer.root
        .findAllByType(TouchableOpacity)
        .find((b) => b.props.accessibilityLabel === label)!;
    const allTexts = () =>
      renderer.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

    // Left shield: an in-app sheet, not a native alert
    await ReactTestRenderer.act(async () => button('About Just Us').props.onPress());
    expect(allTexts()).toContain('Just Us is private');

    // Right lock: the quick messages list, same as Family chat
    await ReactTestRenderer.act(async () => button('Quick messages').props.onPress());
    const onMyWay = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) =>
        b.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === 'On my way')
      )!;
    expect(onMyWay).toBeTruthy();
    await ReactTestRenderer.act(async () => onMyWay.props.onPress());

    expect(mockedChat.sendMessage).toHaveBeenCalledTimes(1);
    const [threadId, payload] = mockedChat.sendMessage.mock.calls[0] as any[];
    expect(threadId).toBe('thread-ju');
    // Only the encrypted envelope goes to the server, never plain text
    expect(payload.text).toBeUndefined();
    expect(typeof payload.ciphertext).toBe('string');
    expect(payload.ciphertext).not.toContain('On my way');
    // ...and only Rohan's phone (or mine) can open it
    const env = JSON.parse(payload.ciphertext);
    const opened = nacl.box.open(
      base64ToBytes(env.c)!,
      base64ToBytes(env.n)!,
      base64ToBytes(env.s)!,
      rohanPhone.secretKey
    );
    expect(utf8Decode(opened!)).toBe('On my way');
  });

  it('JustUsModal: partner moved to a new phone — the message is sealed for the key the server has now', async () => {
    mockedChat.getMessages.mockResolvedValue(messagesResponse([]) as any);
    mockedChat.sendMessage.mockResolvedValue({ success: true, message: null } as any);
    const oldPhone = nacl.box.keyPair(); // logged out
    const newPhone = nacl.box.keyPair(); // signed in since
    mockedChat.getThreads.mockResolvedValue({
      success: true,
      familyChat: null,
      canStartJustUs: true,
      justUs: [
        {
          id: 'thread-ju',
          kind: 'JUST_US',
          partner: { memberId: 'rohan', fullName: 'Rohan', publicKey: bytesToBase64(newPhone.publicKey) },
        },
      ],
    } as any);

    const renderer = await renderWithProvider(
      <JustUsModal
        visible={true}
        onClose={jest.fn()}
        threadId="thread-ju"
        // What this phone loaded earlier: the old phone's key.
        partner={{ memberId: 'rohan', fullName: 'Rohan', publicKey: bytesToBase64(oldPhone.publicKey) }}
        isAvailable={true}
      />
    );
    const button = (label: string) =>
      renderer.root.findAllByType(TouchableOpacity).find((b) => b.props.accessibilityLabel === label)!;
    await ReactTestRenderer.act(async () => button('Quick messages').props.onPress());
    const onMyWay = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === 'On my way'))!;
    await ReactTestRenderer.act(async () => onMyWay.props.onPress());

    const env = JSON.parse((mockedChat.sendMessage.mock.calls[0] as any[])[1].ciphertext);
    const open = (kp: nacl.BoxKeyPair) =>
      nacl.box.open(base64ToBytes(env.c)!, base64ToBytes(env.n)!, base64ToBytes(env.s)!, kp.secretKey);
    expect(utf8Decode(open(newPhone)!)).toBe('On my way');
    expect(open(oldPhone)).toBeNull();
  });

  it('JustUsModal: does not send until the partner has a key', async () => {
    mockedChat.getMessages.mockResolvedValue(messagesResponse([]) as any);
    const renderer = await renderWithProvider(
      <JustUsModal
        visible={true}
        onClose={jest.fn()}
        threadId="thread-ju"
        partner={{ memberId: 'rohan', fullName: 'Rohan', publicKey: null }}
        isAvailable={true}
      />
    );
    const button = (label: string) =>
      renderer.root.findAllByType(TouchableOpacity).find((b) => b.props.accessibilityLabel === label)!;
    await ReactTestRenderer.act(async () => button('Quick messages').props.onPress());
    const onMyWay = renderer.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === 'On my way'))!;
    await ReactTestRenderer.act(async () => onMyWay.props.onPress());

    expect(mockedChat.sendMessage).not.toHaveBeenCalled();
    const all = renderer.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(all).toContain('Waiting for Rohan');
  });

  it('renders JustUsModal (CHT-11) in unavailable decision mode', async () => {
    const onClose = jest.fn();
    const onInvitePartner = jest.fn();
    const onHideJustUs = jest.fn();

    const renderer = await renderWithProvider(
      <JustUsModal
        visible={true}
        onClose={onClose}
        isAvailable={false}
        onInvitePartner={onInvitePartner}
        onHideJustUs={onHideJustUs}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((t) => t.props.children)
      .flat();

    expect(texts).toContain('Just Us');
    // Design-review "Needs decision" note was replaced by the shipped banner copy
    expect(texts).toContain('Private space for couples in the family. Children never see this chat.');
    expect(texts).toContain('Just Us is for couples');
    expect(texts).toContain('Invite your partner');
    expect(texts).toContain('Hide Just Us');

    const inviteBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.findAllByType(Text).some((t) => t.props.children === 'Invite your partner'));
    await ReactTestRenderer.act(async () => {
      inviteBtn?.props.onPress();
    });
    expect(onInvitePartner).toHaveBeenCalled();

    const hideBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((btn) => btn.findAllByType(Text).some((t) => t.props.children === 'Hide Just Us'));
    await ReactTestRenderer.act(async () => {
      hideBtn?.props.onPress();
    });
    expect(onHideJustUs).toHaveBeenCalled();
  });
});
