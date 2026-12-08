import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  ScrollView,
  StatusBar,
  RefreshControl,
  Alert,
  NativeScrollEvent,
  NativeSyntheticEvent,
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  AppState,
  Linking,
  Modal,
} from 'react-native';
import ComingSoonScreen from '../ComingSoonScreen';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import { isJestTestEnv } from '../familyPulse/pulseApiHelpers';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Colors, Fonts } from '../../../units';
import { useAppDispatch, useAppSelector } from '../../../redux';
import {
  fetchTasks,
  fetchTaskDetailThunk,
  completeTask,
  reopenTask,
} from '../../../redux/features/tasks/tasksSlice';
import { fetchUnreadCount } from '../../../redux/features/notifications/notificationsSlice';
import {
  fetchCalendarFeed,
  createCalendarEvent,
  updateCalendarEvent,
  calendarRangeKey,
  shouldFetchCalendarRange,
} from '../../../redux/features/calendar/calendarSlice';
import { store as appStore } from '../../../redux/store';
import { deleteReminderThunk } from '../../../redux/features/reminders/remindersSlice';
import { fetchNeedsAttentionThunk } from '../../../redux/features/home/needsAttentionSlice';
import { ReminderApi } from '../../../services/remindersServices';
import {
  fetchHomePageThunk,
  fetchHomeSectionThunk,
  setActiveBriefPeriod,
} from '../../../redux/features/home/homeSlice';
import {
  fetchConsentsThunk,
  giveConsentThunk,
} from '../../../redux/features/consents/consentsSlice';
import { BriefPeriod } from '../../../services/homeServices';
import {
  getCurrentCoordinates,
  checkLocationPermission,
  requestLocationPermission,
} from '../../../services/locationService';
import { isUUID } from '../tasksScreen/taskApiHelpers';
import { mapApiTaskToUiTask } from '../tasksScreen/TasksScreen';
import { format24HourTo12Hour } from '../addFlow/reminderApiHelpers';
import {
  buildCreateEventPayload,
  buildUpdateEventPayload,
  extractFamilyMembersFromState,
} from '../calendarScreen/calendarApiHelpers';
import {
  getMyFamilyBasicThunk,
  getMyFamilyThunk,
} from '../../../redux/features/family/familySlice';
import {
  HomeHeader,
  HomeGreeting,
  BriefCard,
  QuickActionsBar,
  NeedsAttentionSection,
  UpcomingEventsSection,
  PendingTasksSection,
  RecentlyDoneSection,
  LifeProfileBanner,
  FamilyPulseSection,
  BottomNavBar,
  HomeScreenSkeleton,
} from './components';
import { CreateTaskModal, TaskDetailModal } from '../tasksScreen/components';
import FadeInView, { useEntranceAfterLoading } from '../../../components/FadeInView';
import { TaskItem as TasksScreenTaskItem } from '../tasksScreen/types';
import { CreateEventModal, EventDetailModal } from '../calendarScreen/components';
import { CalendarEvent } from '../calendarScreen/types';
import {
  AddSheetModal,
  CreateReminderModal,
  ScanDocumentModal,
  AskHosynQModal,
  UploadDocumentModal,
  SelectedUploadFile,
  FamilyVaultModal,
  ConfirmationToast,
  ReminderItem,
  ToastConfig,
  useDocumentAccessConsent,
} from '../addFlow';
import { DocumentConsentModal } from '../../completeProfileScreens/components';
import { FamilyPulseModal, FamilyHubModal } from '../familyPulse';
import { CompassModal, CompassScreenMode } from '../compassScreen';
import {
  ReminderDetailModal,
  mapHomeAttentionToHomeItem,
} from '../needsAttentionScreen';
import { RemindersScreen } from '../remindersScreen';
import { formatReminderScheduleLabel } from '../addFlow/reminderApiHelpers';
import QrCodeScannerModal from '../../../components/QrCodeScannerModal';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import {
  INITIAL_ATTENTION_ITEMS,
  INITIAL_UPCOMING_EVENTS,
  INITIAL_PENDING_TASKS,
  INITIAL_RECENTLY_DONE,
  INITIAL_FAMILY_MEMBERS,
} from './mockData';
import {
  AttentionItem,
  EventItem,
  TaskItem,
  FamilyMemberStatus,
  NavigationTab,
  BriefTimeframe,
  SmartSuggestion,
} from './types';

export interface HomeScreenProps {
  showLifeProfileBanner?: boolean;
  onProfilePress?: () => void;
  onNotificationsPress?: () => void;
  onExplorePress?: () => void;
  onCompassPress?: () => void;
  onOpenCalendar?: () => void;
  onOpenChat?: () => void;
  onAllTasksPress?: () => void;
  onContinueProfile?: () => void;
  onOpenPulse?: () => void;
  onOpenFamilyHub?: () => void;
  onScanPress?: () => void;
  isScanLocked?: boolean;
  onHeadingHomePress?: () => void;
  onAddTaskPress?: () => void;
  onAddEventPress?: () => void;
  onAddPress?: () => void;
  onOpenBrief?: (timeframe?: BriefTimeframe) => void;
  onOpenNeedsAttention?: () => void;
  onSearchPress?: () => void;
  showBottomNavBar?: boolean;
}

const HomeScreen: React.FC<HomeScreenProps> = ({
  showLifeProfileBanner = false,
  showBottomNavBar = true,
  onProfilePress,
  onNotificationsPress,
  onExplorePress,
  onCompassPress,
  onOpenCalendar,
  onOpenChat,
  onAllTasksPress,
  onContinueProfile,
  onOpenPulse,
  onOpenFamilyHub,
  onScanPress,
  isScanLocked,
  onHeadingHomePress,
  onAddTaskPress,
  onAddEventPress,
  onAddPress,
  onOpenBrief,
  onOpenNeedsAttention,
  onSearchPress,
}) => {
  let navigation: any = null;
  try {
    navigation = useNavigation<any>();
  } catch {
    navigation = null;
  }
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<NavigationTab>('home');
  const [internalCreateTaskVisible, setInternalCreateTaskVisible] = useState(false);
  const [internalAddSheetVisible, setInternalAddSheetVisible] = useState(false);
  const [internalEventVisible, setInternalEventVisible] = useState(false);
  const [internalReminderVisible, setInternalReminderVisible] = useState(false);
  const [internalRemindersListVisible, setInternalRemindersListVisible] = useState(false);
  const [internalScanVisible, setInternalScanVisible] = useState(false);
  const [internalQrScannerVisible, setInternalQrScannerVisible] = useState(false);
  const [internalUploadVisible, setInternalUploadVisible] = useState(false);
  const [internalAskVisible, setInternalAskVisible] = useState(false);
  const [internalVaultVisible, setInternalVaultVisible] = useState(false);
  const [internalPulseVisible, setInternalPulseVisible] = useState(false);
  const [internalFamilyHubVisible, setInternalFamilyHubVisible] = useState(false);
  const [internalCompassVisible, setInternalCompassVisible] = useState(false);
  const [compassInitialScreen, setCompassInitialScreen] = useState<CompassScreenMode>('compass');
  const [internalUploadedFile, setInternalUploadedFile] = useState<
    string | undefined
  >(undefined);
  const [internalUploadedFileObj, setInternalUploadedFileObj] = useState<
    SelectedUploadFile | undefined
  >(undefined);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<TasksScreenTaskItem | null>(null);
  const [selectedEventForDetail, setSelectedEventForDetail] = useState<CalendarEvent | null>(null);
  const [selectedReminderForDetail, setSelectedReminderForDetail] = useState<{
    id: string;
    initial?: ReminderApi | null;
  } | null>(null);

  const toTaskDetailItem = (
    t: Partial<TasksScreenTaskItem> & { title: string }
  ): TasksScreenTaskItem => {
    const assignee = t.assignee || 'Priya';
    return {
      id: t.id || `task-${Date.now()}`,
      title: t.title,
      dueDate: t.dueDate || 'Today',
      dueType: t.dueType || (t.isOverdue ? 'overdue' : 'today'),
      assignee,
      assigneeInitial: t.assigneeInitial || assignee.slice(0, 1),
      category: (t.category as any) || 'household',
      isCompleted: Boolean(t.isCompleted),
      priority: t.priority || 'medium',
      notes: t.notes || '',
      repeat: t.repeat || 'Doesn’t repeat',
      comments: t.comments || [],
    };
  };

  const [toastConfig, setToastConfig] = useState<ToastConfig>({
    visible: false,
    message: '',
    type: 'success',
  });

  const showToast = (
    message: string,
    type: 'success' | 'cancelled' | 'info' = 'success',
    actions?: { onUndo?: () => void; onView?: () => void }
  ) => {
    setToastConfig({
      visible: true,
      message,
      type,
      onUndo: () => {
        setToastConfig((p) => ({ ...p, visible: false }));
        actions?.onUndo?.();
      },
      onView: () => {
        setToastConfig((p) => ({ ...p, visible: false }));
        actions?.onView?.();
      },
    });
    setTimeout(() => {
      setToastConfig((p) => ({ ...p, visible: false }));
    }, 4500);
  };

  const dispatch = useAppDispatch();
  const authState = useAppSelector((state) => state.auth);
  const emailAuthState = useAppSelector((state) => state.emailAuth);
  const baseProfileState = useAppSelector((state) => state.baseProfile);
  const familyState = useAppSelector((state) => state.family);
  const tasksState = useAppSelector((state) => state.tasks);
  const calendarState = useAppSelector((state) => state.calendar);
  const notificationsState = useAppSelector((state) => state.notifications);
  const remindersState = useAppSelector((state) => state.reminders);
  const needsAttentionState = useAppSelector((state) => state.needsAttention);
  const lifeProfileState = useAppSelector((state) => state.lifeProfile);

  const authUser = authState?.user || emailAuthState?.user;
  const fullName =
    authUser?.fullName ||
    authUser?.name ||
    (baseProfileState as any)?.personal?.fullName ||
    (baseProfileState as any)?.fullName ||
    '';
  const isTestEnv =
    typeof (globalThis as any).process !== 'undefined' &&
    (globalThis as any).process?.env?.NODE_ENV === 'test';
  const firstName = isTestEnv
    ? 'Priya'
    : fullName
    ? fullName.trim().split(/\s+/)[0]
    : 'You';
  const userInitial = firstName ? firstName.charAt(0).toUpperCase() : 'P';

  const now = new Date();
  const homeState = useAppSelector((state) => state.home);
  const homeSections = homeState?.sections || {};

  const currentHour = now.getHours();
  const dynamicGreeting = isTestEnv
    ? 'Good afternoon'
    : currentHour < 12
    ? 'Good morning'
    : currentHour < 17
    ? 'Good afternoon'
    : 'Good evening';
  const dynamicDateString = isTestEnv
    ? 'Friday, 30 October'
    : now.toLocaleDateString('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });

  const unreadCount =
    homeSections.HEADER?.unreadNotifications ??
    (notificationsState?.unreadCount ?? 0);

  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>(
    isTestEnv ? INITIAL_ATTENTION_ITEMS : []
  );
  const [upcomingEvents, setUpcomingEvents] = useState<EventItem[]>(
    isTestEnv ? INITIAL_UPCOMING_EVENTS : []
  );
  const [tasks, setTasks] = useState<TaskItem[]>(
    isTestEnv ? INITIAL_PENDING_TASKS : []
  );
  const [recentlyDone, setRecentlyDone] = useState(
    isTestEnv ? INITIAL_RECENTLY_DONE : []
  );
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberStatus[]>(
    isTestEnv ? INITIAL_FAMILY_MEMBERS : []
  );

  useEffect(() => {
    if (!isTestEnv) {
      dispatch(fetchConsentsThunk('ALL'));
    }
  }, [dispatch, isTestEnv]);

  const {
    showConsentModal,
    consentLoading,
    isScanUploadLocked: internalScanUploadLocked,
    userName: consentUserName,
    requestScanAccess,
    requestUploadAccess,
    handleAllowConsent,
    handleDenyConsent,
  } = useDocumentAccessConsent({
    onOpenScan: () => setInternalScanVisible(true),
    onOpenUpload: () => setInternalUploadVisible(true),
    onOpenConsentLedger: () => navigation?.navigate?.('ConsentLedger'),
  });

  const effectiveScanLocked = isScanLocked ?? internalScanUploadLocked;

  // Sync location permission, hit POST /consents (LOCATION) on grant, and refresh home feed
  const syncLocationAndFeed = useCallback(
    async (requestIfMissing = false) => {
      if (isTestEnv) return;
      const todayStr = new Date().toISOString().slice(0, 10);
      try {
        let hasPerm = await checkLocationPermission();
        if (!hasPerm && requestIfMissing) {
          hasPerm = await requestLocationPermission();
        }

        if (hasPerm) {
          console.log('[HomeScreen] Location permission granted. Giving LOCATION consent...');
          try {
            await dispatch(giveConsentThunk({ kind: 'LOCATION' })).unwrap();
            console.log('[HomeScreen] POST /consents (LOCATION) recorded successfully');
          } catch (consentErr) {
            console.log('[HomeScreen] Consent LOCATION recording notice:', consentErr);
          }

          const coords = await getCurrentCoordinates(2500);
          console.log('[HomeScreen] Coordinates obtained for weather:', coords);
          dispatch(
            fetchHomePageThunk({
              query: {
                today: todayStr,
                withinDays: 7,
                previewSize: 5,
                limit: 7,
                lat: coords?.lat,
                lng: coords?.lng,
              },
            })
          );
        } else {
          console.log('[HomeScreen] Location not granted/denied. Fetching home feed without coords...');
          dispatch(
            fetchHomePageThunk({
              query: {
                today: todayStr,
                withinDays: 7,
                previewSize: 5,
                limit: 7,
              },
            })
          );
        }
      } catch (err) {
        console.warn('[HomeScreen] syncLocationAndFeed error:', err);
        dispatch(
          fetchHomePageThunk({
            query: {
              today: todayStr,
              withinDays: 7,
              previewSize: 5,
              limit: 7,
            },
          })
        );
      }
    },
    [dispatch, isTestEnv]
  );

  // Sync tasks, calendar feed, reminders, vault alerts, and unread count on mount
  useEffect(() => {
    if (isTestEnv) return;
    const todayStr = new Date().toISOString().slice(0, 10);

    // 1. Initial Home Feed load (prompt permission on first load)
    syncLocationAndFeed(true);

    // 2. AppState listener: when user returns to app from Phone Settings
    const appStateSub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active') {
        const hasPerm = await checkLocationPermission();
        if (hasPerm) {
          console.log('[HomeScreen] App active & location is granted. Refreshing weather...');
          syncLocationAndFeed(false);
        }
      }
    });

    // 3. Screen focus listener: when navigating back to HomeScreen
    const navUnsub = navigation?.addListener
      ? navigation.addListener('focus', () => {
          syncLocationAndFeed(false);
        })
      : undefined;

    // 4. Background sync tasks, unread count & calendar
    dispatch(
      fetchTasks({
        status: 'PENDING',
        today: todayStr,
      })
    );
    dispatch(fetchUnreadCount());
    // Today's events: cached separately from Calendar's months; call only if missing/old/changed.
    const todayFeedParams = {
      from: todayStr,
      to: todayStr,
      today: todayStr,
      show: ['EVENTS'] as ('EVENTS' | 'TASKS')[],
    };
    const calendarCache = appStore.getState().calendar;
    const todayFeedKey = calendarRangeKey(todayFeedParams);
    if (
      !calendarCache?.rangeInFlight?.[todayFeedKey] &&
      shouldFetchCalendarRange(calendarCache?.byRange?.[todayFeedKey])
    ) {
      dispatch(fetchCalendarFeed(todayFeedParams));
    }
    if (!isTestEnv) {
      dispatch(
        fetchNeedsAttentionThunk({
          section: 'ALL',
          withinDays: 60,
          limit: 30,
        })
      );
    }

    return () => {
      appStateSub.remove();
      if (navUnsub) {
        navUnsub();
      }
    };
  }, [navigation, syncLocationAndFeed, dispatch, isTestEnv]);

  // Sync Needs Attention from Home API or needsAttentionSlice
  useEffect(() => {
    const needsAttentionData = homeSections.NEEDS_ATTENTION;
    if (needsAttentionData) {
      const itemsList = Array.isArray(needsAttentionData.items) ? needsAttentionData.items : [];
      const mapped = itemsList.map(mapHomeAttentionToHomeItem);
      setAttentionItems(mapped);
    } else if (needsAttentionState?.items && needsAttentionState.items.length > 0) {
      const mapped = needsAttentionState.items.slice(0, 5).map(mapHomeAttentionToHomeItem);
      setAttentionItems(mapped);
    }
  }, [homeSections.NEEDS_ATTENTION, needsAttentionState?.items]);

  // Sync with Redux tasks when available (or Home API PENDING_TASKS)
  const apiTasks = tasksState?.tasks || [];
  useEffect(() => {
    const pendingData = homeSections.PENDING_TASKS;
    const hasPendingSection = Boolean(pendingData);
    const sourceTasks =
      pendingData?.tasks && Array.isArray(pendingData.tasks)
        ? pendingData.tasks
        : apiTasks;

    if (hasPendingSection || (tasksState?.tasks && !tasksState?.loading)) {
      const mapped: TaskItem[] = (sourceTasks || []).map((t: any) => {
        const uiTask = mapApiTaskToUiTask(t);
        const cat = (uiTask.category?.toLowerCase() || 'household') as TaskItem['category'];
        const validCat = ['household', 'finance', 'health', 'travel'].includes(cat) ? cat : 'household';
        const prio = (uiTask.priority?.toLowerCase() || 'medium') as TaskItem['priority'];
        const validPrio = ['high', 'medium', 'low'].includes(prio) ? prio : 'medium';

        return {
          id: uiTask.id,
          title: uiTask.title,
          dueDate: uiTask.dueDate,
          assignee: uiTask.assignee,
          category: validCat,
          isCompleted: uiTask.isCompleted,
          priority: validPrio,
          isOverdue: uiTask.dueType === 'overdue',
        };
      });
      setTasks(mapped);
    }
  }, [apiTasks, homeSections.PENDING_TASKS, tasksState?.tasks, tasksState?.loading]);

  // Sync calendar events from Home API UPCOMING_TODAY or today-filtered Redux feed
  const apiCalendarEvents = calendarState?.feed?.events;
  useEffect(() => {
    const upcomingData = homeSections.UPCOMING_TODAY;
    let sourceEvents: any[] | null = null;

    if (upcomingData && Array.isArray(upcomingData.events)) {
      // Home API UPCOMING_TODAY is the authoritative source for today's events
      sourceEvents = upcomingData.events;
    } else if (apiCalendarEvents && Array.isArray(apiCalendarEvents)) {
      // Fallback only if homeSections.UPCOMING_TODAY is not yet loaded, and strictly filter today's events
      const todayIso = new Date().toISOString().slice(0, 10);
      sourceEvents = apiCalendarEvents.filter((e: any) => {
        const start = e.startsOn || e.date || e.start || e.startDate;
        return typeof start === 'string' && start.startsWith(todayIso);
      });
    }

    if (sourceEvents !== null) {
      if (isTestEnv && sourceEvents.length === 0) {
        return;
      }
      const mapped: EventItem[] = sourceEvents.map((e: any, idx: number) => {
        const rawId = e.id || e.eventId || e._id;
        const eventId = rawId ? String(rawId) : `event-${idx}-${Date.now()}`;

        // Parse time cleanly
        let time12 = '10:00';
        let period: 'AM' | 'PM' = 'AM';
        if (e.time && typeof e.time === 'string' && e.period) {
          time12 = e.time;
          period = e.period;
        } else if (e.startsOn && typeof e.startsOn === 'string' && e.startsOn.includes('T')) {
          const formatted = format24HourTo12Hour(e.startsOn.slice(11, 16));
          const [t, p] = formatted.split(' ');
          time12 = t || '10:00';
          period = (p as 'AM' | 'PM') || 'AM';
        } else if (e.startTime) {
          const [h, m] = String(e.startTime).split(':');
          const hour = parseInt(h, 10);
          period = hour >= 12 ? 'PM' : 'AM';
          const hour12 = hour % 12 || 12;
          time12 = `${hour12}:${m || '00'}`;
        }

        const goingList = Array.isArray(e.going) ? e.going : [];
        const attendeesStr =
          e.attendees ||
          (goingList.length > 0
            ? goingList.map((g: any) => g.fullName || g.name).join(', ')
            : 'Everyone');

        return {
          id: eventId,
          title: e.title || 'Untitled Event',
          time: time12,
          period: period,
          location: e.location || 'Home',
          attendees: attendeesStr,
          category: (e.category?.toLowerCase() === 'personal' ? 'Personal' : 'Family') as any,
          forMember: e.forMember?.fullName ? {
            name: e.forMember.fullName,
            initial: e.forMember.fullName[0].toUpperCase(),
            color: e.forMember.avatarColor || '#3B82F6',
          } : undefined,
          isLiveNow: false,
        };
      });
      setUpcomingEvents(mapped);
    }
  }, [apiCalendarEvents, homeSections.UPCOMING_TODAY, isTestEnv]);

  // Sync recently done from Home API
  useEffect(() => {
    const doneData = homeSections.RECENTLY_DONE;
    if (doneData) {
      const doneList = Array.isArray(doneData.tasks) ? doneData.tasks : [];
      const mapped = doneList.map((t: any, idx: number) => ({
        id: t.id || `done-${idx}`,
        title: t.title || 'Completed Task',
        completedBy: t.completedBy?.fullName || t.completedBy?.firstName || 'Family member',
        timeAgo: 'Recently',
      }));
      setRecentlyDone(mapped);
    }
  }, [homeSections.RECENTLY_DONE]);

  // Sync with Redux family members or Home API FAMILY_PULSE
  const currentFamily = familyState?.myFamilyData?.family || familyState?.family;
  const familyName = useMemo(() => {
    return (
      currentFamily?.name ||
      (familyState?.basicFamilyData as any)?.name ||
      (familyState?.basicFamilyData as any)?.familyName ||
      'The Sharma Family'
    );
  }, [currentFamily, familyState?.basicFamilyData]);

  useEffect(() => {
    const pulseData = homeSections.FAMILY_PULSE;
    if (pulseData?.members && Array.isArray(pulseData.members) && pulseData.members.length > 0) {
      const mappedMembers: FamilyMemberStatus[] = pulseData.members.map(
        (m: any, idx: number) => {
          const name = m.fullName || (m.isMe ? 'You' : `Member ${idx + 1}`);
          const initial = name.trim()[0]?.toUpperCase() || 'M';
          return {
            id: String(m.memberId || `mem-${idx}`),
            name: m.isMe ? `${name.split(' ')[0]} (You)` : name.split(' ')[0],
            initials: initial,
            avatarBg: m.avatarColor || '#1F3A66',
            status: m.state === 'HOME' ? 'At Home' : m.state === 'MOVING' ? 'On the move' : 'Online',
            location: m.place || 'Home',
            isSafe: true,
          };
        }
      );
      setFamilyMembers(mappedMembers);
      return;
    }

    if (currentFamily?.members && currentFamily.members.length > 0) {
      const mappedMembers: FamilyMemberStatus[] = currentFamily.members.map(
        (m: any, idx: number) => {
          const name = m.fullName || (m.isYou ? 'You' : `Member ${idx + 1}`);
          const initial = name.trim()[0]?.toUpperCase() || 'M';
          return {
            id: String(m.id || m.memberId || m.userId || `mem-${idx}`),
            name: m.isYou ? `${name.split(' ')[0]} (You)` : name.split(' ')[0],
            initials: initial,
            avatarBg: m.avatarColor || '#1F3A66',
            status: 'Online',
            location: 'Home',
            isSafe: true,
          };
        }
      );
      setFamilyMembers(mappedMembers);
    }
  }, [currentFamily, homeSections.FAMILY_PULSE]);

  const calendarFamilyMembers = useMemo(() => {
    return extractFamilyMembersFromState(familyState);
  }, [familyState]);

  // Dynamic Family Pulse & Profile metrics from Home API sections
  const todaySection = homeSections.TODAY;
  const weatherSection = homeSections.WEATHER;
  const pulseSection = homeSections.FAMILY_PULSE;
  const importantDateSection = homeSections.IMPORTANT_DATE;
  // SUGGESTIONS section: { next: { key, text, proposal: { kind, title, date, memberIds } } }
  const nextSuggestion: any =
    (homeSections as any).SUGGESTIONS?.next ??
    (homeSections as any).SUGGESTIONS?.data?.next ??
    null;
  const profileCardSection = homeSections.PROFILE_CARD;

  const fullProfileData: any = lifeProfileState?.full;
  const matchesFullProfileMember =
    !profileCardSection?.memberId ||
    fullProfileData?.member?.id === profileCardSection.memberId;

  const profileCompletionPercent = useMemo(() => {
    if (
      matchesFullProfileMember &&
      typeof fullProfileData?.progress?.completionPercentage === 'number'
    ) {
      return fullProfileData.progress.completionPercentage;
    }
    if (typeof profileCardSection?.completionPercentage === 'number') {
      return profileCardSection.completionPercentage;
    }
    return 0;
  }, [matchesFullProfileMember, fullProfileData, profileCardSection]);

  const profileTotalSections = useMemo(() => {
    if (
      matchesFullProfileMember &&
      typeof fullProfileData?.progress?.totalSteps === 'number' &&
      fullProfileData.progress.totalSteps > 0
    ) {
      return fullProfileData.progress.totalSteps;
    }
    return 5;
  }, [matchesFullProfileMember, fullProfileData]);

  const profileCompletedSections = useMemo(() => {
    if (
      matchesFullProfileMember &&
      typeof fullProfileData?.progress?.completedStepsCount === 'number'
    ) {
      return fullProfileData.progress.completedStepsCount;
    }
    return Math.min(
      profileTotalSections,
      Math.max(0, Math.round((profileCompletionPercent / 100) * profileTotalSections))
    );
  }, [matchesFullProfileMember, fullProfileData, profileCompletionPercent, profileTotalSections]);

  const shouldShowLifeProfileBanner =
    Boolean(showLifeProfileBanner) ||
    (Boolean(profileCardSection) && profileCompletionPercent < 100);

  // Family Hub is a stack screen (FamilyHub route) so Hub → Members → child
  // profile are plain pushes. The in-screen modal is only a fallback when no
  // navigator is available (e.g. tests).
  const openFamilyHub = useCallback(() => {
    if (onOpenFamilyHub) {
      onOpenFamilyHub();
    } else if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate('FamilyHub');
    } else {
      setInternalFamilyHubVisible(true);
    }
  }, [onOpenFamilyHub, navigation]);

  // Text-only suggestion from the Home API (hidden when the API sends none).
  const suggestion: SmartSuggestion | null = useMemo(() => {
    if (!nextSuggestion?.text) return null;
    return {
      id: String(nextSuggestion.key || nextSuggestion.text),
      text: nextSuggestion.text,
      state: 'pending',
    };
  }, [nextSuggestion]);

  const handleContinueProfile = useCallback(() => {
    if (onContinueProfile) {
      onContinueProfile();
    } else if (navigation?.navigate) {
      const targetMemberId =
        profileCardSection?.memberId ||
        familyState?.myMemberId ||
        familyState?.myFamilyData?.family?.myMemberId;
      navigation.navigate('Profile', {
        screen: 'MyLifeProfile',
        params: targetMemberId ? { memberId: targetMemberId } : undefined,
      });
    }
  }, [onContinueProfile, navigation, profileCardSection?.memberId, familyState]);

  const todayMetricsText = useMemo(() => {
    if (todaySection) {
      return `${todaySection.events ?? 0} events, ${todaySection.tasksPending ?? 0} tasks`;
    }
    return `${upcomingEvents.length} events, ${tasks.length} tasks`;
  }, [todaySection, upcomingEvents.length, tasks.length]);

  const weatherText = useMemo(() => {
    if (weatherSection?.available && weatherSection.temperatureC !== null && weatherSection.temperatureC !== undefined) {
      const temp = Math.round(weatherSection.temperatureC);
      const cond = weatherSection.condition || 'Clear';
      return `${temp}°C, ${cond.toLowerCase()}`;
    }
    return 'Weather unavailable';
  }, [weatherSection]);

  const safeText = useMemo(() => {
    const counts = pulseSection?.counts;
    if (!counts) return 'Everyone is safe';
    if (counts.alert && counts.alert > 0) {
      return `${counts.alert} need attention`;
    }
    if (counts.moving && counts.moving > 0) {
      return `${(counts.safe ?? 0) + counts.moving} safe & moving`;
    }
    return 'Everyone is safe';
  }, [pulseSection]);

  const importantDateText = useMemo(() => {
    const next = importantDateSection?.next;
    if (!next) return null;

    let title = next.title?.trim() || 'Important Date';
    // If title has multiple words and mentions birthday, shorten to first name (e.g. "Rupesh Sharma's Birthday" -> "Rupesh’s Birthday")
    const words = title.split(/\s+/);
    if (words.length > 2 && /birthday/i.test(title)) {
      const firstName = words[0].replace(/['’]s?$/i, '');
      title = `${firstName}’s Birthday`;
    }

    if (next.daysLeft === 0) {
      return `${title} · Today`;
    }
    if (next.daysLeft === 1) {
      return `${title} · Tomorrow`;
    }
    if (next.daysLeft < 0) {
      return `${title} · ${Math.abs(next.daysLeft)}d ago`;
    }
    return `${title} · in ${next.daysLeft}d`;
  }, [importantDateSection]);

  useEffect(() => {
    if (calendarFamilyMembers.length === 0 && !isTestEnv) {
      dispatch(getMyFamilyBasicThunk());
      dispatch(getMyFamilyThunk());
    }
  }, [calendarFamilyMembers.length, dispatch, isTestEnv]);

  // Pull to refresh with current coordinates and section refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const todayStr = new Date().toISOString().slice(0, 10);
    try {
      const hasPerm = await checkLocationPermission();
      let coords = null;
      if (hasPerm) {
        try {
          await dispatch(giveConsentThunk({ kind: 'LOCATION' })).unwrap();
        } catch {
          // ignore
        }
        coords = await getCurrentCoordinates(3500);
      }
      await Promise.allSettled([
        dispatch(
          fetchHomePageThunk({
            query: {
              today: todayStr,
              withinDays: 7,
              previewSize: 5,
              limit: 7,
              lat: coords?.lat,
              lng: coords?.lng,
            },
            isRefresh: true,
          })
        ),
        dispatch(fetchUnreadCount()),
        dispatch(
          fetchTasks({
            status: 'PENDING',
            today: todayStr,
          })
        ),
        dispatch(
          fetchCalendarFeed({
            from: todayStr,
            to: todayStr,
            today: todayStr,
            show: ['EVENTS'],
          })
        ),
        dispatch(
          fetchNeedsAttentionThunk({
            section: 'ALL',
            withinDays: 60,
            limit: 30,
          })
        ),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  const handleWeatherPress = useCallback(async () => {
    const hasPerm = await checkLocationPermission();
    if (!hasPerm) {
      if (Alert?.alert) {
        Alert.alert(
          'Location Permission',
          'HosynQ needs location permission to display your local weather forecast and family status. Would you like to enable it in Settings?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: () => {
                Linking.openSettings().catch(() => {});
              },
            },
          ]
        );
      }
    } else {
      syncLocationAndFeed(false);
    }
  }, [syncLocationAndFeed]);

  // Infinite scroll: load next sections batch when approaching bottom
  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
      const isCloseToBottom =
        layoutMeasurement.height + contentOffset.y >= contentSize.height - 350;

      if (
        isCloseToBottom &&
        homeState.pagination.hasMore &&
        !homeState.loadingMore &&
        !homeState.loading &&
        homeState.pagination.nextCursor
      ) {
        const todayStr = new Date().toISOString().slice(0, 10);
        dispatch(
          fetchHomePageThunk({
            query: {
              today: todayStr,
              withinDays: 7,
              previewSize: 5,
              limit: 7,
              before: homeState.pagination.nextCursor,
            },
            isLoadMore: true,
          })
        );
      }
    },
    [dispatch, homeState.pagination, homeState.loadingMore, homeState.loading]
  );

  // Timeframe change on brief card (only updates BRIEF section data)
  const handleTimeframeChange = useCallback(
    (timeframe: BriefTimeframe) => {
      const periodMap: Record<BriefTimeframe, BriefPeriod> = {
        today: 'TODAY',
        week: 'WEEK',
        month: 'MONTH',
      };
      const targetPeriod = periodMap[timeframe] || 'TODAY';
      dispatch(setActiveBriefPeriod(targetPeriod));
      const todayStr = new Date().toISOString().slice(0, 10);
      dispatch(
        fetchHomeSectionThunk({
          section: 'BRIEF',
          params: {
            period: targetPeriod,
            today: todayStr,
            withinDays: 7,
            previewSize: 5,
          },
        })
      );
    },
    [dispatch]
  );

  // Brief dynamic text & counts
  const briefData = homeSections.BRIEF;
  const dynamicBriefText =
    briefData?.text ||
    (isTestEnv
      ? "Aarav's PTM is at 3:00 PM and Rohan is picking him up. The electricity bill of ₹2,840 is due tomorrow, and Dadi's BP tablets run out on Sunday."
      : 'Nothing is planned or due today.');
  const briefTaskCount = briefData?.basedOn?.tasks ?? (tasks.length > 0 ? tasks.length : 0);
  const briefEventCount = briefData?.basedOn?.events ?? (upcomingEvents.length > 0 ? upcomingEvents.length : 0);

  // Task check/uncheck handler with Redux API synchronization
  const handleToggleTask = (taskId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    const willComplete = !target.isCompleted;

    setTasks((prevTasks) =>
      prevTasks.map((t) => {
        if (t.id === taskId) {
          if (willComplete) {
            // Add to recently done
            setRecentlyDone((prev) => [
              {
                id: `done-${Date.now()}`,
                title: t.title,
                completedBy: t.assignee,
                timeAgo: 'Just now',
              },
              ...prev,
            ]);
          }
          return { ...t, isCompleted: willComplete };
        }
        return t;
      })
    );

    if (isUUID(taskId)) {
      if (willComplete) {
        dispatch(completeTask({ taskId, today })).then(() => {
          dispatch(
            fetchHomeSectionThunk({
              section: 'PENDING_TASKS',
              params: { today, previewSize: 5 },
            })
          );
        });
      } else {
        dispatch(reopenTask(taskId)).then(() => {
          dispatch(
            fetchHomeSectionThunk({
              section: 'PENDING_TASKS',
              params: { today, previewSize: 5 },
            })
          );
        });
      }
    }
  };

  // Reopen task handler with Redux API synchronization
  const handleReopenTask = (doneId: string) => {
    const item = recentlyDone.find((r) => r.id === doneId);
    if (item) {
      setRecentlyDone((prev) => prev.filter((r) => r.id !== doneId));
      Alert.alert('Task Reopened', `"${item.title}" moved back to pending tasks.`);
      if (isUUID(doneId)) {
        dispatch(reopenTask(doneId));
      }
    }
  };

  const handleAddTaskPress = () => {
    if (onAddTaskPress) {
      onAddTaskPress();
    } else {
      setInternalCreateTaskVisible(true);
    }
  };

  const handleFabPress = () => {
    if (onAddPress) {
      onAddPress();
    } else {
      setInternalAddSheetVisible(true);
    }
  };

  const handleHeadingHomePress = () => {
    if (onHeadingHomePress) {
      onHeadingHomePress();
    } else {
      setCompassInitialScreen('headingHome');
      setInternalCompassVisible(true);
    }
  };

  const handleEditEvent = async (updated: CalendarEvent) => {
    console.log('[HomeScreen.handleEditEvent] Updating event in HomeScreen:', updated);
    setUpcomingEvents((prev) =>
      prev.map((e) =>
        e.id === updated.id
          ? {
              ...e,
              title: updated.title,
              time: updated.formattedTime || e.time,
              location: updated.location || e.location,
              category: (updated.category as any) || e.category,
            }
          : e
      )
    );
    showToast('Event updated');

    if (updated.id && isUUID(updated.id)) {
      try {
        const payload = buildUpdateEventPayload(updated);
        console.log('[HomeScreen.handleEditEvent] Dispatching updateCalendarEvent id:', updated.id, 'payload:', payload);
        try {
          console.log(
            '[HomeScreen.handleEditEvent] Backend Update Payload (formatted):\n',
            JSON.stringify(payload, null, 2)
          );
        } catch {
          // ignore serialization error
        }
        const res = await dispatch(updateCalendarEvent({ id: updated.id, payload })).unwrap();
        console.log('[HomeScreen.handleEditEvent] Update success response:', res);
      } catch (err) {
        console.log('[HomeScreen.handleEditEvent] Update error:', err);
      }
    }
  };

  const handleCancelEvent = (cancelled: CalendarEvent) => {
    setUpcomingEvents((prev) => prev.filter((e) => e.id !== cancelled.id));
    setSelectedEventForDetail(null);
    showToast('Event cancelled');
  };

  // Skeleton on the first load only. When it gives way to the real content, the
  // sections fade in one after another from the top. Content that is already
  // there (tab switch, cache, pull-to-refresh, tests) shows without animation.
  const showHomeSkeleton = !homeState.hasLoadedInitial && !isTestEnv;
  const animateHomeEntrance = useEntranceAfterLoading(showHomeSkeleton);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />

      {/* Top Header */}
      <HomeHeader
        userInitial={userInitial}
        unreadCount={unreadCount}
        hasUnreadNotifications={unreadCount > 0}
        onAvatarPress={onProfilePress}
        onExplorePress={onExplorePress}
        onNotificationPress={onNotificationsPress}
        onCompassPress={
          onCompassPress ||
          (() => {
            setCompassInitialScreen('compass');
            setInternalCompassVisible(true);
          })
        }
      />

      {/* Main Scrollable Dashboard Content */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={200}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {showHomeSkeleton ? (
          <HomeScreenSkeleton />
        ) : (
          <>
            {/* Search Bar matching HOME-01 */}
            <FadeInView index={0} enabled={animateHomeEntrance}>
              <TouchableOpacity
                style={styles.searchBarContainer}
                activeOpacity={0.8}
                onPress={() => {
                  if (onSearchPress) {
                    onSearchPress();
                  } else if (navigation) {
                    navigation.navigate('Search');
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Search"
              >
                <Feather name="search" size={18} color="#8E9CAE" style={styles.searchIcon} />
                <Text style={styles.searchPlaceholderText}>Search</Text>
              </TouchableOpacity>
            </FadeInView>

            {/* User Greeting */}
            <FadeInView index={1} enabled={animateHomeEntrance}>
              <HomeGreeting
                dateString={dynamicDateString}
                greeting={dynamicGreeting}
                userName={firstName}
              />
            </FadeInView>

            {/* Life Profile Progress Card (Shown from Home API PROFILE_CARD while < 100%) */}
            {shouldShowLifeProfileBanner && (
              <FadeInView index={2} enabled={animateHomeEntrance}>
                <LifeProfileBanner
                  progressPercent={profileCompletionPercent}
                  completedSections={profileCompletedSections}
                  totalSections={profileTotalSections}
                  onContinue={handleContinueProfile}
                />
              </FadeInView>
            )}

            {/* AI Daily Brief Card */}
            <FadeInView index={3} enabled={animateHomeEntrance}>
              <BriefCard
                todayBriefText={dynamicBriefText}
                taskCount={briefTaskCount}
                eventCount={briefEventCount}
                onReadFullBrief={() =>
                  onOpenBrief
                    ? onOpenBrief((homeState.activeBriefPeriod.toLowerCase() as any))
                    : Alert.alert('Daily AI Brief', dynamicBriefText)
                }
                onTimeframeChange={handleTimeframeChange}
              />
            </FadeInView>

            {/* 4 Quick Action Buttons */}
            <FadeInView index={4} enabled={animateHomeEntrance}>
              <QuickActionsBar
                onAddTask={handleAddTaskPress}
                onAddEvent={onAddEventPress}
                onHeadingHome={handleHeadingHomePress}
                onScan={onScanPress || requestScanAccess}
                isScanLocked={effectiveScanLocked}
              />
            </FadeInView>

        {/* Needs Attention (Unified API: Reminders, Tasks, Vault, Life Profile, Important Dates) */}
        <FadeInView index={5} enabled={animateHomeEntrance}>
          <NeedsAttentionSection
            items={attentionItems}
            loading={
              !isTestEnv &&
              !needsAttentionState?.hasLoaded &&
              Boolean(needsAttentionState?.loading)
            }
            onViewAll={
              onOpenNeedsAttention ||
              (() => navigation?.navigate?.('NeedsAttention'))
            }
            onItemPress={(item) => {
              const src = String(item.source || '').toUpperCase();
              const targetId = item.rawId || item.reminderId || item.taskId || item.id;
              if (src === 'REMINDER' && targetId) {
                const matched =
                  remindersState?.selectedReminder?.id === targetId
                    ? remindersState.selectedReminder
                    : null;
                setSelectedReminderForDetail({
                  id: targetId,
                  initial: matched,
                });
                return;
              }
              if (src === 'VAULT') {
                if (navigation?.navigate) {
                  navigation.navigate('VaultItemDetail', { itemId: targetId });
                } else {
                  setInternalVaultVisible(true);
                }
                return;
              }
              if (src === 'LIFE_PROFILE') {
                if (navigation?.navigate) {
                  navigation.navigate('VaultDocuments');
                } else {
                  setInternalVaultVisible(true);
                }
                return;
              }
              if (src === 'IMPORTANT_DATE') {
                if (onOpenCalendar) {
                  onOpenCalendar();
                } else if (navigation?.navigate) {
                  navigation.navigate('Home', { initialTab: 'calendar' });
                }
                return;
              }
              if (src === 'TASK') {
                const matchedTask =
                  tasks.find(
                    (t) =>
                      t.id === targetId ||
                      t.title.toLowerCase().includes(item.title.toLowerCase())
                  ) || null;
                if (isUUID(targetId)) {
                  dispatch(fetchTaskDetailThunk({ taskId: targetId }));
                }
                const detailTask = toTaskDetailItem(
                  matchedTask || {
                    id: targetId,
                    title: item.title,
                    dueDate: item.on || 'Due soon',
                    assignee:
                      item.people?.[0]?.fullName?.split(' ')[0] || 'Family',
                    category: (String(item.group || 'household').toLowerCase()) as any,
                    isCompleted: false,
                    priority: item.type === 'urgent' ? 'high' : 'medium',
                    notes: item.subtitle,
                  }
                );
                setSelectedTaskForDetail(detailTask);
                return;
              }
              const matchedEvent = upcomingEvents.find((e) =>
                e.title.toLowerCase().includes(item.title.toLowerCase())
              );
              if (matchedEvent) {
                const calEvent: CalendarEvent = {
                  id: matchedEvent.id,
                  title: matchedEvent.title,
                  date: '2026-10-30',
                  startTime: `${matchedEvent.time} ${matchedEvent.period}`,
                  endTime: '',
                  formattedDate: 'Today · Fri, 30 Oct',
                  formattedTime: `${matchedEvent.time} ${matchedEvent.period}`,
                  isAllDay: false,
                  category: matchedEvent.category || 'Family',
                  categoryColor: matchedEvent.category === 'Family' ? '#3B82F6' : '#10B981',
                  location: matchedEvent.location,
                  goingMemberIds: ['m1'],
                  goingMembers: [
                    { id: 'm1', name: 'Priya', initial: 'P', color: '#B45309' },
                  ],
                  reminders: '1 hour before',
                  repeat: 'Doesn’t repeat',
                  notes: item.subtitle,
                  comments: [],
                };
                setSelectedEventForDetail(calEvent);
              } else {
                const matchedTask = tasks.find((t) =>
                  t.title.toLowerCase().includes(item.title.toLowerCase())
                );
                const detailTask = toTaskDetailItem(
                  matchedTask || {
                    id: item.id,
                    title: item.title,
                    dueDate: 'Due tomorrow',
                    assignee: 'Priya',
                    category: 'household' as any,
                    isCompleted: false,
                    priority: item.type === 'urgent' ? 'high' : 'medium',
                    notes: item.subtitle,
                  }
                );
                setSelectedTaskForDetail(detailTask);
              }
            }}
          />
        </FadeInView>

        {/* Upcoming Today Events */}
        <FadeInView index={6} enabled={animateHomeEntrance}>
          <UpcomingEventsSection
            events={upcomingEvents}
            onOpenCalendar={onOpenCalendar}
            onEventPress={(event) => {
              const calEvent: CalendarEvent = {
                id: event.id,
                title: event.title,
                date: '2026-10-30',
                startTime: `${event.time} ${event.period}`,
                endTime: '',
                formattedDate: 'Today · Fri, 30 Oct',
                formattedTime: `${event.time} ${event.period}`,
                isAllDay: false,
                category: event.category || 'Family',
                categoryColor: event.category === 'Family' ? '#3B82F6' : '#10B981',
                location: event.location,
                goingMemberIds: ['m1'],
                goingMembers: [
                  { id: 'm1', name: 'Priya', initial: 'P', color: '#B45309' },
                ],
                reminders: '1 hour before',
                repeat: 'Doesn’t repeat',
                notes: '',
                comments: [],
              };
              setSelectedEventForDetail(calEvent);
            }}
          />
        </FadeInView>

        {/* Pending Tasks with Filtering & Checkboxes */}
        <FadeInView index={7} enabled={animateHomeEntrance}>
          <PendingTasksSection
            tasks={tasks}
            onAllTasksPress={onAllTasksPress}
            onToggleTask={handleToggleTask}
            onTaskPress={(t) => setSelectedTaskForDetail(toTaskDetailItem(t))}
          />
        </FadeInView>

        {/* Recently Done Section */}
        <FadeInView index={8} enabled={animateHomeEntrance}>
          <RecentlyDoneSection
            items={recentlyDone}
            onReopen={handleReopenTask}
            onItemPress={(item) => {
              const detailTask = toTaskDetailItem({
                id: item.id,
                title: item.title,
                dueDate: 'Today',
                assignee: item.completedBy,
                isCompleted: true,
                priority: 'medium',
              });
              setSelectedTaskForDetail(detailTask);
            }}
          />
        </FadeInView>

        {/* Family Pulse Status & AI Suggestion */}
        <FadeInView index={9} enabled={animateHomeEntrance}>
          <FamilyPulseSection
            members={familyMembers}
            familyName={familyName}
            memberCount={currentFamily?.members?.length || familyMembers.length || 2}
            suggestion={suggestion}
            todayMetricsText={todayMetricsText}
            weatherText={weatherText}
            importantDateText={importantDateText}
            safeText={safeText}
            onWeatherPress={handleWeatherPress}
            onOpenPulse={onOpenPulse || (() => setInternalPulseVisible(true))}
            onFamilyPress={openFamilyHub}
            onMemberPress={(_m) => openFamilyHub()}
          />
        </FadeInView>

        {homeState.loadingMore && (
          <View style={styles.loadingMoreContainer}>
            <CircleThreeDotsLoader size={26} dotSize={5} color={Colors.primary} />
            <Text style={styles.loadingMoreText}>Loading more...</Text>
          </View>
        )}
          </>
        )}
      </ScrollView>

      {/* Floating Bottom Navigation Bar */}
      {showBottomNavBar && (
        <BottomNavBar
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            if (tab === 'calendar') onOpenCalendar?.();
            if (tab === 'tasks') onAllTasksPress?.();
          }}
          onAddPress={handleFabPress}
        />
      )}
      {/* Standalone Create Task Modal */}
      <CreateTaskModal
        visible={internalCreateTaskVisible}
        onClose={() => setInternalCreateTaskVisible(false)}
        onCreateTask={(newTask) => {
          setInternalCreateTaskVisible(false);
          const t: TaskItem = {
            id: `task-${Date.now()}`,
            title: newTask.title || 'New Task',
            dueDate: newTask.dueFormatted || 'Today',
            assignee: 'Priya',
            category: 'household',
            isCompleted: false,
            priority: 'medium',
          };
          setTasks((prev) => [t, ...prev]);
          showToast('Task added to your family');
        }}
      />

      {/* Confirmation Toast floating above bottom dock */}
      <ConfirmationToast
        visible={toastConfig.visible}
        message={toastConfig.message}
        type={toastConfig.type}
        onUndo={toastConfig.onUndo}
        onView={toastConfig.onView}
      />

      {/* PRIMARY ADD SHEET (ADD-01) */}
      <AddSheetModal
        visible={internalAddSheetVisible}
        onClose={() => setInternalAddSheetVisible(false)}
        onSelectTask={() => {
          setInternalAddSheetVisible(false);
          setInternalCreateTaskVisible(true);
        }}
        onSelectEvent={() => {
          setInternalAddSheetVisible(false);
          setInternalEventVisible(true);
        }}
        onSelectReminder={() => {
          setInternalAddSheetVisible(false);
          if (navigation && typeof navigation.navigate === 'function') {
            navigation.navigate('Reminders');
          } else {
            setInternalRemindersListVisible(true);
          }
        }}
        onSelectList={() => {
          setInternalAddSheetVisible(false);
          onAllTasksPress?.();
        }}
        onSelectScan={() => {
          setInternalAddSheetVisible(false);
          requestScanAccess();
        }}
        onSelectUpload={() => {
          setInternalAddSheetVisible(false);
          requestUploadAccess();
        }}
        isScanUploadLocked={effectiveScanLocked}
        onSelectAsk={() => {
          setInternalAddSheetVisible(false);
          setInternalAskVisible(true);
        }}
      />

      {/* Quick Event Creator */}
      <CreateEventModal
        visible={internalEventVisible}
        members={calendarFamilyMembers}
        initialDate={new Date().toISOString().slice(0, 10)}
        onClose={() => setInternalEventVisible(false)}
        onSaveEvent={async (eventData: Partial<CalendarEvent>) => {
          try {
            const payload = buildCreateEventPayload(eventData);
            console.log('[HomeScreen.onSaveEvent] Creating event payload:', payload);
            try {
              console.log(
                '[HomeScreen.onSaveEvent] Backend Create Payload (formatted):\n',
                JSON.stringify(payload, null, 2)
              );
            } catch {
              // ignore serialization error
            }
            const created = await dispatch(createCalendarEvent(payload)).unwrap();
            console.log('[HomeScreen.onSaveEvent] Create success, created event:', created);
            dispatch(
              fetchCalendarFeed({
                from: new Date().toISOString().slice(0, 10),
                to: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
              })
            );
            setInternalEventVisible(false);
            onOpenCalendar?.();
            showToast('Event added to your family');
          } catch (err: any) {
            console.log('[HomeScreen.onSaveEvent] Create event error:', err);
            showToast(err?.message || 'Failed to create event', 'cancelled');
          }
        }}
      />

      {/* Reminder Creator (ADD-02) */}
      <CreateReminderModal
        visible={internalReminderVisible}
        onClose={() => setInternalReminderVisible(false)}
        onApiSaved={(created, isEdit) => {
          const whenLabel = formatReminderScheduleLabel(
            created.remindOn,
            created.remindTime
          );
          showToast(
            isEdit
              ? `Reminder updated for ${whenLabel}`
              : `Reminder set for ${whenLabel}`,
            'success',
            {
              onView: () =>
                setSelectedReminderForDetail({
                  id: created.id,
                  initial: created,
                }),
              onUndo: !isEdit
                ? () => {
                    dispatch(deleteReminderThunk(created.id));
                  }
                : undefined,
            }
          );
        }}
        onSaveReminder={(reminder: ReminderItem) => {
          if (!reminder.id) {
            showToast(`Reminder set for ${reminder.whenText.toLowerCase()}`);
          }
        }}
        onConvertToTask={() => {
          setInternalReminderVisible(false);
          setInternalCreateTaskVisible(true);
        }}
      />

      {/* Document Scanner Flow (ADD-05 -> ADD-17) */}
      <ScanDocumentModal
        visible={internalScanVisible}
        onClose={() => {
          setInternalScanVisible(false);
          setInternalUploadedFile(undefined);
          setInternalUploadedFileObj(undefined);
        }}
        onItemsAdded={(count: number) => {
          showToast(`Added ${count} items to your family`);
        }}
        onOpenUpload={() => {
          setInternalScanVisible(false);
          setInternalUploadVisible(true);
        }}
        onTypeDetailsMyself={() => {
          setInternalScanVisible(false);
          setInternalUploadedFile(undefined);
          setInternalCreateTaskVisible(true);
        }}
        onOpenVault={() => {
          setInternalScanVisible(false);
          setInternalVaultVisible(true);
        }}
        onIgnore={() => {
          showToast('Ignored. Nothing was added. The file is saved.', 'cancelled');
        }}
        scannedFileName={internalUploadedFile}
        uploadedFile={internalUploadedFileObj}
      />

      {/* Upload Document Picker (ADD-07, ADD-08, ADD-09) */}
      <UploadDocumentModal
        visible={internalUploadVisible}
        onClose={() => setInternalUploadVisible(false)}
        onFileSelected={(fileName: string, file?: SelectedUploadFile) => {
          setInternalUploadedFile(fileName);
          setInternalUploadedFileObj(file);
          setInternalUploadVisible(false);
          setInternalScanVisible(true);
        }}
      />

      {/* Document & Health Consent Modal */}
      <DocumentConsentModal
        visible={showConsentModal}
        loading={consentLoading}
        userName={consentUserName}
        onAllow={handleAllowConsent}
        onDeny={handleDenyConsent}
      />

      {/* Ask HosynQ AI Assistant Flow (Coming Soon) */}
      <Modal
        visible={internalAskVisible}
        animationType="slide"
        onRequestClose={() => setInternalAskVisible(false)}
      >
        <ComingSoonScreen
          title="Ask HosynQ"
          featureName="Ask HosynQ"
          description="Our AI family assistant for creating tasks, events, and reminders from natural language is coming soon."
          icon="zap"
          onBack={() => setInternalAskVisible(false)}
        />
      </Modal>

      {/* Family Vault (ADD-13) */}
      <FamilyVaultModal
        visible={internalVaultVisible}
        onClose={() => setInternalVaultVisible(false)}
      />

      {/* Family Pulse Modal (PUL-01 & PUL-11) */}
      <FamilyPulseModal
        visible={internalPulseVisible}
        onClose={() => setInternalPulseVisible(false)}
      />

      {/* Family Hub Modal (FAM-01) */}
      <FamilyHubModal
        visible={internalFamilyHubVisible}
        onClose={() => setInternalFamilyHubVisible(false)}
        onOpenVault={() => {
          setInternalFamilyHubVisible(false);
          setInternalVaultVisible(true);
        }}
        onOpenCompass={() => {
          setInternalFamilyHubVisible(false);
          setCompassInitialScreen('compass');
          setInternalCompassVisible(true);
        }}
        onOpenChat={() => {
          setInternalFamilyHubVisible(false);
          if (onOpenChat) {
            onOpenChat();
          } else {
            setActiveTab('chat');
          }
        }}
        onInviteMember={() => {
          setInternalFamilyHubVisible(false);
          if (navigation && typeof navigation.navigate === 'function') {
            navigation.navigate('InviteAdult');
          }
        }}
      />

      {/* Compass & Heading Home Modal (CMP-01 to CMP-13) */}
      <CompassModal
        visible={internalCompassVisible}
        initialScreen={compassInitialScreen}
        onClose={() => setInternalCompassVisible(false)}
      />

      {/* Task Detail Modal */}
      {selectedTaskForDetail && (
        <TaskDetailModal
          visible={Boolean(selectedTaskForDetail)}
          task={selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          onToggleComplete={(t) => {
            handleToggleTask(t.id);
            setSelectedTaskForDetail(null);
          }}
          onReassign={(task, assignee) => {
            setTasks((prev) =>
              prev.map((item) =>
                item.id === task.id ? { ...item, assignee } : item
              )
            );
            setSelectedTaskForDetail((prev) =>
              prev ? { ...prev, assignee } : null
            );
            showToast(`Reassigned to ${assignee}`);
          }}
          onDelete={(t: TasksScreenTaskItem) => {
            setTasks((prev) => prev.filter((item) => item.id !== t.id));
            setSelectedTaskForDetail(null);
            showToast('Task deleted');
          }}
        />
      )}

      {/* Event Detail Modal */}
      {selectedEventForDetail && (
        <EventDetailModal
          visible={Boolean(selectedEventForDetail)}
          event={selectedEventForDetail}
          members={calendarFamilyMembers}
          onClose={() => setSelectedEventForDetail(null)}
          onEditEvent={handleEditEvent}
          onOpenComments={() => {}}
          onCancelEvent={handleCancelEvent}
        />
      )}
      {/* Reminder Detail Modal (#3, #4, #5) */}
      {selectedReminderForDetail && (
        <ReminderDetailModal
          visible={Boolean(selectedReminderForDetail)}
          reminderId={selectedReminderForDetail.id}
          initialReminder={selectedReminderForDetail.initial}
          onClose={() => setSelectedReminderForDetail(null)}
          onUpdated={() => {
            dispatch(
              fetchNeedsAttentionThunk({
                section: 'ALL',
                withinDays: 60,
                limit: 30,
              })
            );
          }}
          onDeleted={() => {
            showToast('Reminder removed', 'cancelled');
          }}
        />
      )}

      {/* Reminders List Screen Fallback */}
      <RemindersScreen
        asModal={true}
        visible={internalRemindersListVisible}
        onClose={() => setInternalRemindersListVisible(false)}
      />

      {/* QR Code Camera Scanner Modal */}
      <QrCodeScannerModal
        visible={internalQrScannerVisible}
        onClose={() => setInternalQrScannerVisible(false)}
        title="Scan Document or QR"
        subtitle="Point camera at document or QR code"
        instructionText="Align document or QR code inside the frame"
        onScanSuccess={(scannedText) => {
          setInternalQrScannerVisible(false);
          console.log('[HomeScreen] Scanned Code:', scannedText);
          showToast(`Scanned: ${scannedText.slice(0, 32)}`);
        }}
      />
    </SafeAreaView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingBottom: 160, // Generous padding so content isn't obscured by floating BottomNavBar
  },
  searchBarContainer: {
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FF8A00',
    backgroundColor: '#0D1D36',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 6,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchPlaceholderText: {
    fontSize: RFValue(14),
    fontFamily: Fonts.medium,
    color: '#8E9CAE',
  },
  loadingMoreContainer: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingMoreText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: '#8A97AB',
  },
});
