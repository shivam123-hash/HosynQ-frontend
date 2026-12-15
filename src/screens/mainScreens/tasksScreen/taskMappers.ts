import Colors from '../../../units/Colors';
import { TaskItemData } from '../../../services/tasksServices';
import { TaskItem, TaskCategory, TaskPriority, TaskDueDateType } from './types';
import { CATEGORY_META, PRIORITY_META } from './constants';
import {
  formatTaskDueDate,
  isTaskOverdue,
  formatTimeTo12Hour,
  mapRepeatFromBackend,
  mapReminderFromBackend,
} from './taskApiHelpers';
import { resolveAvatarColorOrUndefined } from '../../../units/avatarColors';

/**
 * One API task -> the TaskItem every task screen shows. Shared by the Tasks
 * list, Home and Task detail, so a task looks the same wherever it is opened.
 */
export const mapApiTaskToUiTask = (apiTask: TaskItemData): TaskItem => {
  const assigneesList = apiTask.assignees || [];
  const assigneeName =
    assigneesList.length > 0
      ? assigneesList.map((a) => a.fullName || 'Member').join(', ')
      : 'You';
  const firstAssignee = assigneesList[0];
  const assigneeInitial = assigneeName ? assigneeName.trim()[0].toUpperCase() : 'P';

  const isCompleted = apiTask.status === 'DONE';
  const overdue = Boolean(
    apiTask.isOverdue ||
    isTaskOverdue({
      isOverdue: apiTask.isOverdue,
      isCompleted,
      dueOn: apiTask.dueOn,
      dueTime: apiTask.dueTime,
      dueFormatted: apiTask.dueFormatted,
    })
  );

  let dueType: TaskDueDateType = 'later';
  if (overdue) {
    dueType = 'overdue';
  } else if (apiTask.isToday) {
    dueType = 'today';
  } else if (apiTask.dueFormatted?.toLowerCase().includes('week') || apiTask.dueOn) {
    dueType = 'this_week';
  }

  const categoryLower = (apiTask.category ? apiTask.category.toLowerCase() : 'household') as TaskCategory;
  const priorityLower = (apiTask.priority ? apiTask.priority.toLowerCase() : 'medium') as TaskPriority;

  const formattedDueDate = formatTaskDueDate(apiTask.dueOn, apiTask.isToday, overdue);
  const dueTime12h = formatTimeTo12Hour(apiTask.dueTime);
  const formattedDueWithTime = dueTime12h
    ? `${formattedDueDate} · by ${dueTime12h}`
    : formattedDueDate;

  return {
    id: apiTask.id,
    title: apiTask.title,
    dueDate: formattedDueDate,
    dueTime: dueTime12h,
    dueOn: apiTask.dueOn ? String(apiTask.dueOn).slice(0, 10) : undefined,
    dueType,
    dueFormatted: apiTask.dueFormatted || formattedDueWithTime,
    assignee: assigneeName,
    assigneeInitial,
    assigneeAvatarBg: resolveAvatarColorOrUndefined(firstAssignee?.avatarColor) || Colors.avatarBrown,
    assigneeAvatarColor: Colors.white,
    category: categoryLower,
    categoryLabel: CATEGORY_META[categoryLower]?.label || apiTask.category,
    priority: priorityLower,
    priorityLabel: PRIORITY_META[priorityLower]?.label || apiTask.priority,
    repeat: mapRepeatFromBackend(apiTask.repeat),
    reminders: apiTask.reminders?.length
      ? apiTask.reminders.map(mapReminderFromBackend).join(', ')
      : 'None',
    viewers:
      apiTask.visibility === 'EVERYONE'
        ? 'Everyone in the family'
        : apiTask.visibility === 'ADULTS_ONLY'
          ? 'Adults only'
          : 'Assignees only',
    notes: apiTask.notes || undefined,
    createdBy: apiTask.createdBy?.fullName || undefined,
    isCompleted,
    completedAt: apiTask.completedAt || undefined,
    completedBy: apiTask.completedByMemberId || undefined,
    isOverdue: overdue,
    overdueDateText: overdue ? 'Overdue' : undefined,
  };
};
