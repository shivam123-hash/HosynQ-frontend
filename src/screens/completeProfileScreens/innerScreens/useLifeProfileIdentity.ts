import { useAppSelector } from '../../../redux';

/**
 * The signed-in user's own member id, from the account and family state only.
 * Never from `lifeProfile.full`: that holds whichever profile was opened last (maybe a child's).
 */
export const resolveOwnMemberId = (authUser: any, familyState: any): string | undefined =>
  familyState?.myMemberId ||
  familyState?.family?.myMemberId ||
  familyState?.myFamilyData?.family?.myMemberId ||
  authUser?.memberId ||
  authUser?.myMemberId ||
  authUser?.lifeProfile?.memberId ||
  undefined;

export const useOwnMemberId = (): string | undefined => {
  const authUser = useAppSelector(
    (state: any) => state.auth?.user || state.emailAuth?.user,
  );
  const familyState = useAppSelector((state: any) => state.family);
  return resolveOwnMemberId(authUser, familyState);
};

/**
 * Whose Life Profile is open, and the identity to show for it.
 *
 * The backend's personal section carries no name: a member's name comes in `member.fullName`.
 * The signed-in user's own name, email, phone and role are a fallback only on their own
 * profile, never on a child's or another member's (that showed the owner's name on a child
 * and, on Save, renamed the child).
 */
export const useLifeProfileIdentity = (memberId?: string) => {
  const authUser = useAppSelector(
    (state: any) => state.auth?.user || state.emailAuth?.user,
  );
  const familyState = useAppSelector((state: any) => state.family);
  const full = useAppSelector((state: any) => state.lifeProfile?.full);

  const fullMember = full?.member || full?.data?.member;
  const fullMemberId: string | undefined = fullMember?.memberId;

  // The profile in the store belongs to the member on screen (or nothing says otherwise).
  const profileMatches = !memberId || !fullMemberId || fullMemberId === memberId;

  const myMemberIds = [
    familyState?.myMemberId,
    familyState?.family?.myMemberId,
    familyState?.myFamilyData?.family?.myMemberId,
    authUser?.memberId,
    authUser?.myMemberId,
    authUser?.lifeProfile?.memberId,
  ].filter(Boolean);
  const myUserId = authUser?.id || authUser?._id || authUser?.userId;

  const isOwn =
    !memberId ||
    myMemberIds.includes(memberId) ||
    (fullMemberId === memberId &&
      Boolean(fullMember?.userId) &&
      fullMember.userId === myUserId);

  const memberName: string = profileMatches ? fullMember?.fullName || '' : '';

  return {
    isOwn,
    profileMatches,
    memberName,
    /** The signed-in user's own details: empty on anyone else's profile. */
    own: {
      fullName: isOwn ? authUser?.fullName || authUser?.name || '' : '',
      email: isOwn ? authUser?.email || '' : '',
      phoneNumber: isOwn ? authUser?.phoneNumber || '' : '',
      familyRole: isOwn ? authUser?.familyRole || authUser?.role || '' : '',
    },
  };
};

export default useLifeProfileIdentity;
