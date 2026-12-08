import briefReducer, {
  BRIEF_MAX_AGE_MS,
  fetchBriefThunk,
  localDateKey,
  shouldFetchBrief,
  type BriefCacheEntry,
} from '../src/redux/features/home/briefSlice';
import { createTaskThunk } from '../src/redux/features/tasks/tasksSlice';

const entry = (overrides: Partial<BriefCacheEntry> = {}): BriefCacheEntry => ({
  payload: { text: 'hello' },
  fetchedAt: Date.now(),
  dateKey: localDateKey(),
  stale: false,
  ...overrides,
});

describe('Your brief cache rules', () => {
  it('fetches when there is no cache', () => {
    expect(shouldFetchBrief(undefined)).toBe(true);
  });

  it('does not fetch fresh, same-day, non-stale data', () => {
    expect(shouldFetchBrief(entry())).toBe(false);
  });

  it('fetches when older than the max age', () => {
    expect(shouldFetchBrief(entry({ fetchedAt: Date.now() - BRIEF_MAX_AGE_MS - 1 }))).toBe(true);
  });

  it('fetches when stale or from another day', () => {
    expect(shouldFetchBrief(entry({ stale: true }))).toBe(true);
    expect(shouldFetchBrief(entry({ dateKey: '2000-01-01' }))).toBe(true);
  });

  it('keeps the same payload object when a refetch returns identical data', () => {
    const arg = { period: 'TODAY' as const };
    let state = briefReducer(undefined, fetchBriefThunk.fulfilled({ text: 'a' }, 'r1', arg));
    const first = state.periods.TODAY!.payload;
    state = briefReducer(state, fetchBriefThunk.fulfilled({ text: 'a' }, 'r2', arg));
    expect(state.periods.TODAY!.payload).toBe(first);
    state = briefReducer(state, fetchBriefThunk.fulfilled({ text: 'b' }, 'r3', arg));
    expect(state.periods.TODAY!.payload).not.toBe(first);
  });

  it('marks every cached period stale when a task is created', () => {
    let state = briefReducer(undefined, fetchBriefThunk.fulfilled({}, 'r1', { period: 'TODAY' }));
    state = briefReducer(state, fetchBriefThunk.fulfilled({}, 'r2', { period: 'WEEK' }));
    state = briefReducer(
      state,
      createTaskThunk.fulfilled({ success: true } as any, 'r3', { title: 't', assigneeMemberIds: [] })
    );
    expect(state.periods.TODAY!.stale).toBe(true);
    expect(state.periods.WEEK!.stale).toBe(true);
  });
});
