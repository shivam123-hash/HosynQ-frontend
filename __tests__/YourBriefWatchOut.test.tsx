import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockReminderModal = jest.fn((_props: any) => null);
jest.mock('../src/screens/mainScreens/needsAttentionScreen/ReminderDetailModal', () => ({
  __esModule: true,
  default: (props: any) => mockReminderModal(props),
}));

import briefReducer, { localDateKey } from '../src/redux/features/home/briefSlice';
import YourBriefScreen from '../src/screens/mainScreens/yourBriefScreen/YourBriefScreen';

const TASK_ID = '11111111-1111-4111-8111-111111111111';
const DOC_ID = '22222222-2222-4222-8222-222222222222';
const VAULT_ID = '33333333-3333-4333-8333-333333333333';
const REMINDER_ID = '44444444-4444-4444-8444-444444444444';
const OWNER = '55555555-5555-4555-8555-555555555555';

// GET /home/brief?period=TODAY → watchOutFor, as the backend sends it.
const todayPayload = {
  success: true,
  period: 'TODAY',
  text: 'Your passport expired.',
  range: { from: '2026-12-10', to: '2026-12-10' },
  events: [],
  dueToday: [],
  basedOn: { tasks: 1, events: 0 },
  watchOutFor: [
    { key: `LIFE_PROFILE:${DOC_ID}:expiresOn`, source: 'LIFE_PROFILE', id: DOC_ID, title: "Mehak's passport", group: 'PASSPORT', daysLeft: -3, people: [{ memberId: OWNER, fullName: 'Mehak' }] },
    { key: `TASK:${TASK_ID}`, source: 'TASK', id: TASK_ID, title: 'Pay school fees', group: 'FINANCE', daysLeft: -1, people: [] },
    { key: 'IMPORTANT_DATE:anniv-1', source: 'IMPORTANT_DATE', id: 'anniv-1', title: 'My anniversary', group: 'ANNIVERSARY', daysLeft: 1, people: [] },
    { key: `REMINDER:${REMINDER_ID}`, source: 'REMINDER', id: REMINDER_ID, title: 'Call the plumber', group: null, daysLeft: 0, people: [] },
    { key: `VAULT:${VAULT_ID}:dueOn`, source: 'VAULT', id: VAULT_ID, title: 'Electricity bill', group: 'UTILITIES', daysLeft: 2, people: [] },
  ],
};

const entry = (payload: any) => ({ payload, fetchedAt: Date.now(), dateKey: localDateKey(), stale: false });

const makeStore = (periods: any = { TODAY: entry(todayPayload) }) =>
  configureStore({
    reducer: { brief: briefReducer },
    preloadedState: { brief: { periods, inFlight: {}, failed: {} } },
  } as any);

const render = async (props: any) => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <Provider store={props.store || makeStore()}>
        <SafeAreaProvider
          initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
        >
          <YourBriefScreen initialTimeframe="today" {...props} />
        </SafeAreaProvider>
      </Provider>,
    );
  });
  return r;
};

const pressRow = async (r: ReactTestRenderer.ReactTestRenderer, title: string) => {
  const row = r.root
    .findAll((n) => typeof n.props.onPress === 'function' && n.findAll((c) => c.type === Text && c.props.children === title).length > 0)
    .pop()!;
  await ReactTestRenderer.act(async () => row.props.onPress());
};

describe('Your brief · Watch out for opens each item where it lives', () => {
  beforeEach(() => mockReminderModal.mockClear());

  it('a Life Profile document opens on its Vault detail, with its owner', async () => {
    const onOpenVaultItem = jest.fn();
    const onSelectTask = jest.fn();
    const r = await render({ onOpenVaultItem, onSelectTask });
    await pressRow(r, "Mehak's passport");
    expect(onOpenVaultItem).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'LIFE_PROFILE', id: DOC_ID, group: 'PASSPORT', memberId: OWNER }),
    );
    expect(onSelectTask).not.toHaveBeenCalled();
  });

  it('a Vault item opens on its Vault detail', async () => {
    const onOpenVaultItem = jest.fn();
    const r = await render({ onOpenVaultItem });
    await pressRow(r, 'Electricity bill');
    expect(onOpenVaultItem).toHaveBeenCalledWith(expect.objectContaining({ source: 'VAULT', id: VAULT_ID }));
  });

  it('an anniversary opens the calendar, not a task', async () => {
    const onOpenCalendar = jest.fn();
    const onSelectTask = jest.fn();
    const r = await render({ onOpenCalendar, onSelectTask });
    await pressRow(r, 'My anniversary');
    expect(onOpenCalendar).toHaveBeenCalledTimes(1);
    expect(onSelectTask).not.toHaveBeenCalled();
  });

  it('a reminder opens the reminder detail', async () => {
    const onSelectTask = jest.fn();
    const r = await render({ onSelectTask });
    await pressRow(r, 'Call the plumber');
    expect(mockReminderModal).toHaveBeenLastCalledWith(expect.objectContaining({ visible: true, reminderId: REMINDER_ID }));
    expect(onSelectTask).not.toHaveBeenCalled();
  });

  it('a task still opens the task detail with its own id', async () => {
    const onSelectTask = jest.fn();
    const r = await render({ onSelectTask });
    await pressRow(r, 'Pay school fees');
    expect(onSelectTask).toHaveBeenCalledWith(expect.objectContaining({ id: TASK_ID, title: 'Pay school fees' }));
  });

  it('says when each one is due', async () => {
    const r = await render({});
    const texts = r.root.findAllByType(Text).map((n) => String(n.props.children));
    expect(texts).toEqual(expect.arrayContaining(['Expired 3 days ago', 'Overdue by 1 day', 'Tomorrow', 'Today', 'In 2 days']));
  });

  it('keeps the header title on one line', async () => {
    const r = await render({});
    const title = r.root.findAll((n) => n.type === Text && n.props.children === 'Your brief')[0];
    expect(title.props.numberOfLines).toBe(1);
  });
});

const dayKey = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('Your brief · Week and Month read what the backend sends', () => {
  const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.findAllByType(Text).map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')));

  // GET /home/brief?period=WEEK
  const weekPayload = {
    success: true,
    period: 'WEEK',
    text: 'A busy week.',
    range: { from: dayKey(0), to: dayKey(6) },
    dayByDay: Array.from({ length: 7 }, (_, i) => ({ date: dayKey(i), events: i === 1 ? 1 : 0, tasks: i === 1 ? 2 : 0 })),
    whoIsDoingWhat: [{ memberId: OWNER, fullName: 'Mehak Thakur', avatarColor: '#123456', tasks: 2 }],
    comingUp: [
      { type: 'IMPORTANT_DATE', key: 'anniv-1', kind: 'ANNIVERSARY', title: 'My anniversary', on: dayKey(1), person: null },
      { type: 'TASK', id: TASK_ID, title: 'Pay school fees', on: dayKey(2), assignees: [{ memberId: OWNER, fullName: 'Mehak Thakur' }] },
    ],
    basedOn: { tasks: 2, events: 1 },
  };

  // GET /home/brief?period=MONTH
  const monthPayload = {
    success: true,
    period: 'MONTH',
    text: 'You got 4 things done.',
    range: { from: '2026-12-01', to: '2026-12-31' },
    tasksDone: { count: 4, previousMonth: 1, change: 3 },
    events: 2,
    datesDue: 1,
    whoGotThingsDone: [{ memberId: OWNER, fullName: 'Mehak Thakur', done: 4 }],
    nextMonth: {
      from: '2027-01-01',
      to: '2027-01-31',
      items: [{ type: 'LIFE_PROFILE', id: DOC_ID, group: 'PASSPORT', title: "Mehak's passport", on: '2027-01-15', memberId: OWNER }],
    },
    basedOn: { tasks: 4, events: 2 },
  };

  it('Week shows the day-by-day load, who is doing what, and the anniversary coming up', async () => {
    const onOpenCalendar = jest.fn();
    const onSelectTask = jest.fn();
    const r = await render({
      initialTimeframe: 'week',
      store: makeStore({ WEEK: entry(weekPayload) }),
      onOpenCalendar,
      onSelectTask,
    });
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Mehak Thakur', '2 tasks', 'My anniversary', 'Tomorrow', 'Pay school fees']));
    expect(all).not.toContain('No activity recorded for this week.');
    // Tomorrow's bar carries 2 tasks + 1 event.
    expect(all).toContain('3');

    await pressRow(r, 'My anniversary');
    expect(onOpenCalendar).toHaveBeenCalledTimes(1);
    await pressRow(r, 'Pay school fees');
    expect(onSelectTask).toHaveBeenCalledWith(expect.objectContaining({ id: TASK_ID }));
  });

  it('Month shows its stats, who got things done and next month by name', async () => {
    const onOpenVaultItem = jest.fn();
    const r = await render({
      initialTimeframe: 'month',
      store: makeStore({ MONTH: entry(monthPayload) }),
      onOpenVaultItem,
    });
    const all = texts(r);
    expect(all).toEqual(
      expect.arrayContaining(['4', 'Tasks done', '+3 vs last month', '2', 'Events', '1', 'Due this month', '4 done', 'Coming in January', "Mehak's passport", 'December 2026']),
    );
    expect(all).not.toContain('No monthly statistics available yet.');
    expect(all).not.toContain('Coming in November');

    await pressRow(r, "Mehak's passport");
    expect(onOpenVaultItem).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'LIFE_PROFILE', id: DOC_ID, memberId: OWNER }),
    );
  });
});

describe('Your brief · suggestions are read-only, no "How this brief was made", smooth tabs', () => {
  const allTexts = (r: ReactTestRenderer.ReactTestRenderer) =>
    r.root.findAllByType(Text).map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));

  const withSuggestion = (payload: any) => ({
    ...payload,
    suggestions: [
      {
        key: 'RENEW:LIFE_PROFILE:x:2026-12-20',
        text: "Mehak's passport is up for renewal in 9 days. Add a task to renew it?",
        proposal: { kind: 'TASK', title: "Renew Mehak's passport", date: '2026-12-11', memberIds: [OWNER] },
      },
    ],
  });

  it.each([
    ['today', 'TODAY', 'Suggested for today'],
    ['week', 'WEEK', 'Suggested this week'],
    ['month', 'MONTH', 'Suggested this month'],
  ])('%s shows the backend suggestion text without Confirm / Edit / Ignore', async (tf, period, heading) => {
    const base = period === 'TODAY' ? todayPayload : { success: true, period, range: { from: '2026-12-01', to: '2026-12-31' } };
    const r = await render({
      initialTimeframe: tf,
      store: makeStore({ [period]: entry(withSuggestion(base)) }),
    });
    const all = allTexts(r);
    expect(all).toContain(heading);
    expect(all).toContain("Mehak's passport is up for renewal in 9 days. Add a task to renew it?");
    expect(all).not.toContain('Confirm');
    expect(all).not.toContain('Edit');
    expect(all).not.toContain('Ignore');
    expect(all.join(' ')).not.toMatch(/How this brief was made/i);
  });

  it('switching tabs moves the selection (sliding pill selector)', async () => {
    const r = await render({
      store: makeStore({ TODAY: entry(todayPayload), WEEK: entry({ success: true, period: 'WEEK', range: { from: '2026-12-10', to: '2026-12-16' } }) }),
    });
    const tab = (label: string) =>
      r.root.findAll((n) => n.props.accessibilityLabel === `${label} tab` && typeof n.props.onPress === 'function')[0];
    expect(tab('Today').props.accessibilityState).toEqual({ selected: true });
    await ReactTestRenderer.act(async () => tab('Week').props.onPress());
    expect(tab('Week').props.accessibilityState).toEqual({ selected: true });
    expect(tab('Today').props.accessibilityState).toEqual({ selected: false });
    expect(allTexts(r)).toContain('10 Dec – 16 Dec');
  });
});

describe('Your brief · Mark as done on a task opened from Watch out for', () => {
  it('completes it on the server and drops it from Watch out for', async () => {
    const tasksServices = require('../src/services/tasksServices').default;
    const homeServices = require('../src/services/homeServices').default;
    const completeSpy = jest
      .spyOn(tasksServices, 'completeTask')
      .mockResolvedValue({ success: true } as any);
    const briefSpy = jest
      .spyOn(homeServices, 'getHomeBrief')
      .mockResolvedValue({ ...todayPayload, watchOutFor: todayPayload.watchOutFor.filter((w) => w.source !== 'TASK') } as any);
    const { TaskDetailModal } = require('../src/screens/mainScreens/tasksScreen/components');

    const r = await render({});
    await pressRow(r, 'Pay school fees');
    const modal = r.root.findByType(TaskDetailModal);
    expect(modal.props.task.id).toBe(TASK_ID);

    await ReactTestRenderer.act(async () => {
      await modal.props.onToggleComplete(modal.props.task);
    });

    expect(completeSpy).toHaveBeenCalledWith(TASK_ID, expect.any(String));
    expect(briefSpy).toHaveBeenCalled();
    expect(r.root.findAll((n) => n.type === Text && n.props.children === 'Pay school fees')).toHaveLength(0);
    completeSpy.mockRestore();
    briefSpy.mockRestore();
  });
});
