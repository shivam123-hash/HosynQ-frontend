/**
 * Turns a failed POST /documents/read or /documents/save into words a person can act on.
 * Raw axios text ("Network Error", "timeout of 60000ms exceeded") is never shown.
 */
export type ScanErrorKind =
  | 'network' // no reply: offline, server unreachable, upload cut off
  | 'timeout' // the server took too long
  | 'tooLarge' // file over the server's limit
  | 'rateLimited' // too many scans in a short time
  | 'unavailable' // reading is switched off on the server
  | 'expired' // the held scan ran out before it was saved
  | 'badFile' // the server refused the file itself
  | 'server' // the server failed
  | 'unreadable'; // read fine, but no text could be found

export interface ScanErrorInfo {
  kind: ScanErrorKind;
  title: string;
  message: string;
  /** Sending the same file again may work (connection or server trouble). */
  canRetry: boolean;
  icon: string; // Feather icon name
}

export const UNREADABLE_ERROR: ScanErrorInfo = {
  kind: 'unreadable',
  title: 'We couldn’t read this',
  message:
    'The photo looks blurry or too dark. Scan it again in better light, or type in the details yourself.',
  canRetry: false,
  icon: 'file-text',
};

/** The server's own message, when it is a plain sentence meant for people. */
const serverMessage = (err: any): string | null => {
  const raw = err?.response?.data?.message;
  const text = Array.isArray(raw) ? raw.filter((m) => typeof m === 'string').join(' ') : raw;
  return typeof text === 'string' && text.trim() ? text.trim() : null;
};

export const describeScanError = (err: any, action: 'read' | 'save' = 'read'): ScanErrorInfo => {
  const status: number | undefined = err?.response?.status;
  const code: string | undefined = err?.code;
  const rawMessage = String(err?.message || '');
  const fromServer = serverMessage(err);

  if (!err?.response) {
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || /timeout/i.test(rawMessage)) {
      return {
        kind: 'timeout',
        title: 'This is taking too long',
        message:
          action === 'read'
            ? 'Reading the document took longer than expected. Check your connection and try again.'
            : 'Saving took longer than expected. Check your connection and try again.',
        canRetry: true,
        icon: 'clock',
      };
    }
    return {
      kind: 'network',
      title: 'Couldn’t connect',
      message:
        action === 'read'
          ? 'We couldn’t reach HosynQ to read this. Check your internet connection and try again.'
          : 'We couldn’t reach HosynQ to save this. Check your internet connection and try again.',
      canRetry: true,
      icon: 'wifi-off',
    };
  }

  if (status === 413 || (fromServer && /larger than|too large/i.test(fromServer))) {
    return {
      kind: 'tooLarge',
      title: 'This file is too big',
      message: fromServer && /MB/.test(fromServer) ? fromServer : 'Choose a smaller photo or PDF and try again.',
      canRetry: false,
      icon: 'file-minus',
    };
  }
  if (status === 429) {
    return {
      kind: 'rateLimited',
      title: 'Too many scans',
      message: 'You’ve scanned a lot in a short time. Wait a few minutes and try again.',
      canRetry: true,
      icon: 'clock',
    };
  }
  if (status === 503) {
    return {
      kind: 'unavailable',
      title: 'Scanning isn’t available',
      message: 'Reading documents isn’t available right now. Try again later, or type in the details yourself.',
      canRetry: true,
      icon: 'alert-triangle',
    };
  }
  if (fromServer && /expired|scan the document again/i.test(fromServer)) {
    return {
      kind: 'expired',
      title: 'This scan has expired',
      message: 'Scans are kept for 30 minutes before saving. Scan the document again.',
      canRetry: false,
      icon: 'clock',
    };
  }
  if (status && status >= 400 && status < 500) {
    return {
      kind: 'badFile',
      title: action === 'read' ? 'We couldn’t use this file' : 'Couldn’t save',
      message: fromServer || (action === 'read' ? 'Try a different photo or PDF.' : 'Check the details and try again.'),
      canRetry: false,
      icon: 'file-text',
    };
  }
  return {
    kind: 'server',
    title: 'Something went wrong',
    message:
      action === 'read'
        ? 'We had trouble reading this on our side. Try again in a moment.'
        : 'We had trouble saving this on our side. Try again in a moment.',
    canRetry: true,
    icon: 'alert-triangle',
  };
};
