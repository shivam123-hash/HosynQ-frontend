import React, { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import {
  StyleSheet,
  ScrollView,
  StatusBar,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../../../units/Colors';
import {
  BriefHeader,
  BriefTimeframeSelector,
  BriefAiCard,
  BriefTodayEvents,
  BriefDueTasks,
  BriefWatchOutList,
  BriefSmartSuggestion,
  BriefWeekDayByDay,
  BriefWhoWorkload,
  BriefComingUpList,
  BriefMonthStatCards,
  BriefLoadingState,
  BriefEmptyState,
} from './components';
import { TaskDetailModal } from '../tasksScreen/components';
import { TaskItem } from '../tasksScreen/types';
import { EventDetailModal } from '../calendarScreen/components';
import { CalendarEvent } from '../calendarScreen/types';
import {
  BriefTimeframe,
  BriefTaskItem,
  BriefEventItem,
  ChecklistItem,
  BriefWatchOutItem,
  BriefSuggestion,
  DayWorkload,
  MemberWorkload,
  BriefComingUpItem,
  MonthStatItem,
} from './types';
import { isJestTestEnv } from '../familyPulse/pulseApiHelpers';
import { useAppDispatch, useAppSelector } from '../../../redux';
import {
  fetchBriefThunk,
  getUsableBrief,
  shouldFetchBrief,
} from '../../../redux/features/home/briefSlice';
import type { BriefPeriod } from '../../../services/homeServices';
import ReminderDetailModal from '../needsAttentionScreen/ReminderDetailModal';
import {
  describeRange,
  mapComingUp,
  mapMemberWorkload,
  mapMonthStats,
  mapWeekDays,
  nextMonthTitle,
} from './briefPayloadMappers';
import { EMPTY_CHECKLIST } from './mockData';
import { completeTask, reopenTask } from '../../../redux/features/tasks/tasksSlice';
import { isUUID } from '../tasksScreen/taskApiHelpers';

export interface YourBriefScreenProps {
  initialTimeframe?: BriefTimeframe;
  forceLoading?: boolean;
  isEmpty?: boolean;
  onBack?: () => void;
  onShare?: () => void;
  onOpenCalendar?: () => void;
  onOpenTasks?: () => void;
  onAddTask?: () => void;
  onAddEvent?: () => void;
  onSelectEvent?: (event: CalendarEvent) => void;
  onSelectTask?: (task: TaskItem) => void;
  /**
   * Opens a Vault item or Life Profile document from "Watch out for" on its own Vault detail,
   * e.g. an expired passport. Without it they open the Vault documents list fallback (nothing).
   */
  onOpenVaultItem?: (item: { source: 'VAULT' | 'LIFE_PROFILE'; id: string; title: string; group?: string | null; memberId?: string | null }) => void;
}

const WATCH_OUT_ICON: Record<string, string> = {
  TASK: 'check-square',
  REMINDER: 'bell',
  VAULT: 'file-text',
  LIFE_PROFILE: 'file-text',
  IMPORTANT_DATE: 'gift',
};

/** "Overdue by 3 days", "Today", "Tomorrow", "In 5 days" from the backend's daysLeft. */
const describeDaysLeft = (daysLeft: unknown, source: string): string => {
  if (typeof daysLeft !== 'number') return '';
  const expired = source === 'VAULT' || source === 'LIFE_PROFILE';
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    return `${expired ? 'Expired' : 'Overdue by'} ${n} day${n === 1 ? '' : 's'}${expired ? ' ago' : ''}`;
  }
  if (daysLeft === 0) return 'Today';
  if (daysLeft === 1) return 'Tomorrow';
  return `In ${daysLeft} days`;
};

const YourBriefScreen: React.FC<YourBriefScreenProps> = ({
  initialTimeframe = 'today',
  forceLoading = false,
  isEmpty = false,
  onBack,
  onShare,
  onOpenCalendar,
  onOpenTasks,
  onAddTask,
  onAddEvent,
  onSelectEvent,
  onSelectTask,
  onOpenVaultItem,
}) => {
  const [selectedTimeframe, setSelectedTimeframe] = useState<BriefTimeframe>(initialTimeframe);
  const [isLoading, setIsLoading] = useState<boolean>(forceLoading);
  const [isBriefEmpty, setIsBriefEmpty] = useState<boolean>(isEmpty);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<TaskItem | null>(null);
  const [selectedEventForDetail, setSelectedEventForDetail] = useState<CalendarEvent | null>(null);

  // Live state initialized to empty values (No dummy data)
  const [tasks, setTasks] = useState<BriefTaskItem[]>([]);
  const tasksRef = useRef<BriefTaskItem[]>([]);
  tasksRef.current = tasks;
  const [todayEvents, setTodayEvents] = useState<BriefEventItem[]>([]);
  const [todayAiText, setTodayAiText] = useState<string>('Nothing is planned or due today.');
  const [weekAiText, setWeekAiText] = useState<string>('Nothing is planned or due this week.');
  const [monthAiText, setMonthAiText] = useState<string>('Nothing is planned or due this month.');
  const [watchOutList, setWatchOutList] = useState<BriefWatchOutItem[]>([]);
  const watchOutListRef = useRef<BriefWatchOutItem[]>([]);
  watchOutListRef.current = watchOutList;
  const [todaySuggestion, setTodaySuggestion] = useState<BriefSuggestion | null>(null);
  const [weekSuggestion, setWeekSuggestion] = useState<BriefSuggestion | null>(null);
  const [monthSuggestion, setMonthSuggestion] = useState<BriefSuggestion | null>(null);
  const [weekDays, setWeekDays] = useState<DayWorkload[]>([]);
  const [weekMembers, setWeekMembers] = useState<MemberWorkload[]>([]);
  const [weekComingUp, setWeekComingUp] = useState<BriefComingUpItem[]>([]);
  const [monthStats, setMonthStats] = useState<MonthStatItem[]>([]);
  const [monthMembers, setMonthMembers] = useState<MemberWorkload[]>([]);
  const [monthComingUp, setMonthComingUp] = useState<BriefComingUpItem[]>([]);
  const [monthComingTitle, setMonthComingTitle] = useState<string>('Coming next month');
  const [dynamicDateRange, setDynamicDateRange] = useState<string>('');
  const [dynamicUpdatedAt, setDynamicUpdatedAt] = useState<string>('');

  // Checklist state for Empty state
  const [checklist] = useState<ChecklistItem[]>(EMPTY_CHECKLIST);

  const dispatch = useAppDispatch();
  const selectedPeriod = selectedTimeframe.toUpperCase() as BriefPeriod;
  const briefEntry = useAppSelector((state: any) => state.brief?.periods?.[selectedPeriod]);
  const briefFailed = useAppSelector((state: any) => Boolean(state.brief?.failed?.[selectedPeriod]));
  const usableBrief = getUsableBrief(briefEntry);
  const cachedPayload = usableBrief?.payload;

  /** Maps a /home/brief response onto the screen's state (no network). */
  const applyBriefPayload = useCallback((timeframe: BriefTimeframe, payload: any) => {
    {
      if (payload) {
        // Summary text
        const text = payload.text || payload.aiText || payload.summaryText;
        if (text) {
          if (timeframe === 'today') setTodayAiText(text);
          else if (timeframe === 'week') setWeekAiText(text);
          else if (timeframe === 'month') setMonthAiText(text);
        } else {
          if (timeframe === 'today') setTodayAiText('Nothing is planned or due today.');
          else if (timeframe === 'week') setWeekAiText('Nothing is planned or due this week.');
          else if (timeframe === 'month') setMonthAiText('Nothing is planned or due this month.');
        }

        // Updated at timestamp
        if (payload.updatedAt) {
          try {
            const d = new Date(payload.updatedAt);
            const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
            setDynamicUpdatedAt(`Updated ${timeStr}`);
          } catch {
            setDynamicUpdatedAt('Updated recently');
          }
        }

        // Date range: "10 Dec – 16 Dec" for the week, "December 2026" for the month.
        if (timeframe !== 'today' && payload.range?.from) {
          setDynamicDateRange(describeRange(timeframe, payload.range));
        } else if (payload.range?.from) {
          try {
            const d = new Date(payload.range.from);
            const dateStr = d.toLocaleDateString('en-US', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            });
            setDynamicDateRange(dateStr);
          } catch {
            // fallback
          }
        }

        // 1. Events list (backend key: 'events' or 'todayEvents')
        const eventsList = payload.events ?? payload.todayEvents ?? [];
        if (Array.isArray(eventsList)) {
          const evts: BriefEventItem[] = eventsList.map((e: any, idx: number) => ({
            id: e.id || e._id || `evt-${idx}`,
            time: e.time || (e.startTime ? (e.startTime.includes('AM') || e.startTime.includes('PM') ? e.startTime.replace(/AM|PM/g, '').trim() : e.startTime) : '12:00'),
            period: (e.period as any) || (e.startTime && e.startTime.includes('PM') ? 'PM' : 'AM'),
            title: e.title || e.name || 'Family Event',
            category: e.category || 'Family',
            location: e.location || e.venue || '',
            attendees: e.attendees || (Array.isArray(e.goingMembers) ? e.goingMembers.map((m: any) => m.name || m.initial).join(', ') : ''),
          }));
          setTodayEvents(evts);
        } else {
          setTodayEvents([]);
        }

        // 2. Due tasks (backend key: 'dueToday', 'dueTasks', or 'tasks')
        const tasksList = payload.dueToday ?? payload.dueTasks ?? payload.tasks ?? [];
        if (Array.isArray(tasksList)) {
          const tsks: BriefTaskItem[] = tasksList.map((t: any, idx: number) => ({
            id: t.id || t._id || `tsk-${idx}`,
            title: t.title || t.name || 'Task',
            isCompleted: Boolean(t.isCompleted || t.status === 'COMPLETED'),
            isOverdue: Boolean(t.isOverdue || t.dueType === 'overdue'),
            dueDate: t.dueDate || t.due || 'Today',
            assignee: t.assignee || t.assignedTo || 'Family',
            priority: t.priority || 'medium',
          }));
          setTasks(tsks);
        } else {
          setTasks([]);
        }

        // 3. Watch out for alerts (backend key: 'watchOutFor' or 'watchOut')
        const watchList = payload.watchOutFor ?? payload.watchOut ?? [];
        if (Array.isArray(watchList)) {
          const wList: BriefWatchOutItem[] = watchList.map((w: any, idx: number) => {
            const source = String(w.source || '').toUpperCase();
            return {
              // key is unique across sources ("TASK:<id>"); id alone can repeat (a vault item's two dates).
              id: w.key || w.id || w._id || `watch-${idx}`,
              rawId: w.id || w._id,
              source,
              group: w.group ?? null,
              memberId: w.people?.[0]?.memberId ?? w.memberId ?? null,
              title: w.title || w.name || 'Alert',
              subtitle: w.subtitle || w.description || describeDaysLeft(w.daysLeft, source),
              isOverdue: typeof w.daysLeft === 'number' && w.daysLeft < 0,
              iconName: w.iconName || WATCH_OUT_ICON[source] || (w.type === 'BILL' ? 'clock' : 'alert-circle'),
            };
          });
          setWatchOutList(wList);
        } else {
          setWatchOutList([]);
        }

        // 4. Suggestions (backend key: 'suggestions' or 'suggestion')
        const suggestionsList = Array.isArray(payload.suggestions)
          ? payload.suggestions
          : (payload.suggestion ? [payload.suggestion] : []);
        if (suggestionsList.length > 0) {
          const s = suggestionsList[0];
          const parsedSuggestion: BriefSuggestion = {
            id: s.id || 'sug-1',
            text: s.text || s.description || '',
            state: s.state || 'pending',
          };
          if (timeframe === 'today') setTodaySuggestion(parsedSuggestion);
          else if (timeframe === 'week') setWeekSuggestion(parsedSuggestion);
          else if (timeframe === 'month') setMonthSuggestion(parsedSuggestion);
        } else {
          if (timeframe === 'today') setTodaySuggestion(null);
          else if (timeframe === 'week') setWeekSuggestion(null);
          else if (timeframe === 'month') setMonthSuggestion(null);
        }

        // 5. Week & Month: the backend's own shapes, mapped for the cards.
        if (timeframe === 'week') {
          setWeekDays(mapWeekDays(payload.dayByDay));
          setWeekMembers(mapMemberWorkload(payload.whoIsDoingWhat, 'week'));
          setWeekComingUp(mapComingUp(payload.comingUp));
        } else if (timeframe === 'month') {
          setMonthStats(mapMonthStats(payload));
          setMonthMembers(mapMemberWorkload(payload.whoGotThingsDone, 'month'));
          setMonthComingUp(mapComingUp(payload.nextMonth?.items));
          setMonthComingTitle(nextMonthTitle(payload.nextMonth));
        }
      }
    }
  }, []);

  const isTest = isJestTestEnv();

  // Screen opened / tab chosen: fetch only if there's no same-day cache, it's
  // marked stale (task/event changed) or older than 60s. No timer, no polling.
  useEffect(() => {
    if (isTest || forceLoading || isEmpty) return;
    if (shouldFetchBrief(briefEntry)) {
      dispatch(fetchBriefThunk({ period: selectedPeriod }));
    }
    // Only on mount and tab change — not every time the cache entry updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod, isTest, forceLoading, isEmpty, dispatch]);

  // The other two tabs load in the background once the screen opens, so switching
  // Today / Week / Month shows data at once instead of a loader (like Tasks).
  const briefPeriods = useAppSelector((state: any) => state.brief?.periods);
  useEffect(() => {
    if (isTest || forceLoading || isEmpty) return;
    (['TODAY', 'WEEK', 'MONTH'] as BriefPeriod[]).forEach((period) => {
      if (period !== selectedPeriod && shouldFetchBrief(briefPeriods?.[period])) {
        dispatch(fetchBriefThunk({ period }));
      }
    });
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new tab starts at its top, like the Tasks tabs.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [selectedTimeframe]);

  // Show cached data instantly; re-apply only when the data really changed
  // (the slice keeps the same payload object when a refetch returns identical data).
  // Layout effect: the new tab's data is in place before the first frame is drawn,
  // so the previous tab's date range never flashes.
  useLayoutEffect(() => {
    if (cachedPayload) {
      applyBriefPayload(selectedTimeframe, cachedPayload);
    }
  }, [cachedPayload, selectedTimeframe, applyBriefPayload]);

  // Loader only when there's nothing to show yet for this tab.
  const showLoader =
    isLoading || (!isTest && !forceLoading && !isEmpty && !usableBrief && !briefFailed);

  const toTaskItem = (
    t: Partial<BriefTaskItem> & { title: string }
  ): TaskItem => {
    const assignee = t.assignee || 'Priya';
    return {
      id: t.id || `task-${Date.now()}`,
      title: t.title,
      dueDate: t.dueDate || 'Today',
      dueType: t.isOverdue ? 'overdue' : 'today',
      assignee,
      assigneeInitial: assignee.slice(0, 1).toUpperCase(),
      category: 'household',
      isCompleted: Boolean(t.isCompleted),
      priority: t.priority || 'medium',
      notes: '',
      repeat: 'Doesn’t repeat',
      comments: [],
    };
  };

  const toCalendarEvent = (
    e: Partial<BriefEventItem> & { title: string }
  ): CalendarEvent => {
    const startTime = e.time ? `${e.time} ${e.period || 'PM'}` : '3:00 PM';
    return {
      id: e.id || `event-${Date.now()}`,
      title: e.title,
      date: '2026-10-30',
      startTime,
      endTime: '',
      formattedDate: 'Today · Fri, 30 Oct',
      formattedTime: startTime,
      isAllDay: false,
      category: e.category || 'Family',
      categoryColor: e.category === 'Personal' ? '#10B981' : '#3B82F6',
      location: e.location || '',
      goingMemberIds: ['m1'],
      goingMembers: [
        { id: 'm1', name: 'Priya', initial: 'P', color: '#B45309' },
      ],
      reminders: '1 hour before',
      repeat: 'Doesn’t repeat',
      notes: '',
      comments: [],
    };
  };

  const handleOpenEventDetail = (event: Partial<BriefEventItem> & { title: string }) => {
    const calEvent = toCalendarEvent(event);
    if (onSelectEvent) {
      onSelectEvent(calEvent);
    } else {
      setSelectedEventForDetail(calEvent);
    }
  };

  const [reminderForDetail, setReminderForDetail] = useState<string | null>(null);

  /** Each "Watch out for" item opens where it lives: a task, a reminder, the Vault, or the calendar. */
  const handleWatchOutPress = (item: BriefWatchOutItem) => {
    const id = item.rawId || item.id;
    switch (item.source) {
      case 'REMINDER':
        setReminderForDetail(id);
        return;
      case 'VAULT':
      case 'LIFE_PROFILE':
        onOpenVaultItem?.({
          source: item.source,
          id,
          title: item.title,
          group: item.group,
          memberId: item.memberId,
        });
        return;
      case 'IMPORTANT_DATE':
        // Birthdays and anniversaries live on the calendar.
        onOpenCalendar?.();
        return;
      default:
        handleOpenTaskDetail({
          id,
          title: item.title,
          dueDate: item.subtitle,
          isOverdue: item.isOverdue,
          priority: 'high',
        });
    }
  };

  /** "Coming up" (week and month): a task, a birthday/anniversary, or a Vault date. */
  const handleComingUpPress = (item: BriefComingUpItem) =>
    handleWatchOutPress({
      id: item.id,
      rawId: item.rawId,
      source: item.source,
      group: item.group,
      memberId: item.memberId,
      title: item.title,
      subtitle: item.subtitle,
      iconName: item.iconName,
    });

  const handleOpenTaskDetail = (task: Partial<BriefTaskItem> & { title: string }) => {
    const taskItem = toTaskItem(task);
    if (onSelectTask) {
      onSelectTask(taskItem);
    } else {
      setSelectedTaskForDetail(taskItem);
    }
  };

  const handleEditEvent = (updated: CalendarEvent) => {
    setTodayEvents((prev) =>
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
  };

  const handleCancelEvent = (cancelled: CalendarEvent) => {
    setTodayEvents((prev) => prev.filter((e) => e.id !== cancelled.id));
    setSelectedEventForDetail(null);
  };

  /**
   * Completes / reopens a task on the server (from "Due today" or a task opened from
   * "Watch out for"), then reloads the brief so a done task drops off it.
   */
  const handleToggleTask = useCallback(
    async (taskId: string, currentlyCompleted?: boolean) => {
      const wasCompleted =
        currentlyCompleted ??
        Boolean(tasksRef.current.find((t) => t.id === taskId)?.isCompleted);
      const willComplete = !wasCompleted;
      const setCompleted = (value: boolean) =>
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, isCompleted: value } : t))
        );

      setCompleted(willComplete);
      if (!isUUID(taskId)) return;

      // A done task is no longer something to watch out for.
      const watchOutBefore = watchOutListRef.current;
      if (willComplete) {
        setWatchOutList((prev) =>
          prev.filter((w) => !(w.source === 'TASK' && (w.rawId || w.id) === taskId))
        );
      }

      try {
        if (willComplete) {
          await dispatch(
            completeTask({ taskId, today: new Date().toISOString().slice(0, 10) })
          ).unwrap();
        } else {
          await dispatch(reopenTask(taskId)).unwrap();
        }
        // The slice marks every period stale; reload the one on screen now.
        dispatch(fetchBriefThunk({ period: selectedPeriod }));
      } catch (err: any) {
        setCompleted(wasCompleted);
        setWatchOutList(watchOutBefore);
        Alert.alert(
          willComplete ? 'Couldn’t complete task' : 'Couldn’t reopen task',
          typeof err === 'string'
            ? err
            : err?.message || 'Please check your connection and try again.'
        );
      }
    },
    [dispatch, selectedPeriod]
  );

  const handleChecklistItemPress = useCallback((item: ChecklistItem) => {
    if (item.id === 'chk-2') {
      onAddTask?.();
    } else if (item.id === 'chk-3') {
      onAddEvent?.();
    }
  }, [onAddTask, onAddEvent]);

  // Pull-to-refresh always asks the server (unless that tab's request is already running).
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    if (!isTest) {
      dispatch(fetchBriefThunk({ period: selectedPeriod })).finally(() => {
        setRefreshing(false);
      });
    } else {
      setTimeout(() => {
        setRefreshing(false);
      }, 500);
    }
  }, [dispatch, selectedPeriod, isTest]);

  const handleShare = useCallback(() => {
    if (onShare) {
      onShare();
    } else {
      Alert.alert('Share Brief', 'Family brief copied to clipboard.');
    }
  }, [onShare]);

  // Demo toggle helper (on title long press) to cycle normal -> loading -> empty
  const handleDebugToggle = useCallback(() => {
    if (!isLoading && !isBriefEmpty) {
      setIsLoading(true);
    } else if (isLoading) {
      setIsLoading(false);
      setIsBriefEmpty(true);
    } else {
      setIsBriefEmpty(false);
    }
  }, [isLoading, isBriefEmpty]);

  const getDateMetaForCurrentTab = () => {
    const todayFormatted = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    const nowTimeFormatted = `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;

    switch (selectedTimeframe) {
      case 'week':
        return {
          range: dynamicDateRange || 'This Week',
          updated: dynamicUpdatedAt || nowTimeFormatted,
        };
      case 'month':
        return {
          range: dynamicDateRange || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          updated: dynamicUpdatedAt || nowTimeFormatted,
        };
      case 'today':
      default:
        return {
          range: dynamicDateRange || todayFormatted,
          updated: dynamicUpdatedAt || nowTimeFormatted,
        };
    }
  };

  const dateMeta = getDateMetaForCurrentTab();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" />

      {/* Top Header Bar */}
      <BriefHeader
        onBackPress={onBack}
        onSharePress={handleShare}
        onStateTogglePress={handleDebugToggle}
      />

      {/* Timeframe Pill Selector (Today / Week / Month) */}
      <BriefTimeframeSelector
        selectedTimeframe={selectedTimeframe}
        onSelectTimeframe={setSelectedTimeframe}
      />

      {/* Main Content Area */}
      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {showLoader ? (
          // ================= Loading View (Pic 5) =================
          <BriefLoadingState dateRangeText={dateMeta.range} />
        ) : isBriefEmpty ? (
          // ================= Empty State View (Pic 3) =================
          <BriefEmptyState
            checklist={checklist}
            onAddTaskPress={onAddTask || (() => Alert.alert('Add Task', 'Open task creation'))}
            onChecklistItemPress={handleChecklistItemPress}
          />
        ) : selectedTimeframe === 'today' ? (
          // ================= Today View (Pic 1) =================
          <>
            <BriefAiCard
              dateRangeText={dateMeta.range}
              updatedText={dateMeta.updated}
              summaryText={todayAiText}
            />

            <BriefTodayEvents
              events={todayEvents}
              onOpenCalendar={onOpenCalendar}
              onEventPress={(event) => handleOpenEventDetail(event)}
            />

            <BriefDueTasks
              tasks={tasks}
              onOpenTasks={onOpenTasks}
              onToggleTask={handleToggleTask}
              onTaskPress={(task) => handleOpenTaskDetail(task)}
            />

            <BriefWatchOutList items={watchOutList} onItemPress={handleWatchOutPress} />

            {todaySuggestion && (todaySuggestion.text || (todaySuggestion as any).description) ? (
              <BriefSmartSuggestion
                sectionTitle="Suggested for today"
                suggestion={todaySuggestion}
              />
            ) : null}
          </>
        ) : selectedTimeframe === 'week' ? (
          // ================= Week View (Pic 2) =================
          <>
            <BriefAiCard
              dateRangeText={dateMeta.range}
              updatedText={dateMeta.updated}
              summaryText={weekAiText}
            />

            <BriefWeekDayByDay days={weekDays} />

            <BriefWhoWorkload
              sectionTitle="Who’s doing what"
              members={weekMembers}
            />

            <BriefComingUpList
              sectionTitle="Coming up"
              items={weekComingUp}
              onItemPress={handleComingUpPress}
            />

            {weekSuggestion && (weekSuggestion.text || (weekSuggestion as any).description) ? (
              <BriefSmartSuggestion
                sectionTitle="Suggested this week"
                suggestion={weekSuggestion}
              />
            ) : null}
          </>
        ) : (
          // ================= Month View (Pic 4) =================
          <>
            <BriefAiCard
              dateRangeText={dateMeta.range}
              updatedText={dateMeta.updated}
              summaryText={monthAiText}
            />

            <BriefMonthStatCards stats={monthStats} />

            <BriefWhoWorkload
              sectionTitle="Who got things done"
              members={monthMembers}
            />

            <BriefComingUpList
              sectionTitle={monthComingTitle}
              items={monthComingUp}
              onItemPress={handleComingUpPress}
            />

            {monthSuggestion && (monthSuggestion.text || (monthSuggestion as any).description) ? (
              <BriefSmartSuggestion
                sectionTitle="Suggested this month"
                suggestion={monthSuggestion}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Reminder from "Watch out for" (GET /reminders/:id, PATCH, DELETE) */}
      {reminderForDetail && (
        <ReminderDetailModal
          visible={Boolean(reminderForDetail)}
          reminderId={reminderForDetail}
          onClose={() => setReminderForDetail(null)}
          onUpdated={() => dispatch(fetchBriefThunk({ period: selectedPeriod }))}
          onDeleted={() => {
            setReminderForDetail(null);
            dispatch(fetchBriefThunk({ period: selectedPeriod }));
          }}
        />
      )}

      {/* Task Detail Modal */}
      {selectedTaskForDetail && (
        <TaskDetailModal
          visible={Boolean(selectedTaskForDetail)}
          task={selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          onToggleComplete={(t) => {
            handleToggleTask(t.id, Boolean(t.isCompleted));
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
          }}
          onDelete={(t: TaskItem) => {
            setTasks((prev) => prev.filter((item) => item.id !== t.id));
            setSelectedTaskForDetail(null);
          }}
        />
      )}

      {/* Event Detail Modal */}
      {selectedEventForDetail && (
        <EventDetailModal
          visible={Boolean(selectedEventForDetail)}
          event={selectedEventForDetail}
          onClose={() => setSelectedEventForDetail(null)}
          onEditEvent={handleEditEvent}
          onOpenComments={() => {}}
          onCancelEvent={handleCancelEvent}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
});

export default YourBriefScreen;
