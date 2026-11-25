import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BarChart3,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Home,
  Inbox,
  Kanban,
  LayoutDashboard,
  ListTodo,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useWorkspace } from './context/WorkspaceContext';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type { NavView, Task } from './types';
import { isTaskOverdue, toDateYmdInTimezone } from './utils/taskLogic';
import { AgendaView } from './components/AgendaView';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { BrandMark } from './components/BrandMark';
import { CalendarView } from './components/CalendarView';
import { DashboardView } from './components/DashboardView';
import { KanbanView } from './components/KanbanView';
import { ProjectsView } from './components/ProjectsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { NotificationsView, RemindersView } from './components/RemindersNotificationsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TaskModal } from './components/TaskModal';
import { TaskTableView } from './components/TaskTableView';
import { TeamView } from './components/TeamView';

export default function App() {
  const {
    authReady,
    user,
    loadingData,
    settings,
    activeWorkspace,
    tasks,
    notifications,
    toasts,
    dismissToast,
    updateSettings,
  } = useWorkspace();
  const isOnline = useOnlineStatus();

  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [modalDefaultProjectId, setModalDefaultProjectId] = useState('');
  const [modalDefaultDueDate, setModalDefaultDueDate] = useState('');
  const [tableProjectFilter, setTableProjectFilter] = useState('ALL');

  // Deep link handling from PWA shortcuts and Web Push notifications (/?task=id, /?view=agenda, /?newTask=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as NavView | null;
    const taskParam = params.get('task');
    const newTaskParam = params.get('newTask');

    if (viewParam) setActiveView(viewParam);
    if (taskParam) setSelectedTaskId(taskParam);
    if (newTaskParam === '1') setTaskModalOpen(true);

    if ('serviceWorker' in navigator) {
      const handler = (event: MessageEvent) => {
        const data = event.data as { type?: string; taskId?: string };
        if (data?.type === 'ITASK_OPEN_TASK' && data.taskId) {
          setSelectedTaskId(data.taskId);
        }
      };
      navigator.serviceWorker.addEventListener('message', handler);
      return () => navigator.serviceWorker.removeEventListener('message', handler);
    }
  }, []);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) || null : null),
    [selectedTaskId, tasks]
  );

  const now = new Date();
  const myTasks = useMemo(
    () => tasks.filter((t) => !t.archived && (t.assignedTo === user?.uid || t.createdBy === user?.uid)),
    [tasks, user]
  );
  const allActiveTasks = useMemo(() => tasks.filter((t) => !t.archived), [tasks]);
  const completedTasks = useMemo(
    () => tasks.filter((t) => !t.archived && t.status === 'Completed'),
    [tasks]
  );
  const overdueTasks = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, now, settings.timezone)),
    [tasks, settings.timezone]
  );
  const archivedTasks = useMemo(() => tasks.filter((t) => t.archived), [tasks]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] gap-4">
        <BrandMark size="lg" showSubtitle />
        <p className="text-xs text-slate-500 dark:text-slate-400">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openCreateModal = (opts?: { projectId?: string; dueDate?: string }) => {
    setEditingTask(null);
    setModalDefaultProjectId(opts?.projectId || '');
    setModalDefaultDueDate(opts?.dueDate || '');
    setTaskModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setSelectedTaskId(null);
    setEditingTask(task);
    setTaskModalOpen(true);
  };

  const navigateTo = (view: NavView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    if (view !== 'all-tasks') setTableProjectFilter('ALL');
  };

  const navItems: Array<{
    id: NavView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'agenda', label: "Today's Agenda", icon: CalendarClock },
    { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
    { id: 'all-tasks', label: 'All Tasks', icon: ListTodo },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'kanban', label: 'Kanban Board', icon: Kanban },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'notifications', label: 'Notifications', icon: Inbox, badge: unreadNotifications || undefined },
    { id: 'team', label: 'Team Members', icon: Users },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'completed', label: 'Completed Tasks', icon: CheckCircle2 },
    { id: 'overdue', label: 'Overdue Tasks', icon: AlertCircle, badge: overdueTasks.length || undefined },
    { id: 'archived', label: 'Archived Tasks', icon: Archive },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeView)?.label || 'Dashboard';

  const toggleQuickTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    void updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-[#101828] dark:text-slate-100">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        aria-label="Primary sidebar navigation"
        className={`hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          <BrandMark size="sm" showWordmark={!sidebarCollapsed} />
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC] font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-[#101828] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                  <span className="text-[11px] font-mono font-semibold text-[#6366F1] dark:text-[#A5B4FC] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          {!sidebarCollapsed && <PWAInstallButton variant="sidebar" />}
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            className="w-full flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
          >
            <Avatar name={user.displayName} src={user.photoURL} size="sm" />
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[#101828] dark:text-slate-100 truncate">
                  {user.displayName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeWorkspace?.name || 'Workspace'}
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Compact 52px on mobile, 56px on desktop) */}
        <header className="h-[52px] lg:h-14 sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#101828]/95 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="lg:hidden">
              <BrandMark size="sm" showWordmark />
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <span className="truncate font-medium">{activeWorkspace?.name || 'iTask'}</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#101828] dark:text-slate-100 whitespace-nowrap">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Toggle color theme"
              onClick={toggleQuickTheme}
              className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 dark:hidden" />
            </button>

            <button
              type="button"
              aria-label={`Open notifications (${unreadNotifications} unread)`}
              onClick={() => navigateTo('notifications')}
              className="relative p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#EF4444] text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openCreateModal()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4F46E5] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {loadingData ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          ) : (
            <>
              {activeView === 'dashboard' && (
                <DashboardView
                  onNavigate={navigateTo}
                  onQuickAdd={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                />
              )}

              {activeView === 'agenda' && (
                <AgendaView
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                  onQuickAddToday={() =>
                    openCreateModal({ dueDate: toDateYmdInTimezone(new Date(), settings.timezone) })
                  }
                />
              )}

              {activeView === 'my-tasks' && (
                <TaskTableView
                  key="my-tasks"
                  title="My Tasks"
                  subtitle="Tasks assigned to or created by you"
                  tasks={myTasks}
                  onCreateTask={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                />
              )}

              {activeView === 'all-tasks' && (
                <TaskTableView
                  key={`all-tasks-${tableProjectFilter}`}
                  title="All Tasks"
                  subtitle="Complete workspace spreadsheet & task registry"
                  tasks={allActiveTasks}
                  initialProjectId={tableProjectFilter}
                  onCreateTask={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                />
              )}

              {activeView === 'completed' && (
                <TaskTableView
                  key="completed"
                  title="Completed Tasks"
                  subtitle="Finished deliverables with recorded completion timestamps"
                  tasks={completedTasks}
                  onCreateTask={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                />
              )}

              {activeView === 'overdue' && (
                <TaskTableView
                  key="overdue"
                  title="Overdue Tasks"
                  subtitle="Open tasks past their scheduled deadline"
                  tasks={overdueTasks}
                  onCreateTask={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                />
              )}

              {activeView === 'archived' && (
                <TaskTableView
                  key="archived"
                  title="Archived Tasks"
                  subtitle="Archived records that can be restored anytime"
                  tasks={archivedTasks}
                  onCreateTask={() => openCreateModal()}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onEditTask={openEditModal}
                />
              )}

              {activeView === 'projects' && (
                <ProjectsView
                  onOpenProjectTasks={(projId) => {
                    setTableProjectFilter(projId);
                    setActiveView('all-tasks');
                  }}
                />
              )}

              {activeView === 'kanban' && (
                <KanbanView
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onCreateTask={() => openCreateModal()}
                />
              )}

              {activeView === 'calendar' && (
                <CalendarView
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onCreateTaskForDate={(dateYmd) => openCreateModal({ dueDate: dateYmd })}
                />
              )}

              {activeView === 'reminders' && (
                <RemindersView onSelectTask={(t) => setSelectedTaskId(t.id)} />
              )}

              {activeView === 'notifications' && (
                <NotificationsView onOpenTaskById={(id) => setSelectedTaskId(id)} />
              )}

              {activeView === 'team' && <TeamView />}
              {activeView === 'reports' && <ReportsView />}
              {activeView === 'settings' && <SettingsView />}
            </>
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (58px compact, 5 thumb-zone items) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#101828]/95 backdrop-blur-md pb-safe no-print"
        >
          <div className="grid grid-cols-5 items-center h-[58px]">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                activeView === 'dashboard' ? 'text-[#6366F1]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[10px] font-medium">Home</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('my-tasks')}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                activeView === 'my-tasks' ? 'text-[#6366F1]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <CheckSquare className="w-5 h-5" />
              <span className="text-[10px] font-medium">My Tasks</span>
            </button>

            <button
              type="button"
              aria-label="Create new task"
              onClick={() => openCreateModal()}
              className="flex flex-col items-center justify-center min-h-[44px]"
            >
              <span className="w-10 h-10 rounded-xl bg-[#6366F1] text-white flex items-center justify-center shadow-md shadow-[#6366F1]/25 active:scale-95 transition-transform">
                <Plus className="w-5 h-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('calendar')}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                activeView === 'calendar' ? 'text-[#6366F1]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Calendar className="w-5 h-5" />
              <span className="text-[10px] font-medium">Calendar</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('settings')}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                activeView === 'settings' ? 'text-[#6366F1]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Settings className="w-5 h-5" />
              <span className="text-[10px] font-medium">Profile</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile Slide-Over Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Mobile navigation menu">
          <div className="w-72 max-w-[85vw] bg-white dark:bg-[#101828] h-full flex flex-col shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <BrandMark size="sm" showSubtitle />
              <button
                type="button"
                aria-label="Close mobile menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC] font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#6366F1] tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <PWAInstallButton variant="sidebar" />
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1"
          />
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <TaskModal
        open={taskModalOpen}
        editingTask={editingTask}
        defaultProjectId={modalDefaultProjectId}
        defaultDueDate={modalDefaultDueDate}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
      />

      {/* Task Detail & Activity Drawer */}
      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTaskId(null)}
        onEditFull={openEditModal}
      />

      {/* Offline Mode Indicator */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#F59E0B] px-3 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode — Changes will sync when connectivity returns.
        </div>
      )}

      {/* Subtle Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg ${
                t.tone === 'error'
                  ? 'bg-[#FEF2F2] border-[#EF4444]/30 text-[#DC2626] dark:bg-[#1E1418] dark:text-[#FCA5A5]'
                  : t.tone === 'success'
                  ? 'bg-white border-slate-200 text-[#101828] dark:bg-[#101828] dark:border-slate-700 dark:text-slate-100'
                  : 'bg-[#101828] border-slate-800 text-white'
              }`}
            >
              <span>{t.title}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
                className="opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
