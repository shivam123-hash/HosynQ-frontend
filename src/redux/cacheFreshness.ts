/**
 * Shared "should I call the API again?" rule for screen caches kept in Redux.
 * Checked only when a screen mounts or the user acts (never on a timer):
 * no data yet, marked stale by a change, or older than 60 s → fetch.
 */
export const CACHE_MAX_AGE_MS = 60 * 1000;

export const isCacheFresh = (
  fetchedAt: number | null | undefined,
  stale = false,
  maxAgeMs = CACHE_MAX_AGE_MS
): boolean => !!fetchedAt && !stale && Date.now() - fetchedAt <= maxAgeMs;

/** Matches the `/fulfilled` action of every thunk in a slice except the read-only ones. */
export const isMutationFulfilled =
  (prefix: string, readOnlyTypes: string[]) =>
  (action: { type: string }): boolean =>
    action.type.startsWith(`${prefix}/`) &&
    action.type.endsWith('/fulfilled') &&
    !readOnlyTypes.some((t) => action.type === `${t}/fulfilled`);
