import React, { useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Feather from '@react-native-vector-icons/feather';
import Ionicons from '@react-native-vector-icons/ionicons';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../units/Colors';
import {
  useAppDispatch,
  useAppSelector,
  fetchLifeProfileSummaryThunk,
  fetchLifeProfileSectionThunk,
  loadCachedLifeProfileThunk,
  giveConsentThunk,
  setLifeProfileConsent,
  setConsentDenied,
} from '../../redux';
import { getMyMemberId } from '../../units/AsyncStorageManager';
import { signOut } from '../../services/sessionManager';
import {
  LogoutConfirmationModal,
  LogoutOptions,
} from '../mainScreens/menuScreens/LogoutConfirmationModal';
import {
  LifeProfileHeader,
  LifeProfileUserCard,
  LifeProfileProgressCard,
  LifeProfileSectionItem,
  LifeProfilePrivacyCard,
  SectionBadgeType,
} from './components';
import { appAlert } from '../../components/AppAlert';
import { resolveAvatarColor } from '../../units/avatarColors';
import { resolveOwnMemberId } from './innerScreens/useLifeProfileIdentity';

export interface LifeProfileSectionConfig {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBgColor: string;
  iconBorderColor: string;
  badgeText?: string | null;
  badgeType?: SectionBadgeType;
  isLocked?: boolean;
}

export interface MyLifeProfileScreenProps {
  memberId?: string;
  name?: string;
  role?: string;
  age?: string;
  occupation?: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  completionPercentage?: number;
  completedSectionsCount?: number;
  totalSectionsCount?: number;
  nextStepHint?: string;
  onBack?: () => void;
  onEdit?: () => void;
  onSectionPress?: (sectionId: string) => void;
  onGoToDashboard?: () => void;
}

const DEFAULT_SECTIONS: LifeProfileSectionConfig[] = [
  {
    id: 'personal',
    title: 'Personal information\n& Education / Career',
    subtitle: 'Name, birthday, contact, education or work',
    icon: <Feather name="user" size={18} color="#38BDF8" />,
    iconBgColor: 'rgba(56, 189, 248, 0.1)',
    iconBorderColor: 'rgba(56, 189, 248, 0.3)',
    badgeText: 'Pending',
    badgeType: 'pending',
  },
  {
    id: 'documents',
    title: 'Important documents',
    subtitle: 'Passport, driving licence, insurance expiry',
    icon: <Ionicons name="card-outline" size={18} color="#F43F5E" />,
    iconBgColor: 'rgba(244, 63, 94, 0.1)',
    iconBorderColor: 'rgba(244, 63, 94, 0.3)',
    badgeText: null,
    badgeType: 'none',
  },
  {
    id: 'health',
    title: 'Health profile',
    subtitle: 'Doctor, allergies, checkups',
    icon: <Feather name="activity" size={18} color="#A855F7" />,
    iconBgColor: 'rgba(168, 85, 247, 0.1)',
    iconBorderColor: 'rgba(168, 85, 247, 0.3)',
    badgeText: null,
    badgeType: 'none',
  },
  {
    id: 'vaccination',
    title: 'Vaccination',
    subtitle: 'Flu shot, vaccine records & child growth',
    icon: <Ionicons name="eyedrop-outline" size={18} color="#14B8A6" />,
    iconBgColor: 'rgba(20, 184, 166, 0.1)',
    iconBorderColor: 'rgba(20, 184, 166, 0.3)',
    badgeText: null,
    badgeType: 'none',
  },
  {
    id: 'interests',
    title: 'Interests and activities',
    subtitle: 'Not started',
    icon: <Feather name="star" size={18} color="#F59E0B" />,
    iconBgColor: 'rgba(245, 158, 11, 0.1)',
    iconBorderColor: 'rgba(245, 158, 11, 0.3)',
    badgeText: null,
    badgeType: 'none',
  },
];

const MyLifeProfileScreen: React.FC<MyLifeProfileScreenProps> = ({
  memberId,
  name,
  role,
  age,
  occupation,
  avatarUrl,
  avatarColor,
  completionPercentage,
  completedSectionsCount,
  totalSectionsCount,
  nextStepHint,
  onBack,
  onEdit,
  onSectionPress,
  onGoToDashboard,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  let navigation: any = null;
  try {
    navigation = useNavigation();
  } catch {
    navigation = null;
  }

  const authUser = useAppSelector((state) => (state as any).auth?.user || (state as any).emailAuth?.user);
  const familyState = useAppSelector((state) => (state as any).family);
  const baseProfile = useAppSelector((state) => state.baseProfile);
  const storeFull = useAppSelector((state) => state.lifeProfile?.full);
  const storeSummary = useAppSelector((state) => state.lifeProfile?.summary);

  // Whose profile this screen shows: the route's member (e.g. a child the owner opened), else mine.
  const ownMemberId = resolveOwnMemberId(authUser, familyState);
  const viewingMemberId: string | undefined = memberId || ownMemberId;
  const storeMember = (storeFull as any)?.member || (storeFull as any)?.data?.member;
  const storeMemberId: string | undefined = storeMember?.memberId;
  const isOwnProfile =
    !memberId ||
    memberId === ownMemberId ||
    (storeMemberId === memberId &&
      Boolean(storeMember?.userId) &&
      storeMember?.userId === ((authUser as any)?.id || (authUser as any)?._id));
  // The store holds one profile at a time; show it only if it is this member's.
  // (Another member's left there, e.g. the owner's while a child's loads, is never shown.)
  const belongsHere = storeMemberId ? storeMemberId === viewingMemberId : isOwnProfile;
  const lifeProfileFull = belongsHere ? storeFull : undefined;
  const lifeProfileSummary = belongsHere ? storeSummary : undefined;
  // The signed-in user's own details fill gaps only on their own profile.
  const ownFallback: any = isOwnProfile ? authUser : undefined;
  const ownBaseProfile: any = isOwnProfile ? baseProfile : undefined;
  const isWaitingForMember = !isOwnProfile && !lifeProfileFull;
  const consent = useAppSelector((state) => state.lifeProfile?.consent);
  const consentDenied = useAppSelector((state) => state.lifeProfile?.consentDenied);

  const isDocsAndHealthLocked = Boolean(
    consentDenied || (consent && consent.healthAndId === false && consentDenied)
  );

  // Hydrate cached life profile from local storage immediately if Redux full is empty
  useEffect(() => {
    if (!storeFull && isOwnProfile) {
      dispatch(loadCachedLifeProfileThunk());
    }
  }, [dispatch, storeFull, isOwnProfile]);

  // API Call Structure: GET {{BaseURL}}/api/v1/family/members/{{memberId}}/life-profile?view=full
  // Runs on initial mount AND every time screen comes back into focus
  useEffect(() => {
    let isMounted = true;

    const loadProfileData = async () => {
      try {
        // An explicit memberId (e.g. owner opening a child's profile) wins; otherwise my own.
        // Never the profile left in the store: it may be another member's.
        const targetMemberId = viewingMemberId || (await getMyMemberId());
        if (!isMounted) return;

        if (targetMemberId) {
          // This screen shows progress per section (summary) and the role / age / occupation
          // tagline (personal). Both are small; the full profile is never needed here.
          await Promise.all([
            dispatch(fetchLifeProfileSummaryThunk({ memberId: targetMemberId })).unwrap(),
            dispatch(
              fetchLifeProfileSectionThunk({ memberId: targetMemberId, section: 'personal' })
            ),
          ]);
        } else {
        }
      } catch {
      }
    };

    // Load when this screen is shown, and again each time it comes back into focus.
    // A screen hidden under others never reloads, so two profiles can't keep replacing each other.
    if (!navigation?.isFocused || navigation.isFocused()) {
      loadProfileData();
    }
    const unsubscribe = navigation?.addListener
      ? navigation.addListener('focus', loadProfileData)
      : undefined;

    return () => {
      isMounted = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
    // Only when the member changes: not when the store's profile changes (that made two
    // screens reload each other's member over and over, so the details kept blinking).
  }, [navigation, dispatch, viewingMemberId]);

  // Data mapping from API response (view=full or view=summary or authUser.lifeProfile)
  const fullProfileData = lifeProfileFull?.data || lifeProfileFull || lifeProfileSummary?.data || lifeProfileSummary;
  const memberObj = lifeProfileFull?.member || ownFallback?.lifeProfile;
  const personalData = lifeProfileFull?.data?.personal;
  const progressObj = lifeProfileFull?.progress || ownFallback?.lifeProfile;
  const stepsMap = progressObj?.steps || {};

  // 1. Dynamic User Card Info
  const displayName =
    memberObj?.fullName ||
    name ||
    ownBaseProfile?.fullName ||
    ownFallback?.name ||
    ownFallback?.fullName ||
    '';

  const firstName = displayName.trim().split(' ')[0] || '';

  // Same palette as the base profile picker (src/units/avatarColors).
  const displayAvatarColor = resolveAvatarColor(
    memberObj?.avatarColor || avatarColor || ownBaseProfile?.avatarColor || ownFallback?.avatarColor
  );

  const displayAvatarUrl =
    memberObj?.avatarUrl !== undefined
      ? memberObj?.avatarUrl
      : (avatarUrl !== undefined ? avatarUrl : ownBaseProfile?.avatarUrl || ownFallback?.avatarUrl || null);

  // Dynamic Tagline: (familyRole, age, occupation from actual API data without hardcoded values)
  const displayFamilyRole =
    personalData?.familyRole ||
    (memberObj?.role === 'FAMILY_OWNER' ? 'Father' : memberObj?.role) ||
    role ||
    ownBaseProfile?.familyRole ||
    ownFallback?.familyRole ||
    '';

  const displayOccupation =
    personalData?.occupationStatus ||
    occupation ||
    '';

  let calculatedAgeString: string | undefined = undefined;
  if (personalData?.birthDate) {
    try {
      const birth = new Date(personalData.birthDate);
      if (!isNaN(birth.getTime())) {
        const diff = Date.now() - birth.getTime();
        const ageYears = Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
        if (ageYears > 0) {
          calculatedAgeString = `${ageYears} years`;
        }
      }
    } catch {
      // ignore
    }
  }

  const dynamicTagline =
    [displayFamilyRole, calculatedAgeString, displayOccupation]
      .filter(Boolean)
      .join(' · ') || displayFamilyRole || (isOwnProfile ? 'Father' : '');

  // 2. Dynamic Progress Bar & Next Step Hint
  const dynamicCompletionPercentage =
    progressObj?.completionPercentage ?? fullProfileData?.completionPercentage ?? completionPercentage ?? 0;

  const dynamicCompletedSectionsCount =
    progressObj?.completedStepsCount ?? fullProfileData?.completedSectionsCount ?? completedSectionsCount ?? 0;

  const dynamicTotalSections =
    progressObj?.totalSteps ?? fullProfileData?.totalSectionsCount ?? totalSectionsCount ?? 5;

  const formatNextStepHint = (stepKey?: string | null): string => {
    if (!stepKey) {
      return isOwnProfile || !firstName
        ? 'Add your personal information next'
        : `Add ${firstName}’s personal information next`;
    }
    const stepNameMap: Record<string, string> = {
      personal: 'personal information',
      documents: 'important documents',
      health: 'health profile',
      vaccination: 'vaccination details',
      interests: 'interests and activities',
    };
    const stepName = stepNameMap[stepKey] || stepKey;
    return isOwnProfile || !firstName
      ? `Add your ${stepName} next`
      : `Add ${firstName}’s ${stepName} next`;
  };

  const dynamicNextStepHint =
    formatNextStepHint(progressObj?.nextRecommendedStep) || nextStepHint;

  // 3. Dynamic Section Badges & Subtitles from progress.steps
  const getSectionBadge = (
    stepData?: {
      isComplete?: boolean;
      filledFields?: number;
      totalFields?: number;
    }
  ): { text: string | null; type: SectionBadgeType } => {
    if (!stepData) {
      return { text: null, type: 'none' };
    }

    const filled = stepData.filledFields ?? 0;
    const total = stepData.totalFields ?? 0;
    const isComplete = stepData.isComplete ?? (total > 0 && filled === total);

    // Rule 1: Done if complete or 100% filled
    if (isComplete || (total > 0 && filled === total)) {
      return { text: 'Done', type: 'done' };
    }

    // Rule 2: If no fields filled yet
    if (total === 0 || filled === 0) {
      return { text: 'Pending', type: 'pending' };
    }

    const half = total / 2;

    // Rule 3: If filled >= half -> X due
    if (filled >= half) {
      const remaining = total - filled;
      return {
        text: `${remaining} due`,
        type: 'due',
      };
    }

    // Rule 4: If filled < half -> Pending
    return {
      text: 'Pending',
      type: 'pending',
    };
  };

  const dynamicSections: LifeProfileSectionConfig[] = DEFAULT_SECTIONS.map((sec) => {
    const isLockedSection =
      isDocsAndHealthLocked && (sec.id === 'documents' || sec.id === 'health');

    if (isLockedSection) {
      return {
        ...sec,
        subtitle: 'Permission required to unlock',
        badgeText: 'Locked',
        badgeType: 'locked' as SectionBadgeType,
        isLocked: true,
      };
    }

    const stepData = stepsMap[sec.id];
    if (!stepData) {
      return sec;
    }

    const badge = getSectionBadge(stepData);

    let dynamicSubtitle = sec.subtitle;
    const filled = stepData.filledFields ?? 0;
    const total = stepData.totalFields ?? 0;

    if (stepData.isComplete || (total > 0 && filled === total)) {
      if (sec.id === 'personal') {
        dynamicSubtitle = personalData?.occupationStatus
          ? `Complete · ${personalData.occupationStatus}`
          : 'Complete';
      } else {
        dynamicSubtitle = 'Complete';
      }
    } else if (filled > 0) {
      dynamicSubtitle = `${filled} out of ${total} fields filled`;
    } else {
      dynamicSubtitle = 'Not started';
    }

    return {
      ...sec,
      subtitle: dynamicSubtitle,
      badgeText: badge.text,
      badgeType: badge.type,
      isLocked: false,
    };
  });

  const currentMemberId = viewingMemberId;

  const navigateToSection = (sectionId: string) => {
    if (onSectionPress) {
      onSectionPress(sectionId);
      return;
    }
    if (navigation) {
      const stepMap: Record<string, string> = {
        personal: 'Step1',
        documents: 'Step2',
        health: 'Step3',
        vaccination: 'Step4',
        interests: 'Step5',
      };
      const targetStep = stepMap[sectionId];
      if (targetStep) {
        try {
          navigation.navigate('Profile', {
            screen: targetStep,
            params: { memberId: currentMemberId },
          });
        } catch {
          try {
            navigation.navigate(targetStep, { memberId: currentMemberId });
          } catch {
            // ignore
          }
        }
      }
    }
  };

  const handleSectionPress = (sectionId: string) => {
    const isLockedSection =
      isDocsAndHealthLocked && (sectionId === 'documents' || sectionId === 'health');

    if (isLockedSection) {
      appAlert(
        'Section Locked',
        'Important documents and Health profile are locked because permission was denied. Would you like to allow permission to unlock them?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Allow & Unlock',
            onPress: async () => {
              try {
                const targetMemberId =
                  currentMemberId && currentMemberId !== 'me' ? currentMemberId : undefined;
                await dispatch(
                  giveConsentThunk({
                    kind: 'HEALTH_AND_ID',
                    ...(targetMemberId ? { memberId: targetMemberId } : {}),
                  })
                ).unwrap();
                try {
                  await dispatch(
                    giveConsentThunk({
                      kind: 'DOCUMENT_READING',
                    })
                  ).unwrap();
                } catch {
                  // non-fatal
                }
                dispatch(setLifeProfileConsent({ healthAndId: true, canGive: true }));
                dispatch(setConsentDenied(false));
                navigateToSection(sectionId);
              } catch (err: any) {
                appAlert(
                  'Permission Error',
                  err?.message || 'Could not record permission. Please try again.'
                );
              }
            },
          },
        ]
      );
      return;
    }

    navigateToSection(sectionId);
  };

  const handleConfirmLogout = async (options: LogoutOptions) => {
    setLoggingOut(true);
    try {
      await signOut(options);
    } finally {
      setLoggingOut(false);
      setShowLogoutModal(false);
    }
  };

  const handleGoToDashboard = () => {
    if (onGoToDashboard) {
      onGoToDashboard();
    } else if (navigation) {
      try {
        navigation.navigate('Home');
      } catch {
        navigation.getParent?.()?.navigate('Home');
      }
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Top Header */}
      <LifeProfileHeader
        title={isOwnProfile || !firstName ? 'My Life Profile' : `${firstName}’s Life Profile`}
        onBack={onBack}
      />

      {isWaitingForMember ? (
        // A child's (or other member's) profile is loading: show nothing of anyone else's.
        <View style={styles.memberLoading} testID="life-profile-member-loading">
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : (
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* User Card: Avatar, Name & Tagline */}
        <LifeProfileUserCard
          name={displayName}
          tagline={dynamicTagline}
          avatarUrl={displayAvatarUrl}
          avatarColor={displayAvatarColor}
        />

        {/* Progress Card */}
        <LifeProfileProgressCard
          completionPercentage={dynamicCompletionPercentage}
          completedSectionsCount={dynamicCompletedSectionsCount}
          totalSectionsCount={dynamicTotalSections}
          nextStepHint={dynamicNextStepHint}
        />

        {/* 5-Section Group Card */}
        <View style={styles.sectionsGroupCard}>
          {dynamicSections.map((section, index) => (
            <LifeProfileSectionItem
              key={section.id}
              id={section.id}
              title={section.title}
              subtitle={section.subtitle}
              icon={section.icon}
              iconBgColor={section.iconBgColor}
              iconBorderColor={section.iconBorderColor}
              badgeText={section.badgeText}
              badgeType={section.badgeType}
              isLocked={section.isLocked}
              onPress={() => handleSectionPress(section.id)}
              showDivider={index < dynamicSections.length - 1}
            />
          ))}
        </View>

        {/* Privacy Notice Card */}
        <LifeProfilePrivacyCard />

        {/* Continue to Dashboard Button */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.dashboardButton}
          onPress={handleGoToDashboard}
        >
          <Text style={styles.dashboardButtonText}>Continue to Dashboard</Text>
          <Feather name="arrow-right" size={18} color="#FFFFFF" />
        </TouchableOpacity>

        {/* Logout Button: only on your own profile, not on a child's */}
        {isOwnProfile ? (
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.logoutButton}
            onPress={() => setShowLogoutModal(true)}
          >
            <Feather name="log-out" size={17} color="#EF4444" />
            <Text style={styles.logoutButtonText}>Log Out</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
      )}

      <LogoutConfirmationModal
        visible={showLogoutModal}
        loading={loggingOut}
        onClose={() => {
          if (!loggingOut) {
            setShowLogoutModal(false);
          }
        }}
        onConfirmLogout={handleConfirmLogout}
      />
    </View>
  );
};

export default MyLifeProfileScreen;

const styles = StyleSheet.create({
  memberLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  sectionsGroupCard: {
    backgroundColor: '#0F2238',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 20,
    marginTop: 18,
    overflow: 'hidden',
  },
  dashboardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0913A',
    borderRadius: 16,
    height: 52,
    marginHorizontal: 20,
    marginTop: 20,
    gap: 8,
    shadowColor: '#F0913A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  dashboardButtonText: {
    color: '#FFFFFF',
    fontSize: RFValue(14),
    fontFamily: 'Roboto-Bold',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    borderRadius: 16,
    height: 50,
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 20,
    gap: 8,
  },
  logoutButtonText: {
    color: '#EF4444',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-SemiBold',
  },
});

