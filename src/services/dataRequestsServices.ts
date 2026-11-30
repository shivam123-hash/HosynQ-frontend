import { Platform, Share } from 'react-native';
import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';
import { tokenService } from '../units/TokenServices';

export type DataRequestKind = 'EXPORT' | 'CORRECT' | 'ERASE';
export type DataRequestMethod = 'PHONE' | 'EMAIL';
export type DataRequestStatus =
  | 'IN_PROGRESS'
  | 'READY'
  | 'DONE'
  | 'CANCELLED'
  | 'EXPIRED';

export interface DataRequestApiItem {
  id: string;
  requestId: string;
  kind: DataRequestKind;
  subject: string | null;
  message: string | null;
  status: DataRequestStatus;
  receivedAt: string;
  identityCheckedAt: string | null;
  identityMethod: DataRequestMethod;
  readyAt: string | null;
  downloadExpiresAt: string | null;
  doneAt: string | null;
  cancelledAt: string | null;
  canDownload: boolean;
  canCancel: boolean;
  downloadValidDays: number;
}

export interface StartDataRequestPayload {
  kind: DataRequestKind;
  method: DataRequestMethod;
  subject?: string;
  message?: string;
}

export interface StartDataRequestResponse {
  success: boolean;
  method: DataRequestMethod;
  sentTo: string;
  expiresInMinutes: number;
  code?: string;
}

export interface ConfirmDataRequestResponse {
  success: boolean;
  request: DataRequestApiItem;
}

export interface ListDataRequestsQuery {
  limit?: number;
  before?: string;
}

export interface ListDataRequestsResponse {
  success: boolean;
  replyWithinDays: number;
  requests: DataRequestApiItem[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export interface GetDataRequestResponse {
  success: boolean;
  request: DataRequestApiItem;
}

export interface CancelDataRequestResponse {
  success: boolean;
  message: string;
  request: DataRequestApiItem;
}

export interface DeleteDataRequestResponse {
  success: boolean;
  message: string;
}

export interface DownloadDataExportResult {
  success: boolean;
  fileName: string;
  byteLength: number;
  jsonText: string;
  openedNatively: boolean;
  filePath?: string;
}

const buildCleanStartPayload = (
  payload: StartDataRequestPayload
): StartDataRequestPayload => {
  const trimmedSubject = payload.subject?.trim();
  const trimmedMessage = payload.message?.trim();

  if (payload.kind === 'CORRECT' || payload.kind === 'ERASE') {
    if (!trimmedMessage) {
      throw new Error('Tell us what to correct or erase.');
    }
    return {
      kind: payload.kind,
      method: payload.method,
      ...(trimmedSubject ? { subject: trimmedSubject.slice(0, 80) } : {}),
      message: trimmedMessage.slice(0, 2000),
    };
  }

  return {
    kind: payload.kind,
    method: payload.method,
    ...(trimmedSubject ? { subject: trimmedSubject.slice(0, 80) } : {}),
    ...(trimmedMessage ? { message: trimmedMessage.slice(0, 2000) } : {}),
  };
};

const dataRequestsServices = {
  /** 1. Start a data request and send 6-digit OTP (POST /api/v1/data-requests/start) */
  startRequest: async (
    payload: StartDataRequestPayload
  ): Promise<StartDataRequestResponse> => {
    const cleanPayload = buildCleanStartPayload(payload);
    try {
      console.log('[DataRequests API · POST /start] Request:', {
        kind: cleanPayload.kind,
        method: cleanPayload.method,
        hasSubject: Boolean(cleanPayload.subject),
      });
      const response = await apiClient.post<StartDataRequestResponse>(
        API_ROUTES.DATA_REQUEST_START,
        cleanPayload
      );
      console.log('[DataRequests API · POST /start] Success:', {
        method: response.data?.method,
        sentTo: response.data?.sentTo,
        expiresInMinutes: response.data?.expiresInMinutes,
      });
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · POST /start] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 2. Confirm 6-digit OTP code (POST /api/v1/data-requests/confirm) */
  confirmRequest: async (code: string): Promise<ConfirmDataRequestResponse> => {
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter a valid 6-digit verification code.');
    }
    try {
      console.log('[DataRequests API · POST /confirm] Confirming OTP...');
      const response = await apiClient.post<ConfirmDataRequestResponse>(
        API_ROUTES.DATA_REQUEST_CONFIRM,
        { code: cleanCode }
      );
      console.log('[DataRequests API · POST /confirm] Success:', {
        id: response.data?.request?.id,
        requestId: response.data?.request?.requestId,
        status: response.data?.request?.status,
      });
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · POST /confirm] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 3. List non-deleted data requests (GET /api/v1/data-requests) */
  listRequests: async (
    query?: ListDataRequestsQuery
  ): Promise<ListDataRequestsResponse> => {
    try {
      const params: Record<string, any> = {
        limit: query?.limit ?? 20,
      };
      if (query?.before) {
        params.before = query.before;
      }
      console.log('[DataRequests API · GET /data-requests] Query:', params);
      const response = await apiClient.get<ListDataRequestsResponse>(
        API_ROUTES.DATA_REQUESTS,
        { params }
      );
      console.log('[DataRequests API · GET /data-requests] Success:', {
        count: response.data?.requests?.length ?? 0,
        hasMore: response.data?.pagination?.hasMore,
      });
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · GET /data-requests] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 4. Get one request status by UUID (GET /api/v1/data-requests/:id) */
  getRequestStatus: async (id: string): Promise<GetDataRequestResponse> => {
    try {
      console.log('[DataRequests API · GET /data-requests/:id] Fetching:', id);
      const response = await apiClient.get<GetDataRequestResponse>(
        API_ROUTES.DATA_REQUEST_BY_ID(id)
      );
      console.log('[DataRequests API · GET /data-requests/:id] Success:', {
        id: response.data?.request?.id,
        status: response.data?.request?.status,
      });
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · GET /data-requests/:id] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 5. Download JSON export (GET /api/v1/data-requests/:id/download) */
  downloadData: async (
    id: string,
    filenameCode?: string
  ): Promise<DownloadDataExportResult> => {
    const safeCode = filenameCode || id;
    const fileName = `hosynq-data-${safeCode}.json`;
    try {
      console.log('[DataRequests API · GET /download] Request:', { id, fileName });

      let BlobUtil: any = null;
      try {
        // @ts-ignore optional peer dependency checked at runtime
        BlobUtil = require('react-native-blob-util')?.default ?? null;
      } catch {
        BlobUtil = null;
      }

      if (BlobUtil?.fs?.dirs && BlobUtil?.config) {
        const accessToken = await tokenService.getAccessToken();
        const activeBase = apiClient.defaults.baseURL || '';
        const targetDir =
          Platform.OS === 'ios'
            ? BlobUtil.fs.dirs.DocumentDir
            : BlobUtil.fs.dirs.DownloadDir;
        const path = `${targetDir}/${fileName}`;
        const url = `${activeBase.replace(/\/$/, '')}/${API_ROUTES.DATA_REQUEST_DOWNLOAD(id)}`;

        const res = await BlobUtil.config({
          fileCache: true,
          path,
          ...(Platform.OS === 'android'
            ? {
                addAndroidDownloads: {
                  useDownloadManager: true,
                  notification: true,
                  mime: 'application/json',
                  title: fileName,
                  description: 'HosynQ Personal Data Export',
                  path,
                },
              }
            : {}),
        }).fetch('GET', url, {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          Accept: 'application/json',
        });

        const savedPath = res.path();
        if (Platform.OS === 'ios' && BlobUtil.ios?.openDocument) {
          BlobUtil.ios.openDocument(savedPath);
        } else if (
          Platform.OS === 'android' &&
          BlobUtil.android?.actionViewIntent
        ) {
          BlobUtil.android.actionViewIntent(savedPath, 'application/json');
        }

        return {
          success: true,
          fileName,
          byteLength: 0,
          jsonText: '',
          openedNatively: true,
          filePath: savedPath,
        };
      }

      const response = await apiClient.get<string | Record<string, any>>(
        API_ROUTES.DATA_REQUEST_DOWNLOAD(id),
        {
          responseType: 'text',
          headers: { Accept: 'application/json' },
        }
      );

      const jsonText =
        typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data ?? {}, null, 2);

      let openedNatively = false;
      if (jsonText) {
        try {
          await Share.share({
            title: fileName,
            message: jsonText,
          });
          openedNatively = true;
        } catch (shareErr) {
          console.log('[DataRequests API · Share JSON] Share error:', shareErr);
        }
      }

      return {
        success: true,
        fileName,
        byteLength: jsonText.length,
        jsonText,
        openedNatively,
      };
    } catch (error: any) {
      console.log('[DataRequests API · GET /download] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 6. Cancel an in-progress/ready request (POST /api/v1/data-requests/:id/cancel) */
  cancelRequest: async (id: string): Promise<CancelDataRequestResponse> => {
    try {
      console.log('[DataRequests API · POST /cancel] Request:', id);
      const response = await apiClient.post<CancelDataRequestResponse>(
        API_ROUTES.DATA_REQUEST_CANCEL(id)
      );
      console.log('[DataRequests API · POST /cancel] Success:', {
        id: response.data?.request?.id,
        status: response.data?.request?.status,
      });
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · POST /cancel] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 7. Delete a finished/cancelled/expired request (DELETE /api/v1/data-requests/:id) */
  deleteRequest: async (id: string): Promise<DeleteDataRequestResponse> => {
    try {
      console.log('[DataRequests API · DELETE /:id] Request:', id);
      const response = await apiClient.delete<DeleteDataRequestResponse>(
        API_ROUTES.DATA_REQUEST_BY_ID(id)
      );
      console.log('[DataRequests API · DELETE /:id] Success:', response.data);
      return response.data;
    } catch (error: any) {
      console.log('[DataRequests API · DELETE /:id] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },
};

export default dataRequestsServices;
