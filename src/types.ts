export type Importance = 'High' | 'Medium' | 'Low';

export const IMPORTANCE_OPTIONS: Importance[] = ['High', 'Medium', 'Low'];

export type TaskStatus = 'Pending' | 'In Progress' | 'On Hold' | 'Completed';

export const STATUS_OPTIONS: TaskStatus[] = ['Pending', 'In Progress', 'On Hold', 'Completed'];

export type EmployeeRole = 'Admin' | 'Employee';

export type NavTab = 'agenda' | 'all' | 'mine' | 'settings';

export type ThemeMode = 'light' | 'dark';

export interface Employee {
  id: string;
  name: string;
  role: EmployeeRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  serialNumber: number;
  title: string;
  importance: Importance;
  createdBy: string;
  createdByName: string;
  createdOn: string;
  assignedTo: string;
  assignedToName: string;
  dueDate: string; // YYYY-MM-DD or ''
  status: TaskStatus;
  completedAt: string;
  reminderAt: string; // ISO or ''
  reminderSent: boolean;
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  taskId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface CreateTaskPayload {
  title: string;
  importance?: Importance;
  assignedTo?: string;
  dueDate?: string;
  status?: TaskStatus;
  comment?: string;
  reminderAt?: string;
}

export interface UpdateTaskPayload {
  title?: string;
  importance?: Importance;
  assignedTo?: string;
  dueDate?: string;
  status?: TaskStatus;
  reminderAt?: string;
}
