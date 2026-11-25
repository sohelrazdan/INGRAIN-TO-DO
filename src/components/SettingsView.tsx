import React, { useState } from 'react';
import {
  Bell,
  Building2,
  Clock,
  Download,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { DateFormatPreference, ThemePreference } from '../types';
import { generateTasksCsv } from '../utils/taskLogic';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
];

export const SettingsView: React.FC = () => {
  const {
    user,
    activeWorkspace,
    settings,
    tasks,
    projects,
    updateUserProfile,
    updateWorkspace,
    updateSettings,
    changePin,
    logout,
    pushToast,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [roleTitle, setRoleTitle] = useState(user?.roleTitle || '');
  const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
  const [wsName, setWsName] = useState(activeWorkspace?.name || '');
  const [wsDesc, setWsDesc] = useState(activeWorkspace?.description || '');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinStatus, setPinStatus] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile({ displayName, roleTitle, photoURL });
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateWorkspace({ name: wsName, description: wsDesc });
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinStatus('');
    if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) {
      setPinStatus('Both current and new PINs must be exactly 4 digits.');
      return;
    }
    const res = await changePin(currentPin, newPin);
    if (res.ok) {
      setCurrentPin('');
      setNewPin('');
      setPinStatus('4-digit PIN updated successfully.');
    } else {
      setPinStatus(res.error || 'Could not update PIN.');
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ workspace: activeWorkspace, projects, tasks, exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `itask-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Workspace JSON backup downloaded', 'success');
  };

  const handleExportCsv = () => {
    const csv = generateTasksCsv(tasks, projects, settings.dateFormat, settings.timezone);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `itask-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Excel CSV exported', 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">Settings</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Manage your profile, workspace, theme, reminders, localization, and installed application
        </p>
      </div>

      {/* Profile Settings */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Profile Settings</h2>
        </div>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={displayName || user?.displayName || 'U'} src={photoURL} size="lg" />
            <div className="text-xs text-slate-500 dark:text-slate-400">
              <div className="font-semibold text-[#101828] dark:text-slate-100 text-sm">{user?.displayName}</div>
              <div>PIN-Protected Workspace</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="set-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Job Title / Role
              </label>
              <input
                id="set-role"
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-photo" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Profile Picture URL
            </label>
            <input
              id="set-photo"
              type="text"
              value={photoURL}
              onChange={(e) => setPhotoURL(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]"
          >
            Save Profile
          </button>
        </form>
      </section>

      {/* Appearance & Theme Selection */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-3">Theme Selection</h2>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              { id: 'light', label: 'Light Mode', icon: Sun },
              { id: 'dark', label: 'Dark Mode', icon: Moon },
              { id: 'system', label: 'System Theme', icon: Monitor },
            ] as Array<{ id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => void updateSettings({ theme: opt.id })}
                className={`flex flex-col sm:flex-row items-center justify-center gap-2 rounded-lg border p-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#6366F1] bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC]'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Date, Time Zone & Default Reminder Settings */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
            Date Format, Time Zone &amp; Default Reminders
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="set-date-format" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Date Format
            </label>
            <select
              id="set-date-format"
              value={settings.dateFormat}
              onChange={(e) => void updateSettings({ dateFormat: e.target.value as DateFormatPreference })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY (Default)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-timezone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Time Zone
            </label>
            <select
              id="set-timezone"
              value={settings.timezone}
              onChange={(e) => void updateSettings({ timezone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-default-rem" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Default Reminder Lead Time
            </label>
            <select
              id="set-default-rem"
              value={settings.defaultReminderMinutes}
              onChange={(e) => void updateSettings({ defaultReminderMinutes: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
            >
              <option value={0}>At deadline</option>
              <option value={5}>5 minutes before</option>
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>1 hour before</option>
              <option value={1440}>1 day before</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-4">
          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => void updateSettings({ notificationsEnabled: e.target.checked })}
              className="rounded border-slate-300 text-[#6366F1] focus:ring-[#6366F1]"
            />
            <Bell className="w-3.5 h-3.5 text-[#6366F1]" />
            Enable in-app &amp; push task notifications
          </label>
        </div>
      </section>

      {/* Workspace Settings */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Workspace Settings</h2>
        </div>
        <form onSubmit={handleSaveWorkspace} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-ws-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Workspace Name
              </label>
              <input
                id="set-ws-name"
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="set-ws-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Description
              </label>
              <input
                id="set-ws-desc"
                type="text"
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Update Workspace
          </button>
        </form>
      </section>

      {/* 4-Digit PIN Access */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <div className="flex items-center gap-2 mb-3">
          <KeyRound className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">4-Digit PIN Access</h2>
        </div>
        <form onSubmit={handlePinChange} className="flex flex-col sm:flex-row gap-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            aria-label="Current 4-digit PIN"
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="Current PIN"
            className="sm:w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-[#101828] dark:text-slate-100"
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            aria-label="New 4-digit PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="New 4-digit PIN"
            className="sm:w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-[#101828] dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Update PIN
          </button>
        </form>
        {pinStatus && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{pinStatus}</p>}
      </section>

      {/* Install Application + Data Export + Lock App */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#6366F1]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Install Application (PWA)</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Install iTask on Android Chrome, desktop Chrome/Edge, or iOS Safari for standalone launch, offline access, and push alerts.
          </p>
          <PWAInstallButton variant="settings" />
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#6366F1]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Data Export &amp; Session</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Export Tasks CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Export JSON Backup
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/30 px-3.5 py-2 text-xs font-semibold text-[#EF4444] hover:bg-[#FEF2F2] dark:hover:bg-[#EF4444]/10"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock iTask
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
