import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';

export interface NotificationItemData {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  readAt: string | null;
  createdAt: string;
}

export interface ListNotificationsQuery {
  filter?: 'ALL' | 'UNREAD';
  limit?: number;
  before?: string;
}

export interface ListNotificationsResponse {
  success: boolean;
  unreadCount: number;
  notifications: NotificationItemData[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

/** MNU-03 switch keys, one per "What to notify" row. */
export type NotificationGroupKey =
  | 'TASKS'
  | 'EVENTS'
  | 'CHAT'
  | 'PULSE'
  | 'LOCATION'
  | 'BRIEF'
  | 'RENEWALS';

export interface QuietHoursSettings {
  enabled: boolean;
  /** 24-hour "HH:mm" (India time on the server). */
  start: string;
  end: string;
}

export interface NotificationPreferencesResponse {
  success: boolean;
  /** null until this phone has registered with POST notifications/devices. */
  pushOnThisPhone: boolean | null;
  groups: Record<NotificationGroupKey, boolean>;
  quietHours: QuietHoursSettings;
}

/** Send only what changed. */
export interface UpdateNotificationPreferencesPayload {
  pushOnThisPhone?: boolean;
  groups?: Partial<Record<NotificationGroupKey, boolean>>;
  quietHours?: Partial<QuietHoursSettings>;
}

export interface UnreadCountResponse {
  success: boolean;
  unreadCount: number;
}

const notificationServices = {
  listNotifications: async (
    query?: ListNotificationsQuery
  ): Promise<ListNotificationsResponse> => {
    const response = await apiClient.get<ListNotificationsResponse>(
      API_ROUTES.NOTIFICATIONS,
      { params: query }
    );
    return response.data;
  },

  getUnreadCount: async (): Promise<UnreadCountResponse> => {
    const response = await apiClient.get<UnreadCountResponse>(
      API_ROUTES.NOTIFICATIONS_UNREAD_COUNT
    );
    return response.data;
  },

  markAllRead: async (): Promise<{ success: boolean; unreadCount: number }> => {
    const response = await apiClient.post<{ success: boolean; unreadCount: number }>(
      API_ROUTES.NOTIFICATIONS_READ_ALL,
      {}
    );
    return response.data;
  },

  markRead: async (
    notificationId: string
  ): Promise<{ success: boolean; unreadCount: number }> => {
    const response = await apiClient.patch<{ success: boolean; unreadCount: number }>(
      API_ROUTES.NOTIFICATION_MARK_READ(notificationId),
      {}
    );
    return response.data;
  },

  registerDevice: async (payload: {
    token: string;
    platform: 'IOS' | 'ANDROID';
  }): Promise<{ success: boolean; device?: { id: string; platform: string }; pushEnabled?: boolean }> => {
    const response = await apiClient.post<{
      success: boolean;
      device?: { id: string; platform: string };
      pushEnabled?: boolean;
    }>(API_ROUTES.NOTIFICATIONS_REGISTER_DEVICE, {
      token: payload.token,
      platform: payload.platform,
    });
    return response.data;
  },

  /** GET notifications/preferences — every group defaults to on. */
  getPreferences: async (): Promise<NotificationPreferencesResponse> => {
    const response = await apiClient.get<NotificationPreferencesResponse>(
      API_ROUTES.NOTIFICATIONS_PREFERENCES
    );
    return response.data;
  },

  /** PATCH notifications/preferences — returns the full updated preferences. */
  updatePreferences: async (
    payload: UpdateNotificationPreferencesPayload
  ): Promise<NotificationPreferencesResponse> => {
    const response = await apiClient.patch<NotificationPreferencesResponse>(
      API_ROUTES.NOTIFICATIONS_PREFERENCES,
      payload
    );
    return response.data;
  },
};

export default notificationServices;
