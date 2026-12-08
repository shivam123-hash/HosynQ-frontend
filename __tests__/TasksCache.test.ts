import tasksReducer, {
  TASKS_MAX_AGE_MS,
  completeTaskThunk,
  deleteTaskThunk,
  fetchTasksByStatusThunk,
  reopenTaskThunk,
  shouldFetchTasksByStatus,
  tasksTodayKey,
  updateTaskThunk,
  type TasksByStatusEntry,
} from '../src/redux/features/tasks/tasksSlice';

const task = (id: string, status: 'PENDING' | 'DONE') => ({ id, title: id, status } as any);
const response = (tasks: any[], pending = 2, completed = 1) =>
  ({ tasks, counts: { pending, completed }, summary: { overdue: 0, dueThisWeek: 1 } } as any);

const entry = (overrides: Partial<TasksByStatusEntry> = {}): TasksByStatusEntry => ({
  items: [],
  counts: { pending: 0, completed: 0 },
  summary: { overdue: 0, dueThisWeek: 0 },
  fetchedAt: Date.now(),
  dateKey: tasksTodayKey(),
  stale: false,
  ...overrides,
});

const loaded = () => {
  let state = tasksReducer(
    undefined,
    fetchTasksByStatusThunk.fulfilled(
      response([task('a', 'PENDING'), task('b', 'PENDING')]),
      'r1',
      { status: 'PENDING' }
    )
  );
  state = tasksReducer(
    state,
    fetchTasksByStatusThunk.fulfilled(response([task('c', 'DONE')]), 'r2', { status: 'DONE' })
  );
  return state;
};

describe('Tasks per-status cache rules', () => {
  it('fetches with no cache, stale, old or other-day data only', () => {
    expect(shouldFetchTasksByStatus(undefined)).toBe(true);
    expect(shouldFetchTasksByStatus(entry())).toBe(false);
    expect(shouldFetchTasksByStatus(entry({ stale: true }))).toBe(true);
    expect(shouldFetchTasksByStatus(entry({ fetchedAt: Date.now() - TASKS_MAX_AGE_MS - 1 }))).toBe(true);
    expect(shouldFetchTasksByStatus(entry({ dateKey: '2000-01-01' }))).toBe(true);
  });

  it('keeps PENDING and DONE separately', () => {
    const state = loaded();
    expect(state.byStatus.PENDING!.items.map((t) => t.id)).toEqual(['a', 'b']);
    expect(state.byStatus.DONE!.items.map((t) => t.id)).toEqual(['c']);
  });

  it('keeps the same items array when a refetch returns identical data', () => {
    const state = loaded();
    const first = state.byStatus.PENDING!.items;
    const next = tasksReducer(
      state,
      fetchTasksByStatusThunk.fulfilled(
        response([task('a', 'PENDING'), task('b', 'PENDING')]),
        'r3',
        { status: 'PENDING' }
      )
    );
    expect(next.byStatus.PENDING!.items).toBe(first);
  });

  it('moves a completed task to DONE, updates counts and marks stale', () => {
    const state = tasksReducer(loaded(), completeTaskThunk.fulfilled('a', 'r', { taskId: 'a' } as any));
    expect(state.byStatus.PENDING!.items.map((t) => t.id)).toEqual(['b']);
    expect(state.byStatus.DONE!.items.map((t) => t.id)).toEqual(['a', 'c']);
    expect(state.byStatus.DONE!.items[0].status).toBe('DONE');
    expect(state.byStatus.PENDING!.counts).toEqual({ pending: 1, completed: 2 });
    expect(state.byStatus.PENDING!.stale).toBe(true);
  });

  it('moves a reopened task back to PENDING', () => {
    const state = tasksReducer(loaded(), reopenTaskThunk.fulfilled('c', 'r', 'c' as any));
    expect(state.byStatus.PENDING!.items.map((t) => t.id)).toEqual(['c', 'a', 'b']);
    expect(state.byStatus.DONE!.items).toEqual([]);
    expect(state.byStatus.DONE!.counts).toEqual({ pending: 3, completed: 0 });
  });

  it('removes a deleted task and marks stale on edits', () => {
    let state = tasksReducer(loaded(), deleteTaskThunk.fulfilled('b', 'r', 'b' as any));
    expect(state.byStatus.PENDING!.items.map((t) => t.id)).toEqual(['a']);
    expect(state.byStatus.PENDING!.counts.pending).toBe(1);
    state = tasksReducer(loaded(), updateTaskThunk.fulfilled({} as any, 'r', {} as any));
    expect(state.byStatus.PENDING!.stale).toBe(true);
    expect(state.byStatus.DONE!.stale).toBe(true);
  });
});

import { isCacheFresh, CACHE_MAX_AGE_MS } from '../src/redux/cacheFreshness';
import listsReducer, { fetchListsThunk, deleteListThunk } from '../src/redux/features/lists/listsSlice';
import tripsReducer, { fetchTripsThunk, cancelTripThunk } from '../src/redux/features/trips/tripsSlice';
import familyReducer, {
  getMyFamilyBasicThunk,
  removeMemberThunk,
} from '../src/redux/features/family/familySlice';

describe('Tasks tab step 2: lists / trips / family freshness', () => {
  it('isCacheFresh follows the 60 s + stale rule', () => {
    expect(isCacheFresh(null)).toBe(false);
    expect(isCacheFresh(Date.now())).toBe(true);
    expect(isCacheFresh(Date.now(), true)).toBe(false);
    expect(isCacheFresh(Date.now() - CACHE_MAX_AGE_MS - 1)).toBe(false);
  });

  it('lists: fresh after a load, stale after a change, archived load does not count', () => {
    let state = listsReducer(undefined, fetchListsThunk.fulfilled([], 'r', undefined));
    expect(isCacheFresh(state.listsFetchedAt, state.listsStale)).toBe(true);
    state = listsReducer(state, deleteListThunk.fulfilled('l1' as any, 'r', 'l1' as any));
    expect(state.listsStale).toBe(true);
    state = listsReducer(state, fetchListsThunk.fulfilled([], 'r', true));
    expect(state.listsFetchedAt).toBeNull();
  });

  it('trips: fresh after UPCOMING page 1, stale after a cancel', () => {
    let state = tripsReducer(
      undefined,
      fetchTripsThunk.fulfilled({ tab: 'UPCOMING', trips: [] } as any, 'r', { tab: 'UPCOMING', page: 1 })
    );
    expect(isCacheFresh(state.upcomingFetchedAt, state.tripsStale)).toBe(true);
    state = tripsReducer(state, cancelTripThunk.fulfilled({ tripId: 't1' } as any, 'r', 't1' as any));
    expect(state.tripsStale).toBe(true);
  });

  it('family basic: fresh after a load, stale after a member change', () => {
    let state = familyReducer(undefined, getMyFamilyBasicThunk.fulfilled({} as any, 'r', undefined));
    expect(isCacheFresh(state.basicFamilyFetchedAt, state.basicFamilyStale)).toBe(true);
    state = familyReducer(state, removeMemberThunk.fulfilled({ message: 'ok', removed: { memberId: 'm1' } } as any, 'r', 'm1' as any));
    expect(state.basicFamilyStale).toBe(true);
  });
});
