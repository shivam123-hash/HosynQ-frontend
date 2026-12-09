import { useContext, useEffect, useState } from 'react';
import { ReactReduxContext } from 'react-redux';
import type { RootState, AppDispatch } from '../../../redux/store';
import { AVATAR_COLOR_OPTIONS } from '../../BasicProfileScreens/components';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const PROFILE_GENDER_OPTIONS = [
  'Male',
  'Female',
  'Other',
  'Prefer not to say',
];

export const PROFILE_FAMILY_ROLE_OPTIONS = [
  'Mother',
  'Father',
  'Parent',
  'Spouse',
  'Son',
  'Daughter',
  'Child',
  'Sibling',
  'Grandparent',
  'Single parent',
  'Head of Family',
  'Other',
];

/**
 * Extract strict YYYY-MM-DD date string from ISO timestamp or YYYY-MM-DD value.
 */
export const extractIsoDate = (val?: string | null): string => {
  if (!val || typeof val !== 'string') return '';
  const match = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};

/**
 * Format YYYY-MM-DD / ISO date into display format like "8 Aug 1988" without timezone drift.
 */
export const formatProfileDob = (val?: string | null): string => {
  const iso = extractIsoDate(val);
  if (!iso) return '';
  const [yStr, mStr, dStr] = iso.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const day = Number(dStr);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(monthIdx) ||
    !Number.isFinite(day) ||
    monthIdx < 0 ||
    monthIdx > 11 ||
    day < 1 ||
    day > 31
  ) {
    return '';
  }
  return `${day} ${MONTHS_SHORT[monthIdx]} ${year}`;
};

/**
 * Mask phone numbers when hideSensitiveNumbers is enabled.
 * Example: "+919876543123" -> "+91 98••• ••123"
 */
export const maskPhoneNumber = (
  phone?: string | null,
  hideSensitiveNumbers = true
): string => {
  const trimmed = (phone || '').trim();
  if (!trimmed) return 'Not added';
  if (!hideSensitiveNumbers) return trimmed;

  // Already masked
  if (trimmed.includes('•')) return trimmed;

  const normalized = trimmed.replace(/[\s\-()]/g, '');
  const spacedMatch = trimmed.match(/^(\+\d{1,3})\s+(.+)$/);
  if (spacedMatch) {
    const cc = spacedMatch[1];
    const national = spacedMatch[2].replace(/[\s\-()]/g, '');
    if (national.length >= 6) {
      return `${cc} ${national.slice(0, 2)}••• ••${national.slice(-3)}`;
    }
  }

  const tenDigitE164Match = normalized.match(/^(\+\d{1,3})(\d{10})$/);
  if (tenDigitE164Match) {
    const cc = tenDigitE164Match[1];
    const national = tenDigitE164Match[2];
    return `${cc} ${national.slice(0, 2)}••• ••${national.slice(-3)}`;
  }

  const e164Match = normalized.match(/^(\+\d{1,3}?)(\d{6,})$/);
  if (e164Match) {
    const cc = e164Match[1];
    const national = e164Match[2];
    const head = national.slice(0, 2);
    const tail = national.slice(-3);
    return `${cc} ${head}••• ••${tail}`;
  }

  if (normalized.length >= 6) {
    return `${normalized.slice(0, 2)}••• ••${normalized.slice(-3)}`;
  }

  return trimmed;
};

/**
 * Map API family.myRole enum ("OWNER", "ADMIN", "ADULT", "MEMBER", "CHILD") to UI label.
 */
export const mapFamilyAccountRole = (myRole?: string | null): string => {
  const normalized = (myRole || '').trim().toUpperCase();
  switch (normalized) {
    case 'OWNER':
    case 'FAMILY_OWNER':
      return 'Owner';
    case 'ADMIN':
    case 'FAMILY_ADMIN':
      return 'Admin';
    case 'ADULT':
    case 'MEMBER':
    case 'FAMILY_ADULT':
    case 'FAMILY_MEMBER':
      return 'Member';
    case 'CHILD':
    case 'FAMILY_CHILD':
      return 'Child';
    default:
      return myRole && myRole.trim() ? myRole.trim() : 'Member';
  }
};

/**
 * Resolve avatarColor key or hex string to a hex background color.
 */
export const resolveAvatarBgColor = (avatarColor?: string | null): string => {
  const raw = (avatarColor || '').trim();
  if (!raw) return '#5C3A21';
  if (raw.startsWith('#')) return raw;
  const match = AVATAR_COLOR_OPTIONS.find(
    (opt) => opt.key.toLowerCase() === raw.toLowerCase()
  );
  return match ? match.hex : '#5C3A21';
};

/**
 * Safe optional Redux accessor so menu screens work inside Navigation/Provider
 * AND in standalone Jest tests rendered without a Redux Provider.
 */
export const useOptionalRedux = (): {
  state: RootState | null;
  dispatch: AppDispatch | null;
  hasStore: boolean;
} => {
  const ctx = useContext(ReactReduxContext);
  const store = ctx?.store;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!store) return;
    return store.subscribe(() => {
      setTick((prev) => prev + 1);
    });
  }, [store]);

  return {
    state: store ? (store.getState() as RootState) : null,
    dispatch: store ? (store.dispatch as AppDispatch) : null,
    hasStore: !!store,
  };
};
