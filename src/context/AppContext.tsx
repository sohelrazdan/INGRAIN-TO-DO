import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { dataService, setSessionToken } from '../services/dataService';
import type {
  AppNotification,
  CreateTaskPayload,
  Employee,
  EmployeeRole,
  Task,
  TaskComment,
  ThemeMode,
  UpdateTaskPayload,
} from '../types';

const THEME_STORAGE_KEY = 'itask_theme_mode';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  ready: boolean;
  initialized: boolean;
  user: Employee | null;
  employees: Employee[];
  tasks: Task[];
  comments: TaskComment[];
  notifications: AppNotification[];
  theme: ThemeMode;
  toast: ToastNotice | null;

  // Theme & UI feedback
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: () => void;

  // PIN Auth
  setupAdmin: (input: { name: string; pin: string }) => Promise<{ ok: boolean; error?: string }>;
  loginWithPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  changePin: (currentPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;

  // Data sync
  refreshAll: () => Promise<void>;

  // Employees (Admin)
  createEmployee: (input: {
    name: string;
    pin: string;
    role: EmployeeRole;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateEmployee: (
    id: string,
    patch: { name?: string; pin?: string; role?: EmployeeRole; active?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;

  // Tasks & Comments & Notifications
  createTask: (payload: CreateTaskPayload) => Promise<{ ok: boolean; task?: Task; error?: string }>;
  updateTask: (id: string, patch: UpdateTaskPayload) => Promise<{ ok: boolean; error?: string }>;
  deleteTask: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addComment: (taskId: string, body: string) => Promise<{ ok: boolean; error?: string }>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [initialized, setInitialized] = useState(true);
  const [user, setUser] = useState<Employee | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [theme, setThemeState] = useState<ThemeMode>(loadInitialTheme);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), message, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
    document.documentElement.classList.toggle('dark', mode === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const refreshAll = useCallback(async () => {
    try {
      const data = await dataService.syncAll();
      setUser(data.user);
      setEmployees(data.employees);
      setTasks(data.tasks);
      setComments(data.comments);
      setNotifications(data.notifications);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Session expired') || msg.includes('Authentication required') || msg.includes('inactive')) {
        setSessionToken(null);
        setUser(null);
      }
    }
  }, []);

  // Restore existing employee session automatically on refresh / reopen
  useEffect(() => {
    let active = true;
    dataService
      .getAuthStatus()
      .then(async (res) => {
        if (!active) return;
        setInitialized(Boolean(res.initialized));
        if (res.authenticated && res.user) {
          setUser(res.user);
          await refreshAll();
        }
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [refreshAll]);

  // Multi-device live sync polling + sync on tab focus
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAll();
      }
    }, 10_000);
    const onFocus = () => {
      void refreshAll();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refreshAll]);

  const setupAdmin = useCallback(
    async (input: { name: string; pin: string }) => {
      try {
        const res = await dataService.setupAdmin(input);
        setSessionToken(res.token);
        setInitialized(true);
        setUser(res.user);
        await refreshAll();
        showToast(`Welcome, ${res.user.name}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Setup failed.' };
      }
    },
    [refreshAll, showToast]
  );

  const loginWithPin = useCallback(
    async (pin: string) => {
      try {
        const res = await dataService.loginWithPin(pin);
        setSessionToken(res.token);
        setUser(res.user);
        await refreshAll();
        showToast(`Welcome, ${res.user.name}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Incorrect PIN.' };
      }
    },
    [refreshAll, showToast]
  );

  const logout = useCallback(async () => {
    await dataService.logout();
    setUser(null);
    setEmployees([]);
    setTasks([]);
    setComments([]);
    setNotifications([]);
    showToast('Signed out', 'info');
  }, [showToast]);

  const changePin = useCallback(
    async (currentPin: string, newPin: string) => {
      try {
        await dataService.changePin(currentPin, newPin);
        showToast('PIN updated successfully', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not update PIN.' };
      }
    },
    [showToast]
  );

  const createEmployee = useCallback(
    async (input: { name: string; pin: string; role: EmployeeRole; active: boolean }) => {
      try {
        const { employee } = await dataService.createEmployee(input);
        setEmployees((prev) => [...prev, employee].sort((a, b) => a.name.localeCompare(b.name)));
        showToast(`Added ${employee.name}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not add employee.' };
      }
    },
    [showToast]
  );

  const updateEmployee = useCallback(
    async (id: string, patch: { name?: string; pin?: string; role?: EmployeeRole; active?: boolean }) => {
      try {
        const { employee } = await dataService.updateEmployee(id, patch);
        setEmployees((prev) =>
          prev.map((e) => (e.id === id ? employee : e)).sort((a, b) => a.name.localeCompare(b.name))
        );
        if (user?.id === id) setUser(employee);
        await refreshAll();
        showToast('Employee updated', 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Could not update employee.' };
      }
    },
    [user?.id, refreshAll, showToast]
  );

  const createTask = useCallback(
    async (payload: CreateTaskPayload) => {
      try {
        const { task, comment } = await dataService.createTask(payload);
        setTasks((prev) => [...prev, task].sort((a, b) => a.serialNumber - b.serialNumber));
        if (comment) setComments((prev) => [...prev, comment]);
        showToast('Task saved', 'success');
        return { ok: true, task };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not save task.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const updateTask = useCallback(
    async (id: string, patch: UpdateTaskPayload) => {
      try {
        const { task } = await dataService.updateTask(id, patch);
        setTasks((prev) => prev.map((t) => (t.id === id ? task : t)));
        if (patch.status === 'Completed') {
          showToast('Task marked as Completed', 'success');
        }
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update task.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      try {
        await dataService.deleteTask(id);
        setTasks((prev) => prev.filter((t) => t.id !== id));
        setComments((prev) => prev.filter((c) => c.taskId !== id));
        showToast('Task deleted', 'info');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not delete task.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const addComment = useCallback(
    async (taskId: string, body: string) => {
      try {
        const { comment } = await dataService.addComment(taskId, body);
        setComments((prev) => [...prev, comment]);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not add comment.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await dataService.markNotificationRead(id).catch(() => undefined);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await dataService.markAllNotificationsRead().catch(() => undefined);
  }, []);

  return (
    <AppContext.Provider
      value={{
        ready,
        initialized,
        user,
        employees,
        tasks,
        comments,
        notifications,
        theme,
        toast,
        setTheme,
        toggleTheme,
        showToast,
        dismissToast,
        setupAdmin,
        loginWithPin,
        logout,
        changePin,
        refreshAll,
        createEmployee,
        updateEmployee,
        createTask,
        updateTask,
        deleteTask,
        addComment,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
