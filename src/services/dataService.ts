import type {
  AppNotification,
  CreateTaskPayload,
  Employee,
  EmployeeRole,
  Task,
  TaskComment,
  UpdateTaskPayload,
} from '../types';

/**
 * Decoupled frontend data service layer.
 * Uses server-managed HttpOnly session cookies for refresh persistence (sent automatically
 * via credentials: 'same-origin') plus an in-memory Bearer token fallback.
 * Never writes session tokens to localStorage or sessionStorage.
 */
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'iTask',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface AuthStatusPayload {
  initialized: boolean;
  authenticated: boolean;
  user: Employee | null;
}

export interface SyncPayload {
  user: Employee;
  employees: Employee[];
  tasks: Task[];
  comments: TaskComment[];
  notifications: AppNotification[];
}

export const dataService = {
  // PIN Authentication
  getAuthStatus(): Promise<AuthStatusPayload> {
    return apiRequest('/api/auth/status');
  },

  setupAdmin(input: { name: string; pin: string }): Promise<{ token: string; user: Employee }> {
    return apiRequest('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  loginWithPin(pin: string): Promise<{ token: string; user: Employee }> {
    return apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
  },

  async logout(): Promise<void> {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network failure on logout
    } finally {
      sessionToken = null;
    }
  },

  changePin(currentPin: string, newPin: string): Promise<{ ok: boolean }> {
    return apiRequest('/api/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    });
  },

  // Sync
  syncAll(): Promise<SyncPayload> {
    return apiRequest('/api/sync');
  },

  // Employees (Admin only)
  createEmployee(input: {
    name: string;
    pin: string;
    role: EmployeeRole;
    active: boolean;
  }): Promise<{ employee: Employee }> {
    return apiRequest('/api/employees', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateEmployee(
    id: string,
    patch: {
      name?: string;
      pin?: string;
      role?: EmployeeRole;
      active?: boolean;
    }
  ): Promise<{ employee: Employee }> {
    return apiRequest(`/api/employees/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  // Tasks
  createTask(payload: CreateTaskPayload): Promise<{ task: Task; comment: TaskComment | null }> {
    return apiRequest('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTask(id: string, patch: UpdateTaskPayload): Promise<{ task: Task }> {
    return apiRequest(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteTask(id: string): Promise<{ deleted: boolean }> {
    return apiRequest(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Comments
  addComment(taskId: string, body: string): Promise<{ comment: TaskComment }> {
    return apiRequest(`/api/tasks/${encodeURIComponent(taskId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  // Notifications
  markNotificationRead(id: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead(): Promise<{ ok: boolean }> {
    return apiRequest('/api/notifications/read-all', {
      method: 'POST',
    });
  },
};
