import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { auth, db, googleProvider, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import {
  drainPendingPushActions,
  setAuthSessionToken,
  syncTaskRemindersToServer,
  type PendingPushAction,
} from '../lib/pushClient';
import { AVATAR_PRIYA, createSeedWorkspaceBundle, DEFAULT_USER_SETTINGS } from '../data/seedData';
import { computeNextRecurrence, extractMentions } from '../utils/taskLogic';
import type {
  AppNotification,
  Importance,
  Project,
  RepeatRule,
  Subtask,
  Task,
  TaskActivity,
  TaskAttachment,
  TaskComment,
  TaskReminderItem,
  TaskStatus,
  UserProfile,
  UserSettings,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
} from '../types';

const DEMO_STORAGE_KEY = 'itask_demo_workspace_v1';
const SETTINGS_STORAGE_KEY = 'itask_settings_v1';

interface StoredBundle {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  members: WorkspaceMember[];
  projects: Project[];
  tasks: Task[];
  comments: TaskComment[];
  activities: TaskActivity[];
  notifications: AppNotification[];
  invitations: WorkspaceInvitation[];
  profile: UserProfile;
}

export interface CreateTaskInput {
  title: string;
  description: string;
  projectId: string;
  importance: Importance;
  assignedTo: string;
  dueDate: string;
  dueTime: string;
  status: TaskStatus;
  repeat: RepeatRule;
  subtasks: Subtask[];
  attachments: TaskAttachment[];
  reminders: TaskReminderItem[];
  initialComment?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  tone: 'info' | 'success' | 'error';
}

interface WorkspaceContextValue {
  authReady: boolean;
  user: UserProfile | null;
  isDemoMode: boolean;
  loadingData: boolean;
  settings: UserSettings;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  members: WorkspaceMember[];
  projects: Project[];
  tasks: Task[];
  comments: TaskComment[];
  activities: TaskActivity[];
  notifications: AppNotification[];
  invitations: WorkspaceInvitation[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (title: string, tone?: ToastMessage['tone']) => void;

  // Auth Actions
  verifyPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  changePin: (currentPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  enterDemoWorkspace: () => void;
  logout: () => Promise<void>;
  updateUserProfile: (patch: { displayName?: string; roleTitle?: string; photoURL?: string }) => Promise<void>;
  changeUserPassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;

  // Workspace & Team Actions
  switchWorkspace: (workspaceId: string) => void;
  createWorkspace: (name: string, description: string) => Promise<void>;
  updateWorkspace: (patch: { name?: string; description?: string }) => Promise<void>;
  inviteMember: (email: string, role: 'admin' | 'member') => Promise<void>;
  updateMemberRole: (uid: string, role: 'admin' | 'member') => Promise<void>;
  removeMember: (uid: string) => Promise<void>;
  revokeInvitation: (inviteId: string) => Promise<void>;

  // Project Actions
  createProject: (input: { name: string; description: string; color: string; deadline: string }) => Promise<void>;
  updateProject: (projectId: string, patch: Partial<Pick<Project, 'name' | 'description' | 'color' | 'deadline'>>) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;

  // Task Actions
  createTask: (input: CreateTaskInput) => Promise<Task | null>;
  updateTask: (taskId: string, patch: Partial<Task>, customActivityLabel?: string) => Promise<void>;
  duplicateTask: (taskId: string) => Promise<void>;
  archiveTask: (taskId: string, archived: boolean) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  bulkUpdateTasks: (taskIds: string[], patch: Partial<Task>) => Promise<void>;
  bulkDeleteTasks: (taskIds: string[]) => Promise<void>;
  snoozeTaskReminder: (taskId: string, minutes: number) => Promise<void>;
  uploadAttachment: (file: File) => Promise<TaskAttachment>;

  // Comments & Notifications
  addComment: (taskId: string, body: string) => Promise<void>;
  markNotificationRead: (notificationId: string, read: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function toIso(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function loadSavedSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_USER_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
    }
  } catch {
    // fallback to default
  }
  return DEFAULT_USER_SETTINGS;
}

function applyThemeToDom(theme: UserSettings['theme']) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('itask_theme', theme);
  } catch {
    // ignore storage errors
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', shouldDark);
}

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(loadSavedSettings);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isDemoRef = useRef(isDemoMode);
  isDemoRef.current = isDemoMode;
  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const pushToast = useCallback((title: string, tone: ToastMessage['tone'] = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply theme whenever settings.theme changes or OS theme updates
  useEffect(() => {
    applyThemeToDom(settings.theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (settings.theme === 'system') applyThemeToDom('system');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings.theme]);

  const hydrateDemoWorkspace = useCallback((forceFresh = false) => {
    const defaultProfile: UserProfile = {
      uid: 'demo_priya',
      displayName: 'Priya Sharma',
      email: 'priya.sharma@itask.work',
      photoURL: AVATAR_PRIYA,
      roleTitle: 'Product Lead',
      emailVerified: true,
      isDemo: true,
    };

    if (!forceFresh) {
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredBundle;
          setIsDemoMode(true);
          setUser(parsed.profile || defaultProfile);
          setWorkspaces(parsed.workspaces || []);
          setActiveWorkspaceId(parsed.activeWorkspaceId || parsed.workspaces?.[0]?.id || 'ws_itask_hq');
          setMembers(parsed.members || []);
          setProjects(parsed.projects || []);
          setTasks(parsed.tasks || []);
          setComments(parsed.comments || []);
          setActivities(parsed.activities || []);
          setNotifications(parsed.notifications || []);
          setInvitations(parsed.invitations || []);
          setAuthReady(true);
          return;
        }
      } catch {
        // Re-seed below
      }
    }

    const seed = createSeedWorkspaceBundle(defaultProfile, 'ws_itask_hq', settings.timezone);
    setIsDemoMode(true);
    setUser(defaultProfile);
    setWorkspaces(seed.workspaces);
    setActiveWorkspaceId(seed.workspaces[0].id);
    setMembers(seed.members);
    setProjects(seed.projects);
    setTasks(seed.tasks);
    setComments(seed.comments);
    setActivities(seed.activities);
    setNotifications(seed.notifications);
    setInvitations(seed.invitations);
    setAuthReady(true);
  }, [settings.timezone]);

  // Persist demo state whenever data changes in Demo Mode
  useEffect(() => {
    if (!isDemoMode || !user) return;
    try {
      const bundle: StoredBundle = {
        workspaces,
        activeWorkspaceId,
        members,
        projects,
        tasks,
        comments,
        activities,
        notifications,
        invitations,
        profile: user,
      };
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(bundle));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    isDemoMode,
    user,
    workspaces,
    activeWorkspaceId,
    members,
    projects,
    tasks,
    comments,
    activities,
    notifications,
    invitations,
  ]);

  // Require 4-digit PIN unlock on launch (session token held strictly in memory)
  useEffect(() => {
    setAuthReady(true);
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsub();
  }, []);

  // Attach real-time Firestore listeners when authenticated (non-demo)
  useEffect(() => {
    if (!authReady || isDemoMode || !firebaseUser) return;
    setLoadingData(true);

    const wsQuery = query(
      collection(db, 'workspaces'),
      where('memberUids', 'array-contains', firebaseUser.uid)
    );
    const unsubWorkspaces = onSnapshot(
      wsQuery,
      (snap) => {
        const list: Workspace[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || 'Workspace'),
            description: String(data.description || ''),
            ownerId: String(data.ownerId || ''),
            memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [firebaseUser.uid],
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          };
        });
        setWorkspaces(list);
        setActiveWorkspaceId((prev) => (prev && list.some((w) => w.id === prev) ? prev : list[0]?.id || ''));
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        handleFirestoreError(error, OperationType.LIST, 'workspaces');
      }
    );

    return () => unsubWorkspaces();
  }, [authReady, isDemoMode, firebaseUser]);

  // Subscribe to active workspace subcollections in Firestore
  useEffect(() => {
    if (!authReady || isDemoMode || !firebaseUser || !activeWorkspaceId) return;

    const uid = firebaseUser.uid;
    const base = `workspaces/${activeWorkspaceId}`;

    const unsubMembers = onSnapshot(
      query(collection(db, `${base}/members`), where('memberUids', 'array-contains', uid)),
      (snap) => {
        setMembers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              workspaceId: activeWorkspaceId,
              displayName: String(data.displayName || 'Member'),
              photoURL: data.photoURL ? String(data.photoURL) : undefined,
              role: data.role === 'admin' ? 'admin' : 'member',
              roleTitle: data.roleTitle ? String(data.roleTitle) : 'Team Member',
              invitedBy: data.invitedBy ? String(data.invitedBy) : undefined,
              memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [uid],
              joinedAt: toIso(data.joinedAt),
              updatedAt: toIso(data.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${base}/members`)
    );

    const unsubProjects = onSnapshot(
      query(collection(db, `${base}/projects`), where('memberUids', 'array-contains', uid)),
      (snap) => {
        setProjects(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              workspaceId: activeWorkspaceId,
              name: String(data.name || 'Project'),
              description: String(data.description || ''),
              color: String(data.color || '#6366F1'),
              deadline: String(data.deadline || ''),
              ownerId: String(data.ownerId || ''),
              memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [uid],
              createdAt: toIso(data.createdAt),
              updatedAt: toIso(data.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${base}/projects`)
    );

    const unsubTasks = onSnapshot(
      query(collection(db, `${base}/tasks`), where('memberUids', 'array-contains', uid)),
      (snap) => {
        const list: Task[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              workspaceId: activeWorkspaceId,
              serialNumber: Number(data.serialNumber || 1),
              title: String(data.title || ''),
              description: String(data.description || ''),
              projectId: String(data.projectId || ''),
              importance: (data.importance as Importance) || 'Normal',
              status: (data.status as TaskStatus) || 'Not Started',
              createdBy: String(data.createdBy || ''),
              createdByName: String(data.createdByName || ''),
              assignedTo: String(data.assignedTo || ''),
              assignedToName: String(data.assignedToName || ''),
              dueDate: String(data.dueDate || ''),
              dueTime: String(data.dueTime || ''),
              repeat: (data.repeat as RepeatRule) || 'none',
              archived: Boolean(data.archived),
              completedAt: String(data.completedAt || ''),
              subtasks: Array.isArray(data.subtasks) ? (data.subtasks as Subtask[]) : [],
              attachments: Array.isArray(data.attachments) ? (data.attachments as TaskAttachment[]) : [],
              reminders: Array.isArray(data.reminders) ? (data.reminders as TaskReminderItem[]) : [],
              commentCount: Number(data.commentCount || 0),
              memberUids: Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [uid],
              createdAt: toIso(data.createdAt),
              updatedAt: toIso(data.updatedAt),
            };
          })
          .sort((a, b) => a.serialNumber - b.serialNumber);
        setTasks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${base}/tasks`)
    );

    const unsubNotifications = onSnapshot(
      query(collection(db, `${base}/notifications`), where('recipientUid', '==', uid)),
      (snap) => {
        setNotifications(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                workspaceId: activeWorkspaceId,
                recipientUid: String(data.recipientUid || uid),
                senderUid: String(data.senderUid || uid),
                taskId: data.taskId ? String(data.taskId) : undefined,
                title: String(data.title || ''),
                message: String(data.message || ''),
                type: (data.type as AppNotification['type']) || 'update',
                read: Boolean(data.read),
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${base}/notifications`)
    );

    const unsubInvites = onSnapshot(
      query(collection(db, `${base}/invitations`), where('invitedBy', '==', uid)),
      (snap) => {
        setInvitations(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              workspaceId: activeWorkspaceId,
              email: String(data.email || ''),
              role: data.role === 'admin' ? 'admin' : 'member',
              invitedBy: String(data.invitedBy || uid),
              status: (data.status as WorkspaceInvitation['status']) || 'pending',
              createdAt: toIso(data.createdAt),
              updatedAt: toIso(data.updatedAt),
            };
          })
        );
      },
      () => {
        // Non-admins may not have invited anyone
        setInvitations([]);
      }
    );

    return () => {
      unsubMembers();
      unsubProjects();
      unsubTasks();
      unsubNotifications();
      unsubInvites();
    };
  }, [authReady, isDemoMode, firebaseUser, activeWorkspaceId]);

  // Sync scheduled reminders to backend server-side Web Push processor
  useEffect(() => {
    if (!user || tasks.length === 0) return;
    void syncTaskRemindersToServer(user.uid, tasks);
  }, [user, tasks]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null,
    [workspaces, activeWorkspaceId]
  );

  // Auth Handlers
  const verifyPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/verify-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; token?: string; error?: string };
        if (!res.ok || !data.ok || !data.token) {
          return { ok: false, error: data.error || 'Incorrect PIN. Please try again.' };
        }
        setAuthToken(data.token);
        setAuthSessionToken(data.token);
        hydrateDemoWorkspace();
        pushToast('Workspace unlocked', 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach verification server. Please try again.' };
      }
    },
    [hydrateDemoWorkspace, pushToast]
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string): Promise<{ ok: boolean; error?: string }> => {
      const token = authTokenRef.current;
      if (!token) {
        return { ok: false, error: 'Session expired. Please unlock iTask again.' };
      }
      try {
        const res = await fetch('/api/auth/change-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ currentPin, newPin }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Unable to update PIN.' };
        }
        pushToast('Access PIN updated', 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while updating PIN.' };
      }
    },
    [pushToast]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Signed in with Google', 'success');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      return { ok: false, error: msg };
    }
  }, [pushToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        pushToast('Welcome back to iTask', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Email sign-in failed.';
        return { ok: false, error: msg };
      }
    },
    [pushToast]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
        await sendEmailVerification(cred.user).catch(() => undefined);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        return { ok: false, error: msg };
      }
    },
    []
  );

  const enterDemoWorkspace = useCallback(() => {
    hydrateDemoWorkspace();
  }, [hydrateDemoWorkspace]);

  const logout = useCallback(async () => {
    const token = authTokenRef.current;
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    setAuthToken(null);
    setAuthSessionToken(null);
    localStorage.removeItem('itask_demo_active');
    if (!isDemoRef.current && auth.currentUser) {
      await signOut(auth).catch(() => undefined);
    }
    setIsDemoMode(false);
    setUser(null);
    setWorkspaces([]);
    setTasks([]);
    setProjects([]);
    setMembers([]);
    pushToast('iTask locked', 'info');
  }, [pushToast]);

  const updateUserProfile = useCallback(
    async (patch: { displayName?: string; roleTitle?: string; photoURL?: string }) => {
      if (!user) return;
      const next: UserProfile = {
        ...user,
        displayName: patch.displayName?.trim() || user.displayName,
        roleTitle: patch.roleTitle?.trim() || user.roleTitle,
        photoURL: patch.photoURL !== undefined ? patch.photoURL : user.photoURL,
      };
      setUser(next);
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === user.uid
            ? { ...m, displayName: next.displayName, roleTitle: next.roleTitle, photoURL: next.photoURL }
            : m
        )
      );

      if (!isDemoMode && firebaseUser) {
        try {
          await updateProfile(firebaseUser, {
            displayName: next.displayName,
            photoURL: next.photoURL || null,
          });
          await updateDoc(doc(db, 'users', user.uid), {
            displayName: next.displayName.slice(0, 100),
            roleTitle: next.roleTitle.slice(0, 80),
            photoURL: (next.photoURL || '').slice(0, 500),
            updatedAt: serverTimestamp(),
          });
          if (activeWorkspaceId) {
            await updateDoc(doc(db, 'workspaces', activeWorkspaceId, 'members', user.uid), {
              displayName: next.displayName.slice(0, 100),
              roleTitle: next.roleTitle.slice(0, 80),
              photoURL: (next.photoURL || '').slice(0, 500),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
      pushToast('Profile updated', 'success');
    },
    [user, isDemoMode, firebaseUser, activeWorkspaceId, pushToast]
  );

  const changeUserPassword = useCallback(async (newPassword: string) => {
    if (isDemoMode || !firebaseUser) {
      return { ok: true };
    }
    try {
      await updatePassword(firebaseUser, newPassword);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update password. Re-authenticate and try again.',
      };
    }
  }, [isDemoMode, firebaseUser]);

  const requestPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not send reset email.',
      };
    }
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!isDemoMode && firebaseUser && firebaseUser.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'profile'), {
            theme: next.theme,
            dateFormat: next.dateFormat,
            timezone: next.timezone.slice(0, 80),
            defaultReminderMinutes: next.defaultReminderMinutes,
            notificationsEnabled: next.notificationsEnabled,
            defaultWorkspaceId: next.defaultWorkspaceId.slice(0, 128),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if doc is initializing
        }
      }
      pushToast('Preferences saved', 'success');
    },
    [settings, isDemoMode, firebaseUser, pushToast]
  );

  // Workspace & Team Actions
  const switchWorkspace = useCallback((workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
  }, []);

  const createWorkspace = useCallback(
    async (name: string, description: string) => {
      if (!user || !name.trim()) return;
      const wsId = makeId('ws');
      const nowIso = new Date().toISOString();
      const newWs: Workspace = {
        id: wsId,
        name: name.trim().slice(0, 100),
        description: description.trim().slice(0, 500),
        ownerId: user.uid,
        memberUids: [user.uid],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (isDemoMode) {
        setWorkspaces((prev) => [...prev, newWs]);
        setActiveWorkspaceId(wsId);
        pushToast(`Workspace "${newWs.name}" created`, 'success');
        return;
      }
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'workspaces', wsId), {
          ...newWs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
          uid: user.uid,
          workspaceId: wsId,
          displayName: user.displayName.slice(0, 100),
          photoURL: (user.photoURL || '').slice(0, 500),
          role: 'admin',
          roleTitle: user.roleTitle.slice(0, 80),
          memberUids: [user.uid],
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setActiveWorkspaceId(wsId);
        pushToast(`Workspace "${newWs.name}" created`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${wsId}`);
      }
    },
    [user, isDemoMode, pushToast]
  );

  const updateWorkspace = useCallback(
    async (patch: { name?: string; description?: string }) => {
      if (!activeWorkspace) return;
      const updatedName = (patch.name ?? activeWorkspace.name).trim().slice(0, 100);
      const updatedDesc = (patch.description ?? activeWorkspace.description).trim().slice(0, 500);
      if (isDemoMode) {
        setWorkspaces((prev) =>
          prev.map((w) => (w.id === activeWorkspace.id ? { ...w, name: updatedName, description: updatedDesc } : w))
        );
        pushToast('Workspace updated', 'success');
        return;
      }
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          name: updatedName,
          description: updatedDesc,
          updatedAt: serverTimestamp(),
        });
        pushToast('Workspace updated', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  const inviteMember = useCallback(
    async (email: string, role: 'admin' | 'member') => {
      if (!user || !activeWorkspace || !email.trim()) return;
      const inviteId = makeId('inv');
      const nowIso = new Date().toISOString();
      const inv: WorkspaceInvitation = {
        id: inviteId,
        workspaceId: activeWorkspace.id,
        email: email.trim().toLowerCase().slice(0, 254),
        role,
        invitedBy: user.uid,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (isDemoMode) {
        setInvitations((prev) => [inv, ...prev]);
        pushToast(`Invitation sent to ${inv.email}`, 'success');
        return;
      }
      try {
        await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'invitations', inviteId), {
          ...inv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast(`Invitation created for ${inv.email}`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${activeWorkspace.id}/invitations/${inviteId}`);
      }
    },
    [user, activeWorkspace, isDemoMode, pushToast]
  );

  const updateMemberRole = useCallback(
    async (uid: string, role: 'admin' | 'member') => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setMembers((prev) => prev.map((m) => (m.uid === uid ? { ...m, role } : m)));
        pushToast('Member permissions updated', 'success');
        return;
      }
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', uid), {
          role,
          updatedAt: serverTimestamp(),
        });
        pushToast('Member permissions updated', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}/members/${uid}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  const removeMember = useCallback(
    async (uid: string) => {
      if (!activeWorkspace || !user || uid === user.uid) return;
      if (isDemoMode) {
        setMembers((prev) => prev.filter((m) => m.uid !== uid));
        pushToast('Member removed from workspace', 'info');
        return;
      }
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', uid));
        const nextUids = activeWorkspace.memberUids.filter((id) => id !== uid);
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          memberUids: nextUids,
          updatedAt: serverTimestamp(),
        });
        pushToast('Member removed from workspace', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${activeWorkspace.id}/members/${uid}`);
      }
    },
    [activeWorkspace, user, isDemoMode, pushToast]
  );

  const revokeInvitation = useCallback(
    async (inviteId: string) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setInvitations((prev) => prev.filter((i) => i.id !== inviteId));
        pushToast('Invitation revoked', 'info');
        return;
      }
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'invitations', inviteId));
        pushToast('Invitation revoked', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${activeWorkspace.id}/invitations/${inviteId}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  // Project Actions
  const createProject = useCallback(
    async (input: { name: string; description: string; color: string; deadline: string }) => {
      if (!user || !activeWorkspace || !input.name.trim()) return;
      const projectId = makeId('proj');
      const nowIso = new Date().toISOString();
      const project: Project = {
        id: projectId,
        workspaceId: activeWorkspace.id,
        name: input.name.trim().slice(0, 100),
        description: input.description.trim().slice(0, 1000),
        color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#6366F1',
        deadline: input.deadline || '',
        ownerId: user.uid,
        memberUids: activeWorkspace.memberUids,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (isDemoMode) {
        setProjects((prev) => [...prev, project]);
        pushToast(`Project "${project.name}" created`, 'success');
        return;
      }
      try {
        await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'projects', projectId), {
          ...project,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast(`Project "${project.name}" created`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `workspaces/${activeWorkspace.id}/projects/${projectId}`);
      }
    },
    [user, activeWorkspace, isDemoMode, pushToast]
  );

  const updateProject = useCallback(
    async (projectId: string, patch: Partial<Pick<Project, 'name' | 'description' | 'color' | 'deadline'>>) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p))
        );
        pushToast('Project updated', 'success');
        return;
      }
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'projects', projectId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        pushToast('Project updated', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}/projects/${projectId}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
        setTasks((prev) => prev.map((t) => (t.projectId === projectId ? { ...t, projectId: '' } : t)));
        pushToast('Project deleted', 'info');
        return;
      }
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'projects', projectId));
        pushToast('Project deleted', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${activeWorkspace.id}/projects/${projectId}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  // Activity & Notification helpers
  const appendActivity = useCallback(
    async (taskId: string, action: string, field?: string, oldValue?: string, newValue?: string) => {
      if (!user || !activeWorkspace) return;
      const actId = makeId('act');
      const nowIso = new Date().toISOString();
      const activity: TaskActivity = {
        id: actId,
        taskId,
        workspaceId: activeWorkspace.id,
        actorId: user.uid,
        actorName: user.displayName.slice(0, 100),
        actorPhoto: user.photoURL || '',
        action: action.slice(0, 120),
        field: field?.slice(0, 60),
        oldValue: oldValue?.slice(0, 500),
        newValue: newValue?.slice(0, 500),
        memberUids: activeWorkspace.memberUids,
        createdAt: nowIso,
      };
      setActivities((prev) => [activity, ...prev]);

      if (!isDemoMode) {
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId, 'activities', actId), {
            ...activity,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking audit write
        }
      }
    },
    [user, activeWorkspace, isDemoMode]
  );

  const createNotification = useCallback(
    async (recipientUid: string, title: string, message: string, type: AppNotification['type'], taskId?: string) => {
      if (!user || !activeWorkspace) return;
      const notifId = makeId('notif');
      const nowIso = new Date().toISOString();
      const notif: AppNotification = {
        id: notifId,
        workspaceId: activeWorkspace.id,
        recipientUid,
        senderUid: user.uid,
        taskId,
        title: title.slice(0, 160),
        message: message.slice(0, 500),
        type,
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (isDemoMode) {
        if (recipientUid === user.uid) {
          setNotifications((prev) => [notif, ...prev]);
        }
        return;
      }
      try {
        await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'notifications', notifId), {
          ...notif,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    },
    [user, activeWorkspace, isDemoMode]
  );

  // Task CRUD
  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<Task | null> => {
      if (!user || !activeWorkspace) return null;
      const taskId = makeId('task');
      const nowIso = new Date().toISOString();
      const nextSerial = tasks.reduce((max, t) => Math.max(max, t.serialNumber), 0) + 1;
      const assignee = members.find((m) => m.uid === input.assignedTo);
      const completedAt = input.status === 'Completed' ? nowIso : '';

      const newTask: Task = {
        id: taskId,
        workspaceId: activeWorkspace.id,
        serialNumber: nextSerial,
        title: input.title.trim().slice(0, 200),
        description: input.description.trim().slice(0, 5000),
        projectId: input.projectId || '',
        importance: input.importance,
        status: input.status,
        createdBy: user.uid,
        createdByName: user.displayName.slice(0, 100),
        assignedTo: assignee?.uid || input.assignedTo || user.uid,
        assignedToName: assignee?.displayName || user.displayName.slice(0, 100),
        dueDate: input.dueDate || '',
        dueTime: input.dueTime || '',
        repeat: input.repeat || 'none',
        archived: false,
        completedAt,
        subtasks: input.subtasks.slice(0, 50),
        attachments: input.attachments.slice(0, 20),
        reminders: input.reminders.slice(0, 10),
        commentCount: input.initialComment?.trim() ? 1 : 0,
        memberUids: activeWorkspace.memberUids,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isDemoMode) {
        setTasks((prev) => [...prev, newTask]);
      } else {
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId), {
            ...newTask,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `workspaces/${activeWorkspace.id}/tasks/${taskId}`);
        }
      }

      await appendActivity(taskId, 'created this task');

      if (input.initialComment?.trim()) {
        const cmtId = makeId('cmt');
        const body = input.initialComment.trim().slice(0, 2000);
        const mentions = extractMentions(body);
        const comment: TaskComment = {
          id: cmtId,
          taskId,
          workspaceId: activeWorkspace.id,
          authorId: user.uid,
          authorName: user.displayName.slice(0, 100),
          authorPhoto: user.photoURL || '',
          body,
          mentions,
          memberUids: activeWorkspace.memberUids,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        if (isDemoMode) {
          setComments((prev) => [...prev, comment]);
        } else {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId, 'comments', cmtId), {
            ...comment,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (newTask.assignedTo && newTask.assignedTo !== user.uid) {
        await createNotification(
          newTask.assignedTo,
          'New task assigned to you',
          `${user.displayName} assigned "${newTask.title}" (${newTask.importance}).`,
          'assignment',
          taskId
        );
      }

      pushToast(`Task #${newTask.serialNumber} created`, 'success');
      return newTask;
    },
    [user, activeWorkspace, tasks, members, isDemoMode, appendActivity, createNotification, pushToast]
  );

  const updateTask = useCallback(
    async (taskId: string, patch: Partial<Task>, customActivityLabel?: string) => {
      if (!user || !activeWorkspace) return;
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;

      const nowIso = new Date().toISOString();
      const nextPatch: Partial<Task> = { ...patch, updatedAt: nowIso };

      // Auto-record completion date and time when marked Completed
      if (patch.status === 'Completed' && existing.status !== 'Completed') {
        nextPatch.completedAt = nowIso;
      } else if (patch.status && patch.status !== 'Completed' && existing.status === 'Completed') {
        nextPatch.completedAt = '';
      }

      // Sync assignee name when assignedTo changes
      if (patch.assignedTo !== undefined && patch.assignedTo !== existing.assignedTo) {
        const mem = members.find((m) => m.uid === patch.assignedTo);
        nextPatch.assignedToName = mem?.displayName || 'Unassigned';
      }

      if (isDemoMode) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...nextPatch } : t)));
      } else {
        try {
          const firestorePatch: Record<string, unknown> = { ...nextPatch, updatedAt: serverTimestamp() };
          delete firestorePatch.id;
          delete firestorePatch.workspaceId;
          delete firestorePatch.createdBy;
          delete firestorePatch.createdAt;
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId), firestorePatch);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}/tasks/${taskId}`);
        }
      }

      // Record granular activity history
      if (customActivityLabel) {
        await appendActivity(taskId, customActivityLabel);
      } else {
        if (patch.status && patch.status !== existing.status) {
          await appendActivity(taskId, `changed status`, 'status', existing.status, patch.status);
        }
        if (patch.importance && patch.importance !== existing.importance) {
          await appendActivity(taskId, `changed importance`, 'importance', existing.importance, patch.importance);
        }
        if (patch.dueDate !== undefined && patch.dueDate !== existing.dueDate) {
          await appendActivity(taskId, `updated due date`, 'dueDate', existing.dueDate || 'None', patch.dueDate || 'None');
        }
        if (patch.assignedTo !== undefined && patch.assignedTo !== existing.assignedTo) {
          await appendActivity(
            taskId,
            `reassigned task`,
            'assignedTo',
            existing.assignedToName || 'Unassigned',
            nextPatch.assignedToName || 'Unassigned'
          );
          if (patch.assignedTo && patch.assignedTo !== user.uid) {
            await createNotification(
              patch.assignedTo,
              'Task assigned to you',
              `${user.displayName} assigned "${existing.title}" to you.`,
              'assignment',
              taskId
            );
          }
        }
        if (patch.title && patch.title !== existing.title) {
          await appendActivity(taskId, `renamed task`, 'title', existing.title, patch.title);
        }
      }

      // If repeating task just completed, spawn next occurrence automatically
      if (patch.status === 'Completed' && existing.status !== 'Completed' && existing.repeat !== 'none' && existing.dueDate) {
        const nextDue = computeNextRecurrence(existing.dueDate, existing.repeat);
        await createTask({
          title: existing.title,
          description: existing.description,
          projectId: existing.projectId,
          importance: existing.importance,
          assignedTo: existing.assignedTo,
          dueDate: nextDue,
          dueTime: existing.dueTime,
          status: 'Not Started',
          repeat: existing.repeat,
          subtasks: existing.subtasks.map((s) => ({ ...s, id: makeId('st'), completed: false })),
          attachments: existing.attachments,
          reminders: [],
        });
      }
    },
    [user, activeWorkspace, tasks, members, isDemoMode, appendActivity, createNotification, createTask]
  );

  const duplicateTask = useCallback(
    async (taskId: string) => {
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;
      await createTask({
        title: `${existing.title} (Copy)`.slice(0, 200),
        description: existing.description,
        projectId: existing.projectId,
        importance: existing.importance,
        assignedTo: existing.assignedTo,
        dueDate: existing.dueDate,
        dueTime: existing.dueTime,
        status: 'Not Started',
        repeat: existing.repeat,
        subtasks: existing.subtasks.map((s) => ({ ...s, id: makeId('st'), completed: false })),
        attachments: existing.attachments,
        reminders: [],
      });
    },
    [tasks, createTask]
  );

  const archiveTask = useCallback(
    async (taskId: string, archived: boolean) => {
      await updateTask(taskId, { archived }, archived ? 'archived this task' : 'restored this task from archive');
      pushToast(archived ? 'Task archived' : 'Task restored', 'info');
    },
    [updateTask, pushToast]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
        setComments((prev) => prev.filter((c) => c.taskId !== taskId));
        setActivities((prev) => prev.filter((a) => a.taskId !== taskId));
        pushToast('Task deleted', 'info');
        return;
      }
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId));
        pushToast('Task deleted', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${activeWorkspace.id}/tasks/${taskId}`);
      }
    },
    [activeWorkspace, isDemoMode, pushToast]
  );

  const bulkUpdateTasks = useCallback(
    async (taskIds: string[], patch: Partial<Task>) => {
      for (const id of taskIds) {
        await updateTask(id, patch);
      }
      pushToast(`Updated ${taskIds.length} tasks`, 'success');
    },
    [updateTask, pushToast]
  );

  const bulkDeleteTasks = useCallback(
    async (taskIds: string[]) => {
      for (const id of taskIds) {
        await deleteTask(id);
      }
      pushToast(`Deleted ${taskIds.length} tasks`, 'info');
    },
    [deleteTask, pushToast]
  );

  const snoozeTaskReminder = useCallback(
    async (taskId: string, minutes: number) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const snoozeIso = new Date(Date.now() + minutes * 60_000).toISOString();
      const remId = makeId('rem');
      const snoozedReminder: TaskReminderItem = {
        id: remId,
        preset: 'custom',
        label: `Snoozed for ${minutes >= 60 ? `${minutes / 60} hour` : `${minutes} minutes`}`,
        triggerAt: snoozeIso,
        recurrence: 'none',
        status: 'snoozed',
        dedupeKey: `${taskId}_${remId}_${snoozeIso}`,
      };
      const nextReminders: TaskReminderItem[] = [
        ...(task.reminders || []).filter((r) => r.status !== 'snoozed'),
        snoozedReminder,
      ].slice(0, 10);
      await updateTask(taskId, { reminders: nextReminders }, `snoozed reminder by ${minutes}m`);
      pushToast(`Reminder snoozed for ${minutes >= 60 ? '1 hour' : `${minutes} min`}`, 'info');
    },
    [tasks, updateTask, pushToast]
  );

  // Reconcile background push notification actions (Complete / Snooze 10m / Snooze 1h)
  const applyPendingAction = useCallback(
    async (act: PendingPushAction) => {
      if (act.action === 'complete') {
        await updateTask(act.taskId, { status: 'Completed' }, 'completed via push notification');
      } else if (act.action === 'snooze_10') {
        await snoozeTaskReminder(act.taskId, 10);
      } else if (act.action === 'snooze_60') {
        await snoozeTaskReminder(act.taskId, 60);
      }
    },
    [updateTask, snoozeTaskReminder]
  );

  useEffect(() => {
    if (!user) return;
    void drainPendingPushActions(user.uid).then((list) => {
      for (const act of list) {
        void applyPendingAction(act);
      }
    });

    if ('serviceWorker' in navigator) {
      const onSwMessage = (event: MessageEvent) => {
        const data = event.data as {
          type?: string;
          action?: 'complete' | 'snooze_10' | 'snooze_60';
          taskId?: string;
          reminderId?: string;
        };
        if (data?.type === 'ITASK_NOTIFICATION_ACTION' && data.taskId && data.action) {
          void applyPendingAction({
            id: makeId('swact'),
            userId: user.uid,
            taskId: data.taskId,
            reminderId: data.reminderId,
            action: data.action,
            createdAt: new Date().toISOString(),
          });
        }
      };
      navigator.serviceWorker.addEventListener('message', onSwMessage);
      return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
  }, [user, applyPendingAction]);

  const uploadAttachment = useCallback(
    async (file: File): Promise<TaskAttachment> => {
      const attId = makeId('att');
      const nowIso = new Date().toISOString();
      const uploader = user?.displayName || 'User';

      if (!isDemoMode && firebaseUser && activeWorkspace) {
        try {
          const path = `workspaces/${activeWorkspace.id}/attachments/${attId}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const fileRef = storageRef(storage, path);
          await uploadBytes(fileRef, file);
          const url = await getDownloadURL(fileRef);
          return {
            id: attId,
            name: file.name.slice(0, 120),
            size: file.size,
            type: file.type || 'application/octet-stream',
            url,
            uploadedBy: uploader,
            uploadedAt: nowIso,
          };
        } catch {
          // Fallback to safe object URL if Storage bucket rules are not yet enabled
        }
      }

      const objectUrl = URL.createObjectURL(file);
      return {
        id: attId,
        name: file.name.slice(0, 120),
        size: file.size,
        type: file.type || 'application/octet-stream',
        url: objectUrl,
        uploadedBy: uploader,
        uploadedAt: nowIso,
      };
    },
    [user, isDemoMode, firebaseUser, activeWorkspace]
  );

  // Comments & Notifications
  const addComment = useCallback(
    async (taskId: string, body: string) => {
      if (!user || !activeWorkspace || !body.trim()) return;
      const cmtId = makeId('cmt');
      const nowIso = new Date().toISOString();
      const cleanBody = body.trim().slice(0, 2000);
      const mentions = extractMentions(cleanBody);
      const newComment: TaskComment = {
        id: cmtId,
        taskId,
        workspaceId: activeWorkspace.id,
        authorId: user.uid,
        authorName: user.displayName.slice(0, 100),
        authorPhoto: user.photoURL || '',
        body: cleanBody,
        mentions,
        memberUids: activeWorkspace.memberUids,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const task = tasks.find((t) => t.id === taskId);
      const nextCount = (task?.commentCount || 0) + 1;

      setComments((prev) => [...prev, newComment]);
      if (isDemoMode) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, commentCount: nextCount } : t)));
      } else {
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId, 'comments', cmtId), {
            ...newComment,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'tasks', taskId), {
            commentCount: nextCount,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `workspaces/${activeWorkspace.id}/tasks/${taskId}/comments/${cmtId}`);
        }
      }

      await appendActivity(taskId, 'added a comment', 'comment', '', cleanBody.slice(0, 120));

      // Notify mentioned team members
      for (const handle of mentions) {
        const match = members.find(
          (m) =>
            m.displayName.toLowerCase().replace(/\s+/g, '').includes(handle) ||
            m.displayName.toLowerCase().split(' ')[0] === handle
        );
        if (match && match.uid !== user.uid) {
          await createNotification(
            match.uid,
            `${user.displayName} mentioned you`,
            cleanBody.slice(0, 180),
            'mention',
            taskId
          );
        }
      }
      pushToast('Comment posted', 'success');
    },
    [user, activeWorkspace, tasks, members, isDemoMode, appendActivity, createNotification, pushToast]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string, read: boolean) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, read } : n)));
        return;
      }
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'notifications', notificationId), {
          read,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workspaces/${activeWorkspace.id}/notifications/${notificationId}`);
      }
    },
    [activeWorkspace, isDemoMode]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    for (const n of unread) {
      await markNotificationRead(n.id, true);
    }
    pushToast('All notifications marked as read', 'info');
  }, [notifications, markNotificationRead, pushToast]);

  const deleteNotification = useCallback(
    async (notificationId: string) => {
      if (!activeWorkspace) return;
      if (isDemoMode) {
        setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'notifications', notificationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${activeWorkspace.id}/notifications/${notificationId}`);
      }
    },
    [activeWorkspace, isDemoMode]
  );

  const value: WorkspaceContextValue = {
    authReady,
    user,
    isDemoMode,
    loadingData,
    settings,
    workspaces,
    activeWorkspace,
    members,
    projects,
    tasks,
    comments,
    activities,
    notifications,
    invitations,
    toasts,
    dismissToast,
    pushToast,
    verifyPin,
    changePin,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    enterDemoWorkspace,
    logout,
    updateUserProfile,
    changeUserPassword,
    requestPasswordReset,
    updateSettings,
    switchWorkspace,
    createWorkspace,
    updateWorkspace,
    inviteMember,
    updateMemberRole,
    removeMember,
    revokeInvitation,
    createProject,
    updateProject,
    deleteProject,
    createTask,
    updateTask,
    duplicateTask,
    archiveTask,
    deleteTask,
    bulkUpdateTasks,
    bulkDeleteTasks,
    snoozeTaskReminder,
    uploadAttachment,
    addComment,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
