import { mapHomeAttentionToHomeItem } from '../needsAttentionScreen';
import { mapApiTaskToUiTask } from '../tasksScreen/TasksScreen';
import { format24HourTo12Hour } from '../addFlow/reminderApiHelpers';
import { mapPulseMember } from './familyPulseMapping';
import { AttentionItem, EventItem, FamilyMemberStatus, TaskItem } from './types';
import { resolveAvatarColorOrUndefined } from '../../../units/avatarColors';

/**
 * Home API sections (and their Redux fallbacks) → the lists Home shows.
 *
 * HomeScreen keeps these lists in state (it changes them locally, e.g. ticking
 * a task). They are worked out here so the state can start filled: switching
 * back to the Home tab mounts it again, and starting from [] drew a frame of
 * empty sections that then jumped open.
 *
 * Each returns null when there is nothing to go on yet (keep what is shown).
 */

type Sections = Record<string, any>;

export const mapAttentionItems = (
  sections: Sections,
  fallbackItems?: any[] | null
): AttentionItem[] | null => {
  const data = sections.NEEDS_ATTENTION;
  if (data) {
    return (Array.isArray(data.items) ? data.items : []).map(mapHomeAttentionToHomeItem);
  }
  if (fallbackItems && fallbackItems.length > 0) {
    return fallbackItems.slice(0, 5).map(mapHomeAttentionToHomeItem);
  }
  return null;
};

export const mapPendingTasks = (
  sections: Sections,
  tasksState?: { tasks?: any[]; loading?: boolean } | null
): TaskItem[] | null => {
  const pendingData = sections.PENDING_TASKS;
  if (!pendingData && !(tasksState?.tasks && !tasksState?.loading)) return null;
  const source =
    pendingData?.tasks && Array.isArray(pendingData.tasks)
      ? pendingData.tasks
      : tasksState?.tasks || [];

  return source.map((t: any) => {
    const uiTask = mapApiTaskToUiTask(t);
    const cat = (uiTask.category?.toLowerCase() || 'household') as TaskItem['category'];
    const validCat = ['household', 'finance', 'health', 'travel'].includes(cat)
      ? cat
      : 'household';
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
};

const mapEvent = (e: any, idx: number): EventItem => {
  const rawId = e.id || e.eventId || e._id;
  const eventId = rawId ? String(rawId) : `event-${idx}`;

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
    period,
    location: e.location || 'Home',
    attendees: attendeesStr,
    category: (e.category?.toLowerCase() === 'personal' ? 'Personal' : 'Family') as any,
    forMember: e.forMember?.fullName
      ? {
          name: e.forMember.fullName,
          initial: e.forMember.fullName[0].toUpperCase(),
          color: resolveAvatarColorOrUndefined(e.forMember.avatarColor) || '#3B82F6',
        }
      : undefined,
    isLiveNow: false,
  } as EventItem;
};

/** Today's events: Home's UPCOMING_TODAY, else today's from the calendar feed. */
export const mapUpcomingEvents = (
  sections: Sections,
  calendarEvents?: any[] | null
): EventItem[] | null => {
  const upcomingData = sections.UPCOMING_TODAY;
  let source: any[] | null = null;
  if (upcomingData && Array.isArray(upcomingData.events)) {
    source = upcomingData.events;
  } else if (calendarEvents && Array.isArray(calendarEvents)) {
    const todayIso = new Date().toISOString().slice(0, 10);
    source = calendarEvents.filter((e: any) => {
      const start = e.startsOn || e.date || e.start || e.startDate;
      return typeof start === 'string' && start.startsWith(todayIso);
    });
  }
  return source === null ? null : source.map(mapEvent);
};

export const mapRecentlyDone = (sections: Sections) => {
  const doneData = sections.RECENTLY_DONE;
  if (!doneData) return null;
  const doneList = Array.isArray(doneData.tasks) ? doneData.tasks : [];
  return doneList.map((t: any, idx: number) => ({
    id: t.id || `done-${idx}`,
    title: t.title || 'Completed Task',
    completedBy: t.completedBy?.fullName || t.completedBy?.firstName || 'Family member',
    timeAgo: 'Recently',
  }));
};

/** Family Pulse members from Home's FAMILY_PULSE, else the family's member list. */
export const mapFamilyMembers = (
  sections: Sections,
  familyMembers: any[] | null | undefined,
  myFirstName?: string
): FamilyMemberStatus[] | null => {
  const pulseMembers = sections.FAMILY_PULSE?.members;
  if (Array.isArray(pulseMembers) && pulseMembers.length > 0) {
    return pulseMembers.map((m: any, idx: number) => mapPulseMember(m, idx, myFirstName));
  }
  if (familyMembers && familyMembers.length > 0) {
    // The family list has no sharing state: show the name only.
    return familyMembers.map((m: any, idx: number) => ({
      ...mapPulseMember(m, idx, myFirstName),
      status: '',
      isSafe: false,
    }));
  }
  return null;
};
