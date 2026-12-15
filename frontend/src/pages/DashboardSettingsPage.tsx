// ConvertXAI — Dashboard Settings Page
import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  User as UserIcon, Lock, Key, Bell, Shield, Copy, Trash2,
  Eye, EyeOff, Save, CheckCircle2, AlertCircle, Camera, Upload, RotateCcw,
  Download, ShieldCheck, ShieldOff
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { formatApiError } from '@/utils/errorHandler';
import { setAnalyticsConsentLevel, withdrawAnalyticsConsent } from '@/utils/analytics';

type SettingsTab = 'profile' | 'security' | 'api-keys' | 'preferences' | 'privacy';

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
    <div className="space-y-6 animate-fade-in w-full">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">Account Settings</h1>
        <p className="text-slate-600 dark:text-slate-400 text-sm mt-1 font-medium">
          Manage your profile identity, security credentials, developer API access, and preferences.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 overflow-x-auto pb-1 no-scrollbar min-w-0">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'profile'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 rounded-t-xl'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-t-xl'
          }`}
          id="tab-profile"
        >
          <UserIcon className="w-4 h-4" /> Profile
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap shrink-0 ${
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
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap shrink-0 ${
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
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'preferences'
              ? 'border-brand-600 text-brand-600 bg-brand-50 rounded-t-xl'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-t-xl'
          }`}
          id="tab-preferences"
        >
          <Bell className="w-4 h-4" /> Preferences
        </button>
        <button
          onClick={() => setActiveTab('privacy')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all whitespace-nowrap shrink-0 ${
            activeTab === 'privacy'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 rounded-t-xl'
              : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-t-xl'
          }`}
          id="tab-privacy"
        >
          <ShieldCheck className="w-4 h-4" /> Privacy &amp; DPDP Rights
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'profile' && <ProfileSettingsTab />}
      {activeTab === 'security' && <SecuritySettingsTab />}
      {activeTab === 'api-keys' && <ApiKeysSettingsTab />}
      {activeTab === 'preferences' && <PreferencesSettingsTab />}
      {activeTab === 'privacy' && <PrivacyAndDpdpTab />}
    </div>
  );
};

// ─── 1. Profile Settings Tab ──────────────────────────────────────────────────

const AVATAR_PRESETS = [
  { id: 'preset-2', label: 'Slate Avatar', url: '/avatars/preset-2.svg' },
  { id: 'preset-3', label: 'Sky Avatar', url: '/avatars/preset-3.svg' },
  { id: 'preset-4', label: 'Emerald Avatar', url: '/avatars/preset-4.svg' },
  { id: 'preset-5', label: 'Amber Avatar', url: '/avatars/preset-5.svg' },
  { id: 'preset-6', label: 'Rose Avatar', url: '/avatars/preset-6.svg' },
];

const isAllowedAvatarUrl = (value: string): boolean => {
  const lower = value.toLowerCase();
  return (
    lower.startsWith('https://') ||
    /^\/avatars\/[a-zA-Z0-9_-]+\.(?:svg|png|jpg|jpeg|webp)$/i.test(value) ||
    /^\/api\/auth\/avatars\/[a-zA-Z0-9._-]+\.(?:png|jpg|jpeg|webp)$/i.test(value)
  );
};

const ProfileSettingsTab: React.FC = () => {
  const { user, setUser, accessToken } = useAuthStore();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Sync form inputs whenever Zustand user changes
  useEffect(() => {
    setFullName(user?.full_name || '');
    setUsername(user?.username || '');
    setAvatarUrl(user?.avatar_url || '');
    setAvatarPreviewError(false);
  }, [user?.full_name, user?.username, user?.avatar_url]);

  // Hydrate latest profile from server on mount when session is active
  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    apiClient
      .get('/auth/me')
      .then((res) => {
        if (active && res.data?.id) {
          setUser(res.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken, setUser]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);

    const trimmedUsername = username.trim();
    const trimmedName = fullName.trim();
    const trimmedAvatar = avatarUrl.trim();

    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(trimmedUsername)) {
      const msg = 'Username must be 3–50 characters (letters, numbers, underscores, dots, or hyphens).';
      setSaveFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }

    if (trimmedAvatar && !isAllowedAvatarUrl(trimmedAvatar)) {
      const msg = 'Avatar URL must start with https:// or use a chosen/uploaded avatar.';
      setSaveFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }

    setIsSaving(true);
    try {
      const { data } = await apiClient.patch('/auth/profile', {
        full_name: trimmedName,
        username: trimmedUsername,
        avatar_url: trimmedAvatar,
      });
      setUser(data);
      setFullName(data.full_name || '');
      setUsername(data.username || trimmedUsername);
      setAvatarUrl(data.avatar_url || '');
      setAvatarPreviewError(false);
      setSaveFeedback({
        type: 'success',
        message: 'Profile changes saved to your account.',
      });
      toast.success('Profile updated successfully!');
      useNotificationStore.getState().pushLocalNotification({
        title: 'Profile Updated',
        message: `Saved profile for ${data.full_name || data.username}.`,
        severity: 'success',
        event_type: 'auth.profile.updated',
        action_url: '/dashboard/settings',
      });
    } catch (err: unknown) {
      const message = formatApiError(err, 'Failed to update profile');
      setSaveFeedback({ type: 'error', message });
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveFeedback(null);

    if (file.size > 2 * 1024 * 1024) {
      const msg = 'Avatar image must be 2 MB or smaller.';
      setSaveFeedback({ type: 'error', message: msg });
      toast.error(msg);
      e.target.value = '';
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post('/auth/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setUser(data);
      setAvatarUrl(data.avatar_url || '');
      setAvatarPreviewError(false);
      setSaveFeedback({
        type: 'success',
        message: 'New avatar uploaded and saved to your account.',
      });
      toast.success('Profile avatar updated!');
      useNotificationStore.getState().pushLocalNotification({
        title: 'Avatar Updated',
        message: 'Your new profile avatar has been saved.',
        severity: 'success',
        event_type: 'auth.avatar.updated',
        action_url: '/dashboard/settings',
      });
    } catch (err: unknown) {
      const message = formatApiError(err, 'Failed to upload avatar image');
      setSaveFeedback({ type: 'error', message });
      toast.error(message);
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const displayName = fullName.trim() || user?.full_name || username.trim() || user?.username || 'Account User';
  const displayInitial = displayName.charAt(0).toUpperCase();
  const activeAvatar = avatarUrl.trim() || user?.avatar_url || '';

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div className="relative w-16 h-16 shrink-0">
          {activeAvatar && !avatarPreviewError ? (
            <img
              src={activeAvatar}
              alt={displayName}
              onError={() => setAvatarPreviewError(true)}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shadow-md"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold text-2xl shadow-md shadow-brand-500/20">
              {displayInitial}
            </div>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingAvatar}
            className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-brand-600 shadow-sm flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
            title="Upload new avatar photo"
            aria-label="Upload new avatar photo"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
            aria-label="Avatar file upload"
          />
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate">{displayName}</h2>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 font-medium truncate">
            @{username.trim() || user?.username}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="badge badge-info text-xs capitalize font-bold">{user?.plan || 'free'} Plan</span>
            <span className="badge badge-success text-xs capitalize font-bold">{user?.role || 'user'}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 max-w-xl">
        <div>
          <label htmlFor="input-full-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Full Name
          </label>
          <input
            type="text"
            className="input w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (saveFeedback) setSaveFeedback(null);
            }}
            placeholder="Your full name"
            maxLength={200}
            id="input-full-name"
          />
        </div>

        <div>
          <label htmlFor="input-username" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Username
          </label>
          <input
            type="text"
            className="input w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (saveFeedback) setSaveFeedback(null);
            }}
            placeholder="3-50 characters (letters, numbers, _ . -)"
            minLength={3}
            maxLength={50}
            required
            id="input-username"
          />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="input-avatar-url" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Avatar Image URL (Optional)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {isUploadingAvatar ? 'Uploading...' : 'Upload Photo'}
              </button>
              {avatarUrl.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarUrl('');
                    setAvatarPreviewError(false);
                    if (saveFeedback) setSaveFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Use Initials
                </button>
              )}
            </div>
          </div>

          <input
            type="text"
            className="input w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            value={avatarUrl}
            onChange={(e) => {
              setAvatarUrl(e.target.value);
              setAvatarPreviewError(false);
              if (saveFeedback) setSaveFeedback(null);
            }}
            placeholder="https://example.com/avatar.png"
            maxLength={500}
            id="input-avatar-url"
          />

          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Quick Avatar Choices (click to preview, then click Save Profile Changes — or Upload Photo above):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const selected = avatarUrl.trim() === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAvatarUrl(preset.url);
                      setAvatarPreviewError(false);
                      if (saveFeedback) setSaveFeedback(null);
                    }}
                    title={preset.label}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    className={`w-10 h-10 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      selected
                        ? 'border-brand-600 ring-2 ring-brand-500/30 scale-105'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-slate-500 dark:text-slate-400 text-xs font-medium">
            Leave empty to use your profile initials automatically.
          </p>
        </div>

        <div>
          <label htmlFor="input-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <input
              type="email"
              className="input w-full pr-24 bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 opacity-90 cursor-not-allowed"
              value={user?.email || ''}
              disabled
              id="input-email"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 font-medium">
            Email address is tied to your account and subscription login.
          </p>
        </div>

        {saveFeedback && (
          <div
            role="status"
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
              saveFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
            }`}
          >
            {saveFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{saveFeedback.message}</span>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="btn-primary inline-flex items-center gap-2 text-sm px-5 py-2.5 shadow-md shadow-brand-500/20 cursor-pointer disabled:opacity-60"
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
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-brand-600" /> Change Account Password
        </h2>
        <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 font-medium">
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
          <Key className="w-5 h-5 text-brand-600" /> Generate New API Key
        </h2>
        <p className="text-slate-600 dark:text-slate-400 text-xs mb-4 font-medium">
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

const readStoredPrefs = () => {
  try {
    const raw = localStorage.getItem('convertxai-user-prefs');
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore storage read errors
  }
  return {};
};

const PreferencesSettingsTab: React.FC = () => {
  const initialPrefs = readStoredPrefs();
  const [notifyJobComplete, setNotifyJobComplete] = useState(
    initialPrefs.notifyJobComplete ?? true
  );
  const [notifyWeeklyReport, setNotifyWeeklyReport] = useState(
    initialPrefs.notifyWeeklyReport ?? false
  );
  const [notifySecurity, setNotifySecurity] = useState(
    initialPrefs.notifySecurity ?? true
  );
  const [autoDownload, setAutoDownload] = useState(
    initialPrefs.autoDownload ?? true
  );

  const savePrefs = () => {
    localStorage.setItem(
      'convertxai-user-prefs',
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
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 space-y-6 border border-slate-200 dark:border-slate-800 shadow-xs">
      <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Bell className="w-5 h-5 text-brand-600" /> Notifications & App Preferences
        </h2>
        <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 font-medium">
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

// ─── 5. Privacy & DPDP Rights Tab ─────────────────────────────────────────────

const PrivacyAndDpdpTab: React.FC = () => {
  const { user, setUser, logout, accessToken } = useAuthStore();
  const navigate = useNavigate();

  const isMinor = Boolean(user?.is_minor_account);
  const [analyticsConsent, setAnalyticsConsent] = useState<boolean>(
    !isMinor && Boolean(user?.analytics_consent)
  );
  const [marketingConsent, setMarketingConsent] = useState<boolean>(
    !isMinor && Boolean(user?.marketing_consent)
  );
  const [aiProcessingConsent, setAiProcessingConsent] = useState<boolean>(
    user?.ai_processing_consent ?? true
  );
  const [cookieLevel, setCookieLevel] = useState<'all' | 'essential' | null>(() => {
    try {
      return localStorage.getItem('convertxai_cookie_consent') as 'all' | 'essential' | null;
    } catch {
      return null;
    }
  });
  const [savingConsent, setSavingConsent] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [privacyStatus, setPrivacyStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    apiClient
      .get('/user/consent')
      .then((res) => {
        if (!active || !res.data) return;
        const minorFlag = Boolean(res.data.is_minor_account);
        setAnalyticsConsent(!minorFlag && Boolean(res.data.analytics_consent));
        setMarketingConsent(!minorFlag && Boolean(res.data.marketing_consent));
        setAiProcessingConsent(
          typeof res.data.ai_processing_consent === 'boolean' ? res.data.ai_processing_consent : true
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    const syncCookie = () => {
      try {
        setCookieLevel(localStorage.getItem('convertxai_cookie_consent') as 'all' | 'essential' | null);
      } catch {}
    };
    window.addEventListener('convertxai_cookie_consent_changed', syncCookie);
    return () => window.removeEventListener('convertxai_cookie_consent_changed', syncCookie);
  }, []);

  const handleSaveConsent = async () => {
    setPrivacyStatus(null);
    setSavingConsent(true);
    const nextAnalytics = isMinor ? false : analyticsConsent;
    const nextMarketing = isMinor ? false : marketingConsent;

    try {
      const { data } = await apiClient.put('/user/consent', {
        analytics_consent: nextAnalytics,
        marketing_consent: nextMarketing,
        ai_processing_consent: aiProcessingConsent,
      });
      if (user) {
        setUser({
          ...user,
          analytics_consent: Boolean(data?.analytics_consent ?? nextAnalytics),
          marketing_consent: Boolean(data?.marketing_consent ?? nextMarketing),
          ai_processing_consent: Boolean(data?.ai_processing_consent ?? aiProcessingConsent),
        });
      }
      setAnalyticsConsentLevel(nextAnalytics ? 'all' : 'essential');
      setCookieLevel(nextAnalytics ? 'all' : 'essential');
      setPrivacyStatus({ type: 'success', message: 'DPDP consent preferences saved.' });
      toast.success('Consent preferences updated');
    } catch (err: any) {
      const msg = formatApiError(err, 'Failed to update consent preferences');
      setPrivacyStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSavingConsent(false);
    }
  };

  const handleWithdrawAllConsent = async () => {
    setPrivacyStatus(null);
    setWithdrawing(true);
    try {
      await apiClient.post('/user/withdraw-consent', {
        withdraw_analytics: true,
        withdraw_marketing: true,
        withdraw_ai_processing: true,
      });
      setAnalyticsConsent(false);
      setMarketingConsent(false);
      setAiProcessingConsent(false);
      withdrawAnalyticsConsent();
      setCookieLevel('essential');
      if (user) {
        setUser({
          ...user,
          analytics_consent: false,
          marketing_consent: false,
          ai_processing_consent: false,
        });
      }
      setPrivacyStatus({
        type: 'success',
        message: 'All optional consents have been withdrawn and analytics tracking disabled.',
      });
      toast.success('Optional consents withdrawn');
    } catch (err: any) {
      const msg = formatApiError(err, 'Failed to withdraw consent');
      setPrivacyStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    setPrivacyStatus(null);
    try {
      const { data } = await apiClient.get('/user/export-data');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `convertxai-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Personal data export downloaded');
    } catch (err: any) {
      const msg = formatApiError(err, 'Failed to export personal data');
      setPrivacyStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim().toUpperCase() !== 'DELETE MY ACCOUNT') {
      toast.error('Please type "DELETE MY ACCOUNT" exactly to confirm permanent erasure.');
      return;
    }

    setDeleting(true);
    setPrivacyStatus(null);
    try {
      await apiClient.post('/user/delete-account', {
        confirmation: deleteConfirm.trim(),
        reason: deleteReason.trim() || undefined,
      });
      withdrawAnalyticsConsent();
      try {
        localStorage.removeItem('convertxai-user-prefs');
        sessionStorage.clear();
      } catch {}
      logout();
      toast.success('Your account and personal data have been scheduled for permanent deletion.');
      navigate('/');
    } catch (err: any) {
      const msg = formatApiError(err, 'Account deletion failed');
      setPrivacyStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Consent & Withdrawal ("Permission Wapas") Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 space-y-5 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-600" /> Consent &amp; Tracking Controls (DPDP Act)
            </h2>
            <p className="text-slate-600 dark:text-slate-400 text-xs mt-1 font-medium">
              Review or withdraw your personal data consents anytime. Changes take effect immediately.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 self-start sm:self-auto whitespace-nowrap">
            {isMinor ? 'Under-18 Protected Account (Tracking Locked Off)' : '18+ Account Eligibility Verified'}
          </span>
        </div>

        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Optional Product Analytics &amp; Tracking</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                {isMinor
                  ? 'Strictly disabled by DPDP Act Section 9(3) for accounts under 18 years.'
                  : 'Off by default. Syncs with your browser cookie tracking preference.'}
              </p>
            </div>
            <input
              id="consent-analytics-toggle"
              type="checkbox"
              disabled={isMinor}
              checked={!isMinor && analyticsConsent}
              onChange={(e) => setAnalyticsConsent(e.target.checked)}
              className="w-4 h-4 accent-brand-600 rounded cursor-pointer disabled:opacity-50"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Optional Product Updates &amp; Digest Emails</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                {isMinor
                  ? 'Disabled for accounts under 18 years.'
                  : 'Receive occasional feature releases and plan usage digests.'}
              </p>
            </div>
            <input
              id="consent-marketing-toggle"
              type="checkbox"
              disabled={isMinor}
              checked={!isMinor && marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="w-4 h-4 accent-brand-600 rounded cursor-pointer disabled:opacity-50"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">AI Document Intelligence Processing</p>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                Allow requested documents to be processed by AI tools (never used to train models).
              </p>
            </div>
            <input
              id="consent-ai-toggle"
              type="checkbox"
              checked={aiProcessingConsent}
              onChange={(e) => setAiProcessingConsent(e.target.checked)}
              className="w-4 h-4 accent-brand-600 rounded cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-600 dark:text-slate-400">
            <span>
              Browser cookie setting:{' '}
              <strong className="text-slate-900 dark:text-white">
                {cookieLevel === 'all' ? 'All Cookies (Analytics On)' : 'Essential Only (Analytics Off)'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('convertxai_open_cookie_banner'))}
              className="text-brand-600 dark:text-brand-400 font-bold hover:underline cursor-pointer"
            >
              Open Cookie Banner
            </button>
          </div>

          {privacyStatus && (
            <div
              role="status"
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                privacyStatus.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
              }`}
            >
              {privacyStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{privacyStatus.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              id="save-consent-btn"
              onClick={handleSaveConsent}
              disabled={savingConsent}
              className="btn-primary inline-flex items-center gap-2 text-sm px-5 py-2.5 shadow-md shadow-brand-500/20 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingConsent ? 'Saving...' : 'Save Consent Preferences'}
            </button>

            <button
              type="button"
              id="withdraw-consent-btn"
              onClick={handleWithdrawAllConsent}
              disabled={withdrawing}
              className="btn-secondary inline-flex items-center gap-2 text-sm px-4 py-2.5 cursor-pointer disabled:opacity-60"
            >
              <ShieldOff className="w-4 h-4" />
              {withdrawing ? 'Withdrawing...' : 'Withdraw All Optional Consents'}
            </button>
          </div>
        </div>
      </div>

      {/* Data Portability (Export My Data) & Grievance Officer Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Download className="w-4 h-4 text-brand-600" /> Access &amp; Export My Data (DPDP Sec. 11)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Download a JSON summary of your account profile, consent records, and stored file metadata.
          </p>
          <button
            type="button"
            id="btn-export-data"
            onClick={handleExportData}
            disabled={exporting}
            className="btn-secondary inline-flex items-center gap-2 text-xs sm:text-sm px-4 py-2 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Preparing Export...' : 'Export My Data (JSON)'}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-brand-600" /> Grievance Officer Contact (DPDP Sec. 13)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Data Protection &amp; Grievance Officer ·{' '}
            <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 font-semibold hover:underline">
              grievance@ConvertXAI.com
            </a>
            <br />
            Ack within 48 hours · Resolution within 30 days · Escalation right to Data Protection Board of India.
          </p>
          <div className="flex flex-wrap gap-3 pt-1 text-xs">
            <Link to="/contact?subject=grievance" className="text-brand-600 font-bold hover:underline">
              Submit Privacy Grievance →
            </Link>
            <Link to="/privacy" className="text-slate-600 dark:text-slate-300 font-semibold hover:underline">
              Read DPDP Privacy Notice
            </Link>
          </div>
        </div>
      </div>

      {/* Permanent Account & Data Erasure (DPDP Section 12(3)) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-red-200 dark:border-red-900/60 shadow-xs space-y-4">
        <div className="pb-3 border-b border-red-100 dark:border-red-900/40">
          <h3 className="text-lg font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
            <Trash2 className="w-5 h-5" /> Delete Account &amp; Erase Personal Data
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Permanently erases your profile, uploaded files, student/career documents, API keys, and active sessions in compliance with DPDP Act Section 12(3). This action cannot be undone.
          </p>
        </div>

        <form onSubmit={handleDeleteAccount} className="space-y-3 max-w-xl">
          <div>
            <label htmlFor="input-delete-reason" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Optional Reason
            </label>
            <input
              id="input-delete-reason"
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g. No longer needed"
              className="input w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div>
            <label htmlFor="input-delete-confirm" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Type <span className="font-mono text-red-600">DELETE MY ACCOUNT</span> to confirm
            </label>
            <input
              id="input-delete-confirm"
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE MY ACCOUNT"
              className="input w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-sm font-mono"
            />
          </div>

          <button
            type="submit"
            id="btn-delete-account"
            disabled={deleting || deleteConfirm.trim().toUpperCase() !== 'DELETE MY ACCOUNT'}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
            {deleting ? 'Deleting Account...' : 'Delete My Account Permanently'}
          </button>
        </form>
      </div>
    </div>
  );
};
