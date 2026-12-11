import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';

export interface DocumentUploadFile {
  uri: string;
  name: string;
  type: string; // 'application/pdf' | 'image/jpeg' | 'image/png'
  size?: number;
}

export type DocumentItemKind = 'EVENT' | 'TASK' | 'REMINDER';

export interface ReadDocumentItem {
  id?: string;
  kind: DocumentItemKind;
  title: string;
  date?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  location?: string;
  notes?: string;
  memberIds?: string[];
  reminders?: string[];
  remindInvitees?: boolean;
  remindViewersToo?: boolean;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  needsDateCheck?: boolean;
  selected?: boolean;
}

export interface ReadDocumentResponse {
  success: boolean;
  status?: string;
  scanId: string;
  documentTitle: string;
  pageCount?: number;
  summary?: string;
  items: ReadDocumentItem[];
  vaultPrefill?: {
    recommended?: boolean;
    title?: string;
    hasExpiry?: boolean;
    dueOn?: string | null;
  };
  /** What the server read about the paper itself (document.* in the read response). */
  documentInfo?: ReadDocumentInfo;
}

export interface ReadDocumentInfo {
  /** BILL, PASSPORT, INSURANCE, OTHER… */
  type?: string;
  /** PERSONAL_DOCUMENT, ACTIONABLE, BOTH or OTHER. */
  category?: string;
  number?: string;
  nameOnDocument?: string;
  dueOn?: string;
  amount?: number;
}

export interface SaveDocumentItemPayload {
  kind: DocumentItemKind;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  memberIds: string[];
  notes?: string;
  reminders?: string[];
  remindInvitees?: boolean;
  remindViewersToo?: boolean;
}

export interface SaveDocumentVaultPayload {
  category: string;
  title: string;
  memberId: string;
  hasExpiry: boolean;
  dueOn?: string;
  reminderLeadDays?: number[];
  remindMemberIds?: string[];
  visibility?: 'ADULTS' | 'FAMILY' | string;
  notes?: string;
}

export interface SaveDocumentPayload {
  scanId?: string;
  documentTitle?: string;
  items?: SaveDocumentItemPayload[];
  vault?: SaveDocumentVaultPayload;
}

export interface SaveDocumentResponse {
  success?: boolean;
  message?: string;
  created?: {
    events?: any[];
    tasks?: any[];
    reminders?: any[];
    vaultItem?: any;
  };
  [key: string]: any;
}

function getLocalTodayYYYYMMDD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Logs a failed /documents call with how long it ran and why, so a "Network Error" can be told apart from a timeout or a server error. */
const logDocumentsError = (label: string, startedAt: number, err: any) => {
  const ms = Date.now() - startedAt;
  const hasResponse = Boolean(err?.response);
  console.log(`[${label}] ❌ FAILED after ${ms} ms (${(ms / 1000).toFixed(1)} s)`);
  console.log(
    `[${label}] Error detail:`,
    JSON.stringify(
      {
        failedAtTime: new Date().toLocaleTimeString(),
        durationMs: ms,
        axiosCode: err?.code ?? null, // ECONNABORTED = timeout, ERR_NETWORK = no reply from server
        message: err?.message ?? null,
        reachedServer: hasResponse,
        httpStatus: err?.response?.status ?? null,
        serverBody: err?.response?.data ?? null,
        reason: !hasResponse
          ? err?.code === 'ECONNABORTED'
            ? 'TIMEOUT: server did not answer in time'
            : 'NO RESPONSE: connection dropped / server unreachable / upload cut off'
          : 'SERVER ERROR: server answered with an error',
      },
      null,
      2,
    ),
  );
};

export const documentsServices = {
  /**
   * 1. Read a document (POST /api/v1/documents/read)
   * Sends multipart/form-data with `file` and local `today` (YYYY-MM-DD).
   */
  readDocument: async (
    file: DocumentUploadFile,
    today?: string,
  ): Promise<ReadDocumentResponse> => {
    const formData = new FormData();
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as any);

    const localToday = today || getLocalTodayYYYYMMDD();
    formData.append('today', localToday);

    console.log('[Documents API · POST /documents/read] Uploading:', {
      name: file.name,
      type: file.type,
      size: file.size,
      today: localToday,
    });

    const readStartedAt = Date.now();
    console.log(
      `[Documents API · POST /documents/read] ⏱ Started at ${new Date(readStartedAt).toLocaleTimeString()}`,
    );
    let response: any;
    try {
      response = await apiClient.post<any>(
        API_ROUTES.DOCUMENTS_READ,
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 60000,
        },
      );
    } catch (err: any) {
      logDocumentsError('Documents API · POST /documents/read', readStartedAt, err);
      throw err;
    }
    const readMs = Date.now() - readStartedAt;
    console.log(
      `[Documents API · POST /documents/read] ✅ HTTP ${response?.status} after ${readMs} ms (${(readMs / 1000).toFixed(1)} s)`,
    );

    const raw = response.data?.data ?? response.data ?? {};
    console.log(
      '[Documents API · POST /documents/read] Full response JSON:\n' +
        JSON.stringify(raw, null, 2),
    );

    const normalizeItem = (
      item: any,
      fallbackKind?: DocumentItemKind,
    ): ReadDocumentItem => {
      const rawKind = String(item?.kind ?? item?.type ?? fallbackKind ?? 'TASK').toUpperCase();
      const kind: DocumentItemKind =
        rawKind === 'EVENT' || rawKind === 'TASK' || rawKind === 'REMINDER'
          ? rawKind
          : 'TASK';
      const rawConf =
        typeof item?.confidence === 'object' && item?.confidence !== null
          ? item.confidence.level ?? item.confidence.status ?? item.confidence.label
          : item?.confidence ?? item?.confidenceLevel ?? item?.status;

      const rawTime = item?.time;
      const startTimeStr =
        typeof item?.startTime === 'string'
          ? item.startTime
          : typeof rawTime === 'string'
            ? rawTime
            : rawTime && typeof rawTime === 'object' && typeof rawTime.start === 'string'
              ? rawTime.start
              : undefined;
      const endTimeStr =
        typeof item?.endTime === 'string'
          ? item.endTime
          : rawTime && typeof rawTime === 'object' && typeof rawTime.end === 'string'
            ? rawTime.end
            : undefined;

      return {
        id: item?.id ? String(item.id) : undefined,
        kind,
        title: String(item?.title ?? item?.name ?? ''),
        date:
          typeof (item?.date ?? item?.dueDate ?? item?.dueOn) === 'string'
            ? (item?.date ?? item?.dueDate ?? item?.dueOn)
            : undefined,
        startTime: startTimeStr,
        endTime: endTimeStr,
        location: typeof item?.location === 'string' ? item.location : undefined,
        notes:
          typeof (item?.notes ?? item?.description) === 'string'
            ? (item?.notes ?? item?.description)
            : undefined,
        memberIds: Array.isArray(item?.memberIds)
          ? item.memberIds.map(String)
          : Array.isArray(item?.suggestedMemberIds)
            ? item.suggestedMemberIds.map(String)
            : undefined,
        reminders: Array.isArray(item?.reminders) ? item.reminders : undefined,
        remindInvitees: item?.remindInvitees,
        remindViewersToo: item?.remindViewersToo,
        confidence: rawConf ? String(rawConf) : undefined,
        needsDateCheck: Boolean(
          item?.needsDateCheck ??
            item?.dateAmbiguous ??
            (Array.isArray(item?.dateOptions) && item.dateOptions.length > 0),
        ),
        selected:
          typeof item?.selected === 'boolean' ? item.selected : undefined,
      };
    };

    const rawItemsArray =
      (Array.isArray(raw.items) && raw.items) ||
      (Array.isArray(raw.suggestions) && raw.suggestions) ||
      (Array.isArray(raw.actions) && raw.actions) ||
      (Array.isArray(raw.extractedItems) && raw.extractedItems) ||
      (Array.isArray(raw.extracted?.items) && raw.extracted.items) ||
      null;

    let items: ReadDocumentItem[] = [];
    if (rawItemsArray) {
      items = rawItemsArray.map((it: any) => normalizeItem(it));
    } else {
      const events = Array.isArray(raw.events) ? raw.events.map((it: any) => normalizeItem(it, 'EVENT')) : [];
      const tasks = Array.isArray(raw.tasks) ? raw.tasks.map((it: any) => normalizeItem(it, 'TASK')) : [];
      const reminders = Array.isArray(raw.reminders) ? raw.reminders.map((it: any) => normalizeItem(it, 'REMINDER')) : [];
      items = [...events, ...tasks, ...reminders];
    }

    const docTitle =
      raw.documentTitle ??
      raw.document?.title ??
      raw.document?.fileName ??
      file.name;
    const pages = raw.pageCount ?? raw.document?.pages;
    const rawSummary = raw.summary ?? raw.document?.summary ?? raw.aiSummary;
    const summary = Array.isArray(rawSummary)
      ? rawSummary.filter((s: any) => typeof s === 'string' && s.trim()).join('\n')
      : typeof rawSummary === 'string'
        ? rawSummary
        : undefined;

    const vaultOption = Array.isArray(raw.saveOptions)
      ? raw.saveOptions.find((o: any) => o?.option === 'SAVE_TO_VAULT')
      : undefined;

    const doc = raw.document && typeof raw.document === 'object' ? raw.document : {};
    const str = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    const documentInfo: ReadDocumentInfo = {
      type: str(doc.type),
      category: str(doc.category),
      number: str(doc.number),
      nameOnDocument: str(doc.nameOnDocument),
      dueOn: str(doc.dueOn),
      amount: typeof doc.amount === 'number' ? doc.amount : undefined,
    };

    console.log('[Documents API · POST /documents/read] Parsed:', {
      scanId: raw.scanId,
      status: raw.status,
      documentTitle: docTitle,
      pageCount: pages,
      itemCount: items.length,
      type: documentInfo.type,
      hasNumber: Boolean(documentInfo.number),
      hasName: Boolean(documentInfo.nameOnDocument),
      vaultPrefill: vaultOption?.prefill ?? null,
    });

    return {
      success: raw.success ?? true,
      status: raw.status,
      scanId: raw.scanId || '',
      documentTitle: docTitle,
      pageCount: pages,
      summary,
      items,
      vaultPrefill: vaultOption
        ? {
            recommended: Boolean(vaultOption.recommended),
            title: vaultOption.prefill?.title,
            hasExpiry: Boolean(vaultOption.prefill?.hasExpiry),
            dueOn: vaultOption.prefill?.dueOn ?? null,
          }
        : undefined,
      documentInfo,
    };
  },

  /**
   * 2. SAVE the document to vault / event / task / reminder (POST /api/v1/documents/save)
   */
  saveDocument: async (
    payload: SaveDocumentPayload,
  ): Promise<SaveDocumentResponse> => {
    console.log(
      '[Documents API · POST /documents/save] Payload JSON:\n' +
        JSON.stringify(payload, null, 2),
    );

    const saveStartedAt = Date.now();
    let response: any;
    try {
      response = await apiClient.post<SaveDocumentResponse>(
        API_ROUTES.DOCUMENTS_SAVE,
        payload,
      );
    } catch (err: any) {
      logDocumentsError('Documents API · POST /documents/save', saveStartedAt, err);
      throw err;
    }
    const saveMs = Date.now() - saveStartedAt;
    console.log(
      `[Documents API · POST /documents/save] ✅ HTTP ${response?.status} after ${saveMs} ms. Response JSON:\n` +
        JSON.stringify(response.data, null, 2),
    );

    return response.data;
  },
};

export default documentsServices;
