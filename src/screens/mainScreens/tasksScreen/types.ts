export type TaskPriority = 'high' | 'medium' | 'low';

export type TaskCategory =
  | 'household'
  | 'family'
  | 'personal'
  | 'finance'
  | 'health'
  | 'travel'
  | 'work';

export type TaskDueDateType = 'overdue' | 'today' | 'this_week' | 'later' | 'upcoming';

export interface TaskComment {
  id: string;
  author: string;
  authorInitial: string;
  avatarBg?: string;
  avatarColor?: string;
  time: string;
  text: string;
  isYou?: boolean;
  rawCreatedAt?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  dueType: TaskDueDateType;
  dueFormatted?: string; // e.g. "Sat, 31 Oct · by 8:00 PM"
  /** The due date as YYYY-MM-DD, when known (tasks loaded from the API). */
  dueOn?: string;
  assignee: string;
  assigneeInitial: string;
  assigneeAvatarBg?: string;
  assigneeAvatarColor?: string;
  amount?: string;
  category: TaskCategory;
  categoryLabel?: string;
  priority: TaskPriority;
  priorityLabel?: string;
  repeat?: string;
  reminders?: string;
  viewers?: string;
  notes?: string;
  createdBy?: string;
  isCompleted: boolean;
  completedAt?: string;
  completedBy?: string;
  isOverdue?: boolean;
  overdueDateText?: string;
  comments?: TaskComment[];
}

export type TasksMainTab = 'tasks' | 'lists';

export type TasksStatusTab = 'pending' | 'completed';

export interface TaskFilterState {
  assignedTo: string; // 'everyone' | member name
  priority: TaskPriority | 'all';
  category: TaskCategory | 'all';
  due: 'any' | 'overdue' | 'today' | 'this_week' | 'this_month';
}

export interface FamilyMemberOption {
  id: string;
  name: string;
  realName?: string;
  isYou?: boolean;
  initial: string;
  avatarBg: string;
  avatarColor: string;
  taskCount?: number;
  /** A child member (shown as "Child" when reassigning). */
  isChild?: boolean;
}

export type ListType = 'grocery' | 'packing' | 'school' | 'party' | 'custom';

export interface ListItemEntry {
  id: string;
  title: string;
  quantity?: string;
  isCompleted: boolean;
  assignedTo?: string;
  assignedInitial?: string;
  assignedAvatarBg?: string;
}

export interface ListGroup {
  id: string;
  title: string;
  type: ListType;
  typeLabel: string;
  items: ListItemEntry[];
  sharedWith: string[];
  isSharedWithAll: boolean;
  isArchived?: boolean;
  itemCount?: number;
  completedCount?: number;
  creator?: string;
  creatorInitial?: string;
  creatorColor?: string;
  membersCount?: number;
}


