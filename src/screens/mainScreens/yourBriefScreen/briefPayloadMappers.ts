import type { BriefComingUpItem, DayWorkload, MemberWorkload, MonthStatItem } from './types';
import { resolveAvatarColorOrUndefined } from '../../../units/avatarColors';

/**
 * GET /home/brief?period=WEEK|MONTH sends its own shapes (dayByDay, whoIsDoingWhat, comingUp,
 * tasksDone/events/datesDue, whoGotThingsDone, nextMonth). These turn them into what the brief's
 * cards draw. Dates are local calendar days ("YYYY-MM-DD"), never parsed as UTC.
 */

const DAY_LABELS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const AVATAR_COLORS = ['#F0913A', '#5B9BF1', '#6FD9A6', '#E56B9F', '#F0CA45', '#8A97AB'];

/** A "YYYY-MM-DD" as a local date (new Date("2026-12-10") would be UTC midnight). */
export const parseDayKey = (key?: string | null): Date | null => {
  const m = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const dayDiff = (from: Date, to: Date) =>
  Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      86400000
  );

const shortDate = (d: Date) =>
  `${DAY_LABELS[d.getDay()].charAt(0)}${DAY_LABELS[d.getDay()].slice(1).toLowerCase()}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;

/** "Today", "Tomorrow", or "Fri, 18 Dec". */
export const describeDay = (key: string | null | undefined, today: Date = new Date()): string => {
  const d = parseDayKey(key);
  if (!d) return '';
  const diff = dayDiff(today, d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return shortDate(d);
};

/** "10 Dec – 16 Dec" for the week, "December 2026" for the month. */
export const describeRange = (period: 'week' | 'month', range?: { from?: string; to?: string } | null): string => {
  const from = parseDayKey(range?.from);
  const to = parseDayKey(range?.to);
  if (!from) return '';
  if (period === 'month') return `${MONTHS[from.getMonth()]} ${from.getFullYear()}`;
  const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
  return to ? `${fmt(from)} – ${fmt(to)}` : fmt(from);
};

/** dayByDay [{ date, events, tasks }] → the week's bars; the busiest day is highlighted. */
export const mapWeekDays = (dayByDay: unknown, today: Date = new Date()): DayWorkload[] => {
  if (!Array.isArray(dayByDay)) return [];
  const rows = dayByDay
    .map((d: any) => ({ date: parseDayKey(d?.date), load: (Number(d?.tasks) || 0) + (Number(d?.events) || 0) }))
    .filter((d): d is { date: Date; load: number } => Boolean(d.date));
  const max = rows.reduce((m, d) => Math.max(m, d.load), 0);
  return rows.map(({ date, load }) => ({
    dayLabel: DAY_LABELS[date.getDay()],
    dateNum: date.getDate(),
    taskCount: load,
    isToday: dayDiff(today, date) === 0,
    isHighlighted: max > 0 && load === max,
  }));
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';

/**
 * whoIsDoingWhat [{ memberId, fullName, avatarColor, tasks }] (week) or
 * whoGotThingsDone [{ memberId, fullName, avatarColor, done }] (month) → rows whose bar is each
 * member's share of the most anyone has.
 */
export const mapMemberWorkload = (rows: unknown, kind: 'week' | 'month'): MemberWorkload[] => {
  if (!Array.isArray(rows)) return [];
  const count = (r: any) => Number(kind === 'week' ? r?.tasks : r?.done) || 0;
  const max = rows.reduce((m: number, r: any) => Math.max(m, count(r)), 0);
  return rows.map((r: any, idx: number) => {
    const name = String(r?.fullName || r?.name || 'Member').trim();
    const n = count(r);
    return {
      id: String(r?.memberId || r?.id || `member-${idx}`),
      name,
      initials: initialsOf(name),
      avatarColor: resolveAvatarColorOrUndefined(r?.avatarColor) || AVATAR_COLORS[idx % AVATAR_COLORS.length],
      completedTasks: n,
      totalTasks: max || 1,
      label: kind === 'week' ? `${n} task${n === 1 ? '' : 's'}` : `${n} done`,
    };
  });
};

const DATE_ICON: Record<string, string> = { BIRTHDAY: 'gift', ANNIVERSARY: 'heart' };

/**
 * Week comingUp [{ type: TASK|IMPORTANT_DATE, … }] or month nextMonth.items
 * [{ type: VAULT|LIFE_PROFILE|IMPORTANT_DATE, … }] → the "Coming up" rows, keeping where each
 * one lives so a tap opens it there.
 */
export const mapComingUp = (items: unknown, today: Date = new Date()): BriefComingUpItem[] => {
  if (!Array.isArray(items)) return [];
  return items.map((it: any, idx: number) => {
    const source = String(it?.type || it?.source || '').toUpperCase();
    const rawId = String(it?.id || it?.key || '');
    const kind = String(it?.kind || it?.group || '').toUpperCase();
    const when = describeDay(it?.on, today);
    const people: string[] = Array.isArray(it?.assignees)
      ? it.assignees.map((a: any) => a?.fullName).filter(Boolean)
      : it?.person?.fullName
      ? [it.person.fullName]
      : [];
    const isDocument = source === 'VAULT' || source === 'LIFE_PROFILE';
    return {
      id: `${source}:${rawId || idx}:${it?.on || ''}`,
      rawId,
      source,
      group: it?.group ?? it?.kind ?? null,
      memberId: it?.memberId ?? it?.person?.memberId ?? null,
      title: String(it?.title || 'Untitled'),
      subtitle: [when, people.join(', ')].filter(Boolean).join(' · '),
      iconName:
        source === 'TASK'
          ? 'check-square'
          : isDocument
          ? 'file-text'
          : DATE_ICON[kind] || 'calendar',
      isWarning: isDocument,
    };
  });
};

/** tasksDone { count, change }, events, datesDue → the month's three stat cards. */
export const mapMonthStats = (payload: any): MonthStatItem[] => {
  if (!payload || (payload.tasksDone == null && payload.events == null && payload.datesDue == null)) return [];
  const done = Number(payload.tasksDone?.count ?? 0);
  const change = Number(payload.tasksDone?.change ?? 0);
  const events = typeof payload.events === 'number' ? payload.events : Array.isArray(payload.events) ? payload.events.length : 0;
  const dates = Number(payload.datesDue ?? 0);
  return [
    {
      id: 'tasks-done',
      value: String(done),
      label: done === 1 ? 'Task done' : 'Tasks done',
      badgeText: change > 0 ? `+${change} vs last month` : change < 0 ? `${change} vs last month` : 'Same as last month',
      badgeType: change > 0 ? 'positive' : 'neutral',
    },
    { id: 'events', value: String(events), label: events === 1 ? 'Event' : 'Events' },
    // Bills and document expiries dated this month (Vault and Life Profile).
    { id: 'dates-due', value: String(dates), label: 'Due this month' },
  ];
};

/** "Coming in January" from nextMonth.from. */
export const nextMonthTitle = (nextMonth: any): string => {
  const d = parseDayKey(nextMonth?.from);
  return d ? `Coming in ${MONTHS[d.getMonth()]}` : 'Coming next month';
};
