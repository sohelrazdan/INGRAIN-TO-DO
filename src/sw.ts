/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

interface PushNotificationPayload {
  title?: string;
  body?: string;
  priority?: string;
  taskId?: string;
  reminderId?: string;
  workspaceId?: string;
  userId?: string;
  dueDate?: string;
  dueTime?: string;
  icon?: string;
  badge?: string;
  tag?: string;
  url?: string;
}

// Precache Vite build assets and clean obsolete caches
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Cache Google Fonts for offline typography resilience
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'itask-fonts-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  })
);

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Handle real Web Push events even when the app is closed
self.addEventListener('push', (event) => {
  let data: PushNotificationPayload = {};
  try {
    data = event.data ? (event.data.json() as PushNotificationPayload) : {};
  } catch {
    data = { title: 'iTask Reminder', body: event.data?.text() || 'You have an upcoming task reminder.' };
  }

  const title = data.title || 'iTask Reminder';
  const options: NotificationOptions & {
    actions?: Array<{ action: string; title: string }>;
    renotify?: boolean;
  } = {
    body: data.body || 'Tap to view task details in iTask.',
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    tag: data.tag || `itask-${data.taskId || Date.now()}`,
    renotify: true,
    requireInteraction: data.priority === 'Urgent' || data.priority === 'High',
    data: {
      taskId: data.taskId || '',
      reminderId: data.reminderId || '',
      workspaceId: data.workspaceId || '',
      userId: data.userId || '',
      url: data.url || (data.taskId ? `/?task=${encodeURIComponent(data.taskId)}` : '/'),
    },
    actions: [
      { action: 'complete', title: 'Mark Completed' },
      { action: 'snooze_10', title: 'Snooze 10m' },
      { action: 'snooze_60', title: 'Snooze 1h' },
      { action: 'open', title: 'Open Task' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Handle notification clicks and interactive notification action buttons
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action || 'open';
  const payload = (notification.data || {}) as {
    taskId?: string;
    reminderId?: string;
    userId?: string;
    url?: string;
  };

  notification.close();

  if (action === 'complete' || action === 'snooze_10' || action === 'snooze_60') {
    event.waitUntil(
      (async () => {
        if (payload.userId && payload.taskId) {
          try {
            await fetch('/api/push/action', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: payload.userId,
                taskId: payload.taskId,
                reminderId: payload.reminderId || '',
                action,
              }),
            });
          } catch {
            // Network offline: clients will reconcile when connectivity returns
          }
        }
        const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of clientsList) {
          client.postMessage({
            type: 'ITASK_NOTIFICATION_ACTION',
            action,
            taskId: payload.taskId,
            reminderId: payload.reminderId,
          });
        }
      })()
    );
    return;
  }

  // Open or focus relevant task in iTask
  const targetUrl = payload.url || (payload.taskId ? `/?task=${encodeURIComponent(payload.taskId)}` : '/');
  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientsList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'ITASK_OPEN_TASK', taskId: payload.taskId });
          return;
        }
      }
      await self.clients.openWindow(targetUrl);
    })()
  );
});
