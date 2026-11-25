export type Importance = 'Urgent' | 'High' | 'Medium' | 'Low' | 'Normal';

export type TaskStatus =
  | 'Not Started'
  | 'Pending'
  | 'In Progress'
  | 'On Hold'
  | 'Awaiting Approval'
  | 'Completed'
  | 'Cancelled';

export type RepeatRule = 'none' | 'daily' | 'weekly' | 'monthly';

export type ThemePreference = 'light' | 'dark' | 'system';

export type DateFormatPreference = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export type NavView =
  | 'dashboard'
  | 'agenda'
  | 'my-tasks'
  | 'all-tasks'
  | 'projects'
  | 'kanban'
  | 'calendar'
  | 'reminders'
  | 'notifications'
  | 'team'
  | 'reports'
  | 'archived'
  | 'completed'
  | 'overdue'
  | 'settings';

export type TaskLayoutMode = 'table' | 'list';

export type CalendarMode = 'month' | 'week' | 'day';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TaskReminderItem {
  id: string;
  preset: 'at_deadline' | '5m' | '15m' | '30m' | '1h' | '1d' | 'custom';
  label: string;
  triggerAt: string; // ISO string
  recurrence: RepeatRule;
  status: 'scheduled' | 'sent' | 'snoozed' | 'dismissed';
  dedupeKey: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  serialNumber: number;
  title: string;
  description: string;
  projectId: string;
  importance: Importance;
  status: TaskStatus;
  createdBy: string;
  createdByName: string;
  assignedTo: string;
  assignedToName: string;
  dueDate: string; // YYYY-MM-DD or ''
  dueTime: string; // HH:mm or ''
  repeat: RepeatRule;
  archived: boolean;
  completedAt: string; // ISO or ''
  subtasks: Subtask[];
  attachments: TaskAttachment[];
  reminders: TaskReminderItem[];
  commentCount: number;
  memberUids: string[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface TaskComment {
  id: string;
  taskId: string;
  workspaceId: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  body: string;
  mentions: string[];
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  workspaceId: string;
  actorId: string;
  actorName: string;
  actorPhoto?: string;
  action: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  memberUids: string[];
  createdAt: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  deadline: string; // YYYY-MM-DD or ''
  ownerId: string;
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  memberUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  role: 'admin' | 'member';
  roleTitle?: string;
  invitedBy?: string;
  memberUids: string[];
  joinedAt: string;
  updatedAt: string;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: 'admin' | 'member';
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  workspaceId: string;
  recipientUid: string;
  senderUid: string;
  taskId?: string;
  title: string;
  message: string;
  type: 'assignment' | 'reminder' | 'comment' | 'mention' | 'update';
  read: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  roleTitle: string;
  emailVerified: boolean;
  isDemo?: boolean;
}

export interface UserSettings {
  theme: ThemePreference;
  dateFormat: DateFormatPreference;
  timezone: string;
  defaultReminderMinutes: number;
  notificationsEnabled: boolean;
  emailAlertsEnabled: boolean;
  defaultWorkspaceId: string;
}

export const IMPORTANCE_LEVELS: Importance[] = ['Urgent', 'High', 'Medium', 'Low', 'Normal'];

export const TASK_STATUSES: TaskStatus[] = [
  'Not Started',
  'Pending',
  'In Progress',
  'On Hold',
  'Awaiting Approval',
  'Completed',
  'Cancelled',
];

export const REMINDER_PRESETS: Array<{
  preset: TaskReminderItem['preset'];
  label: string;
  offsetMinutes: number | null;
}> = [
  { preset: 'at_deadline', label: 'At deadline', offsetMinutes: 0 },
  { preset: '5m', label: '5 minutes before', offsetMinutes: 5 },
  { preset: '15m', label: '15 minutes before', offsetMinutes: 15 },
  { preset: '30m', label: '30 minutes before', offsetMinutes: 30 },
  { preset: '1h', label: '1 hour before', offsetMinutes: 60 },
  { preset: '1d', label: '1 day before', offsetMinutes: 1440 },
  { preset: 'custom', label: 'Custom date & time', offsetMinutes: null },
];
