import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import consentsServices, {
  ConsentApiItem,
  ConsentCounts,
  ConsentStatusFilter,
  DownloadLedgerPdfResult,
  GiveConsentPayload,
  GiveConsentResponse,
  ListConsentsResponse,
  WithdrawConsentResponse,
} from '../../../services/consentsServices';

export interface ConsentsState {
  consents: ConsentApiItem[];
  counts: ConsentCounts;
  activeStatus: ConsentStatusFilter;
  hasLoaded: boolean;
  loading: boolean;
  submittingId: string | null;
  givingConsent: boolean;
  downloadingPdf: boolean;
  error: string | null;
}

const initialState: ConsentsState = {
  consents: [],
  counts: { all: 0, active: 0, withdrawn: 0 },
  activeStatus: 'ALL',
  hasLoaded: false,
  loading: false,
  submittingId: null,
  givingConsent: false,
  downloadingPdf: false,
  error: null,
};

const extractErrorMessage = (error: any, fallback: string): string => {
  const msg = error?.response?.data?.message || error?.message || fallback;
  return Array.isArray(msg) ? msg.join(', ') : String(msg);
};

export const fetchConsentsThunk = createAsyncThunk<
  ListConsentsResponse & { requestedStatus: ConsentStatusFilter },
  ConsentStatusFilter | undefined,
  { rejectValue: string }
>('consents/fetchConsents', async (status = 'ALL', { rejectWithValue }) => {
  try {
    const res = await consentsServices.listConsents(status);
    return { ...res, requestedStatus: status };
  } catch (error: any) {
    return rejectWithValue(
      extractErrorMessage(error, 'Failed to load consent ledger.')
    );
  }
});

export const giveConsentThunk = createAsyncThunk<
  GiveConsentResponse,
  GiveConsentPayload,
  { rejectValue: string }
>('consents/giveConsent', async (payload, { dispatch, getState, rejectWithValue }) => {
  try {
    const res = await consentsServices.giveConsent(payload);
    const state = getState() as { consents?: ConsentsState };
    const statusToRefresh = state?.consents?.activeStatus ?? 'ALL';
    await dispatch(fetchConsentsThunk(statusToRefresh));
    return res;
  } catch (error: any) {
    return rejectWithValue(
      extractErrorMessage(error, 'Failed to record consent.')
    );
  }
});

export const withdrawConsentThunk = createAsyncThunk<
  WithdrawConsentResponse,
  string,
  { rejectValue: string }
>('consents/withdrawConsent', async (consentId, { dispatch, getState, rejectWithValue }) => {
  try {
    const res = await consentsServices.withdrawConsent(consentId);
    const state = getState() as { consents?: ConsentsState };
    const statusToRefresh = state?.consents?.activeStatus ?? 'ALL';
    await dispatch(fetchConsentsThunk(statusToRefresh));
    return res;
  } catch (error: any) {
    return rejectWithValue(
      extractErrorMessage(error, 'Failed to withdraw consent.')
    );
  }
});

export const downloadConsentLedgerPdfThunk = createAsyncThunk<
  DownloadLedgerPdfResult,
  void,
  { rejectValue: string }
>('consents/downloadLedgerPdf', async (_, { rejectWithValue }) => {
  try {
    return await consentsServices.downloadLedgerPdf();
  } catch (error: any) {
    return rejectWithValue(
      extractErrorMessage(error, 'Failed to download consent ledger PDF.')
    );
  }
});

const consentsSlice = createSlice({
  name: 'consents',
  initialState,
  reducers: {
    setActiveConsentStatus: (
      state,
      action: PayloadAction<ConsentStatusFilter>
    ) => {
      state.activeStatus = action.payload;
    },
    clearConsentError: (state) => {
      state.error = null;
    },
    resetConsentsState: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConsentsThunk.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        if (action.meta.arg) {
          state.activeStatus = action.meta.arg;
        }
      })
      .addCase(fetchConsentsThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.hasLoaded = true;
        state.error = null;
        state.consents = action.payload.consents || [];
        state.counts = action.payload.counts || {
          all: state.consents.length,
          active: state.consents.filter((c) => c.status === 'ACTIVE').length,
          withdrawn: state.consents.filter((c) => c.status === 'WITHDRAWN').length,
        };
        state.activeStatus = action.payload.requestedStatus;
      })
      .addCase(fetchConsentsThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load consent ledger.';
      });

    builder
      .addCase(giveConsentThunk.pending, (state, action) => {
        state.givingConsent = true;
        if (action.meta.arg?.consentId) {
          state.submittingId = action.meta.arg.consentId;
        }
        state.error = null;
      })
      .addCase(giveConsentThunk.fulfilled, (state) => {
        state.givingConsent = false;
        state.submittingId = null;
        state.error = null;
      })
      .addCase(giveConsentThunk.rejected, (state, action) => {
        state.givingConsent = false;
        state.submittingId = null;
        state.error = action.payload || 'Failed to record consent.';
      });

    builder
      .addCase(withdrawConsentThunk.pending, (state, action) => {
        state.submittingId = action.meta.arg;
        state.error = null;
      })
      .addCase(withdrawConsentThunk.fulfilled, (state, action) => {
        state.submittingId = null;
        state.error = null;
        const updated = action.payload?.consent;
        if (updated?.id) {
          state.consents = state.consents.map((item) =>
            item.id === updated.id ? { ...item, ...updated } : item
          );
        }
      })
      .addCase(withdrawConsentThunk.rejected, (state, action) => {
        state.submittingId = null;
        state.error = action.payload || 'Failed to withdraw consent.';
      });

    builder
      .addCase(downloadConsentLedgerPdfThunk.pending, (state) => {
        state.downloadingPdf = true;
        state.error = null;
      })
      .addCase(downloadConsentLedgerPdfThunk.fulfilled, (state) => {
        state.downloadingPdf = false;
        state.error = null;
      })
      .addCase(downloadConsentLedgerPdfThunk.rejected, (state, action) => {
        state.downloadingPdf = false;
        state.error = action.payload || 'Failed to download consent ledger PDF.';
      });
  },
});

export const {
  setActiveConsentStatus,
  clearConsentError,
  resetConsentsState,
} = consentsSlice.actions;

export default consentsSlice.reducer;
