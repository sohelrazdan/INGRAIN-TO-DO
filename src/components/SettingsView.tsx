import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Download,
  Edit2,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  Smartphone,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushStatus,
  sendTestPush,
  type PushStatus,
} from '../services/pushService';
import type { Employee, EmployeeRole } from '../types';

export const SettingsView: React.FC = () => {
  const {
    user,
    employees,
    theme,
    setTheme,
    changePin,
    createEmployee,
    updateEmployee,
    logout,
    showToast,
  } = useApp();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Employee Management (Admin Only) — Name, Unique 6-digit PIN, Role, Status
  const [empName, setEmpName] = useState('');
  const [empPin, setEmpPin] = useState('');
  const [empRole, setEmpRole] = useState<EmployeeRole>('Employee');
  const [empActive, setEmpActive] = useState(true);
  const [empError, setEmpError] = useState('');
  const [addingEmp, setAddingEmp] = useState(false);

  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<EmployeeRole>('Employee');
  const [editActive, setEditActive] = useState(true);
  const [editPin, setEditPin] = useState('');
  const [editError, setEditError] = useState('');

  // Change PIN
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMessage, setPinMessage] = useState('');
  const [pinError, setPinError] = useState('');

  // Push Notifications
  const [pushStatus, setPushStatus] = useState<PushStatus>({
    supported: false,
    permission: 'default',
    subscribed: false,
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');

  useEffect(() => {
    void getPushStatus().then(setPushStatus);
  }, []);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpError('');
    if (!/^\d{6}$/.test(empPin)) {
      setEmpError('Employee PIN must be exactly 6 numerical digits.');
      return;
    }
    setAddingEmp(true);
    const res = await createEmployee({
      name: empName.trim(),
      pin: empPin,
      role: empRole,
      active: empActive,
    });
    setAddingEmp(false);
    if (res.ok) {
      setEmpName('');
      setEmpPin('');
      setEmpRole('Employee');
      setEmpActive(true);
    } else {
      setEmpError(res.error || 'Could not add employee.');
    }
  };

  const startEditEmployee = (emp: Employee) => {
    setEditingEmp(emp);
    setEditName(emp.name);
    setEditRole(emp.role);
    setEditActive(emp.active);
    setEditPin('');
    setEditError('');
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setEditError('');
    if (editPin && !/^\d{6}$/.test(editPin)) {
      setEditError('Reset PIN must be exactly 6 numerical digits.');
      return;
    }
    const res = await updateEmployee(editingEmp.id, {
      name: editName.trim(),
      role: editRole,
      active: editActive,
      ...(editPin ? { pin: editPin } : {}),
    });
    if (res.ok) {
      setEditingEmp(null);
    } else {
      setEditError(res.error || 'Could not update employee.');
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinMessage('');
    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
      setPinError('Both current PIN and new PIN must be 6 numerical digits.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError('New PIN and confirmation do not match.');
      return;
    }
    const res = await changePin(currentPin, newPin);
    if (res.ok) {
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setPinMessage('PIN updated successfully.');
    } else {
      setPinError(res.error || 'Unable to change PIN.');
    }
  };

  const handleTogglePush = async () => {
    setPushBusy(true);
    setPushMessage('');
    if (pushStatus.subscribed) {
      await disablePushNotifications();
      setPushMessage('Push notifications disabled on this device.');
    } else {
      const res = await enablePushNotifications();
      if (res.ok) {
        setPushMessage('Push notifications enabled for this device.');
        showToast('Notifications enabled', 'success');
      } else {
        setPushMessage(res.error || 'Could not enable notifications.');
      }
    }
    setPushStatus(await getPushStatus());
    setPushBusy(false);
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    const res = await sendTestPush();
    setPushBusy(false);
    if (res.sent > 0) {
      setPushMessage('Test push notification sent.');
    } else {
      setPushMessage(res.error || 'Enable notifications on this device first.');
    }
  };

  const isAdmin = user?.role === 'Admin';

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-[#101828] dark:text-slate-50">Settings</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Signed in as <span className="font-semibold text-[#101828] dark:text-slate-200">{user?.name}</span> ({user?.role})
        </p>
      </div>

      {/* 1. Employee Management (Admin Only) */}
      {isAdmin && (
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#4F46E5]" />
            <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Employee Management</h2>
          </div>

          <form onSubmit={handleAddEmployee} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="emp-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Employee Name
              </label>
              <input
                id="emp-name"
                type="text"
                required
                maxLength={100}
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="emp-pin" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Unique 6-Digit PIN
              </label>
              <input
                id="emp-pin"
                type="password"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="new-password"
                value={empPin}
                onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digits"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tracking-widest text-[#101828] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="emp-role" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Role
              </label>
              <select
                id="emp-role"
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value as EmployeeRole)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              >
                <option value="Employee">Employee</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="emp-status" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                id="emp-status"
                value={empActive ? 'Active' : 'Inactive'}
                onChange={(e) => setEmpActive(e.target.value === 'Active')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={addingEmp}
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          {empError && <p className="text-xs text-red-600 dark:text-red-400">{empError}</p>}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="px-3 py-2">Employee Name</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {employees.map((emp) => (
                  <tr key={emp.id} className={!emp.active ? 'opacity-60' : ''}>
                    <td className="px-3 py-2 font-medium text-[#101828] dark:text-slate-100">{emp.name}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{emp.role}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`font-semibold ${
                          emp.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap space-x-2.5">
                      <button
                        type="button"
                        onClick={() => startEditEmployee(emp)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#4F46E5] dark:text-[#818CF8] hover:underline"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit / Reset PIN
                      </button>
                      {emp.id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => void updateEmployee(emp.id, { active: !emp.active })}
                          className={`text-xs font-medium hover:underline ${
                            emp.active ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {emp.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {editingEmp && (
            <form
              onSubmit={handleSaveEditEmployee}
              className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#101828] dark:text-slate-100">
                  Edit Employee: {editingEmp.name}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  aria-label="Close edit employee"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="edit-emp-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Employee Name
                  </label>
                  <input
                    id="edit-emp-name"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Employee name"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="edit-emp-pin" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Reset 6-Digit PIN (optional)
                  </label>
                  <input
                    id="edit-emp-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="new-password"
                    value={editPin}
                    onChange={(e) => setEditPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter new 6-digit PIN"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tracking-widest text-[#101828] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="edit-emp-role" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <select
                    id="edit-emp-role"
                    value={editRole}
                    disabled={editingEmp.id === user?.id}
                    onChange={(e) => setEditRole(e.target.value as EmployeeRole)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="Employee">Employee</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-emp-status" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    id="edit-emp-status"
                    value={editActive ? 'Active' : 'Inactive'}
                    disabled={editingEmp.id === user?.id}
                    onChange={(e) => setEditActive(e.target.value === 'Active')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              {editError && <p className="text-xs text-red-600 dark:text-red-400">{editError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 2. Change PIN */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#4F46E5]" />
          <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Change PIN</h2>
        </div>
        <form onSubmit={handleChangePin} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            aria-label="Current 6-digit PIN"
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Current PIN"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono tracking-widest text-[#101828] dark:text-slate-100"
          />
          <input
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            aria-label="New 6-digit PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="New 6-digit PIN"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono tracking-widest text-[#101828] dark:text-slate-100"
          />
          <input
            type="password"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            aria-label="Confirm new 6-digit PIN"
            value={confirmNewPin}
            onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Confirm new PIN"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono tracking-widest text-[#101828] dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#101828] dark:bg-[#4F46E5] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
          >
            Update PIN
          </button>
        </form>
        {pinError && <p className="text-xs text-red-600 dark:text-red-400">{pinError}</p>}
        {pinMessage && <p className="text-xs text-emerald-600 dark:text-emerald-400">{pinMessage}</p>}
      </section>

      {/* 3. Light / Dark Theme */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Theme</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Switch between Light and Dark mode.</p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              theme === 'light'
                ? 'bg-white dark:bg-slate-800 text-[#101828] dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              theme === 'dark'
                ? 'bg-white dark:bg-slate-800 text-[#101828] dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </section>

      {/* 4. Enable Notifications */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#4F46E5]" />
              <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Enable Notifications</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Receive desktop and mobile push notifications when task reminders are due.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pushStatus.subscribed && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleTestPush}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Send Test
              </button>
            )}
            <button
              type="button"
              disabled={pushBusy || !pushStatus.supported}
              onClick={handleTogglePush}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${
                pushStatus.subscribed
                  ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'bg-[#4F46E5] text-white hover:bg-[#4338CA]'
              }`}
            >
              {pushBusy ? 'Updating...' : pushStatus.subscribed ? 'Disable Notifications' : 'Enable Notifications'}
            </button>
          </div>
        </div>
        {pushMessage && <p className="text-xs text-slate-600 dark:text-slate-300">{pushMessage}</p>}
      </section>

      {/* 5. Install Application */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#4F46E5]" />
            <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Install Application</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isInstalled
              ? 'iTask is installed on this device.'
              : isIOS
              ? 'In Safari, tap Share and choose "Add to Home Screen".'
              : 'Install iTask on Android Chrome, desktop Chrome, or Edge for standalone use.'}
          </p>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Check className="w-4 h-4" />
            Installed
          </span>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Install iTask
          </button>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Use browser menu → Install app
          </span>
        )}
      </section>

      {/* 6. Logout */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50">Logout</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Sign out of your account on this device.</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 px-3.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </button>
      </section>
    </div>
  );
};
