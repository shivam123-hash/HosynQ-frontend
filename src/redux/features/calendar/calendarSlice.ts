import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { isMutationFulfilled } from '../../cacheFreshness';
import calendarServices, {
  CalendarFeedParams,
  CreateEventPayload,
  UpdateEventPayload,
  CancelEventPayload,
} from '../../../services/calendarServices';

/** One cached feed for one date range + filter set (e.g. a month in Calendar, "today" on Home). */
export interface CalendarRangeEntry {
  events: any[];
  tasks: any[];
  appliedFilters: any | null;
  fetchedAt: number;
  /** Local day it was fetched on: a new day always refetches. */
  dateKey: string;
  /** Something changed (event / task) since it was fetched. */
  stale: boolean;
}

export const CALENDAR_MAX_AGE_MS = 60 * 1000;
/** Keep the most recent ranges only (a few months + Home's "today"). */
const MAX_CACHED_RANGES = 8;

export const calendarDayKey = () => new Date().toISOString().slice(0, 10);

/** Cache key of a feed request: range + filters, never the `today` value. */
export const calendarRangeKey = (params: CalendarFeedParams): string =>
  [
    params.from,
    params.to,
    (params.show || []).slice().sort().join(','),
    (params.memberIds || []).slice().sort().join(','),
    (params.categories || []).slice().sort().join(','),
  ].join('|');

export const getUsableCalendarRange = (entry?: CalendarRangeEntry) =>
  entry && entry.dateKey === calendarDayKey() ? entry : undefined;

/** Call the API only with no data, another day's data, stale data or data older than 60 s. */
export const shouldFetchCalendarRange = (entry?: CalendarRangeEntry): boolean => {
  const usable = getUsableCalendarRange(entry);
  if (!usable) return true;
  return usable.stale || Date.now() - usable.fetchedAt > CALENDAR_MAX_AGE_MS;
};

export interface CalendarState {
  /** Last feed loaded by anyone (kept for older readers: chat share, Home fallback). */
  feed: {
    events: any[];
    tasks: any[];
    appliedFilters: any | null;
  };
  byRange: Record<string, CalendarRangeEntry>;
  rangeInFlight: Record<string, boolean>;
  rangeFailed: Record<string, boolean>;
  selectedEvent: any | null;
  loading: boolean;
  detailLoading: boolean;
  actionLoading: boolean;
  error: string | null;
}

const initialState: CalendarState = {
  feed: {
    events: [],
    tasks: [],
    appliedFilters: null,
  },
  byRange: {},
  rangeInFlight: {},
  rangeFailed: {},
  selectedEvent: null,
  loading: false,
  detailLoading: false,
  actionLoading: false,
  error: null,
};

// 1. Fetch Feed Thunk
export const fetchCalendarFeedThunk = createAsyncThunk(
  'calendar/fetchFeed',
  async (params: CalendarFeedParams, { rejectWithValue }) => {
    try {
      const res = await calendarServices.getFeed(params);
      return res;
    } catch (err: any) {
      return rejectWithValue(err?.response?.data?.message || 'Failed to fetch calendar feed');
    }
  }
);
export const fetchCalendarFeed = fetchCalendarFeedThunk;

// 2. Fetch Event Detail Thunk
export const fetchEventDetailThunk = createAsyncThunk(
  'calendar/fetchEventDetail',
  async ({ id, on }: { id: string; on?: string }, { rejectWithValue }) => {
    try {
      const res = await calendarServices.getEvent(id, on);
      return res.event;
    } catch (err: any) {
      return rejectWithValue(err?.response?.data?.message || 'Failed to fetch event detail');
    }
  }
);
export const fetchEventDetail = fetchEventDetailThunk;

// 3. Create Event Thunk
export const createEventThunk = createAsyncThunk(
  'calendar/createEvent',
  async (payload: CreateEventPayload, { rejectWithValue }) => {
    try {
      console.log('[createEvent API] Creating event with payload:', payload);
      try {
        console.log('[createEvent API] Request Payload (formatted):\n', JSON.stringify(payload, null, 2));
      } catch {
        // ignore serialization errors
      }
      const res = await calendarServices.createEvent(payload);
      console.log('[createEvent API] Success Response (raw):', res);
      try {
        console.log('[createEvent API] Success Response (formatted):\n', JSON.stringify(res, null, 2));
      } catch {
        // ignore serialization errors
      }
      return res.event;
    } catch (err: any) {
      const errorMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to create event';
      console.log('[createEvent API] Error Response:', {
        status: err?.response?.status,
        data: err?.response?.data,
        message: errorMsg,
      });
      return rejectWithValue(
        Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
      );
    }
  }
);
export const createEvent = createEventThunk;
export const createCalendarEvent = createEventThunk;

// 4. Update Event Thunk
export const updateEventThunk = createAsyncThunk(
  'calendar/updateEvent',
  async ({ id, payload }: { id: string; payload: UpdateEventPayload }, { rejectWithValue }) => {
    try {
      console.log('[updateEvent API] Updating event id:', id, 'payload:', payload);
      try {
        console.log('[updateEvent API] Request Payload (formatted):\n', JSON.stringify(payload, null, 2));
      } catch {
        // ignore serialization errors
      }
      const res = await calendarServices.updateEvent(id, payload);
      console.log('[updateEvent API] Success Response (raw):', res);
      try {
        console.log('[updateEvent API] Success Response (formatted):\n', JSON.stringify(res, null, 2));
      } catch {
        // ignore serialization errors
      }
      return res.event;
    } catch (err: any) {
      const errorMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to update event';
      console.log('[updateEvent API] Error Response:', {
        status: err?.response?.status,
        data: err?.response?.data,
        message: errorMsg,
      });
      return rejectWithValue(
        Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
      );
    }
  }
);
export const updateEvent = updateEventThunk;
export const updateCalendarEvent = updateEventThunk;

// 5. Cancel Event Thunk
export const cancelEventThunk = createAsyncThunk(
  'calendar/cancelEvent',
  async ({ id, payload }: { id: string; payload: CancelEventPayload }, { rejectWithValue }) => {
    try {
      const res = await calendarServices.cancelEvent(id, payload);
      return { id, ...res };
    } catch (err: any) {
      return rejectWithValue(err?.response?.data?.message || 'Failed to cancel event');
    }
  }
);
export const cancelEvent = cancelEventThunk;
export const cancelCalendarEvent = cancelEventThunk;

// 6. Respond to Event Thunk
export const respondToEventThunk = createAsyncThunk(
  'calendar/respondToEvent',
  async ({ id, response }: { id: string; response: 'GOING' | 'NOT_GOING' }, { rejectWithValue }) => {
    try {
      const res = await calendarServices.respondToEvent(id, response);
      return res.event
        ? {
            ...res.event,
            myResponse: res.event.myResponse ?? response,
            permissions: {
              ...(res.event.permissions || {}),
              canRespond: false,
            },
          }
        : { id, myResponse: response, permissions: { canRespond: false } };
    } catch (err: any) {
      return rejectWithValue(err?.response?.data?.message || 'Failed to respond to event');
    }
  }
);
export const respondToEvent = respondToEventThunk;
export const respondToCalendarEvent = respondToEventThunk;

const forEachRange = (state: CalendarState, fn: (entry: CalendarRangeEntry) => void) => {
  Object.values(state.byRange).forEach(fn);
};

const markCalendarStale = (state: CalendarState) => {
  forEachRange(state, (entry) => {
    entry.stale = true;
  });
};

/** Date part of an event, as the feed returns it. */
const eventDay = (e: any): string | null => {
  const start = e?.startsOn || e?.date || e?.start || e?.startDate;
  return typeof start === 'string' ? start.slice(0, 10) : null;
};

const sameJson = (a: unknown, b: unknown) => {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

const calendarSlice = createSlice({
  name: 'calendar',
  initialState,
  reducers: {
    clearCalendarError: (state) => {
      state.error = null;
    },
    clearSelectedEvent: (state) => {
      state.selectedEvent = null;
    },
  },
  extraReducers: (builder) => {
    // Feed
    builder
      .addCase(fetchCalendarFeedThunk.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        const key = calendarRangeKey(action.meta.arg);
        state.rangeInFlight[key] = true;
      })
      .addCase(fetchCalendarFeedThunk.fulfilled, (state, action) => {
        state.loading = false;
        const events = action.payload.events || [];
        const tasks = action.payload.tasks || [];
        const appliedFilters = action.payload.appliedFilters || null;
        state.feed.events = events;
        state.feed.tasks = tasks;
        state.feed.appliedFilters = appliedFilters;

        const arg = action.meta?.arg;
        if (!arg) return;
        const key = calendarRangeKey(arg);
        const prev = state.byRange[key];
        state.byRange[key] = {
          // Same arrays when nothing changed → screens don't re-map or re-render.
          events: prev && sameJson(prev.events, events) ? prev.events : events,
          tasks: prev && sameJson(prev.tasks, tasks) ? prev.tasks : tasks,
          appliedFilters,
          fetchedAt: Date.now(),
          dateKey: calendarDayKey(),
          stale: false,
        };
        state.rangeInFlight[key] = false;
        state.rangeFailed[key] = false;

        // Drop the oldest ranges beyond the limit.
        const keys = Object.keys(state.byRange);
        if (keys.length > MAX_CACHED_RANGES) {
          keys
            .sort((a, b) => state.byRange[a].fetchedAt - state.byRange[b].fetchedAt)
            .slice(0, keys.length - MAX_CACHED_RANGES)
            .forEach((k) => {
              delete state.byRange[k];
            });
        }
      })
      .addCase(fetchCalendarFeedThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        const arg = action.meta?.arg;
        if (arg) {
          const key = calendarRangeKey(arg);
          state.rangeInFlight[key] = false;
          state.rangeFailed[key] = true;
        }
      });

    // Detail
    builder
      .addCase(fetchEventDetailThunk.pending, (state) => {
        state.detailLoading = true;
      })
      .addCase(fetchEventDetailThunk.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.selectedEvent = action.payload;
      })
      .addCase(fetchEventDetailThunk.rejected, (state, action) => {
        state.detailLoading = false;
        state.error = action.payload as string;
      });

    // Create Event
    builder.addCase(createEventThunk.fulfilled, (state, action) => {
      state.actionLoading = false;
      if (action.payload) {
        const exists = state.feed.events.some((e) => e.id === action.payload.id);
        if (!exists) {
          state.feed.events = [action.payload, ...state.feed.events];
        }
        // Show it at once in every cached range that covers its day.
        const day = eventDay(action.payload);
        Object.keys(state.byRange).forEach((key) => {
          const entry = state.byRange[key];
          const [from, to] = key.split('|');
          const covers = day ? day >= from && day <= to : false;
          if (covers && !entry.events.some((e) => e.id === action.payload.id)) {
            entry.events = [action.payload, ...entry.events];
          }
        });
      }
      markCalendarStale(state);
    });

    // Update Event
    builder.addCase(updateEventThunk.fulfilled, (state, action) => {
      state.actionLoading = false;
      if (action.payload) {
        state.feed.events = state.feed.events.map((e) =>
          e.id === action.payload.id ? { ...e, ...action.payload } : e
        );
        forEachRange(state, (entry) => {
          if (entry.events.some((e) => e.id === action.payload.id)) {
            entry.events = entry.events.map((e) =>
              e.id === action.payload.id ? { ...e, ...action.payload } : e
            );
          }
        });
        if (state.selectedEvent?.id === action.payload.id) {
          state.selectedEvent = { ...state.selectedEvent, ...action.payload };
        }
      }
      // A date change can move it to another range: re-check on next visit.
      markCalendarStale(state);
    });

    // Respond to Event
    builder.addCase(respondToEventThunk.fulfilled, (state, action) => {
      state.actionLoading = false;
      if (action.payload) {
        state.feed.events = state.feed.events.map((e) =>
          e.id === action.payload.id ? { ...e, ...action.payload } : e
        );
        forEachRange(state, (entry) => {
          if (entry.events.some((e) => e.id === action.payload.id)) {
            entry.events = entry.events.map((e) =>
              e.id === action.payload.id ? { ...e, ...action.payload } : e
            );
          }
        });
        if (state.selectedEvent?.id === action.payload.id) {
          state.selectedEvent = { ...state.selectedEvent, ...action.payload };
        }
      }
    });

    // Cancel Event
    builder.addCase(cancelEventThunk.fulfilled, (state, action) => {
      state.feed.events = state.feed.events.filter((e) => e.id !== action.payload.id);
      forEachRange(state, (entry) => {
        if (entry.events.some((e) => e.id === action.payload.id)) {
          entry.events = entry.events.filter((e) => e.id !== action.payload.id);
        }
      });
      if (state.selectedEvent?.id === action.payload.id) {
        state.selectedEvent.cancelledAt = action.payload.cancelledAt;
      }
      // Repeating events may still have other dates: re-check on next visit.
      markCalendarStale(state);
    });

    // Calendar also shows tasks: any task change → cached ranges need a re-check.
    builder.addMatcher(
      isMutationFulfilled('tasks', [
        'tasks/fetchTasks',
        'tasks/fetchTasksByStatus',
        'tasks/fetchTaskDetail',
        'tasks/fetchReminderState',
        'tasks/fetchWorkload',
        'tasks/fetchComments',
        'tasks/addComment',
      ]),
      markCalendarStale
    );
  },
});

export const { clearCalendarError, clearSelectedEvent } = calendarSlice.actions;
export default calendarSlice.reducer;
