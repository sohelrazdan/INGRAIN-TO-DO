import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Configure VAPID keys from environment or generate ephemeral runtime pair for preview
const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@itask.app';

const vapidKeys =
  envPublic && envPrivate
    ? { publicKey: envPublic, privateKey: envPrivate }
    : webpush.generateVAPIDKeys();

webpush.setVapidDetails(vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);

interface StoredSubscription {
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
}

interface ScheduledReminder {
  id: string;
  userId: string;
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  taskPriority: string;
  dueDate?: string;
  dueTime?: string;
  triggerAt: string;
  label?: string;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  status: 'scheduled' | 'sent' | 'snoozed' | 'dismissed';
  dedupeKey: string;
}

interface PendingClientAction {
  id: string;
  userId: string;
  taskId: string;
  reminderId?: string;
  action: 'complete' | 'snooze_10' | 'snooze_60';
  createdAt: string;
}

// Server-side 4-digit PIN credential (hashed with salted scrypt, never exposed to client)
const PIN_REGEX = /^\d{4}$/;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 10;

interface HashedPinRecord {
  salt: Buffer;
  hash: Buffer;
}

function hashPin(pin: string): HashedPinRecord {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pin, salt, 32);
  return { salt, hash };
}

function resolveInitialPin(): string {
  const fromEnv = process.env.ITASK_ACCESS_PIN?.trim();
  if (fromEnv && PIN_REGEX.test(fromEnv)) {
    return fromEnv;
  }
  return '1000';
}

const isEnvPinLocked = Boolean(process.env.ITASK_ACCESS_PIN?.trim() && PIN_REGEX.test(process.env.ITASK_ACCESS_PIN.trim()));
let activePinRecord: HashedPinRecord = hashPin(resolveInitialPin());

function verifyPinValue(candidate: string): boolean {
  if (!PIN_REGEX.test(candidate)) return false;
  const candidateHash = crypto.scryptSync(candidate, activePinRecord.salt, 32);
  return crypto.timingSafeEqual(candidateHash, activePinRecord.hash);
}

interface ActiveSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

// Server-side in-memory stores with deduplication & session tracking
const activeSessions = new Map<string, ActiveSession>();
const pinFailuresByIp = new Map<string, { count: number; resetAt: number }>();
const subscriptionsByUser = new Map<string, Map<string, StoredSubscription>>();
const remindersById = new Map<string, ScheduledReminder>();
const deliveredDedupeKeys = new Set<string>();
const pendingActionsByUser = new Map<string, PendingClientAction[]>();

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = pinFailuresByIp.get(ip);
  if (!entry) return false;
  if (now > entry.resetAt) {
    pinFailuresByIp.delete(ip);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_FAILURES;
}

function recordPinFailure(ip: string) {
  const now = Date.now();
  const entry = pinFailuresByIp.get(ip);
  if (!entry || now > entry.resetAt) {
    pinFailuresByIp.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 32 && token.length <= 128 ? token : null;
}

function requirePinSession(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const session = activeSessions.get(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) activeSessions.delete(token);
    res.status(401).json({ error: 'Session expired. Please enter your PIN.' });
    return;
  }
  next();
}

/**
 * Validate Web Push endpoint URL to prevent SSRF against private/loopback networks.
 */
function isSafePushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('10.') ||
      host.startsWith('127.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^\[?(fc|fd|fe80|::ffff:)/i.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(value);
}

function computeNextRecurrenceIso(iso: string, recurrence: ScheduledReminder['recurrence']): string | null {
  if (recurrence === 'none') return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  if (recurrence === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  if (recurrence === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  if (recurrence === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString();
}

async function sendPushToUser(userId: string, payload: Record<string, unknown>): Promise<{ sent: number; failed: number }> {
  const userSubs = subscriptionsByUser.get(userId);
  if (!userSubs || userSubs.size === 0) {
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  const serialized = JSON.stringify(payload);

  for (const [endpoint, sub] of userSubs.entries()) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        serialized,
        { TTL: 3600 }
      );
      sent += 1;
    } catch (err: unknown) {
      failed += 1;
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        userSubs.delete(endpoint);
      }
    }
  }

  return { sent, failed };
}

/**
 * Server-side scheduled reminder processor (runs every 15 seconds).
 * Enforces dedupeKey tracking to prevent duplicate reminder deliveries.
 */
async function processDueReminders() {
  const nowMs = Date.now();
  for (const reminder of remindersById.values()) {
    if (reminder.status !== 'scheduled' && reminder.status !== 'snoozed') continue;
    const triggerMs = Date.parse(reminder.triggerAt);
    if (Number.isNaN(triggerMs) || triggerMs > nowMs) continue;

    if (deliveredDedupeKeys.has(reminder.dedupeKey)) {
      reminder.status = 'sent';
      continue;
    }

    if (deliveredDedupeKeys.size > 5000) {
      deliveredDedupeKeys.clear();
    }
    deliveredDedupeKeys.add(reminder.dedupeKey);
    const dueSummary = reminder.dueDate
      ? `Due ${reminder.dueDate}${reminder.dueTime ? ` at ${reminder.dueTime}` : ''}`
      : 'Scheduled reminder';

    await sendPushToUser(reminder.userId, {
      title: reminder.taskTitle,
      body: `${reminder.taskPriority} priority · ${reminder.label || 'Reminder'} · ${dueSummary}`,
      priority: reminder.taskPriority,
      taskId: reminder.taskId,
      reminderId: reminder.id,
      workspaceId: reminder.workspaceId,
      userId: reminder.userId,
      dueDate: reminder.dueDate || '',
      dueTime: reminder.dueTime || '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: reminder.dedupeKey,
      url: `/?task=${encodeURIComponent(reminder.taskId)}`,
    });

    const nextIso = computeNextRecurrenceIso(reminder.triggerAt, reminder.recurrence);
    if (nextIso) {
      reminder.triggerAt = nextIso;
      reminder.dedupeKey = `${reminder.taskId}_${reminder.id}_${nextIso}`;
      reminder.status = 'scheduled';
    } else {
      reminder.status = 'sent';
    }
  }
}

setInterval(() => {
  void processDueReminders();
}, 15_000);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      pushReady: Boolean(vapidKeys.publicKey),
      configuredViaEnv: Boolean(envPublic && envPrivate),
      scheduledReminders: remindersById.size,
    });
  });

  // Verify 4-digit PIN and issue in-memory Bearer session token
  app.post('/api/auth/verify-pin', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many incorrect attempts. Please wait a few minutes and try again.' });
      return;
    }

    const rawPin = req.body?.pin;
    if (typeof rawPin !== 'string' || !PIN_REGEX.test(rawPin)) {
      res.status(400).json({ error: 'Please enter a valid 4-digit PIN.' });
      return;
    }

    if (!verifyPinValue(rawPin)) {
      recordPinFailure(ip);
      res.status(401).json({ error: 'Incorrect PIN. Please try again.' });
      return;
    }

    pinFailuresByIp.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    if (activeSessions.size > 500) {
      for (const [k, s] of activeSessions.entries()) {
        if (now > s.expiresAt) activeSessions.delete(k);
      }
    }
    activeSessions.set(token, { token, createdAt: now, expiresAt: now + SESSION_TTL_MS });
    res.json({ ok: true, token, expiresAt: now + SESSION_TTL_MS });
  });

  // Revoke current session token
  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) activeSessions.delete(token);
    res.json({ ok: true });
  });

  // Update 4-digit PIN while authenticated
  app.post('/api/auth/change-pin', requirePinSession, (req, res) => {
    if (isEnvPinLocked) {
      res.status(400).json({ error: 'PIN is managed via ITASK_ACCESS_PIN environment variable.' });
      return;
    }
    const { currentPin, newPin } = req.body ?? {};
    if (typeof currentPin !== 'string' || !PIN_REGEX.test(currentPin) || typeof newPin !== 'string' || !PIN_REGEX.test(newPin)) {
      res.status(400).json({ error: 'Both current and new PINs must be 4 digits.' });
      return;
    }
    if (!verifyPinValue(currentPin)) {
      res.status(401).json({ error: 'Current PIN is incorrect.' });
      return;
    }
    activePinRecord = hashPin(newPin);
    res.json({ ok: true });
  });

  // Public VAPID key for browser PushManager.subscribe
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      publicKey: vapidKeys.publicKey,
      configuredViaEnv: Boolean(envPublic && envPrivate),
    });
  });

  // Register Web Push subscription
  app.post('/api/push/subscribe', requirePinSession, (req, res) => {
    const { userId, subscription } = req.body ?? {};
    if (!isValidId(userId)) {
      res.status(400).json({ error: 'Invalid userId' });
      return;
    }
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const authKey = subscription?.keys?.auth;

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
      res.status(400).json({ error: 'Invalid Web Push subscription payload' });
      return;
    }

    let userSubs = subscriptionsByUser.get(userId);
    if (!userSubs) {
      userSubs = new Map();
      subscriptionsByUser.set(userId, userSubs);
    }
    userSubs.set(endpoint, {
      userId,
      endpoint,
      keys: { p256dh, auth: authKey },
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ subscribed: true, deviceCount: userSubs.size });
  });

  // Unregister Web Push subscription
  app.post('/api/push/unsubscribe', requirePinSession, (req, res) => {
    const { userId, endpoint } = req.body ?? {};
    if (!isValidId(userId) || typeof endpoint !== 'string') {
      res.status(400).json({ error: 'Invalid unsubscribe payload' });
      return;
    }
    const userSubs = subscriptionsByUser.get(userId);
    if (userSubs) {
      userSubs.delete(endpoint);
    }
    res.json({ subscribed: false });
  });

  // Schedule or update server-side reminders (deduplicated by dedupeKey)
  app.post('/api/reminders/schedule', requirePinSession, (req, res) => {
    const body = req.body ?? {};
    const list: unknown[] = Array.isArray(body.reminders) ? body.reminders : [body];
    if (list.length > 50) {
      res.status(400).json({ error: 'Maximum 50 reminders per batch' });
      return;
    }

    const accepted: string[] = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      if (
        !isValidId(r.id) ||
        !isValidId(r.userId) ||
        !isValidId(r.workspaceId) ||
        !isValidId(r.taskId) ||
        typeof r.taskTitle !== 'string' ||
        r.taskTitle.length < 1 ||
        r.taskTitle.length > 200 ||
        typeof r.triggerAt !== 'string' ||
        Number.isNaN(Date.parse(r.triggerAt))
      ) {
        continue;
      }

      const recurrence =
        r.recurrence === 'daily' || r.recurrence === 'weekly' || r.recurrence === 'monthly'
          ? r.recurrence
          : 'none';
      const status =
        r.status === 'sent' || r.status === 'snoozed' || r.status === 'dismissed'
          ? r.status
          : 'scheduled';
      const dedupeKey =
        typeof r.dedupeKey === 'string' && r.dedupeKey.length > 0 && r.dedupeKey.length <= 160
          ? r.dedupeKey
          : `${r.taskId}_${r.id}_${r.triggerAt}`;

      remindersById.set(r.id, {
        id: r.id,
        userId: r.userId,
        workspaceId: r.workspaceId,
        taskId: r.taskId,
        taskTitle: r.taskTitle,
        taskPriority: typeof r.taskPriority === 'string' ? r.taskPriority.slice(0, 32) : 'Normal',
        dueDate: typeof r.dueDate === 'string' ? r.dueDate.slice(0, 40) : undefined,
        dueTime: typeof r.dueTime === 'string' ? r.dueTime.slice(0, 16) : undefined,
        triggerAt: r.triggerAt,
        label: typeof r.label === 'string' ? r.label.slice(0, 80) : undefined,
        recurrence,
        status,
        dedupeKey,
      });
      accepted.push(r.id);
    }

    res.json({ scheduledCount: accepted.length, ids: accepted });
  });

  // Cancel a scheduled reminder
  app.delete('/api/reminders/:id', requirePinSession, (req, res) => {
    const id = req.params.id;
    const userId = req.query.userId;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid reminder ID' });
      return;
    }
    const existing = remindersById.get(id);
    if (existing && typeof userId === 'string' && existing.userId !== userId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    remindersById.delete(id);
    res.json({ deleted: true });
  });

  // Send immediate test push notification
  app.post('/api/push/test', requirePinSession, async (req, res) => {
    const { userId, taskTitle, taskId } = req.body ?? {};
    if (!isValidId(userId)) {
      res.status(400).json({ error: 'Invalid userId' });
      return;
    }
    const result = await sendPushToUser(userId, {
      title: typeof taskTitle === 'string' && taskTitle.trim() ? taskTitle.slice(0, 120) : 'iTask Push Notifications Active',
      body: 'High priority · Server-side Web Push is connected to this device.',
      priority: 'High',
      taskId: typeof taskId === 'string' && isValidId(taskId) ? taskId : '',
      userId,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `itask-test-${Date.now()}`,
      url: '/',
    });
    res.json(result);
  });

  // Handle Service Worker notification actions (Mark Completed, Snooze 10m, Snooze 1h)
  app.post('/api/push/action', (req, res) => {
    const { userId, taskId, reminderId, action } = req.body ?? {};
    if (
      !isValidId(userId) ||
      !isValidId(taskId) ||
      (action !== 'complete' && action !== 'snooze_10' && action !== 'snooze_60')
    ) {
      res.status(400).json({ error: 'Invalid notification action' });
      return;
    }

    if (reminderId && isValidId(reminderId)) {
      const existingReminder = remindersById.get(reminderId);
      if (existingReminder && existingReminder.userId === userId) {
        if (action === 'complete') {
          existingReminder.status = 'dismissed';
        } else {
          const mins = action === 'snooze_10' ? 10 : 60;
          const snoozedAt = new Date(Date.now() + mins * 60_000).toISOString();
          existingReminder.triggerAt = snoozedAt;
          existingReminder.status = 'snoozed';
          existingReminder.dedupeKey = `${existingReminder.taskId}_${existingReminder.id}_${snoozedAt}`;
        }
      }
    }

    const queue = pendingActionsByUser.get(userId) ?? [];
    queue.push({
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      taskId,
      reminderId: typeof reminderId === 'string' && isValidId(reminderId) ? reminderId : undefined,
      action,
      createdAt: new Date().toISOString(),
    });
    pendingActionsByUser.set(userId, queue.slice(-50));

    res.json({ ok: true });
  });

  // Drain pending background notification actions when client opens or reconnects
  app.get('/api/push/pending-actions', requirePinSession, (req, res) => {
    const userId = req.query.userId;
    if (!isValidId(userId)) {
      res.status(400).json({ error: 'Invalid userId' });
      return;
    }
    const actions = pendingActionsByUser.get(userId) ?? [];
    pendingActionsByUser.set(userId, []);
    res.json({ actions });
  });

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
