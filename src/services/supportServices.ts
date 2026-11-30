import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';

export const SUPPORT_TOPICS = [
  'Something isn’t working',
  'Billing',
  'Account',
  'Privacy',
  'Other',
] as const;

export const MAX_SUPPORT_TOPIC_LENGTH = 40;
export const MAX_SUPPORT_MESSAGE_LENGTH = 2000;
export const MAX_SUPPORT_DEVICE_INFO_LENGTH = 120;
export const MAX_SUPPORT_APP_VERSION_LENGTH = 30;
export const MAX_SUPPORT_SCREENSHOTS = 3;
export const MAX_SUPPORT_SCREENSHOT_BYTES = 8 * 1024 * 1024; // 8 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ALLOWED_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];

export interface SupportScreenshotFile {
  uri: string;
  type?: string;
  name?: string;
  size?: number;
}

export interface CreateSupportRequestPayload {
  topic: string;
  message: string;
  deviceInfo?: string;
  appVersion?: string;
  screenshots?: SupportScreenshotFile[];
}

export interface CreateSupportRequestResponse {
  success: boolean;
  message: string;
  request: {
    id: string;
    topic: string;
    status: string;
    replyEmail: string | null;
    screenshotCount: number;
    createdAt: string;
  };
}

export const validateSupportScreenshot = (
  file: SupportScreenshotFile
): string | null => {
  if (!file?.uri) {
    return 'Invalid image selected.';
  }
  if (
    typeof file.size === 'number' &&
    file.size > MAX_SUPPORT_SCREENSHOT_BYTES
  ) {
    return 'That image is larger than 8 MB. Please choose a smaller screenshot.';
  }

  const mime = (file.type || '').trim().toLowerCase();
  const targetName = (file.name || file.uri || '').trim().toLowerCase();
  const hasAllowedMime = !mime || ALLOWED_IMAGE_MIME_TYPES.has(mime);
  const hasAllowedExt =
    !targetName ||
    ALLOWED_IMAGE_EXTS.some((ext) => targetName.split('?')[0].endsWith(ext));

  if (mime && !ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return 'That file is not a supported image. Use a JPEG, PNG, WebP or HEIC photo.';
  }
  if (!mime && !hasAllowedExt && !hasAllowedMime) {
    return 'That file is not a supported image. Use a JPEG, PNG, WebP or HEIC photo.';
  }
  return null;
};

const supportServices = {
  /** Submit a Contact Support request with optional device diagnostics and up to 3 screenshots */
  createSupportRequest: async (
    payload: CreateSupportRequestPayload
  ): Promise<CreateSupportRequestResponse> => {
    const topic = (payload.topic || '').trim();
    const message = (payload.message || '').trim();

    if (!topic) {
      throw new Error('Please choose a topic.');
    }
    if (topic.length > MAX_SUPPORT_TOPIC_LENGTH) {
      throw new Error(
        `Topic must be ${MAX_SUPPORT_TOPIC_LENGTH} characters or fewer.`
      );
    }
    if (!message) {
      throw new Error('Please tell us what happened before sending.');
    }
    if (message.length > MAX_SUPPORT_MESSAGE_LENGTH) {
      throw new Error(
        `Message must be ${MAX_SUPPORT_MESSAGE_LENGTH} characters or fewer.`
      );
    }

    const screenshots = payload.screenshots || [];
    if (screenshots.length > MAX_SUPPORT_SCREENSHOTS) {
      throw new Error('Attach up to 3 screenshots.');
    }
    for (const file of screenshots) {
      const fileError = validateSupportScreenshot(file);
      if (fileError) {
        throw new Error(fileError);
      }
    }

    const formData = new FormData();
    formData.append('topic', topic);
    formData.append('message', message);

    const deviceInfo = payload.deviceInfo?.trim();
    const appVersion = payload.appVersion?.trim();
    if (deviceInfo) {
      formData.append(
        'deviceInfo',
        deviceInfo.slice(0, MAX_SUPPORT_DEVICE_INFO_LENGTH)
      );
    }
    if (appVersion) {
      formData.append(
        'appVersion',
        appVersion.slice(0, MAX_SUPPORT_APP_VERSION_LENGTH)
      );
    }

    screenshots.forEach((file, idx) => {
      formData.append('screenshots', {
        uri: file.uri,
        type: file.type || 'image/jpeg',
        name: file.name || `screenshot-${idx + 1}.jpg`,
      } as any);
    });

    try {
      console.log('[Support API · POST /support/requests] Submitting:', {
        topic,
        messageLength: message.length,
        hasDeviceInfo: Boolean(deviceInfo),
        hasAppVersion: Boolean(appVersion),
        screenshotCount: screenshots.length,
      });

      const response = await apiClient.post<CreateSupportRequestResponse>(
        API_ROUTES.SUPPORT_REQUESTS,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      console.log('[Support API · POST /support/requests] Success:', {
        id: response.data?.request?.id,
        status: response.data?.request?.status,
        screenshotCount: response.data?.request?.screenshotCount,
      });
      return response.data;
    } catch (error: any) {
      console.log('[Support API · POST /support/requests] Error:', {
        status: error?.response?.status,
        data: error?.response?.data,
        message: error?.message,
      });
      throw error;
    }
  },
};

export { supportServices };
export default supportServices;
