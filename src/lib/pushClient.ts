import type { Task } from '../types';

let inMemoryAuthToken: string | null = null;

export function setAuthSessionToken(token: string | null) {
  inMemoryAuthToken = token;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint?: string;
}

export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', subscribed: false };
  }
  const supported = 'PushManager' in window;
  const permission = Notification.permission;
  if (!supported) {
    return { supported: false, permission, subscribed: false };
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.getSubscription();
    return {
      supported: true,
      permission,
      subscribed: Boolean(sub),
      endpoint: sub?.endpoint,
    };
  } catch {
    return { supported: true, permission, subscribed: false };
  }
}

export async function subscribeToPush(userId: string): Promise<{ ok: boolean; error?: string }> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, error: 'Push notifications are not supported in this browser.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, error: 'Notification permission was denied or dismissed.' };
  }

  try {
    const keyRes = await fetch('/api/push/vapid-public-key');
    if (!keyRes.ok) {
      return { ok: false, error: 'Unable to fetch server VAPID public key.' };
    }
    const { publicKey } = (await keyRes.json()) as { publicKey: string };
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(publicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const subRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ userId, subscription: subscription.toJSON() }),
    });
    if (!subRes.ok) {
      const errBody = await subRes.json().catch(() => ({}));
      return { ok: false, error: (errBody as { error?: string }).error || 'Subscription failed.' };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to enable push notifications.',
    };
  }
}

export async function unsubscribeFromPush(userId: string): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ userId, endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncTaskRemindersToServer(userId: string, tasks: Task[]): Promise<void> {
  const payload = tasks
    .filter((t) => !t.archived && t.status !== 'Completed' && t.status !== 'Cancelled')
    .flatMap((t) =>
      (t.reminders || [])
        .filter((r) => r.status === 'scheduled' || r.status === 'snoozed')
        .map((r) => ({
          id: r.id,
          userId,
          workspaceId: t.workspaceId,
          taskId: t.id,
          taskTitle: t.title,
          taskPriority: t.importance,
          dueDate: t.dueDate,
          dueTime: t.dueTime,
          triggerAt: r.triggerAt,
          label: r.label,
          recurrence: r.recurrence,
          status: r.status,
          dedupeKey: r.dedupeKey,
        }))
    )
    .slice(0, 50);

  if (payload.length === 0) return;

  try {
    await fetch('/api/reminders/schedule', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reminders: payload }),
    });
  } catch {
    // Offline: will resync when online
  }
}

export async function sendTestPushNotification(
  userId: string,
  taskTitle?: string,
  taskId?: string
): Promise<{ sent: number; failed: number; error?: string }> {
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ userId, taskTitle, taskId }),
    });
    if (!res.ok) {
      return { sent: 0, failed: 0, error: 'Failed to dispatch test push.' };
    }
    return (await res.json()) as { sent: number; failed: number };
  } catch {
    return { sent: 0, failed: 0, error: 'Network error while dispatching test push.' };
  }
}

export interface PendingPushAction {
  id: string;
  userId: string;
  taskId: string;
  reminderId?: string;
  action: 'complete' | 'snooze_10' | 'snooze_60';
  createdAt: string;
}

export async function drainPendingPushActions(userId: string): Promise<PendingPushAction[]> {
  try {
    const res = await fetch(`/api/push/pending-actions?userId=${encodeURIComponent(userId)}`, {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { actions?: PendingPushAction[] };
    return data.actions || [];
  } catch {
    return [];
  }
}
