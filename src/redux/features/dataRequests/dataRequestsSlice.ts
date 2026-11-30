import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import dataRequestsServices, {
  CancelDataRequestResponse,
  ConfirmDataRequestResponse,
  DataRequestApiItem,
  DataRequestKind,
  DataRequestMethod,
  DeleteDataRequestResponse,
  DownloadDataExportResult,
  GetDataRequestResponse,
  ListDataRequestsQuery,
  ListDataRequestsResponse,
  StartDataRequestPayload,
  StartDataRequestResponse,
} from '../../../services/dataRequestsServices';

export interface PendingDataRequestChallenge {
  kind: DataRequestKind;
  method: DataRequestMethod;
  sentTo: string;
  expiresInMinutes: number;
  subject?: string;
  message?: string;
  devCode?: string;
}

export interface DataRequestsState {
  requests: DataRequestApiItem[];
  replyWithinDays: number;
  selectedRequest: DataRequestApiItem | null;
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
  pendingChallenge: PendingDataRequestChallenge | null;
  hasLoaded: boolean;
  loading: boolean;
  loadingMore: boolean;
  detailLoading: boolean;
  starting: boolean;
  confirming: boolean;
  cancelling: boolean;
  deleting: boolean;
  downloading: boolean;
  error: string | null;
}

const initialState: DataRequestsState = {
  requests: [],
  replyWithinDays: 30,
  selectedRequest: null,
  pagination: {
    limit: 20,
    hasMore: false,
    nextCursor: null,
  },
  pendingChallenge: null,
  hasLoaded: false,
  loading: false,
  loadingMore: false,
  detailLoading: false,
  starting: false,
  confirming: false,
  cancelling: false,
  deleting: false,
  downloading: false,
  error: null,
};

const extractErr = (error: any, fallback: string): string => {
  const msg = error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(msg) ? msg.join(', ') : String(msg);
};

export const fetchDataRequestsThunk = createAsyncThunk<
  ListDataRequestsResponse & { isAppend: boolean },
  ListDataRequestsQuery | undefined,
  { rejectValue: string }
>('dataRequests/fetchList', async (query, { rejectWithValue }) => {
  try {
    const res = await dataRequestsServices.listRequests(query);
    return { ...res, isAppend: Boolean(query?.before) };
  } catch (error: any) {
    return rejectWithValue(extractErr(error, 'Failed to load data requests.'));
  }
});

export const fetchDataRequestDetailThunk = createAsyncThunk<
  GetDataRequestResponse,
  string,
  { rejectValue: string }
>('dataRequests/fetchDetail', async (id, { rejectWithValue }) => {
  try {
    return await dataRequestsServices.getRequestStatus(id);
  } catch (error: any) {
    return rejectWithValue(
      extractErr(error, 'Failed to load request status.')
    );
  }
});

export const startDataRequestThunk = createAsyncThunk<
  StartDataRequestResponse & { payload: StartDataRequestPayload },
  StartDataRequestPayload,
  { rejectValue: string }
>('dataRequests/start', async (payload, { rejectWithValue }) => {
  try {
    const res = await dataRequestsServices.startRequest(payload);
    return { ...res, payload };
  } catch (error: any) {
    return rejectWithValue(
      extractErr(error, 'Unable to send verification code.')
    );
  }
});

export const confirmDataRequestThunk = createAsyncThunk<
  ConfirmDataRequestResponse,
  string,
  { rejectValue: string }
>('dataRequests/confirm', async (code, { dispatch, rejectWithValue }) => {
  try {
    const res = await dataRequestsServices.confirmRequest(code);
    await dispatch(fetchDataRequestsThunk({ limit: 20 }));
    return res;
  } catch (error: any) {
    return rejectWithValue(extractErr(error, 'Invalid verification code.'));
  }
});

export const cancelDataRequestThunk = createAsyncThunk<
  CancelDataRequestResponse,
  string,
  { rejectValue: string }
>('dataRequests/cancel', async (id, { rejectWithValue }) => {
  try {
    return await dataRequestsServices.cancelRequest(id);
  } catch (error: any) {
    return rejectWithValue(extractErr(error, 'Unable to cancel request.'));
  }
});

export const deleteDataRequestThunk = createAsyncThunk<
  DeleteDataRequestResponse & { id: string },
  string,
  { rejectValue: string }
>('dataRequests/delete', async (id, { rejectWithValue }) => {
  try {
    const res = await dataRequestsServices.deleteRequest(id);
    return { ...res, id };
  } catch (error: any) {
    return rejectWithValue(extractErr(error, 'Unable to remove request.'));
  }
});

export const downloadDataRequestThunk = createAsyncThunk<
  DownloadDataExportResult,
  { id: string; filenameCode?: string },
  { rejectValue: string }
>('dataRequests/download', async ({ id, filenameCode }, { rejectWithValue }) => {
  try {
    return await dataRequestsServices.downloadData(id, filenameCode);
  } catch (error: any) {
    return rejectWithValue(extractErr(error, 'Unable to download your data.'));
  }
});

const dataRequestsSlice = createSlice({
  name: 'dataRequests',
  initialState,
  reducers: {
    clearPendingChallenge: (state) => {
      state.pendingChallenge = null;
    },
    clearDataRequestError: (state) => {
      state.error = null;
    },
    setSelectedDataRequest: (
      state,
      action: PayloadAction<DataRequestApiItem | null>
    ) => {
      state.selectedRequest = action.payload;
    },
    resetDataRequestsState: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDataRequestsThunk.pending, (state, action) => {
        if (action.meta.arg?.before) {
          state.loadingMore = true;
        } else {
          state.loading = true;
        }
        state.error = null;
      })
      .addCase(fetchDataRequestsThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.loadingMore = false;
        state.hasLoaded = true;
        state.error = null;
        if (typeof action.payload.replyWithinDays === 'number') {
          state.replyWithinDays = action.payload.replyWithinDays;
        }
        const incoming = action.payload.requests || [];
        if (action.payload.isAppend) {
          const seen = new Set(state.requests.map((r) => r.id));
          for (const item of incoming) {
            if (!seen.has(item.id)) {
              state.requests.push(item);
            }
          }
        } else {
          state.requests = incoming;
        }
        state.pagination = action.payload.pagination || {
          limit: 20,
          hasMore: false,
          nextCursor: null,
        };
      })
      .addCase(fetchDataRequestsThunk.rejected, (state, action) => {
        state.loading = false;
        state.loadingMore = false;
        state.error = action.payload || 'Failed to load data requests.';
      });

    builder
      .addCase(fetchDataRequestDetailThunk.pending, (state) => {
        state.detailLoading = true;
        state.error = null;
      })
      .addCase(fetchDataRequestDetailThunk.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.error = null;
        const req = action.payload.request;
        state.selectedRequest = req;
        const idx = state.requests.findIndex((r) => r.id === req.id);
        if (idx >= 0) {
          state.requests[idx] = req;
        }
      })
      .addCase(fetchDataRequestDetailThunk.rejected, (state, action) => {
        state.detailLoading = false;
        state.error = action.payload || 'Failed to load request status.';
      });

    builder
      .addCase(startDataRequestThunk.pending, (state) => {
        state.starting = true;
        state.error = null;
      })
      .addCase(startDataRequestThunk.fulfilled, (state, action) => {
        state.starting = false;
        state.error = null;
        state.pendingChallenge = {
          kind: action.payload.payload.kind,
          method: action.payload.method || action.payload.payload.method,
          sentTo: action.payload.sentTo,
          expiresInMinutes: action.payload.expiresInMinutes || 10,
          subject: action.payload.payload.subject,
          message: action.payload.payload.message,
          devCode: action.payload.code,
        };
      })
      .addCase(startDataRequestThunk.rejected, (state, action) => {
        state.starting = false;
        state.error = action.payload || 'Unable to send verification code.';
      });

    builder
      .addCase(confirmDataRequestThunk.pending, (state) => {
        state.confirming = true;
        state.error = null;
      })
      .addCase(confirmDataRequestThunk.fulfilled, (state, action) => {
        state.confirming = false;
        state.error = null;
        state.pendingChallenge = null;
        const created = action.payload.request;
        state.selectedRequest = created;
        if (created && !state.requests.some((r) => r.id === created.id)) {
          state.requests.unshift(created);
        }
      })
      .addCase(confirmDataRequestThunk.rejected, (state, action) => {
        state.confirming = false;
        state.error = action.payload || 'Invalid verification code.';
      });

    builder
      .addCase(cancelDataRequestThunk.pending, (state) => {
        state.cancelling = true;
        state.error = null;
      })
      .addCase(cancelDataRequestThunk.fulfilled, (state, action) => {
        state.cancelling = false;
        state.error = null;
        const updated = action.payload.request;
        state.selectedRequest = updated;
        state.requests = state.requests.map((r) =>
          r.id === updated.id ? updated : r
        );
      })
      .addCase(cancelDataRequestThunk.rejected, (state, action) => {
        state.cancelling = false;
        state.error = action.payload || 'Unable to cancel request.';
      });

    builder
      .addCase(deleteDataRequestThunk.pending, (state) => {
        state.deleting = true;
        state.error = null;
      })
      .addCase(deleteDataRequestThunk.fulfilled, (state, action) => {
        state.deleting = false;
        state.error = null;
        const deletedId = action.payload.id;
        state.requests = state.requests.filter((r) => r.id !== deletedId);
        if (state.selectedRequest?.id === deletedId) {
          state.selectedRequest = null;
        }
      })
      .addCase(deleteDataRequestThunk.rejected, (state, action) => {
        state.deleting = false;
        state.error = action.payload || 'Unable to remove request.';
      });

    builder
      .addCase(downloadDataRequestThunk.pending, (state) => {
        state.downloading = true;
        state.error = null;
      })
      .addCase(downloadDataRequestThunk.fulfilled, (state) => {
        state.downloading = false;
        state.error = null;
      })
      .addCase(downloadDataRequestThunk.rejected, (state, action) => {
        state.downloading = false;
        state.error = action.payload || 'Unable to download your data.';
      });
  },
});

export const {
  clearPendingChallenge,
  clearDataRequestError,
  setSelectedDataRequest,
  resetDataRequestsState,
} = dataRequestsSlice.actions;

export default dataRequestsSlice.reducer;
