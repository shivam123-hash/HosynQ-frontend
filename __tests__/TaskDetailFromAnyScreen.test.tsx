import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import tasksServices from '../src/services/tasksServices';
import TaskDetailModal from '../src/screens/mainScreens/tasksScreen/components/TaskDetailModal';
import { mapApiTaskToUiTask } from '../src/screens/mainScreens/tasksScreen/taskMappers';
import {
  formatTimeTo12Hour,
  mapReminderFromBackend,
  mapReminderToBackend,
} from '../src/screens/mainScreens/tasksScreen/taskApiHelpers';
import { TaskItem } from '../src/screens/mainScreens/tasksScreen/types';

const TASK_ID = '33333333-3333-4333-8333-333333333333';

const apiTask: any = {
  id: TASK_ID,
  title: 'Pay electricity bill',
  status: 'PENDING',
  category: 'FINANCE',
  priority: 'HIGH',
  dueOn: '2030-01-15',
  dueTime: '18:00',
  repeat: 'EVERY_3_MONTHS',
  reminders: ['ONE_HOUR_BEFORE', 'MORNING_OF'],
  visibility: 'ADULTS_ONLY',
  notes: 'From the joint account',
  createdBy: { fullName: 'Shivam' },
  assignees: [{ memberId: 'm1', fullName: 'Rohan' }],
  comments: { count: 1, latest: [] },
  permissions: {},
  reminder: { canRemind: false, cooldownMinutesRemaining: 0, lastRemindedAt: null, lastRemindedBy: null, eligibleMemberIds: [] },
};

// What the Calendar used to hand over: a summary with made-up values.
const calendarSummary: TaskItem = {
  id: TASK_ID,
  title: 'Pay electricity bill',
  dueDate: 'Today',
  dueType: 'today',
  assignee: 'Rohan',
  assigneeInitial: 'R',
  category: 'household',
  priority: 'medium',
  isCompleted: false,
};

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const allText = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('Task detail opened from any screen', () => {
  let detailSpy: jest.SpyInstance;

  beforeEach(() => {
    detailSpy = jest
      .spyOn(tasksServices, 'getTask')
      .mockResolvedValue({ success: true, task: apiTask } as any);
  });

  afterEach(() => detailSpy.mockRestore());

  it('loads the full task itself when the opener passes no detail (Calendar, Home, Brief)', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            <TaskDetailModal
              visible={true}
              task={calendarSummary}
              onClose={jest.fn()}
              onToggleComplete={jest.fn()}
            />
          </SafeAreaProvider>
        </Provider>
      );
    });

    expect(detailSpy).toHaveBeenCalledWith(TASK_ID, expect.anything());
    const texts = allText(renderer);
    expect(texts).toContain('Finance');
    expect(texts).toContain('High priority');
    expect(texts).toContain('Every 3 months');
    expect(texts).toContain('Repeats every 3 months');
    expect(texts).not.toContain('Household');
    expect(texts.some((t) => t.includes('6:00 PM'))).toBe(true);
    expect(texts.some((t) => t.includes('ONE_HOUR_BEFORE'))).toBe(false);

    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('does not fetch again when the opener already loads the detail (Tasks, Chat)', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            <TaskDetailModal
              visible={true}
              task={calendarSummary}
              liveTaskDetail={null}
              onClose={jest.fn()}
              onToggleComplete={jest.fn()}
            />
          </SafeAreaProvider>
        </Provider>
      );
    });
    expect(detailSpy).not.toHaveBeenCalled();
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('mapApiTaskToUiTask', () => {
  it('turns backend values into what the screens show', () => {
    const ui = mapApiTaskToUiTask(apiTask);
    expect(ui.category).toBe('finance');
    expect(ui.categoryLabel).toBe('Finance');
    expect(ui.priority).toBe('high');
    expect(ui.priorityLabel).toBe('High priority');
    expect(ui.repeat).toBe('Every 3 months');
    expect(ui.dueTime).toBe('6:00 PM');
    expect(ui.dueOn).toBe('2030-01-15');
    expect(ui.dueFormatted).toContain('by 6:00 PM');
    expect(ui.reminders).toBe('1 hour before, On the morning it’s due (9:00 AM)');
  });
});

describe('time and reminder helpers', () => {
  it.each([
    ['18:00', '6:00 PM'],
    ['00:30', '12:30 AM'],
    ['12:05', '12:05 PM'],
    ['6:00 PM', '6:00 PM'],
  ])('formatTimeTo12Hour(%s) = %s', (input, out) => {
    expect(formatTimeTo12Hour(input)).toBe(out);
  });

  it('maps every reminder label back to its own enum (morning is not "at due")', () => {
    for (const value of ['AT_DUE', 'ONE_HOUR_BEFORE', 'MORNING_OF', 'ONE_DAY_BEFORE', 'ONE_WEEK_BEFORE']) {
      expect(mapReminderToBackend(mapReminderFromBackend(value))).toBe(value);
    }
  });
});
