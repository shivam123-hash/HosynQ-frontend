import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import {
  fetchHomePageThunk,
  resetHomeFeed,
} from '../src/redux/features/home/homeSlice';
import HomeScreen from '../src/screens/mainScreens/homeScreen/HomeScreen';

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

describe('HomeScreen · Needs Attention Card Source Navigation', () => {
  let activeRenderer: ReactTestRenderer.ReactTestRenderer | null = null;

  const renderHome = async (onOpenCalendar?: jest.Mock) => {
    await ReactTestRenderer.act(async () => {
      activeRenderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            <HomeScreen onOpenCalendar={onOpenCalendar} />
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
    store.dispatch(resetHomeFeed());
  });

  it('preserves source from Home API NEEDS_ATTENTION and routes IMPORTANT_DATE -> Calendar, REMINDER -> Reminder modal, TASK -> Task modal', async () => {
    store.dispatch(
      fetchHomePageThunk.fulfilled(
        {
          success: true,
          today: '2026-12-02',
          sections: [
            {
              type: 'NEEDS_ATTENTION',
              data: {
                withinDays: 7,
                total: 3,
                overdue: 0,
                items: [
                  {
                    key: 'IMPORTANT_DATE:imp-1',
                    source: 'IMPORTANT_DATE',
                    id: 'imp-1',
                    title: "Rupesh Sharma's birthday",
                    group: null,
                    on: '2026-12-02',
                    time: null,
                    daysLeft: 0,
                    amount: null,
                    people: [],
                    section: 'IMPORTANT_DATES',
                  },
                  {
                    key: 'REMINDER:rem-1',
                    source: 'REMINDER',
                    id: 'rem-1',
                    title: 'Bdksdbksns',
                    group: null,
                    on: '2026-12-02',
                    time: '16:30',
                    daysLeft: 0,
                    amount: null,
                    people: [],
                    section: 'DUE_SOON',
                  },
                  {
                    key: 'TASK:task-1',
                    source: 'TASK',
                    id: 'task-1',
                    title: 'Market talke vegetables',
                    group: 'HOUSEHOLD',
                    on: '2026-12-02',
                    time: null,
                    daysLeft: 0,
                    amount: null,
                    people: [],
                    section: 'DUE_SOON',
                  },
                ],
              },
            },
          ],
          pagination: { limit: 7, hasMore: false, nextCursor: null },
        },
        'req-home-na-1',
        { query: {} }
      )
    );

    const onOpenCalendar = jest.fn();
    const renderer = await renderHome(onOpenCalendar);

    const buttons = renderer.root.findAllByType(TouchableOpacity);
    const findCardByTitle = (title: string) =>
      buttons.find((b) => {
        try {
          return b.findAllByType(Text).some((t) => {
            const c = t.props.children;
            return (Array.isArray(c) ? c.join('') : String(c || '')) === title;
          });
        } catch {
          return false;
        }
      });

    // 1. Tap IMPORTANT_DATE -> should open Calendar (NOT Task detail)
    const birthdayCard = findCardByTitle("Rupesh Sharma's birthday");
    expect(birthdayCard).toBeDefined();
    await ReactTestRenderer.act(async () => {
      birthdayCard?.props.onPress();
    });
    expect(onOpenCalendar).toHaveBeenCalledTimes(1);

    // 2. Tap REMINDER -> should open Reminder detail modal (NOT Task detail)
    const reminderCard = findCardByTitle('Bdksdbksns');
    expect(reminderCard).toBeDefined();
    await ReactTestRenderer.act(async () => {
      reminderCard?.props.onPress();
    });
    const textsAfterReminder = getAllTexts(renderer);
    expect(textsAfterReminder).toContain('Reminder');

    // 3. Tap TASK -> should open Task detail modal
    const taskCard = findCardByTitle('Market talke vegetables');
    expect(taskCard).toBeDefined();
    await ReactTestRenderer.act(async () => {
      taskCard?.props.onPress();
    });
    expect(getAllTexts(renderer)).toContain('Mark as done');
  });
});
