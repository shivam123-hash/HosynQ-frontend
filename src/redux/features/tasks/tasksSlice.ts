// HosynQ-frontend/src/redux/features/tasks/tasksSlice.ts
import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import tasksServices, {
  CreateCommentPayload,
  CreateTaskCommentResponse,
  CreateTaskPayload,
  CreateTaskResponse,
  ListTasksQueryParams,
  ListTasksResponse,
  ReassignTaskPayload,
  RemindTaskPayload,
  RemindTaskResponse,
  TaskCommentItemData,
  TaskCommentsPagination,
  TaskCommentsResponse,
  TaskDetailResponse,
  TaskItemData,
  TaskReminderState,
  TaskWorkloadResponse,
  UpdateTaskPayload,
  WorkloadMemberData,
} from '../../../services/tasksServices';

/**
 * Tasks tab cache, one entry per status (PENDING / DONE), so the two requests
 * never overwrite each other and the tab shows instantly when reopened.
 *
 * Fetch rules (see `shouldFetchTasksByStatus`, checked only when the Tasks tab
 * mounts — no timer): no entry / another day → fetch with skeleton; `stale`
 * (a task changed elsewhere) or older than TASKS_MAX_AGE_MS → fetch silently;
 * otherwise no request. Pull-to-refresh always fetches.
 */
export type TaskStatusKey = 'PENDING' | 'DONE';
export const TASKS_MAX_AGE_MS = 60 * 1000;

export interface TasksByStatusEntry {
  items: TaskItemData[];
  counts: { pending: number; completed: number };
  summary: { overdue: number; dueThisWeek: number };
  fetchedAt: number;
  /** The `today` the list was fetched for (overdue/today flags depend on it). */
  dateKey: string;
  stale: boolean;
}

export const tasksTodayKey = (): string => new Date().toISOString().slice(0, 10);

export const getUsableTasksEntry = (
  entry: TasksByStatusEntry | undefined
): TasksByStatusEntry | undefined =>
  entry && entry.dateKey === tasksTodayKey() ? entry : undefined;

export const shouldFetchTasksByStatus = (entry: TasksByStatusEntry | undefined): boolean => {
  const usable = getUsableTasksEntry(entry);
  if (!usable) return true;
  return usable.stale || Date.now() - usable.fetchedAt > TASKS_MAX_AGE_MS;
};

export interface TasksState {
  byStatus: Partial<Record<TaskStatusKey, TasksByStatusEntry>>;
  byStatusInFlight: Partial<Record<TaskStatusKey, boolean>>;
  byStatusFailed: Partial<Record<TaskStatusKey, boolean>>;
  tasks: TaskItemData[];
  selectedTask: TaskDetailResponse['task'] | null;
  loading: boolean;
  detailLoading: boolean;
  actionLoading: boolean;
  error: string | null;
  success: boolean;
  counts: {
    pending: number;
    completed: number;
  };
  summary: {
    overdue: number;
    dueThisWeek: number;
  };
  doneThisWeek: {
    count: number;
    topFinisher: any | null;
  };
  workload: WorkloadMemberData[];
  workloadLoading: boolean;
  pagination: {
    page: number;
    total: number;
    hasNextPage: boolean;
  };
  taskComments: TaskCommentItemData[];
  commentsPagination: TaskCommentsPagination;
  commentsLoading: boolean;
  commentsLoadingOlder: boolean;
  commentsError: string | null;
}

/** Every cached status list must be re-checked on the next visit. */
const markTasksCacheStale = (state: TasksState) => {
  (Object.keys(state.byStatus) as TaskStatusKey[]).forEach((key) => {
    const entry = state.byStatus[key];
    if (entry) entry.stale = true;
  });
};

/** Move a task between the cached PENDING / DONE lists after the server confirmed it. */
const moveCachedTask = (state: TasksState, taskId: string, to: TaskStatusKey) => {
  const from: TaskStatusKey = to === 'DONE' ? 'PENDING' : 'DONE';
  const source = state.byStatus[from];
  const target = state.byStatus[to];
  const item = source?.items.find((t) => t.id === taskId);
  if (source) source.items = source.items.filter((t) => t.id !== taskId);
  if (target && item) {
    const moved: TaskItemData = {
      ...item,
      status: to,
      completedAt: to === 'DONE' ? new Date().toISOString() : null,
    };
    target.items = [moved, ...target.items.filter((t) => t.id !== taskId)];
  }
  if (item) {
    (Object.keys(state.byStatus) as TaskStatusKey[]).forEach((key) => {
      const entry = state.byStatus[key];
      if (!entry) return;
      if (to === 'DONE') {
        entry.counts.pending = Math.max(0, entry.counts.pending - 1);
        entry.counts.completed += 1;
      } else {
        entry.counts.completed = Math.max(0, entry.counts.completed - 1);
        entry.counts.pending += 1;
      }
    });
  }
  // Overdue / this-week numbers come from the server; re-check next visit.
  markTasksCacheStale(state);
};

const initialState: TasksState = {
  byStatus: {},
  byStatusInFlight: {},
  byStatusFailed: {},
  tasks: [],
  selectedTask: null,
  loading: false,
  detailLoading: false,
  actionLoading: false,
  error: null,
  success: false,
  counts: { pending: 0, completed: 0 },
  summary: { overdue: 0, dueThisWeek: 0 },
  doneThisWeek: { count: 0, topFinisher: null },
  workload: [],
  workloadLoading: false,
  pagination: { page: 1, total: 0, hasNextPage: false },
  taskComments: [],
  commentsPagination: {
    limit: 30,
    total: 0,
    hasOlder: false,
    olderCursor: null,
  },
  commentsLoading: false,
  commentsLoadingOlder: false,
  commentsError: null,
};

/** 1. Fetch Tasks Thunk (GET /api/v1/tasks) */
export const fetchTasksThunk = createAsyncThunk<
  ListTasksResponse,
  ListTasksQueryParams | undefined,
  { rejectValue: string }
>('tasks/fetchTasks', async (params, { rejectWithValue }) => {
  try {
    console.log('[fetchTasks API] Query Params:', params);
    const response = await tasksServices.listTasks(params);
    console.log('[fetchTasks API] Success Response:', response);
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to fetch tasks.';
    console.log('[fetchTasks API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const fetchTasks = fetchTasksThunk;

/**
 * Tasks tab: GET /api/v1/tasks?status=… into the per-status cache. Also fills
 * the legacy `tasks`/`counts`/`summary` fields exactly like fetchTasksThunk did,
 * so other readers (e.g. chat share) keep working.
 */
export const fetchTasksByStatusThunk = createAsyncThunk<
  ListTasksResponse,
  { status: TaskStatusKey },
  { state: { tasks: TasksState }; rejectValue: string }
>(
  'tasks/fetchTasksByStatus',
  async ({ status }, { rejectWithValue }) => {
    try {
      return await tasksServices.listTasks({ status, today: tasksTodayKey() } as any);
    } catch (error: any) {
      const errorMsg =
        error?.response?.data?.message || error?.message || 'Failed to fetch tasks.';
      return rejectWithValue(Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg);
    }
  },
  {
    // Never two requests for the same status at once.
    condition: ({ status }, { getState }) => !getState().tasks?.byStatusInFlight?.[status],
  }
);

/** 2. Create Task Thunk (POST /api/v1/tasks) */
export const createTaskThunk = createAsyncThunk<
  CreateTaskResponse,
  CreateTaskPayload,
  { rejectValue: string }
>('tasks/createTask', async (payload, { rejectWithValue, dispatch }) => {
  try {
    console.log('[createTask API] Payload:', payload);
    const response = await tasksServices.createTask(payload);
    console.log('[createTask API] Success Response:', response);
    // Refresh the pending list once (per-status cache + legacy fields).
    (dispatch as any)(fetchTasksByStatusThunk({ status: 'PENDING' }));
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to create task.';
    console.log('[createTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const createTask = createTaskThunk;

/** 3. Fetch Task Detail Thunk (GET /api/v1/tasks/:id) */
export const fetchTaskDetailThunk = createAsyncThunk<
  TaskDetailResponse,
  { taskId: string; today?: string },
  { rejectValue: string }
>('tasks/fetchTaskDetail', async ({ taskId, today }, { rejectWithValue }) => {
  try {
    console.log('[fetchTaskDetail API] Requesting Task ID:', taskId);
    const response = await tasksServices.getTask(taskId, today);
    console.log('[fetchTaskDetail API] Success Response:', response);
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to fetch task detail.';
    console.log('[fetchTaskDetail API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const fetchTaskDetail = fetchTaskDetailThunk;

/** 4. Update Task Thunk (PATCH /api/v1/tasks/:id) */
export const updateTaskThunk = createAsyncThunk<
  CreateTaskResponse,
  { taskId: string; payload: UpdateTaskPayload },
  { rejectValue: string }
>('tasks/updateTask', async ({ taskId, payload }, { rejectWithValue, dispatch }) => {
  try {
    console.log('[updateTask API] Updating Task ID:', taskId, 'Payload:', payload);
    const response = await tasksServices.updateTask(taskId, payload);
    console.log('[updateTask API] Success Response:', response);
    dispatch(fetchTaskDetailThunk({ taskId }));
    dispatch(fetchTasksThunk());
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to update task.';
    console.log('[updateTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const updateTask = updateTaskThunk;

/** 5. Complete Task Thunk (POST /api/v1/tasks/:id/complete) */
export const completeTaskThunk = createAsyncThunk<
  string,
  { taskId: string; today?: string },
  { rejectValue: string }
>('tasks/completeTask', async ({ taskId, today }, { rejectWithValue }) => {
  try {
    console.log('[completeTask API] Completing Task ID:', taskId);
    await tasksServices.completeTask(taskId, today);
    return taskId;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to complete task.';
    console.log('[completeTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const completeTask = completeTaskThunk;

/** 6. Reopen Task Thunk (POST /api/v1/tasks/:id/reopen) */
export const reopenTaskThunk = createAsyncThunk<
  string,
  string,
  { rejectValue: string }
>('tasks/reopenTask', async (taskId, { rejectWithValue }) => {
  try {
    console.log('[reopenTask API] Reopening Task ID:', taskId);
    await tasksServices.reopenTask(taskId);
    return taskId;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to reopen task.';
    console.log('[reopenTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const reopenTask = reopenTaskThunk;

/** 7. Delete Task Thunk (DELETE /api/v1/tasks/:id) */
export const deleteTaskThunk = createAsyncThunk<
  string,
  string | { taskId: string; scope?: 'THIS_ONE' | 'THIS_AND_FUTURE' },
  { rejectValue: string }
>('tasks/deleteTask', async (arg, { rejectWithValue }) => {
  const taskId = typeof arg === 'string' ? arg : arg.taskId;
  const scope = typeof arg === 'string' ? undefined : arg.scope;
  try {
    console.log('[deleteTask API] Deleting Task ID:', taskId, 'Scope:', scope);
    await tasksServices.deleteTask(taskId, scope);
    return taskId;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to delete task.';
    console.log('[deleteTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const deleteTask = deleteTaskThunk;

/** 8. Reassign Task Thunk (POST /api/v1/tasks/:id/reassign) */
export const reassignTaskThunk = createAsyncThunk<
  void,
  { taskId: string; payload: ReassignTaskPayload },
  { rejectValue: string }
>('tasks/reassignTask', async ({ taskId, payload }, { rejectWithValue, dispatch }) => {
  try {
    console.log('[reassignTask API] Task ID:', taskId, 'Payload:', payload);
    await tasksServices.reassignTask(taskId, payload);
    dispatch(fetchTaskDetailThunk({ taskId }));
    dispatch(fetchTasksThunk());
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to reassign task.';
    console.log('[reassignTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const reassignTask = reassignTaskThunk;

/** 9. Send Reminder Thunk (POST /api/v1/tasks/:id/remind) */
export const remindTaskThunk = createAsyncThunk<
  RemindTaskResponse,
  { taskId: string; payload?: RemindTaskPayload; memberIds?: string[] },
  { rejectValue: string }
>('tasks/remindTask', async ({ taskId, payload, memberIds }, { rejectWithValue, dispatch }) => {
  try {
    console.log('[remindTask API] Reminding Task ID:', taskId);
    const hasMemberIds = Array.isArray(memberIds) && memberIds.length > 0;
    const payloadHasMemberIds =
      Array.isArray(payload?.memberIds) && payload.memberIds.length > 0;
    const body = payloadHasMemberIds
      ? payload
      : hasMemberIds
      ? { memberIds }
      : {};
    const response = await tasksServices.remindTask(taskId, body);
    dispatch(fetchTaskDetailThunk({ taskId }));
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to send task reminder.';
    console.log('[remindTask API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const remindTask = remindTaskThunk;

/** 9b. Check Reminder State Thunk (GET /api/v1/tasks/:id/reminder) */
export const fetchReminderStateThunk = createAsyncThunk<
  TaskReminderState,
  string,
  { rejectValue: string }
>('tasks/fetchReminderState', async (taskId, { rejectWithValue }) => {
  try {
    console.log('[fetchReminderState API] Checking reminder state for Task ID:', taskId);
    const response = await tasksServices.getReminderState(taskId);
    return response.reminder;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to fetch reminder state.';
    console.log('[fetchReminderState API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const fetchReminderState = fetchReminderStateThunk;

/** 10. Fetch Member Workload Thunk (GET /api/v1/tasks/workload) */
export const fetchWorkloadThunk = createAsyncThunk<
  TaskWorkloadResponse,
  string | undefined,
  { rejectValue: string }
>('tasks/fetchWorkload', async (today, { rejectWithValue }) => {
  try {
    console.log('[fetchWorkload API] Fetching workload...');
    const response = await tasksServices.getWorkload(today);
    console.log('[fetchWorkload API] Success Response:', response);
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to load workload.';
    console.log('[fetchWorkload API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const fetchWorkload = fetchWorkloadThunk;

/** 11. Add Comment Thunk (POST /api/v1/tasks/:id/comments) */
export const addTaskCommentThunk = createAsyncThunk<
  CreateTaskCommentResponse,
  { taskId: string; payload: CreateCommentPayload },
  { rejectValue: string }
>('tasks/addComment', async ({ taskId, payload }, { rejectWithValue, dispatch }) => {
  try {
    console.log('[addComment API] Task ID:', taskId, 'Payload:', payload);
    const response = await tasksServices.addComment(taskId, payload);
    dispatch(fetchTaskDetailThunk({ taskId, today: new Date().toISOString().slice(0, 10) }));
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to add comment.';
    console.log('[addComment API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const addTaskComment = addTaskCommentThunk;

/** 12. Fetch Task Comments Thunk (GET /api/v1/tasks/:id/comments) */
export const fetchTaskCommentsThunk = createAsyncThunk<
  TaskCommentsResponse,
  { taskId: string; before?: string; limit?: number; isLoadOlder?: boolean },
  { rejectValue: string }
>('tasks/fetchComments', async ({ taskId, before, limit }, { rejectWithValue }) => {
  try {
    console.log('[fetchComments API] Task ID:', taskId, 'Params:', { before, limit });
    const response = await tasksServices.getComments(taskId, before, limit ?? 30);
    return response;
  } catch (error: any) {
    const errorMsg =
      error?.response?.data?.message ||
      error?.message ||
      'Failed to fetch comments.';
    console.log('[fetchComments API] Error Response:', {
      status: error?.response?.status,
      data: error?.response?.data,
      message: errorMsg,
    });
    return rejectWithValue(
      Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
    );
  }
});
export const fetchTaskComments = fetchTaskCommentsThunk;

const tasksSlice = createSlice({
  name: 'tasks',
  initialState,
  reducers: {
    clearTasksError: (state) => {
      state.error = null;
    },
    clearSelectedTask: (state) => {
      state.selectedTask = null;
    },
    clearTaskComments: (state) => {
      state.taskComments = [];
      state.commentsPagination = {
        limit: 30,
        total: 0,
        hasOlder: false,
        olderCursor: null,
      };
      state.commentsLoading = false;
      state.commentsLoadingOlder = false;
      state.commentsError = null;
    },
    resetTasksState: () => initialState,
  },
  extraReducers: (builder) => {
    // List Tasks
    builder
      .addCase(fetchTasksByStatusThunk.pending, (state, action) => {
        state.byStatusInFlight[action.meta.arg.status] = true;
      })
      .addCase(fetchTasksByStatusThunk.fulfilled, (state, action) => {
        const { status } = action.meta.arg;
        const res = action.payload;
        const counts = res.counts ?? { pending: 0, completed: 0 };
        const summary = res.summary ?? { overdue: 0, dueThisWeek: 0 };
        const previous = state.byStatus[status];
        // Same list as before → keep the same array so the screen doesn't re-map it.
        const unchanged =
          previous && JSON.stringify(previous.items) === JSON.stringify(res.tasks ?? []);
        state.byStatus[status] = {
          items: unchanged ? previous!.items : res.tasks ?? [],
          counts,
          summary,
          fetchedAt: Date.now(),
          dateKey: tasksTodayKey(),
          stale: false,
        };
        state.byStatusInFlight[status] = false;
        state.byStatusFailed[status] = false;
        // Legacy fields, as fetchTasksThunk set them.
        state.tasks = res.tasks ?? [];
        state.counts = counts;
        state.summary = summary;
        if (res.doneThisWeek) state.doneThisWeek = res.doneThisWeek;
        if (res.pagination) {
          state.pagination = {
            page: res.pagination.page,
            total: res.pagination.total,
            hasNextPage: res.pagination.hasNextPage,
          };
        }
      })
      .addCase(fetchTasksByStatusThunk.rejected, (state, action) => {
        if (action.meta.condition) return; // skipped duplicate, nothing changed
        const { status } = action.meta.arg;
        state.byStatusInFlight[status] = false;
        state.byStatusFailed[status] = true;
      })
      .addCase(fetchTasksThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTasksThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.tasks = action.payload.tasks;
        state.counts = action.payload.counts;
        state.summary = action.payload.summary;
        state.doneThisWeek = action.payload.doneThisWeek;
        state.pagination = {
          page: action.payload.pagination.page,
          total: action.payload.pagination.total,
          hasNextPage: action.payload.pagination.hasNextPage,
        };
      })
      .addCase(fetchTasksThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to fetch tasks.';
      });

    // Create Task
    builder
      .addCase(createTaskThunk.pending, (state) => {
        state.actionLoading = true;
        state.error = null;
        state.success = false;
      })
      .addCase(createTaskThunk.fulfilled, (state) => {
        state.actionLoading = false;
        state.success = true;
        markTasksCacheStale(state);
      })
      .addCase(createTaskThunk.rejected, (state, action) => {
        state.actionLoading = false;
        state.error = action.payload || 'Failed to create task.';
      });

    // Task Detail
    builder
      .addCase(fetchTaskDetailThunk.pending, (state) => {
        state.detailLoading = true;
        state.error = null;
      })
      .addCase(fetchTaskDetailThunk.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.selectedTask = action.payload.task;
      })
      .addCase(fetchTaskDetailThunk.rejected, (state, action) => {
        state.detailLoading = false;
        state.error = action.payload || 'Failed to fetch task detail.';
      });

    // Complete Task
    builder.addCase(completeTaskThunk.fulfilled, (state, action) => {
      moveCachedTask(state, action.payload, 'DONE');
      state.tasks = state.tasks.filter((t) => t.id !== action.payload);
      if (state.counts) {
        state.counts.pending = Math.max(0, state.counts.pending - 1);
        state.counts.completed = state.counts.completed + 1;
      }
    });

    // Reopen Task
    builder.addCase(reopenTaskThunk.fulfilled, (state, action) => {
      moveCachedTask(state, action.payload, 'PENDING');
      state.tasks = state.tasks.filter((t) => t.id !== action.payload);
      if (state.counts) {
        state.counts.completed = Math.max(0, state.counts.completed - 1);
        state.counts.pending = state.counts.pending + 1;
      }
    });

    // Delete Task
    builder.addCase(deleteTaskThunk.fulfilled, (state, action) => {
      (Object.keys(state.byStatus) as TaskStatusKey[]).forEach((key) => {
        const entry = state.byStatus[key];
        if (!entry) return;
        const before = entry.items.length;
        entry.items = entry.items.filter((t) => t.id !== action.payload);
        if (entry.items.length !== before) {
          // Removed from this list → one fewer of this status, in every entry's counts.
          (Object.keys(state.byStatus) as TaskStatusKey[]).forEach((k) => {
            const e = state.byStatus[k];
            if (!e) return;
            if (key === 'PENDING') e.counts.pending = Math.max(0, e.counts.pending - 1);
            else e.counts.completed = Math.max(0, e.counts.completed - 1);
          });
        }
      });
      markTasksCacheStale(state);
      state.tasks = state.tasks.filter((t) => t.id !== action.payload);
      if (state.selectedTask?.id === action.payload) {
        state.selectedTask = null;
      }
    });

    // Edited or reassigned elsewhere: the cached lists may be out of date.
    builder.addCase(updateTaskThunk.fulfilled, markTasksCacheStale);
    builder.addCase(reassignTaskThunk.fulfilled, markTasksCacheStale);

    // Member Workload
    builder
      .addCase(fetchWorkloadThunk.pending, (state) => {
        state.workloadLoading = true;
      })
      .addCase(fetchWorkloadThunk.fulfilled, (state, action) => {
        state.workloadLoading = false;
        state.workload = action.payload.members;
      })
      .addCase(fetchWorkloadThunk.rejected, (state) => {
        state.workloadLoading = false;
      });

    // 12. Fetch Task Comments (GET /api/v1/tasks/:id/comments)
    builder
      .addCase(fetchTaskCommentsThunk.pending, (state, action) => {
        if (action.meta.arg.isLoadOlder) {
          state.commentsLoadingOlder = true;
        } else {
          state.commentsLoading = true;
        }
        state.commentsError = null;
      })
      .addCase(fetchTaskCommentsThunk.fulfilled, (state, action) => {
        state.commentsLoading = false;
        state.commentsLoadingOlder = false;
        state.commentsPagination = action.payload.pagination;
        if (action.meta.arg.isLoadOlder) {
          const existingIds = new Set(state.taskComments.map((c) => c.id));
          const newOlder = action.payload.comments.filter((c) => !existingIds.has(c.id));
          state.taskComments = [...newOlder, ...state.taskComments];
        } else {
          state.taskComments = action.payload.comments;
        }
      })
      .addCase(fetchTaskCommentsThunk.rejected, (state, action) => {
        state.commentsLoading = false;
        state.commentsLoadingOlder = false;
        state.commentsError = action.payload || 'Failed to fetch comments.';
      });

    // 13. Add Task Comment (POST /api/v1/tasks/:id/comments)
    builder.addCase(addTaskCommentThunk.fulfilled, (state, action) => {
      if (action.payload?.comment) {
        const newComment = action.payload.comment;
        if (!state.taskComments.some((c) => c.id === newComment.id)) {
          state.taskComments.push(newComment);
        }
        state.commentsPagination.total = (state.commentsPagination.total || 0) + 1;
      }
    });
  },
});

export const {
  clearTasksError,
  clearSelectedTask,
  clearTaskComments,
  resetTasksState,
} = tasksSlice.actions;
export default tasksSlice.reducer;
