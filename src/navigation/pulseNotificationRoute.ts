/**
 * Which Family Pulse screen a notification opens.
 *
 * The backend sends these Pulse notifications (type → data.screen):
 *   PULSE_POLL         → PULSE_POLL           { pollId }
 *   PULSE_MILESTONE    → PULSE_MILESTONE      { milestoneId }
 *   MILESTONE_TARGET   → PULSE_MILESTONE      { milestoneId, on }
 *   PULSE_APPRECIATION → PULSE_APPRECIATIONS  { appreciationId }
 *   MOOD_NUDGE         → PULSE_MOOD
 */

export type PulseLaunchView = 'home' | 'poll' | 'polls' | 'milestones' | 'appreciations';

export interface FamilyPulseRouteParams {
  view?: PulseLaunchView;
  pollId?: string;
  milestoneId?: string;
  /** Changes on every tap, so tapping a second notification while Pulse is open still switches screens. */
  launchId?: number;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export const pulseParamsFromNotification = (
  type?: string | null,
  data?: Record<string, unknown> | null,
): FamilyPulseRouteParams | null => {
  const screen = str(data?.screen).toUpperCase();
  const kind = str(type || data?.type).toUpperCase();
  const pollId = str(data?.pollId);
  const milestoneId = str(data?.milestoneId);

  // data.screen is the backend's own answer; the type is only a fallback for older rows.
  const target = screen || kind;
  if (!target) return null;

  if (target === 'PULSE_POLL') {
    return pollId ? { view: 'poll', pollId } : { view: 'polls' };
  }
  if (target === 'PULSE_MILESTONE' || target === 'MILESTONE_TARGET') {
    return { view: 'milestones', ...(milestoneId && { milestoneId }) };
  }
  if (target === 'PULSE_APPRECIATIONS' || target === 'PULSE_APPRECIATION') {
    return { view: 'appreciations' };
  }
  if (target === 'PULSE_MOOD' || target === 'MOOD_NUDGE' || target.startsWith('PULSE_')) {
    return { view: 'home' };
  }
  return null;
};
