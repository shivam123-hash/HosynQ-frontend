import { Platform, Share } from 'react-native';
import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';
import { tokenService } from '../units/TokenServices';

export type ConsentKind =
  | 'TERMS'
  | 'HEALTH_AND_ID'
  | 'LOCATION'
  | 'DOCUMENT_READING'
  | 'MARKETING';

export type ConsentStatusFilter = 'ALL' | 'ACTIVE' | 'WITHDRAWN';
export type ConsentStatus = 'ACTIVE' | 'WITHDRAWN';

export interface ConsentMemberSummary {
  memberId: string;
  fullName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
}

export interface ConsentApiItem {
  id: string;
  kind: ConsentKind;
  version?: string | null;
  member: ConsentMemberSummary | null;
  asGuardian: boolean;
  status: ConsentStatus;
  givenAt: string;
  withdrawnAt: string | null;
  canWithdraw: boolean;
}

export interface ConsentCounts {
  all: number;
  active: number;
  withdrawn: number;
}

export interface ListConsentsResponse {
  success: boolean;
  counts: ConsentCounts;
  consents: ConsentApiItem[];
}

export interface GiveConsentPayload {
  kind: ConsentKind;
  memberId?: string;
  /** Optional local record id used only for row spinner state; never sent to API */
  consentId?: string;
}

export interface GiveConsentResponse {
  success: boolean;
  consent: ConsentApiItem;
}

export interface WithdrawConsentResponse {
  success: boolean;
  message: string;
  consent: Partial<ConsentApiItem> & {
    id: string;
    status: ConsentStatus;
    withdrawnAt: string | null;
    canWithdraw: boolean;
  };
}

export interface DownloadLedgerPdfResult {
  success: boolean;
  fileName: string;
  byteLength: number;
  base64: string;
  filePath?: string;
  openedNatively: boolean;
  requiresNativeFileModule?: boolean;
}

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    const triplet = (b1 << 16) | (b2 << 8) | b3;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += i + 1 < bytes.length ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += i + 2 < bytes.length ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return output;
};

const validateGiveConsentPayload = (payload: GiveConsentPayload): GiveConsentPayload => {
  if (payload.kind === 'HEALTH_AND_ID' && !payload.memberId) {
    throw new Error('memberId is required for HEALTH_AND_ID.');
  }
  if (
    (payload.kind === 'TERMS' ||
      payload.kind === 'DOCUMENT_READING' ||
      payload.kind === 'MARKETING') &&
    payload.memberId
  ) {
    // Strip forbidden memberId instead of letting server reject with 400
    return { kind: payload.kind };
  }
  if (payload.memberId) {
    return { kind: payload.kind, memberId: payload.memberId };
  }
  return { kind: payload.kind };
};

const consentsServices = {
  /** 1. List consents with tab counts (GET /api/v1/consents?status=ALL|ACTIVE|WITHDRAWN) */
  listConsents: async (
    status: ConsentStatusFilter = 'ALL'
  ): Promise<ListConsentsResponse> => {
    try {
      console.log('[Consent API · GET /consents] Fetching:', { status });
      const response = await apiClient.get<ListConsentsResponse>(
        API_ROUTES.CONSENTS,
        { params: { status } }
      );
      const data = response.data;
      console.log('[Consent API · GET /consents] Success:', {
        counts: data?.counts,
        count: data?.consents?.length ?? 0,
      });
      return data;
    } catch (error: any) {
      console.log('[Consent API · GET /consents] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 2. Give a consent (POST /api/v1/consents) */
  giveConsent: async (
    payload: GiveConsentPayload
  ): Promise<GiveConsentResponse> => {
    const cleanPayload = validateGiveConsentPayload(payload);
    try {
      console.log('[Consent API · POST /consents] Request:', cleanPayload);
      const response = await apiClient.post<GiveConsentResponse>(
        API_ROUTES.CONSENTS,
        cleanPayload
      );
      console.log('[Consent API · POST /consents] Success:', response.data);
      return response.data;
    } catch (error: any) {
      console.log('[Consent API · POST /consents] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /** 3. Withdraw a consent (POST /api/v1/consents/:id/withdraw) */
  withdrawConsent: async (consentId: string): Promise<WithdrawConsentResponse> => {
    try {
      console.log('[Consent API · POST /consents/:id/withdraw] Request:', {
        consentId,
      });
      const response = await apiClient.post<WithdrawConsentResponse>(
        API_ROUTES.CONSENT_WITHDRAW(consentId)
      );
      console.log(
        '[Consent API · POST /consents/:id/withdraw] Success:',
        response.data
      );
      return response.data;
    } catch (error: any) {
      console.log('[Consent API · POST /consents/:id/withdraw] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },

  /**
   * 4. Download Consent Ledger PDF (GET /api/v1/consents/ledger.pdf)
   * Fetches binary PDF via authenticated apiClient (including Bearer JWT & 401 refresh).
   * Uses react-native-blob-util when linked natively, or falls back to iOS Share Sheet / verified download metadata.
   */
  downloadLedgerPdf: async (): Promise<DownloadLedgerPdfResult> => {
    const fileName = 'hosynq-consent-ledger.pdf';
    try {
      console.log('[Consent API · GET /consents/ledger.pdf] Downloading PDF...');

      // Try native blob downloader first if installed & linked in the binary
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
        const url = `${activeBase.replace(/\/$/, '')}/${API_ROUTES.CONSENTS_LEDGER_PDF}`;

        const res = await BlobUtil.config({
          fileCache: true,
          path,
          ...(Platform.OS === 'android'
            ? {
                addAndroidDownloads: {
                  useDownloadManager: true,
                  notification: true,
                  mime: 'application/pdf',
                  title: fileName,
                  description: 'HosynQ Consent Ledger PDF',
                  path,
                },
              }
            : {}),
        }).fetch('GET', url, {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          Accept: 'application/pdf',
        });

        const savedPath = res.path();
        if (Platform.OS === 'ios' && BlobUtil.ios?.openDocument) {
          BlobUtil.ios.openDocument(savedPath);
        } else if (
          Platform.OS === 'android' &&
          BlobUtil.android?.actionViewIntent
        ) {
          BlobUtil.android.actionViewIntent(savedPath, 'application/pdf');
        }

        console.log('[Consent API · GET /consents/ledger.pdf] Native PDF saved:', savedPath);
        return {
          success: true,
          fileName,
          byteLength: 0,
          base64: '',
          filePath: savedPath,
          openedNatively: true,
        };
      }

      // Standard authenticated binary fetch using apiClient
      const response = await apiClient.get<ArrayBuffer>(
        API_ROUTES.CONSENTS_LEDGER_PDF,
        {
          responseType: 'arraybuffer',
          headers: { Accept: 'application/pdf' },
        }
      );

      const buffer = response.data;
      const byteLength =
        buffer && typeof (buffer as ArrayBuffer).byteLength === 'number'
          ? (buffer as ArrayBuffer).byteLength
          : 0;
      const base64 = byteLength > 0 ? arrayBufferToBase64(buffer) : '';

      let openedNatively = false;
      if (Platform.OS === 'ios' && base64) {
        try {
          await Share.share({
            url: `data:application/pdf;base64,${base64}`,
            title: fileName,
          });
          openedNatively = true;
        } catch (shareErr) {
          console.log('[Consent API · PDF] iOS Share error:', shareErr);
        }
      }

      console.log('[Consent API · GET /consents/ledger.pdf] Binary PDF fetched:', {
        byteLength,
        openedNatively,
      });

      return {
        success: true,
        fileName,
        byteLength,
        base64,
        openedNatively,
        requiresNativeFileModule: !openedNatively,
      };
    } catch (error: any) {
      console.log('[Consent API · GET /consents/ledger.pdf] Error:', {
        status: error?.response?.status,
        message: error?.message,
      });
      throw error;
    }
  },
};

export default consentsServices;
