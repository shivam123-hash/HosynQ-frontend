import calendarReducer, {
  CALENDAR_MAX_AGE_MS,
  calendarDayKey,
  calendarRangeKey,
  cancelEventThunk,
  createEventThunk,
  fetchCalendarFeedThunk,
  shouldFetchCalendarRange,
  type CalendarRangeEntry,
} from '../src/redux/features/calendar/calendarSlice';
import { completeTaskThunk, fetchTasksByStatusThunk } from '../src/redux/features/tasks/tasksSlice';
import { monthFeedParams } from '../src/screens/mainScreens/calendarScreen/calendarApiHelpers';

const december = { ...monthFeedParams(2026, 11) };
const today = { from: '2026-12-07', to: '2026-12-07', show: ['EVENTS'] as ('EVENTS' | 'TASKS')[] };
const feed = (events: any[]) => ({ events, tasks: [], appliedFilters: null } as any);
const load = (state: any, params: any, events: any[]) =>
  calendarReducer(state, fetchCalendarFeedThunk.fulfilled(feed(events), 'r', params));

const entry = (overrides: Partial<CalendarRangeEntry> = {}): CalendarRangeEntry => ({
  events: [],
  tasks: [],
  appliedFilters: null,
  fetchedAt: Date.now(),
  dateKey: calendarDayKey(),
  stale: false,
  ...overrides,
});

describe('Calendar per-range cache', () => {
  it('month range is the month plus a week each side', () => {
    expect(december).toEqual({ from: '2026-11-24', to: '2027-01-07' });
  });

  it('key ignores `today` and filter order', () => {
    expect(calendarRangeKey({ ...december, today: '2026-12-07' })).toBe(calendarRangeKey(december));
    expect(calendarRangeKey({ ...today, memberIds: ['b', 'a'] })).toBe(
      calendarRangeKey({ ...today, memberIds: ['a', 'b'] })
    );
  });

  it('fetches only with no data, another day, stale or > 60 s', () => {
    expect(shouldFetchCalendarRange(undefined)).toBe(true);
    expect(shouldFetchCalendarRange(entry())).toBe(false);
    expect(shouldFetchCalendarRange(entry({ stale: true }))).toBe(true);
    expect(shouldFetchCalendarRange(entry({ dateKey: '2000-01-01' }))).toBe(true);
    expect(shouldFetchCalendarRange(entry({ fetchedAt: Date.now() - CALENDAR_MAX_AGE_MS - 1 }))).toBe(true);
  });

  it("Home's today feed no longer overwrites Calendar's month", () => {
    let state = load(undefined, december, [{ id: 'e1', startsOn: '2026-12-01' }, { id: 'e2', startsOn: '2026-12-07' }]);
    state = load(state, today, [{ id: 'e2', startsOn: '2026-12-07' }]);
    expect(state.byRange[calendarRangeKey(december)].events.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(state.byRange[calendarRangeKey(today)].events.map((e) => e.id)).toEqual(['e2']);
  });

  it('an empty month is cached too (no skeleton on return)', () => {
    const state = load(undefined, december, []);
    expect(state.byRange[calendarRangeKey(december)]).toBeDefined();
    expect(shouldFetchCalendarRange(state.byRange[calendarRangeKey(december)])).toBe(false);
  });

  it('keeps the same events array when a refetch returns identical data', () => {
    let state = load(undefined, december, [{ id: 'e1', startsOn: '2026-12-01' }]);
    const first = state.byRange[calendarRangeKey(december)].events;
    state = load(state, december, [{ id: 'e1', startsOn: '2026-12-01' }]);
    expect(state.byRange[calendarRangeKey(december)].events).toBe(first);
  });

  it('a new event appears in ranges covering its day and marks all stale', () => {
    let state = load(undefined, december, []);
    state = load(state, today, []);
    state = calendarReducer(
      state,
      createEventThunk.fulfilled({ id: 'n1', startsOn: '2026-12-20' }, 'r', {} as any)
    );
    expect(state.byRange[calendarRangeKey(december)].events.map((e) => e.id)).toEqual(['n1']);
    expect(state.byRange[calendarRangeKey(today)].events).toEqual([]);
    expect(state.byRange[calendarRangeKey(december)].stale).toBe(true);
  });

  it('a cancelled event leaves every range', () => {
    let state = load(undefined, december, [{ id: 'e1', startsOn: '2026-12-07' }]);
    state = load(state, today, [{ id: 'e1', startsOn: '2026-12-07' }]);
    state = calendarReducer(state, cancelEventThunk.fulfilled({ id: 'e1' } as any, 'r', {} as any));
    expect(state.byRange[calendarRangeKey(december)].events).toEqual([]);
    expect(state.byRange[calendarRangeKey(today)].events).toEqual([]);
  });

  it('task changes mark the calendar stale, task reads do not', () => {
    let state = load(undefined, december, []);
    state = calendarReducer(
      state,
      fetchTasksByStatusThunk.fulfilled({ tasks: [] } as any, 'r', { status: 'PENDING' })
    );
    expect(state.byRange[calendarRangeKey(december)].stale).toBe(false);
    state = calendarReducer(state, completeTaskThunk.fulfilled('t1', 'r', {} as any));
    expect(state.byRange[calendarRangeKey(december)].stale).toBe(true);
  });
});
