import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import homeServices, { type BriefPeriod } from '../../../services/homeServices';
import {
  createTaskThunk,
  updateTaskThunk,
  completeTaskThunk,
  reopenTaskThunk,
  deleteTaskThunk,
  reassignTaskThunk,
} from '../tasks/tasksSlice';
import {
  createEventThunk,
  updateEventThunk,
  cancelEventThunk,
  respondToEventThunk,
} from '../calendar/calendarSlice';

/**
 * Cache for the "Your brief" screen (GET /home/brief), one entry per period.
 *
 * Fetch rules (decided by `shouldFetchBrief`, only when the screen opens or a
 * tab is chosen — there is no timer):
 *  - no entry, or an entry from another day → fetch with the loader
 *  - entry is `stale` (a task/event changed) or older than BRIEF_MAX_AGE_MS → fetch silently
 *  - otherwise → no request, the cached data is shown
 * A request already in flight for a period is never started twice.
 */
export const BRIEF_MAX_AGE_MS = 60 * 1000;

export interface BriefCacheEntry {
  payload: any;
  fetchedAt: number;
  /** Local YYYY-MM-DD the data was fetched on ("Today" changes at midnight). */
  dateKey: string;
  /** A task or event changed since this was fetched. */
  stale: boolean;
}

interface BriefState {
  periods: Partial<Record<BriefPeriod, BriefCacheEntry>>;
  inFlight: Partial<Record<BriefPeriod, boolean>>;
  /** Last fetch failed and nothing is cached: show the empty texts, not an endless loader. */
  failed: Partial<Record<BriefPeriod, boolean>>;
}

const initialState: BriefState = {
  periods: {},
  inFlight: {},
  failed: {},
};

export const localDateKey = (date: Date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;

/** Cached data that may be shown right now (same day). */
export const getUsableBrief = (
  entry: BriefCacheEntry | undefined
): BriefCacheEntry | undefined => (entry && entry.dateKey === localDateKey() ? entry : undefined);

export const shouldFetchBrief = (entry: BriefCacheEntry | undefined): boolean => {
  const usable = getUsableBrief(entry);
  if (!usable) return true;
  return usable.stale || Date.now() - usable.fetchedAt > BRIEF_MAX_AGE_MS;
};

export const fetchBriefThunk = createAsyncThunk<
  any,
  { period: BriefPeriod },
  { state: { brief: BriefState }; rejectValue: string }
>(
  'brief/fetch',
  async ({ period }, { rejectWithValue }) => {
    try {
      const res = await homeServices.getHomeBrief({
        period,
        withinDays: 7,
        previewSize: 5,
      });
      return res?.data || res;
    } catch (error: any) {
      return rejectWithValue(
        error?.response?.data?.message || error?.message || 'Failed to load brief.'
      );
    }
  },
  {
    // Never two requests for the same period at once.
    condition: ({ period }, { getState }) => !getState().brief?.inFlight?.[period],
  }
);

const markAllStale = (state: BriefState) => {
  (Object.keys(state.periods) as BriefPeriod[]).forEach((period) => {
    const entry = state.periods[period];
    if (entry) entry.stale = true;
  });
};

const briefSlice = createSlice({
  name: 'brief',
  initialState,
  reducers: {
    markBriefStale: markAllStale,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchBriefThunk.pending, (state, action) => {
        state.inFlight[action.meta.arg.period] = true;
      })
      .addCase(fetchBriefThunk.fulfilled, (state, action) => {
        const { period } = action.meta.arg;
        const previous = state.periods[period];
        // Same data as before → keep the same object so the screen doesn't re-apply it.
        const unchanged =
          previous &&
          JSON.stringify(previous.payload) === JSON.stringify(action.payload);
        state.periods[period] = {
          payload: unchanged ? previous!.payload : action.payload,
          fetchedAt: Date.now(),
          dateKey: localDateKey(),
          stale: false,
        };
        state.inFlight[period] = false;
        state.failed[period] = false;
      })
      .addCase(fetchBriefThunk.rejected, (state, action) => {
        // condition() === false also lands here; it changes nothing.
        if (action.meta.condition) return;
        const { period } = action.meta.arg;
        state.inFlight[period] = false;
        state.failed[period] = true;
      })
      // Any task/event change makes every period's brief stale (no request here).
      .addMatcher(
        (action: any) =>
          [
            createTaskThunk.fulfilled.type,
            updateTaskThunk.fulfilled.type,
            completeTaskThunk.fulfilled.type,
            reopenTaskThunk.fulfilled.type,
            deleteTaskThunk.fulfilled.type,
            reassignTaskThunk.fulfilled.type,
            createEventThunk.fulfilled.type,
            updateEventThunk.fulfilled.type,
            cancelEventThunk.fulfilled.type,
            respondToEventThunk.fulfilled.type,
          ].includes(action?.type),
        markAllStale
      );
  },
});

export const { markBriefStale } = briefSlice.actions;
export default briefSlice.reducer;
