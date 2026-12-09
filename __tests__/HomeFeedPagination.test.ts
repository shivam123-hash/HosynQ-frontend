import reducer, {
  fetchHomePageThunk,
  fetchHomeSectionThunk,
  HomeState,
} from '../src/redux/features/home/homeSlice';

const page = (
  sections: string[],
  pagination: { hasMore: boolean; nextCursor: string | null },
) => ({
  success: true,
  today: '2026-12-09',
  sections: sections.map((type) => ({ type, data: { from: type } })),
  pagination: { limit: 6, ...pagination },
});

const fulfilled = (
  payload: any,
  arg: any,
) => ({ type: fetchHomePageThunk.fulfilled.type, payload, meta: { arg, requestId: 'x', requestStatus: 'fulfilled' } });

const pending = (arg: any) => ({
  type: fetchHomePageThunk.pending.type,
  meta: { arg, requestId: 'x', requestStatus: 'pending' },
});

const firstPage = () => {
  let state: HomeState = reducer(undefined, { type: '@@init' });
  state = reducer(
    state,
    fulfilled(
      page(['HEADER', 'PROFILE_CARD', 'BRIEF', 'NEEDS_ATTENTION', 'UPCOMING_TODAY', 'PENDING_TASKS'], {
        hasMore: true,
        nextCursor: 'PENDING_TASKS',
      }),
      { query: { limit: 6 } },
    ),
  );
  return state;
};

describe('home feed pagination', () => {
  it('appends the next page and keeps the first', () => {
    let state = firstPage();
    expect(state.lastFetchedAt).toBeGreaterThan(0);
    state = reducer(
      state,
      fulfilled(page(['RECENTLY_DONE', 'FAMILY_PULSE'], { hasMore: false, nextCursor: null }), {
        query: { before: 'PENDING_TASKS' },
        isLoadMore: true,
      }),
    );
    expect(state.sectionOrder).toHaveLength(8);
    expect(state.sections.HEADER).toEqual({ from: 'HEADER' });
    expect(state.sections.FAMILY_PULSE).toEqual({ from: 'FAMILY_PULSE' });
  });

  it('drops a next page that arrives after the feed was reloaded', () => {
    let state = firstPage();
    // Reload finished with a different cursor before the old page came back.
    state = reducer(
      state,
      fulfilled(page(['HEADER', 'BRIEF'], { hasMore: true, nextCursor: 'BRIEF' }), {
        query: { limit: 6 },
      }),
    );
    state = reducer(
      state,
      fulfilled(page(['RECENTLY_DONE'], { hasMore: false, nextCursor: null }), {
        query: { before: 'PENDING_TASKS' },
        isLoadMore: true,
      }),
    );
    expect(state.sections.RECENTLY_DONE).toBeUndefined();
    expect(state.pagination.nextCursor).toBe('BRIEF');
    expect(state.loadingMore).toBe(false);
  });

  it('keeps the weather (loaded on its own) when the feed reloads', () => {
    let state = firstPage();
    state = reducer(state, {
      type: fetchHomeSectionThunk.fulfilled.type,
      payload: { section: 'WEATHER', data: { temperatureC: 21 } },
      meta: { arg: { section: 'WEATHER' }, requestId: 'w', requestStatus: 'fulfilled' },
    });
    state = reducer(state, fulfilled(page(['HEADER'], { hasMore: false, nextCursor: null }), { query: {} }));
    expect(state.sections.WEATHER).toEqual({ temperatureC: 21 });
    expect(state.sections.BRIEF).toBeUndefined();
  });

  it("a next page finishing doesn't end a reload's loading", () => {
    let state = firstPage();
    state = reducer(state, pending({ query: {} }));
    state = reducer(state, pending({ query: { before: 'PENDING_TASKS' }, isLoadMore: true }));
    state = reducer(
      state,
      fulfilled(page(['RECENTLY_DONE'], { hasMore: false, nextCursor: null }), {
        query: { before: 'PENDING_TASKS' },
        isLoadMore: true,
      }),
    );
    expect(state.loading).toBe(true);
    expect(state.loadingMore).toBe(false);
  });

  it('a failed first load leaves an error to retry from', () => {
    let state: HomeState = reducer(undefined, { type: '@@init' });
    state = reducer(state, pending({ query: {} }));
    state = reducer(state, {
      type: fetchHomePageThunk.rejected.type,
      payload: 'Network Error',
      meta: { arg: { query: {} }, requestId: 'x', requestStatus: 'rejected', rejectedWithValue: true },
      error: {},
    });
    expect(state.hasLoadedInitial).toBe(false);
    expect(state.loading).toBe(false);
    expect(state.error).toBe('Network Error');
  });
});
