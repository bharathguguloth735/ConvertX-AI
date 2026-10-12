// DocuFlow AI — Dashboard Settings Page
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  User as UserIcon, Lock, Key, Bell, Shield, Copy, Trash2,
  Eye, EyeOff, Save, CheckCircle2, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

type SettingsTab = 'profile' | 'security' | 'api-keys' | 'preferences';

interface ApiKeyRecord {
  id: string;
  name: string;
  key_prefix: string;
  rate_limit_per_min: number;
  is_active: boolean;
  created_at: string | null;
  last_used_at: string | null;
}

export const DashboardSettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Account Settings</h1>
        <p className="text-slate-600 text-sm mt-1 font-medium">
          Manage your profile identity, security credentials, developer API access, and preferences.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'profile'
              ? 'border-brand-600 text-brand-600 bg-brand-50 rounded-t-xl'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-t-xl'
          }`}
          id="tab-profile"
        >
          <UserIcon className="w-4 h-4" /> Profile
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'security'
              ? 'border-brand-600 text-brand-600 bg-brand-50 rounded-t-xl'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-t-xl'
          }`}
          id="tab-security"
        >
          <Lock className="w-4 h-4" /> Security & Password
        </button>
        <button
          onClick={() => setActiveTab('api-keys')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'api-keys'
              ? 'border-brand-600 text-brand-600 bg-brand-50 rounded-t-xl'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-t-xl'
          }`}
          id="tab-api-keys"
        >
          <Key className="w-4 h-4" /> Developer API Keys
        </button>
        <button
          onClick={() => setActiveTab('preferences')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'preferences'
              ? 'border-brand-600 text-brand-600 bg-brand-50 rounded-t-xl'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-t-xl'
          }`}
          id="tab-preferences"
        >
          <Bell className="w-4 h-4" /> Preferences
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'profile' && <ProfileSettingsTab />}
      {activeTab === 'security' && <SecuritySettingsTab />}
      {activeTab === 'api-keys' && <ApiKeysSettingsTab />}
      {activeTab === 'preferences' && <PreferencesSettingsTab />}
    </div>
  );
};

// ─── 1. Profile Settings Tab ──────────────────────────────────────────────────

const ProfileSettingsTab: React.FC = () => {
  const { user, setUser } = useAuthStore();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const { data } = await apiClient.patch('/auth/profile', {
        full_name: fullName,
      });
      setUser(data);
      toast.success('Profile updated successfully!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 shadow-xs">
      <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-2xl shadow-md shadow-brand-500/20">
          {user?.username?.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">{user?.full_name || user?.username}</h2>
          <p className="text-slate-500 text-xs mt-0.5 font-medium">@{user?.username}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="badge badge-info text-xs capitalize font-bold">{user?.plan} Plan</span>
            <span className="badge badge-success text-xs capitalize font-bold">{user?.role}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 max-w-xl">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Full Name
          </label>
          <input
            type="text"
            className="input w-full bg-white border-slate-200 text-slate-900"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            id="input-full-name"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <input
              type="email"
              className="input w-full bg-slate-100 border-slate-200 text-slate-700 opacity-90 cursor-not-allowed"
              value={user?.email || ''}
              disabled
              id="input-email"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[11px] text-emerald-600 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
            </span>
          </div>
          <p className="text-slate-500 text-xs mt-1 font-medium">
            Email address is tied to your account and subscription login.
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Username
          </label>
          <input
            type="text"
            className="input w-full bg-slate-100 border-slate-200 text-slate-700 opacity-90 cursor-not-allowed"
            value={user?.username || ''}
            disabled
            id="input-username"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="btn-primary flex items-center gap-2 text-sm px-5 py-2.5 shadow-md shadow-brand-500/20"
            id="save-profile-btn"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

// ─── 2. Security Settings Tab ─────────────────────────────────────────────────

const SecuritySettingsTab: React.FC = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }

    setIsUpdating(true);
    try {
      await apiClient.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to update password');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 shadow-xs">
      <div className="pb-4 border-b border-slate-100">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Shield className="w-5 h-5 text-brand-600" /> Change Account Password
        </h2>
        <p className="text-slate-600 text-xs mt-1 font-medium">
          Ensure your account uses a strong, random password to protect stored files and personal data.
        </p>
      </div>

      <form onSubmit={handlePasswordChange} className="space-y-4 max-w-xl">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Current Password
          </label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              className="input w-full pr-10 bg-white border-slate-200 text-slate-900"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter your current password"
              required
              id="input-current-password"
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            New Password
          </label>
          <input
            type={showPass ? 'text' : 'password'}
            className="input w-full bg-white border-slate-200 text-slate-900"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 8 characters"
            required
            id="input-new-password"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Confirm New Password
          </label>
          <input
            type={showPass ? 'text' : 'password'}
            className="input w-full bg-white border-slate-200 text-slate-900"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            required
            id="input-confirm-password"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={isUpdating}
            className="btn-primary flex items-center gap-2 text-sm px-5 py-2.5 shadow-md shadow-brand-500/20"
            id="update-password-btn"
          >
            <Lock className="w-4 h-4" />
            {isUpdating ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
};

// ─── 3. API Keys Settings Tab ─────────────────────────────────────────────────

const ApiKeysSettingsTab: React.FC = () => {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const userPlan = (user?.plan || 'free').toLowerCase();
  const hasApiAccess = user?.role === 'admin' || ['pro', 'business', 'enterprise'].includes(userPlan);

  const { data: keys, isLoading } = useQuery<ApiKeyRecord[]>({
    queryKey: ['developer', 'api-keys'],
    queryFn: async () => {
      const { data } = await apiClient.get('/developer/api-keys');
      return data;
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const { data } = await apiClient.post('/developer/api-keys', {
        name: newKeyName.trim() || 'Standard API Key',
      });
      setCreatedKey(data.key);
      setNewKeyName('');
      queryClient.invalidateQueries({ queryKey: ['developer', 'api-keys'] });
      toast.success('API Key generated successfully!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to create API key');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async (keyId: string) => {
    if (!confirm('Are you sure you want to revoke this API key? Applications using it will stop working immediately.')) return;
    try {
      await apiClient.delete(`/developer/api-keys/${keyId}`);
      queryClient.invalidateQueries({ queryKey: ['developer', 'api-keys'] });
      toast.success('API key revoked');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to revoke key');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('API Key copied to clipboard!');
  };

  return (
    <div className="space-y-6">
      {/* Generated key alert dialog */}
      {createdKey && (
        <div className="bg-amber-50 rounded-2xl p-5 border border-amber-300 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            Please copy your secret key now. You will not be able to see it again!
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={createdKey}
              className="input font-mono text-xs flex-1 bg-white border-amber-300 text-slate-900 font-bold selection:bg-amber-200"
            />
            <button
              onClick={() => copyToClipboard(createdKey)}
              className="btn-primary flex items-center gap-1.5 text-xs py-2 px-3 shadow-xs"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <button
              onClick={() => setCreatedKey(null)}
              className="btn-secondary text-xs text-slate-700 hover:text-slate-900"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Create Key Form */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs">
        <h2 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
          <Key className="w-5 h-5 text-brand-600" /> Generate New API Key
        </h2>
        <p className="text-slate-600 text-xs mb-4 font-medium">
          Authenticate programmatic document conversions and RAG ingestion using your personal API key.
        </p>

        {!hasApiAccess ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <Lock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">REST API Access Restricted</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  According to our Plan Comparison, REST API access and API Key generation require a <strong>Pro</strong>, <strong>Business</strong>, or <strong>Enterprise</strong> plan.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/subscription"
              className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold whitespace-nowrap shadow-xs transition-colors"
            >
              Upgrade to Pro (₹499) →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3 max-w-xl">
            <input
              type="text"
              className="input flex-1 text-sm bg-white border-slate-200 text-slate-900"
              placeholder="Key Name (e.g. Production Backend, CLI Script)"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              required
              id="input-api-key-name"
            />
            <button
              type="submit"
              disabled={isCreating}
              className="btn-primary text-sm py-2.5 px-5 shadow-xs cursor-pointer flex items-center justify-center gap-2"
              id="btn-create-api-key"
            >
              {isCreating ? 'Generating...' : 'Create Secret Key'}
            </button>
          </form>
        )}
      </div>

      {/* Existing Keys Table */}
      <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">Active API Keys</h3>
          <span className="text-xs text-slate-500 font-medium">{keys?.length || 0} keys active</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-500 text-sm font-medium">Loading keys...</div>
        ) : keys?.length ? (
          <table className="data-table text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 font-bold">
                <th>Key Name</th>
                <th>Prefix</th>
                <th>Rate Limit</th>
                <th>Created</th>
                <th>Last Used</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {keys.map((k) => (
                <tr key={k.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="font-bold text-slate-900 text-xs">{k.name}</td>
                  <td className="font-mono text-xs text-brand-700 font-semibold">{k.key_prefix}</td>
                  <td className="text-xs text-slate-600 font-medium">{k.rate_limit_per_min} req/min</td>
                  <td className="text-xs text-slate-500 font-medium">
                    {k.created_at ? new Date(k.created_at).toLocaleDateString() : '—'}
                  </td>
                  <td className="text-xs text-slate-500 font-medium">
                    {k.last_used_at ? new Date(k.last_used_at).toLocaleDateString() : 'Never'}
                  </td>
                  <td>
                    <button
                      onClick={() => handleRevoke(k.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 transition-colors rounded-lg hover:bg-red-50"
                      title="Revoke Key"
                      id={`revoke-${k.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center text-slate-500 text-sm font-medium">
            No API keys created yet. Generate a key above to start using the developer API.
          </div>
        )}
      </div>
    </div>
  );
};

// ─── 4. Preferences Settings Tab ──────────────────────────────────────────────

const PreferencesSettingsTab: React.FC = () => {
  const [notifyJobComplete, setNotifyJobComplete] = useState(true);
  const [notifyWeeklyReport, setNotifyWeeklyReport] = useState(false);
  const [notifySecurity, setNotifySecurity] = useState(true);
  const [autoDownload, setAutoDownload] = useState(true);

  const savePrefs = () => {
    localStorage.setItem(
      'docuflow-user-prefs',
      JSON.stringify({
        notifyJobComplete,
        notifyWeeklyReport,
        notifySecurity,
        autoDownload,
      })
    );
    toast.success('Preferences saved');
  };

  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 shadow-xs">
      <div className="pb-4 border-b border-slate-100">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Bell className="w-5 h-5 text-brand-600" /> Notifications & App Preferences
        </h2>
        <p className="text-slate-600 text-xs mt-1 font-medium">
          Customize email alerts and conversion download preferences.
        </p>
      </div>

      <div className="space-y-4 max-w-2xl">
        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <p className="text-sm font-bold text-slate-900">Conversion Completion Alerts</p>
            <p className="text-xs text-slate-600 font-medium">Receive email notification when large batch conversions finish.</p>
          </div>
          <input
            type="checkbox"
            checked={notifyJobComplete}
            onChange={(e) => setNotifyJobComplete(e.target.checked)}
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <p className="text-sm font-bold text-slate-900">Weekly Usage Digest</p>
            <p className="text-xs text-slate-600 font-medium">Receive a weekly summary of conversion quotas and AI tool usage.</p>
          </div>
          <input
            type="checkbox"
            checked={notifyWeeklyReport}
            onChange={(e) => setNotifyWeeklyReport(e.target.checked)}
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <p className="text-sm font-bold text-slate-900">Security & Login Alerts</p>
            <p className="text-xs text-slate-600 font-medium">Receive instant alerts when a login occurs from a new IP or device.</p>
          </div>
          <input
            type="checkbox"
            checked={notifySecurity}
            onChange={(e) => setNotifySecurity(e.target.checked)}
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <p className="text-sm font-bold text-slate-900">Automatic File Download</p>
            <p className="text-xs text-slate-600 font-medium">Trigger automatic browser download when document conversions finish processing.</p>
          </div>
          <input
            type="checkbox"
            checked={autoDownload}
            onChange={(e) => setAutoDownload(e.target.checked)}
            className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
          />
        </div>

        <div className="pt-2">
          <button
            onClick={savePrefs}
            className="btn-primary flex items-center gap-2 text-sm px-5 py-2.5 shadow-md shadow-brand-500/20"
            id="save-preferences-btn"
          >
            <Save className="w-4 h-4" /> Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
};
