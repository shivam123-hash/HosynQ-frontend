import { setAppBadgeCount } from './pushNotificationService';

type BadgeSetter = (count: number) => Promise<void> | void;

interface BadgeStore {
  getState: () => any;
  subscribe: (listener: () => void) => () => void;
}

const toCount = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Keeps the app icon's number equal to the unread notifications the app shows.
 * Every place that learns the count (the bell, the list, mark read, mark all read,
 * Home's header) already writes `notifications.unreadCount`; this follows it.
 * Logging out resets the store, which clears the badge.
 */
export const startAppBadgeSync = (
  store: BadgeStore,
  setBadge: BadgeSetter = setAppBadgeCount
): (() => void) => {
  let last: number | null = null;
  // Until the count has been loaded once, the slice still holds its initial 0: leave
  // the badge the last push set rather than wiping it on every launch. (Logging out
  // brings the same initial slice back; by then the badge was set, so it is cleared.)
  const initialSlice = store.getState()?.notifications;
  const sync = () => {
    const slice = store.getState()?.notifications;
    if (slice === initialSlice && last === null) {
      return;
    }
    const next = toCount(slice?.unreadCount);
    if (next === last) {
      return;
    }
    last = next;
    Promise.resolve(setBadge(next)).catch(() => {
      last = null;
    });
  };
  sync();
  return store.subscribe(sync);
};

export default startAppBadgeSync;
