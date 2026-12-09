import { useAppSelector } from '../redux';

export interface MemberName {
  /** Full name, or '' when none is known yet. */
  fullName: string;
  /** First name for headers ("Rupesh · Section 3 of 5"), or the fallback. */
  firstName: string;
}

/**
 * The name of the family member a profile screen is about: the member with
 * this id from the family list, else the signed-in user. Replaces the demo
 * names ("Priya", "Aarav") screens used to default to.
 */
export const useMemberName = (
  memberId?: string,
  fallback: string = 'You',
): MemberName => {
  const authUser = useAppSelector(
    (state) => state.auth?.user || state.emailAuth?.user,
  ) as any;
  const familyState = useAppSelector((state) => (state as any).family);

  const members: any[] =
    familyState?.myFamilyData?.family?.members ||
    familyState?.family?.members ||
    [];
  const member = memberId
    ? members.find((m: any) => (m.memberId || m.id) === memberId)
    : undefined;

  const fullName: string = (
    member?.fullName ||
    member?.name ||
    authUser?.fullName ||
    authUser?.name ||
    ''
  ).trim();

  return {
    fullName,
    firstName: fullName.split(/\s+/)[0] || fallback,
  };
};

export default useMemberName;
