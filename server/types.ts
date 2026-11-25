export type Importance = 'High' | 'Medium' | 'Low';

export type TaskStatus = 'Pending' | 'In Progress' | 'On Hold' | 'Completed';

export type EmployeeRole = 'Admin' | 'Employee';

export interface EmployeeRecord {
  id: string;
  name: string;
  role: EmployeeRole;
  active: boolean;
  pinSalt: string;
  pinHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicEmployee {
  id: string;
  name: string;
  role: EmployeeRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSessionRecord {
  tokenHash: string;
  userId: string;
  role: EmployeeRole;
  createdAt: number;
  expiresAt: number;
}

export interface TaskRecord {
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
  completedAt: string; // ISO string or ''
  reminderAt: string; // ISO string or ''
  reminderSent: boolean;
  updatedAt: string;
}

export interface CommentRecord {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  taskId: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
}

export interface DatabaseSchema {
  version: number;
  nextSerialNumber: number;
  employees: EmployeeRecord[];
  sessions: StoredSessionRecord[];
  tasks: TaskRecord[];
  comments: CommentRecord[];
  notifications: NotificationRecord[];
  pushSubscriptions: PushSubscriptionRecord[];
}
