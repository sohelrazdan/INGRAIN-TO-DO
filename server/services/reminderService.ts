import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as webpush from 'web-push';
import { DataService } from './dataService.ts';

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

/**
 * Validate Web Push endpoint URL to prevent SSRF against loopback/private networks.
 */
export function isSafePushEndpoint(rawUrl: string): boolean {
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

export class ReminderService {
  private readonly dataService: DataService;
  private readonly vapidKeys: VapidKeyPair;
  private timer: NodeJS.Timeout | null = null;

  constructor(dataService: DataService) {
    this.dataService = dataService;
    this.vapidKeys = this.loadOrCreateVapidKeys();
    const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@itask.local';
    webpush.setVapidDetails(subject, this.vapidKeys.publicKey, this.vapidKeys.privateKey);
  }

  /**
   * Load VAPID keys from environment or persist generated keys in DATA_DIR/vapid-keys.json
   * so push subscriptions remain valid across server restarts.
   */
  private loadOrCreateVapidKeys(): VapidKeyPair {
    const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
    const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
    if (envPublic && envPrivate) {
      return { publicKey: envPublic, privateKey: envPrivate };
    }

    const keyFile = path.join(this.dataService.getDataDir(), 'vapid-keys.json');
    if (fs.existsSync(keyFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as Partial<VapidKeyPair>;
        if (parsed.publicKey && parsed.privateKey) {
          return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
        }
      } catch {
        // Regenerate below if corrupted
      }
    }

    const generated = webpush.generateVAPIDKeys();
    fs.writeFileSync(keyFile, JSON.stringify(generated, null, 2), { encoding: 'utf8', mode: 0o600 });
    return generated;
  }

  public getPublicVapidKey(): string {
    return this.vapidKeys.publicKey;
  }

  public startScheduler() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.processDueReminders();
    }, 15_000);
    // Run an initial sweep shortly after startup
    setTimeout(() => {
      void this.processDueReminders();
    }, 3_000);
  }

  public stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async sendPushToUser(
    userId: string,
    payload: { title: string; taskName: string; body: string; taskId: string; url: string }
  ): Promise<{ sent: number; failed: number }> {
    const subs = this.dataService.listPushSubscriptionsForUser(userId);
    if (subs.length === 0) {
      return { sent: 0, failed: 0 };
    }

    let sent = 0;
    let failed = 0;
    const serialized = JSON.stringify({
      title: payload.title,
      body: payload.body,
      taskName: payload.taskName,
      taskId: payload.taskId,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      url: payload.url,
      tag: `itask-${payload.taskId || 'notice'}`,
    });

    for (const sub of subs) {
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
          this.dataService.removePushSubscriptionByEndpoint(sub.endpoint);
        }
      }
    }

    return { sent, failed };
  }

  /**
   * Checks persisted tasks for due reminders every 15 seconds.
   * Marks reminderSent=true on disk before delivery to prevent duplicate pushes across restarts.
   */
  public async processDueReminders(): Promise<void> {
    const nowMs = Date.now();
    const tasks = this.dataService.listTasks();

    for (const task of tasks) {
      if (!task.reminderAt || task.reminderSent || task.status === 'Completed') continue;
      const triggerMs = Date.parse(task.reminderAt);
      if (Number.isNaN(triggerMs) || triggerMs > nowMs) continue;

      // Mark sent immediately to guarantee deduplication
      this.dataService.updateTask(task.id, { reminderSent: true });

      const recipientIds = new Set<string>();
      if (task.assignedTo) recipientIds.add(task.assignedTo);
      if (task.createdBy) recipientIds.add(task.createdBy);

      const message = task.dueDate
        ? `Reminder: ${task.title} (Due ${task.dueDate})`
        : `Reminder: ${task.title}`;

      for (const recipientId of recipientIds) {
        this.dataService.createNotification({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: recipientId,
          taskId: task.id,
          title: 'Task Reminder',
          message,
          read: false,
          createdAt: new Date().toISOString(),
        });

        await this.sendPushToUser(recipientId, {
          title: 'iTask',
          taskName: task.title,
          body: message,
          taskId: task.id,
          url: `/?task=${encodeURIComponent(task.id)}`,
        });
      }
    }
  }
}
