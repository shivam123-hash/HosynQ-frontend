import { createAction } from '@reduxjs/toolkit';

/**
 * Dispatched once the user's session ends (logout, logout-all, revoked or expired session).
 * The root reducer resets every slice to its initial state on this action so no data
 * from the previous account survives into the next login.
 */
export const sessionCleared = createAction('session/cleared');
