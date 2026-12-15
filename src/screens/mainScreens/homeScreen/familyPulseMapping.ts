import { FamilyMemberStatus } from './types';
import { resolveAvatarColorOrUndefined } from '../../../units/avatarColors';

/**
 * Home's FAMILY_PULSE section (GET /home). Each member's `state` is one of the
 * Compass sharing states; `counts` is { sharing, members }.
 */
export type PulseMemberState =
  | 'SHARING'
  | 'PAUSED'
  | 'OFF'
  | 'NO_APP'
  // Older responses
  | 'HOME'
  | 'MOVING';

const STATE_LABELS: Record<PulseMemberState, string> = {
  SHARING: 'Sharing location',
  PAUSED: 'Paused',
  OFF: 'Location off',
  NO_APP: 'Not on HosynQ yet',
  HOME: 'At Home',
  MOVING: 'On the move',
};

export const pulseStateLabel = (state?: string | null): string =>
  STATE_LABELS[(state || '') as PulseMemberState] ?? STATE_LABELS.OFF;

/**
 * The name to show for a member. "Me" is shown as "Priya (You)", using the
 * signed-in user's own first name when the API has no name yet; never "You (You)".
 */
export const pulseMemberName = (
  fullName: string | null | undefined,
  isMe: boolean,
  myFirstName: string | undefined,
  index: number,
): string => {
  const first = fullName?.trim().split(/\s+/)[0];
  if (isMe) {
    const mine = first || (myFirstName && myFirstName !== 'You' ? myFirstName : '');
    return mine ? `${mine} (You)` : 'You';
  }
  return first || `Member ${index + 1}`;
};

export const mapPulseMember = (
  m: any,
  index: number,
  myFirstName?: string,
): FamilyMemberStatus => {
  const isMe = Boolean(m?.isMe ?? m?.isYou);
  const name = pulseMemberName(m?.fullName, isMe, myFirstName, index);
  const initialFrom = m?.fullName?.trim() || name;
  return {
    id: String(m?.memberId || m?.id || m?.userId || `mem-${index}`),
    name,
    initials: (initialFrom[0] || 'M').toUpperCase(),
    avatarBg: resolveAvatarColorOrUndefined(m?.avatarColor) || '#1F3A66',
    status: pulseStateLabel(m?.state),
    location: m?.place || '',
    isSafe: m?.state === 'SHARING' || m?.state === 'HOME',
  };
};

/** The line on Home's Family Pulse card, e.g. "1 of 3 sharing location". */
export const pulseSummaryText = (counts: any): string | undefined => {
  if (!counts) return undefined;
  // Older responses
  if (typeof counts.alert === 'number' && counts.alert > 0) {
    return `${counts.alert} need attention`;
  }
  if (typeof counts.sharing === 'number' && typeof counts.members === 'number') {
    const { sharing, members } = counts;
    if (members <= 0 || sharing <= 0) return 'No one is sharing location';
    if (sharing >= members) return 'Everyone is sharing location';
    return `${sharing} of ${members} sharing location`;
  }
  if (typeof counts.moving === 'number' && counts.moving > 0) {
    return `${(counts.safe ?? 0) + counts.moving} safe & moving`;
  }
  return undefined;
};
