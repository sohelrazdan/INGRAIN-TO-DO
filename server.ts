import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  AuthService,
  hashPin,
  isValidPin,
  verifyPin,
  type AuthenticatedRequest,
} from './server/services/authService.ts';
import { DataService, migrateImportance, migrateStatus, toPublicEmployee } from './server/services/dataService.ts';
import { isSafePushEndpoint, ReminderService } from './server/services/reminderService.ts';
import type { EmployeeRole } from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(value);
}

function isValidDateYmd(value: unknown): boolean {
  if (value === '' || value === undefined || value === null) return true;
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidIsoOrEmpty(value: unknown): boolean {
  if (value === '' || value === undefined || value === null) return true;
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

async function startServer() {
  const dataService = new DataService(__dirname);
  const authService = new AuthService(dataService);
  const reminderService = new ReminderService(dataService);
  reminderService.startScheduler();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // ---- Health ----
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      initialized: dataService.hasAnyEmployees(),
      pushReady: Boolean(reminderService.getPublicVapidKey()),
    });
  });

  // ---- PIN Authentication ----
  app.get('/api/auth/status', (req, res) => {
    const initialized = dataService.hasAnyEmployees();
    const resolved = initialized ? authService.resolveAuthenticatedUser(req) : null;
    res.json({
      initialized,
      authenticated: Boolean(resolved),
      user: resolved ? resolved.user : null,
    });
  });

  // Secure one-time first Administrator setup (no hardcoded default PIN)
  app.post('/api/auth/setup-admin', (req, res) => {
    if (dataService.hasAnyEmployees()) {
      res.status(409).json({ error: 'Administrator is already configured. Please enter your 6-digit PIN.' });
      return;
    }

    const { name, pin } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      res.status(400).json({ error: 'Please enter a valid administrator name (2–100 characters).' });
      return;
    }
    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'PIN must be exactly 6 numerical digits.' });
      return;
    }

    const { salt, hash } = hashPin(pin);
    const now = new Date().toISOString();
    const admin = dataService.createEmployee({
      id: `emp_${crypto.randomBytes(6).toString('hex')}`,
      name: name.trim(),
      role: 'Admin',
      active: true,
      pinSalt: salt,
      pinHash: hash,
      createdAt: now,
      updatedAt: now,
    });

    const session = authService.createSession(admin.id, admin.role);
    authService.setSessionCookie(req, res, session.token);
    res.status(201).json({ token: session.token, user: admin });
  });

  // 6-digit PIN-only login with automatic employee identification & 5-attempt lockout
  app.post('/api/auth/login', (req, res) => {
    const ip = authService.getClientIp(req);
    const lock = authService.getLockoutStatus(ip);
    if (lock.locked) {
      const mins = Math.max(1, Math.ceil(lock.retryAfterSeconds / 60));
      res.status(429).json({
        error: `Too many incorrect PIN attempts. Login is temporarily locked for ${mins} minute${mins === 1 ? '' : 's'}.`,
        retryAfterSeconds: lock.retryAfterSeconds,
      });
      return;
    }

    const { pin } = req.body ?? {};
    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'Please enter a 6-digit numerical PIN.' });
      return;
    }

    const employee = authService.findEmployeeByPin(pin);
    if (!employee) {
      const result = authService.recordFailure(ip);
      if (result.locked) {
        const mins = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
        res.status(429).json({
          error: `Too many incorrect PIN attempts. Login is temporarily locked for ${mins} minute${mins === 1 ? '' : 's'}.`,
          retryAfterSeconds: result.retryAfterSeconds,
          remainingAttempts: 0,
        });
        return;
      }
      res.status(401).json({
        error: `Incorrect PIN. ${result.remainingAttempts} attempt${result.remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts: result.remainingAttempts,
      });
      return;
    }

    if (!employee.active) {
      res.status(403).json({ error: 'This account is inactive. Please contact your administrator.' });
      return;
    }

    authService.clearFailures(ip);
    const session = authService.createSession(employee.id, employee.role);
    authService.setSessionCookie(req, res, session.token);
    res.json({ token: session.token, user: toPublicEmployee(employee) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const extracted = authService.extractToken(req);
    if (extracted) {
      authService.revokeToken(extracted.token);
    }
    authService.clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.currentUser });
  });

  app.post('/api/auth/change-pin', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const { currentPin, newPin } = req.body ?? {};
    if (!isValidPin(currentPin) || !isValidPin(newPin)) {
      res.status(400).json({ error: 'Both current PIN and new PIN must be exactly 6 numerical digits.' });
      return;
    }
    if (currentPin === newPin) {
      res.status(400).json({ error: 'New PIN must be different from your current PIN.' });
      return;
    }

    const userId = req.currentUser!.id;
    const record = dataService.findEmployeeById(userId);
    if (!record || !verifyPin(currentPin, record.pinSalt, record.pinHash)) {
      res.status(401).json({ error: 'Current PIN is incorrect.' });
      return;
    }

    if (authService.isPinInUse(newPin, userId)) {
      res.status(409).json({ error: 'This PIN is already assigned to another employee. Choose a different 6-digit PIN.' });
      return;
    }

    const { salt, hash } = hashPin(newPin);
    dataService.updateEmployee(userId, { pinSalt: salt, pinHash: hash });
    authService.revokeAllForUser(userId, req.sessionTokenHash);
    res.json({ ok: true });
  });

  // ---- Employees ----
  app.get('/api/employees', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const includeInactive = req.currentUser!.role === 'Admin';
    res.json({ employees: dataService.listEmployees(includeInactive) });
  });

  app.post('/api/employees', authService.requireAuth, authService.requireAdmin, (req: AuthenticatedRequest, res) => {
    const { name, pin, role, active } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      res.status(400).json({ error: 'Employee name must be 2–100 characters.' });
      return;
    }
    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'PIN must be exactly 6 numerical digits.' });
      return;
    }
    if (authService.isPinInUse(pin)) {
      res.status(409).json({ error: 'This 6-digit PIN is already in use by another employee.' });
      return;
    }

    const normalizedRole: EmployeeRole = role === 'Admin' ? 'Admin' : 'Employee';
    const isActive = active === undefined ? true : Boolean(active);
    const { salt, hash } = hashPin(pin);
    const now = new Date().toISOString();
    const created = dataService.createEmployee({
      id: `emp_${crypto.randomBytes(6).toString('hex')}`,
      name: name.trim(),
      role: normalizedRole,
      active: isActive,
      pinSalt: salt,
      pinHash: hash,
      createdAt: now,
      updatedAt: now,
    });

    res.status(201).json({ employee: created });
  });

  app.patch(
    '/api/employees/:id',
    authService.requireAuth,
    authService.requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const id = req.params.id;
      if (!isValidId(id)) {
        res.status(400).json({ error: 'Invalid employee ID.' });
        return;
      }

      const existing = dataService.findEmployeeById(id);
      if (!existing) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const { name, pin, role, active } = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
          res.status(400).json({ error: 'Employee name must be 2–100 characters.' });
          return;
        }
        patch.name = name.trim();
      }

      if (role !== undefined) {
        if (role !== 'Admin' && role !== 'Employee') {
          res.status(400).json({ error: 'Role must be Admin or Employee.' });
          return;
        }
        if (id === req.currentUser!.id && role !== 'Admin') {
          res.status(400).json({ error: 'You cannot remove your own Admin role.' });
          return;
        }
        patch.role = role;
      }

      if (active !== undefined) {
        if (typeof active !== 'boolean') {
          res.status(400).json({ error: 'Status must be Active or Inactive.' });
          return;
        }
        if (id === req.currentUser!.id && !active) {
          res.status(400).json({ error: 'You cannot deactivate your own account.' });
          return;
        }
        patch.active = active;
        if (!active) {
          authService.revokeAllForUser(id);
        }
      }

      if (pin !== undefined && pin !== '') {
        if (!isValidPin(pin)) {
          res.status(400).json({ error: 'Reset PIN must be exactly 6 numerical digits.' });
          return;
        }
        if (authService.isPinInUse(pin, id)) {
          res.status(409).json({ error: 'This 6-digit PIN is already in use by another employee.' });
          return;
        }
        const { salt, hash } = hashPin(pin);
        patch.pinSalt = salt;
        patch.pinHash = hash;
        authService.revokeAllForUser(id, id === req.currentUser!.id ? req.sessionTokenHash : undefined);
      }

      const updated = dataService.updateEmployee(id, patch);
      res.json({ employee: updated });
    }
  );

  // ---- Unified Sync Endpoint ----
  app.get('/api/sync', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const isAdmin = req.currentUser!.role === 'Admin';
    res.json({
      user: req.currentUser,
      employees: dataService.listEmployees(isAdmin),
      tasks: dataService.listTasks(),
      comments: dataService.listComments(),
      notifications: dataService.listNotificationsForUser(req.currentUser!.id),
    });
  });

  // ---- Tasks ----
  app.post('/api/tasks', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const { title, importance, assignedTo, dueDate, status, comment, reminderAt } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length === 0 || title.trim().length > 200) {
      res.status(400).json({ error: 'Task Name is required (1–200 characters).' });
      return;
    }
    if (!isValidDateYmd(dueDate)) {
      res.status(400).json({ error: 'Due Date must be in YYYY-MM-DD format.' });
      return;
    }
    if (!isValidIsoOrEmpty(reminderAt)) {
      res.status(400).json({ error: 'Invalid reminder date and time.' });
      return;
    }

    let assigneeId = '';
    let assigneeName = '';
    if (typeof assignedTo === 'string' && assignedTo.trim()) {
      const emp = dataService.findEmployeeById(assignedTo.trim());
      if (emp && emp.active) {
        assigneeId = emp.id;
        assigneeName = emp.name;
      }
    }

    const nowIso = new Date().toISOString();
    const normalizedStatus = status ? migrateStatus(status) : 'Pending';
    const taskId = `tsk_${crypto.randomBytes(6).toString('hex')}`;

    const task = dataService.createTask({
      id: taskId,
      title: title.trim(),
      importance: importance ? migrateImportance(importance) : 'Medium',
      createdBy: user.id,
      createdByName: user.name,
      createdOn: nowIso,
      assignedTo: assigneeId,
      assignedToName: assigneeName,
      dueDate: typeof dueDate === 'string' ? dueDate : '',
      status: normalizedStatus,
      completedAt: normalizedStatus === 'Completed' ? nowIso : '',
      reminderAt: typeof reminderAt === 'string' && reminderAt ? new Date(reminderAt).toISOString() : '',
      reminderSent: false,
      updatedAt: nowIso,
    });

    let createdComment = null;
    if (typeof comment === 'string' && comment.trim()) {
      createdComment = dataService.addComment({
        id: `cmt_${crypto.randomBytes(6).toString('hex')}`,
        taskId: task.id,
        authorId: user.id,
        authorName: user.name,
        body: comment.trim().slice(0, 1500),
        createdAt: nowIso,
      });
    }

    if (assigneeId && assigneeId !== user.id) {
      dataService.createNotification({
        id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
        userId: assigneeId,
        taskId: task.id,
        title: 'Task Assigned',
        message: `${user.name} assigned "${task.title}" to you.`,
        read: false,
        createdAt: nowIso,
      });
    }

    res.status(201).json({ task, comment: createdComment });
  });

  app.patch('/api/tasks/:id', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const existing = dataService.findTaskById(id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const user = req.currentUser!;
    const canEdit =
      user.role === 'Admin' ||
      existing.createdBy === user.id ||
      existing.assignedTo === user.id ||
      existing.assignedTo === '';

    if (!canEdit) {
      res.status(403).json({ error: 'You are not authorized to update this task.' });
      return;
    }

    const { title, importance, assignedTo, dueDate, status, reminderAt } = req.body ?? {};
    const patch: Record<string, unknown> = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0 || title.trim().length > 200) {
        res.status(400).json({ error: 'Task Name must be 1–200 characters.' });
        return;
      }
      patch.title = title.trim();
    }

    if (importance !== undefined) {
      patch.importance = migrateImportance(importance);
    }

    if (dueDate !== undefined) {
      if (!isValidDateYmd(dueDate)) {
        res.status(400).json({ error: 'Due Date must be YYYY-MM-DD.' });
        return;
      }
      patch.dueDate = dueDate || '';
    }

    if (status !== undefined) {
      patch.status = migrateStatus(status);
    }

    if (reminderAt !== undefined) {
      if (!isValidIsoOrEmpty(reminderAt)) {
        res.status(400).json({ error: 'Invalid reminder date and time.' });
        return;
      }
      patch.reminderAt = reminderAt ? new Date(reminderAt).toISOString() : '';
    }

    if (assignedTo !== undefined) {
      if (assignedTo === '' || assignedTo === null) {
        patch.assignedTo = '';
        patch.assignedToName = '';
      } else if (typeof assignedTo === 'string') {
        const emp = dataService.findEmployeeById(assignedTo);
        if (!emp || !emp.active) {
          res.status(400).json({ error: 'Selected employee is not active.' });
          return;
        }
        patch.assignedTo = emp.id;
        patch.assignedToName = emp.name;

        if (emp.id !== existing.assignedTo && emp.id !== user.id) {
          dataService.createNotification({
            id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
            userId: emp.id,
            taskId: existing.id,
            title: 'Task Assigned',
            message: `${user.name} assigned "${String(patch.title || existing.title)}" to you.`,
            read: false,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    const updated = dataService.updateTask(id, patch);
    res.json({ task: updated });
  });

  app.delete('/api/tasks/:id', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const existing = dataService.findTaskById(id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const user = req.currentUser!;
    if (user.role !== 'Admin' && existing.createdBy !== user.id) {
      res.status(403).json({ error: 'Only the task creator or an Admin can delete this task.' });
      return;
    }

    dataService.deleteTask(id);
    res.json({ deleted: true });
  });

  // ---- Comments ----
  app.post('/api/tasks/:id/comments', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const taskId = req.params.id;
    if (!isValidId(taskId)) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const task = dataService.findTaskById(taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const { body } = req.body ?? {};
    if (typeof body !== 'string' || body.trim().length === 0 || body.trim().length > 1500) {
      res.status(400).json({ error: 'Comment text is required (max 1500 characters).' });
      return;
    }

    const user = req.currentUser!;
    const nowIso = new Date().toISOString();
    const comment = dataService.addComment({
      id: `cmt_${crypto.randomBytes(6).toString('hex')}`,
      taskId,
      authorId: user.id,
      authorName: user.name,
      body: body.trim(),
      createdAt: nowIso,
    });

    const notifyTargets = new Set<string>();
    if (task.assignedTo && task.assignedTo !== user.id) notifyTargets.add(task.assignedTo);
    if (task.createdBy && task.createdBy !== user.id) notifyTargets.add(task.createdBy);

    for (const targetUid of notifyTargets) {
      dataService.createNotification({
        id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
        userId: targetUid,
        taskId: task.id,
        title: 'New Comment',
        message: `${user.name} commented on "${task.title}"`,
        read: false,
        createdAt: nowIso,
      });
    }

    res.status(201).json({ comment });
  });

  // ---- Notifications ----
  app.patch('/api/notifications/:id/read', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    dataService.markNotificationRead(id, req.currentUser!.id);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    dataService.markAllNotificationsRead(req.currentUser!.id);
    res.json({ ok: true });
  });

  // ---- Web Push Subscriptions ----
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: reminderService.getPublicVapidKey() });
  });

  app.post('/api/push/subscribe', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const sub = req.body?.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const authKey = sub?.keys?.auth;

    if (
      typeof endpoint !== 'string' ||
      !isSafePushEndpoint(endpoint) ||
      typeof p256dh !== 'string' ||
      p256dh.length < 16 ||
      p256dh.length > 512 ||
      typeof authKey !== 'string' ||
      authKey.length < 8 ||
      authKey.length > 256
    ) {
      res.status(400).json({ error: 'Invalid push subscription payload.' });
      return;
    }

    dataService.upsertPushSubscription({
      id: `sub_${crypto.randomBytes(6).toString('hex')}`,
      userId: req.currentUser!.id,
      endpoint,
      keys: { p256dh, auth: authKey },
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ subscribed: true });
  });

  app.post('/api/push/unsubscribe', authService.requireAuth, (req: AuthenticatedRequest, res) => {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint !== 'string') {
      res.status(400).json({ error: 'Invalid endpoint.' });
      return;
    }
    dataService.removePushSubscription(req.currentUser!.id, endpoint);
    res.json({ subscribed: false });
  });

  app.post('/api/push/test', authService.requireAuth, async (req: AuthenticatedRequest, res) => {
    const result = await reminderService.sendPushToUser(req.currentUser!.id, {
      title: 'iTask',
      taskName: 'Notification Check',
      body: 'Push notifications are active for your account.',
      taskId: '',
      url: '/',
    });
    res.json(result);
  });

  // Catch-all for unknown API routes so they never fall through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // ---- Frontend Serving (Vite Dev Middleware or Production Static) ----
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`iTask server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

void startServer();
