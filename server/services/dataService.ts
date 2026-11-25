import fs from 'fs';
import path from 'path';
import type {
  CommentRecord,
  DatabaseSchema,
  EmployeeRecord,
  Importance,
  NotificationRecord,
  PublicEmployee,
  PushSubscriptionRecord,
  StoredSessionRecord,
  TaskRecord,
  TaskStatus,
} from '../types.ts';

/**
 * Safely migrate legacy priority labels without losing any existing task data.
 * Urgent -> High, Normal -> Medium
 */
export function migrateImportance(raw: unknown): Importance {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'high' || val === 'urgent') return 'High';
  if (val === 'low') return 'Low';
  return 'Medium';
}

/**
 * Safely migrate legacy status labels without losing any existing task data.
 * Not Started / Awaiting Approval -> Pending, Cancelled -> On Hold
 */
export function migrateStatus(raw: unknown): TaskStatus {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'in progress') return 'In Progress';
  if (val === 'on hold' || val === 'cancelled' || val === 'canceled') return 'On Hold';
  if (val === 'completed' || val === 'done') return 'Completed';
  return 'Pending';
}

export function toPublicEmployee(emp: EmployeeRecord): PublicEmployee {
  return {
    id: emp.id,
    name: emp.name,
    role: emp.role,
    active: emp.active,
    createdAt: emp.createdAt,
    updatedAt: emp.updatedAt,
  };
}

/**
 * Database abstraction layer designed so the backing store can be swapped
 * cleanly (JSON file -> SQLite / PostgreSQL / SQL Server) without touching
 * Express routes, AuthService, or React UI components.
 */
export class DataService {
  private readonly dataDir: string;
  private readonly dbFilePath: string;
  private state: DatabaseSchema;

  constructor(baseDir: string) {
    const customDir = process.env.DATA_DIR?.trim();
    this.dataDir = customDir ? path.resolve(customDir) : path.resolve(baseDir, 'data');
    this.dbFilePath = path.join(this.dataDir, 'itask-db.json');
    this.ensureDir();
    this.state = this.loadAndMigrate();
  }

  public getDataDir(): string {
    return this.dataDir;
  }

  private ensureDir() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  private emptySchema(): DatabaseSchema {
    return {
      version: 3,
      nextSerialNumber: 1,
      employees: [],
      sessions: [],
      tasks: [],
      comments: [],
      notifications: [],
      pushSubscriptions: [],
    };
  }

  private loadAndMigrate(): DatabaseSchema {
    if (!fs.existsSync(this.dbFilePath)) {
      return this.emptySchema();
    }
    try {
      const raw = fs.readFileSync(this.dbFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const rawEmployees = Array.isArray(parsed.employees) ? parsed.employees : [];
      const employees: EmployeeRecord[] = rawEmployees
        .filter((e) => e && typeof e.id === 'string' && typeof e.pinSalt === 'string' && typeof e.pinHash === 'string')
        .map((e) => ({
          id: String(e.id),
          name: String(e.name || 'Employee').slice(0, 100),
          role: e.role === 'Admin' ? 'Admin' : 'Employee',
          active: e.active !== false,
          pinSalt: String(e.pinSalt),
          pinHash: String(e.pinHash),
          createdAt: String(e.createdAt || new Date().toISOString()),
          updatedAt: String(e.updatedAt || new Date().toISOString()),
        }));

      const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      let maxSerial = 0;
      const tasks: TaskRecord[] = rawTasks.map((t, index) => {
        const serial = typeof t.serialNumber === 'number' && t.serialNumber > 0 ? t.serialNumber : index + 1;
        if (serial > maxSerial) maxSerial = serial;
        const status = migrateStatus(t.status);
        return {
          id: String(t.id),
          serialNumber: serial,
          title: String(t.title || '').slice(0, 200),
          importance: migrateImportance(t.importance),
          createdBy: String(t.createdBy || ''),
          createdByName: String(t.createdByName || 'Unknown'),
          createdOn: String(t.createdOn || (t as { createdAt?: string }).createdAt || new Date().toISOString()),
          assignedTo: String(t.assignedTo || ''),
          assignedToName: String(t.assignedToName || ''),
          dueDate: String(t.dueDate || ''),
          status,
          completedAt:
            status === 'Completed'
              ? String(t.completedAt || new Date().toISOString())
              : '',
          reminderAt: String(t.reminderAt || ''),
          reminderSent: Boolean(t.reminderSent),
          updatedAt: String(t.updatedAt || new Date().toISOString()),
        };
      });

      const now = Date.now();
      const rawSessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
      const sessions: StoredSessionRecord[] = rawSessions.filter(
        (s) =>
          s &&
          typeof s.tokenHash === 'string' &&
          typeof s.userId === 'string' &&
          typeof s.expiresAt === 'number' &&
          s.expiresAt > now
      );

      const migrated: DatabaseSchema = {
        version: 3,
        nextSerialNumber: Math.max(
          typeof parsed.nextSerialNumber === 'number' ? parsed.nextSerialNumber : 1,
          maxSerial + 1
        ),
        employees,
        sessions,
        tasks,
        comments: Array.isArray(parsed.comments) ? parsed.comments : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
      };

      if (parsed.version !== 3) {
        this.state = migrated;
        this.persist();
      }
      return migrated;
    } catch (err) {
      console.error('Failed to read database file, starting with empty store:', err);
      return this.emptySchema();
    }
  }

  private persist() {
    this.ensureDir();
    const tmpPath = `${this.dbFilePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dbFilePath);
  }

  // ---- Employees ----

  public hasAnyEmployees(): boolean {
    return this.state.employees.length > 0;
  }

  public listEmployeeRecords(): EmployeeRecord[] {
    return [...this.state.employees];
  }

  public listEmployees(includeInactive = true): PublicEmployee[] {
    return this.state.employees
      .filter((e) => includeInactive || e.active)
      .map(toPublicEmployee)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  public findEmployeeById(id: string): EmployeeRecord | undefined {
    return this.state.employees.find((e) => e.id === id);
  }

  public createEmployee(record: EmployeeRecord): PublicEmployee {
    this.state.employees.push(record);
    this.persist();
    return toPublicEmployee(record);
  }

  public updateEmployee(id: string, patch: Partial<EmployeeRecord>): PublicEmployee | null {
    const idx = this.state.employees.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const updated: EmployeeRecord = {
      ...this.state.employees[idx],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    this.state.employees[idx] = updated;

    // Keep denormalized names synchronized on tasks and comments
    if (patch.name) {
      for (const task of this.state.tasks) {
        if (task.assignedTo === id) task.assignedToName = updated.name;
        if (task.createdBy === id) task.createdByName = updated.name;
      }
      for (const comment of this.state.comments) {
        if (comment.authorId === id) comment.authorName = updated.name;
      }
    }

    this.persist();
    return toPublicEmployee(updated);
  }

  // ---- Persisted Hashed Sessions ----

  public findSessionByTokenHash(tokenHash: string): StoredSessionRecord | undefined {
    return this.state.sessions.find((s) => s.tokenHash === tokenHash);
  }

  public saveSession(record: StoredSessionRecord): void {
    const now = Date.now();
    this.state.sessions = this.state.sessions.filter((s) => s.expiresAt > now);
    if (this.state.sessions.length > 500) {
      this.state.sessions = this.state.sessions.slice(-500);
    }
    this.state.sessions.push(record);
    this.persist();
  }

  public deleteSessionByTokenHash(tokenHash: string): void {
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    if (this.state.sessions.length !== before) {
      this.persist();
    }
  }

  public deleteSessionsForUser(userId: string, keepTokenHash?: string): void {
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter(
      (s) => s.userId !== userId || (keepTokenHash !== undefined && s.tokenHash === keepTokenHash)
    );
    if (this.state.sessions.length !== before) {
      this.persist();
    }
  }

  // ---- Tasks ----

  public listTasks(): TaskRecord[] {
    return [...this.state.tasks].sort((a, b) => a.serialNumber - b.serialNumber);
  }

  public findTaskById(id: string): TaskRecord | undefined {
    return this.state.tasks.find((t) => t.id === id);
  }

  public createTask(input: Omit<TaskRecord, 'serialNumber'>): TaskRecord {
    const record: TaskRecord = {
      ...input,
      serialNumber: this.state.nextSerialNumber,
    };
    this.state.nextSerialNumber += 1;
    this.state.tasks.push(record);
    this.persist();
    return record;
  }

  public updateTask(id: string, patch: Partial<TaskRecord>): TaskRecord | null {
    const idx = this.state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const existing = this.state.tasks[idx];
    const nextStatus = patch.status ? migrateStatus(patch.status) : existing.status;

    let completedAt = existing.completedAt;
    if (nextStatus === 'Completed' && existing.status !== 'Completed') {
      completedAt = new Date().toISOString();
    } else if (nextStatus !== 'Completed' && existing.status === 'Completed') {
      completedAt = '';
    }

    const reminderChanged =
      patch.reminderAt !== undefined && patch.reminderAt !== existing.reminderAt;

    const updated: TaskRecord = {
      ...existing,
      ...patch,
      id: existing.id,
      serialNumber: existing.serialNumber,
      createdBy: existing.createdBy,
      createdByName: existing.createdByName,
      createdOn: existing.createdOn,
      importance: patch.importance ? migrateImportance(patch.importance) : existing.importance,
      status: nextStatus,
      completedAt,
      reminderSent: reminderChanged
        ? false
        : patch.reminderSent !== undefined
        ? patch.reminderSent
        : existing.reminderSent,
      updatedAt: new Date().toISOString(),
    };
    this.state.tasks[idx] = updated;
    this.persist();
    return updated;
  }

  public deleteTask(id: string): boolean {
    const before = this.state.tasks.length;
    this.state.tasks = this.state.tasks.filter((t) => t.id !== id);
    if (this.state.tasks.length === before) return false;
    this.state.comments = this.state.comments.filter((c) => c.taskId !== id);
    this.state.notifications = this.state.notifications.filter((n) => n.taskId !== id);
    this.persist();
    return true;
  }

  // ---- Comments ----

  public listComments(): CommentRecord[] {
    return [...this.state.comments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  public addComment(comment: CommentRecord): CommentRecord {
    this.state.comments.push(comment);
    this.persist();
    return comment;
  }

  // ---- Notifications ----

  public listNotificationsForUser(userId: string): NotificationRecord[] {
    return this.state.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60);
  }

  public createNotification(record: NotificationRecord): NotificationRecord {
    this.state.notifications.push(record);
    if (this.state.notifications.length > 500) {
      this.state.notifications = this.state.notifications.slice(-500);
    }
    this.persist();
    return record;
  }

  public markNotificationRead(id: string, userId: string): boolean {
    const item = this.state.notifications.find((n) => n.id === id && n.userId === userId);
    if (!item) return false;
    item.read = true;
    this.persist();
    return true;
  }

  public markAllNotificationsRead(userId: string): void {
    let changed = false;
    for (const item of this.state.notifications) {
      if (item.userId === userId && !item.read) {
        item.read = true;
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  // ---- Push Subscriptions (Persisted across restarts) ----

  public listPushSubscriptionsForUser(userId: string): PushSubscriptionRecord[] {
    return this.state.pushSubscriptions.filter((s) => s.userId === userId);
  }

  public upsertPushSubscription(record: PushSubscriptionRecord): void {
    const existingIdx = this.state.pushSubscriptions.findIndex(
      (s) => s.userId === record.userId && s.endpoint === record.endpoint
    );
    if (existingIdx >= 0) {
      this.state.pushSubscriptions[existingIdx] = record;
    } else {
      this.state.pushSubscriptions.push(record);
    }
    this.persist();
  }

  public removePushSubscription(userId: string, endpoint: string): void {
    const before = this.state.pushSubscriptions.length;
    this.state.pushSubscriptions = this.state.pushSubscriptions.filter(
      (s) => !(s.userId === userId && s.endpoint === endpoint)
    );
    if (this.state.pushSubscriptions.length !== before) {
      this.persist();
    }
  }

  public removePushSubscriptionByEndpoint(endpoint: string): void {
    const before = this.state.pushSubscriptions.length;
    this.state.pushSubscriptions = this.state.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
    if (this.state.pushSubscriptions.length !== before) {
      this.persist();
    }
  }
}
