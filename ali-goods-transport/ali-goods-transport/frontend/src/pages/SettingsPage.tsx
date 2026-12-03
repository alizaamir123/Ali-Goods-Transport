import React, { useEffect, useState } from 'react';
import { Save, Database, Download, Upload, UserPlus, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/ui/Modal';

export default function SettingsPage() {
  const { isAdmin, refreshCompany } = useAuth();
  const [settings, setSettings] = useState<any>({
    companyName: 'ALI GOODS TRANSPORT',
    address: '',
    phone: '',
    email: '',
    currency: 'PKR',
    invoicePrefix: 'AGT-INV',
    financialYearStart: '2026-07-01',
    financialYearEnd: '2027-06-30',
    autoBackupEnabled: true,
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [backups, setBackups] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
    role: 'ACCOUNTANT',
  });

  const loadAll = async () => {
    try {
      const sRes = await api.get('/settings');
      setSettings(sRes.data);
      if (isAdmin) {
        const [bRes, uRes] = await Promise.all([
          api.get('/settings/backups/list'),
          api.get('/auth/users'),
        ]);
        setBackups(bRes.data);
        setUsers(uRes.data);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load settings');
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(settings).forEach(([k, v]) => {
        if (v !== null && v !== undefined && k !== 'logoPath') {
          fd.append(k, String(v));
        }
      });
      if (logoFile) fd.append('logo', logoFile);

      await api.put('/settings', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshCompany();
      toast.success('Company settings saved');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save settings');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', pwdForm);
      toast.success('Password updated');
      setPwdForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Password change failed');
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/users', userForm);
      toast.success('User created');
      setUserModalOpen(false);
      setUserForm({ username: '', fullName: '', email: '', password: '', role: 'ACCOUNTANT' });
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create user');
    }
  };

  const createBackup = async () => {
    try {
      const res = await api.post('/settings/backups/create');
      toast.success(`Backup created: ${res.data.filename}`);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Backup failed');
    }
  };

  const restoreFromUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('backup', file);
      await api.post('/settings/backups/restore', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Database restored successfully!');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Restore failed');
    }
  };

  const restoreExisting = async (filename: string) => {
    try {
      await api.post('/settings/backups/restore', { filename });
      toast.success(`Restored database from ${filename}`);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Restore failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f223d]">System Settings & Backup</h1>
        <p className="text-sm text-slate-500">
          Company profile, branding, financial year, user roles, password security, and SQLite backup/restore
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Company Settings */}
        <form onSubmit={saveSettings} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 className="font-bold text-[#0f223d] border-b pb-2">Company & Financial Settings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.companyName || ''}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Phone</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.phone || ''}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                disabled={!isAdmin}
                value={settings.email || ''}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency / Invoice Prefix</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={settings.currency || 'PKR'}
                  onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                  className="w-1/3 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={settings.invoicePrefix || 'AGT-INV'}
                  onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
                  className="w-2/3 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Financial Year Start</label>
              <input
                type="date"
                disabled={!isAdmin}
                value={settings.financialYearStart || ''}
                onChange={(e) => setSettings({ ...settings, financialYearStart: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Financial Year End</label>
              <input
                type="date"
                disabled={!isAdmin}
                value={settings.financialYearEnd || ''}
                onChange={(e) => setSettings({ ...settings, financialYearEnd: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Company Address</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={settings.address || ''}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {isAdmin && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Company Logo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(settings.autoBackupEnabled)}
                  onChange={(e) => setSettings({ ...settings, autoBackupEnabled: e.target.checked })}
                />
                Enable automatic daily SQLite database backup (23:55)
              </label>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0f223d] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#173259]"
              >
                <Save className="w-4 h-4" /> Save Settings
              </button>
            </>
          )}
        </form>

        {/* Password Change */}
        <div className="space-y-6">
          <form onSubmit={changePassword} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-bold text-[#0f223d] border-b pb-2 flex items-center gap-2">
              <KeyRound className="w-4 h-4" /> Change Password
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 6 chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
            >
              Update Password
            </button>
          </form>

          {isAdmin && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="font-bold text-[#0f223d] flex items-center gap-2">
                  <Database className="w-4 h-4" /> SQLite Backup & Restore
                </h3>
                <div className="flex gap-2">
                  <label className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50 flex items-center gap-1">
                    <Upload className="w-3.5 h-3.5" /> Restore .db
                    <input type="file" accept=".db" className="hidden" onChange={restoreFromUpload} />
                  </label>
                  <button
                    onClick={createBackup}
                    className="px-3 py-1.5 rounded-lg bg-[#0f223d] text-white text-xs font-semibold hover:bg-[#173259]"
                  >
                    Create Backup Now
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {backups.length === 0 ? (
                  <p className="text-xs text-slate-400">No backups created yet.</p>
                ) : (
                  backups.map((b) => (
                    <div
                      key={b.filename}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-800">{b.filename}</div>
                        <div className="text-slate-500">
                          {(b.sizeBytes / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString('en-PK')}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => downloadFile(`/settings/backups/download/${b.filename}`, b.filename)}
                          className="p-1.5 rounded bg-white border border-slate-300 hover:bg-slate-100"
                          title="Download Backup"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => restoreExisting(b.filename)}
                          className="px-2 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700"
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* User Management */}
      {isAdmin && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#0f223d]">User Management (Role-Based Access)</h3>
            <button
              onClick={() => setUserModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-[#0f223d] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Add User
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left">Username</th>
                  <th className="px-3 py-2 text-left">Full Name</th>
                  <th className="px-3 py-2 text-left">Role</th>
                  <th className="px-3 py-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-semibold">{u.username}</td>
                    <td className="px-3 py-2">{u.fullName}</td>
                    <td className="px-3 py-2">{u.role}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Create System User">
        <form onSubmit={createUser} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Username *</label>
              <input
                type="text"
                required
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role *</label>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="MANAGER">MANAGER</option>
                <option value="ACCOUNTANT">ACCOUNTANT</option>
                <option value="VIEWER">VIEWER</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUserModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Create User
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
