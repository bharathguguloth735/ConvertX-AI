import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Loader2,
  LogIn,
  Mail,
  Shield,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

interface InvitePreview {
  id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  invited_email: string;
  role: string;
  inviter_name: string;
  status: 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired' | string;
  expires_at: string;
  created_at?: string;
}

export const WorkspaceInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();

  const token = (searchParams.get('token') || '').trim();
  const action = (searchParams.get('action') || '').trim().toLowerCase();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'accept' | 'decline' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchPreview = async () => {
      if (!token) {
        if (active) {
          setLoadError('This invitation link is missing a valid invite token.');
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const { data } = await apiClient.get<InvitePreview>('/workspaces/invites/preview', {
          params: { token },
        });
        if (active) {
          setPreview(data);
        }
      } catch (err: any) {
        if (active) {
          const detail =
            err?.response?.data?.detail ||
            'This workspace invitation could not be found or is no longer valid.';
          setLoadError(detail);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchPreview();
    return () => {
      active = false;
    };
  }, [token]);

  const currentInvitePath = `/workspace/invite?token=${encodeURIComponent(token)}&action=${encodeURIComponent(
    action === 'decline' ? 'decline' : 'accept'
  )}`;
  const loginRedirectUrl = `/login?redirect=${encodeURIComponent(currentInvitePath)}`;
  const registerRedirectUrl = `/register?redirect=${encodeURIComponent(currentInvitePath)}`;

  const handleAccept = async () => {
    if (!token) return;
    if (!isAuthenticated) {
      navigate(loginRedirectUrl);
      return;
    }

    setSubmitting('accept');
    setActionError(null);
    try {
      const { data } = await apiClient.post('/workspaces/invites/accept', {
        invite_token: token,
      });
      const msg = data?.message || `You joined ${preview?.workspace_name || 'the workspace'}!`;
      setResultMessage(msg);
      setPreview((prev) => (prev ? { ...prev, status: 'accepted' } : prev));
      toast.success(msg);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Failed to accept workspace invitation.';
      setActionError(detail);
      toast.error(detail);
    } finally {
      setSubmitting(null);
    }
  };

  const handleDecline = async () => {
    if (!token) return;
    setSubmitting('decline');
    setActionError(null);
    try {
      const { data } = await apiClient.post('/workspaces/invites/decline', {
        invite_token: token,
      });
      const msg = data?.message || 'You have marked this invitation as Not Interested.';
      setResultMessage(msg);
      setPreview((prev) => (prev ? { ...prev, status: 'declined' } : prev));
      toast.success(msg);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Failed to decline workspace invitation.';
      setActionError(detail);
      toast.error(detail);
    } finally {
      setSubmitting(null);
    }
  };

  const emailMismatch =
    Boolean(isAuthenticated && user?.email && preview?.invited_email) &&
    user!.email.toLowerCase() !== preview!.invited_email.toLowerCase();

  const statusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800';
      case 'accepted':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
      case 'declined':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
      default:
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-xl mb-4 flex items-center justify-between gap-3">
        <Link
          to={isAuthenticated ? '/dashboard/workspace' : '/'}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {isAuthenticated ? 'Go to Team Workspace' : 'Back to Home'}
        </Link>

        <Link to="/" className="inline-flex items-center gap-2">
          <img src="/logo.png" alt="ConvertXAI Logo" className="w-6 h-6 object-contain" />
          <span className="font-black text-sm tracking-tight text-slate-900 dark:text-white">
            ConvertXAI <span className="text-rose-600">AI</span>
          </span>
        </Link>
      </div>

      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-indigo-600 via-violet-600 to-rose-500" />

        <div className="p-5 sm:p-8">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Loading workspace invitation...
              </p>
            </div>
          ) : loadError || !preview ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="space-y-1">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  Invitation Unavailable
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {loadError || 'We could not load this workspace invitation.'}
                </p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  to="/"
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Return Home
                </Link>
                {isAuthenticated && (
                  <Link
                    to="/dashboard/workspace"
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    Open Team Workspace
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Team Workspace Invitation
                    </p>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white truncate">
                      {preview.workspace_name}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Invited by <span className="font-semibold text-slate-800 dark:text-slate-200">{preview.inviter_name}</span>
                    </p>
                  </div>
                </div>
                <span
                  className={`self-start px-2.5 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wide shrink-0 ${statusBadge(
                    preview.status
                  )}`}
                >
                  {preview.status}
                </span>
              </div>

              {/* Invitation Metadata Card */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Invited Email
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {preview.invited_email}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Assigned Role
                    </div>
                    <div className="font-bold uppercase text-indigo-600 dark:text-indigo-400">
                      {preview.role}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Workspace
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {preview.workspace_name}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <CalendarClock className="w-4 h-4 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Expires On
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {new Date(preview.expires_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Hints from URL query (?action=decline|accept) */}
              {preview.status === 'pending' && action === 'decline' && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                  <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    You selected <strong>Not Interested</strong>. Click <strong>Not Interested</strong> below to
                    confirm declining this workspace invitation (no sign-in required).
                  </span>
                </div>
              )}

              {actionError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Pending Actions */}
              {preview.status === 'pending' ? (
                <div className="space-y-4">
                  {isAuthenticated ? (
                    <>
                      {emailMismatch && (
                        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
                          <p>
                            You are currently signed in as <strong>{user?.email}</strong>, whereas this invitation
                            was addressed to <strong>{preview.invited_email}</strong>.
                          </p>
                          <Link
                            to={loginRedirectUrl}
                            className="inline-flex items-center gap-1.5 font-bold underline hover:no-underline"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Switch account to {preview.invited_email}
                          </Link>
                        </div>
                      )}

                      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                        <button
                          type="button"
                          onClick={handleDecline}
                          disabled={submitting !== null}
                          className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold transition-colors disabled:opacity-60 ${
                            action === 'decline'
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-950/40'
                          }`}
                        >
                          {submitting === 'decline' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          Not Interested
                        </button>

                        <button
                          type="button"
                          onClick={handleAccept}
                          disabled={submitting !== null}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
                        >
                          {submitting === 'accept' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Accept Invitation
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        Sign in or create a ConvertXAI account with <strong>{preview.invited_email}</strong> to accept
                        this invitation and enter the workspace. Or mark Not Interested right away without logging in.
                      </p>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <Link
                          to={loginRedirectUrl}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition-colors text-center"
                        >
                          <LogIn className="w-4 h-4" />
                          Sign In to Accept
                        </Link>
                        <Link
                          to={registerRedirectUrl}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs sm:text-sm font-bold transition-colors text-center"
                        >
                          <UserPlus className="w-4 h-4" />
                          Create Account
                        </Link>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={handleDecline}
                          disabled={submitting !== null}
                          className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors disabled:opacity-60 ${
                            action === 'decline'
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:hover:bg-rose-950/40'
                          }`}
                        >
                          {submitting === 'decline' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          Not Interested
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : preview.status === 'accepted' ? (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                        Invitation Accepted
                      </h2>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                        {resultMessage || `You are now a member of ${preview.workspace_name}.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <Link
                      to={isAuthenticated ? '/dashboard/workspace' : loginRedirectUrl}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors"
                    >
                      Open Team Workspace
                    </Link>
                  </div>
                </div>
              ) : preview.status === 'declined' ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <XCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                        Marked Not Interested
                      </h2>
                      <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                        {resultMessage ||
                          `You declined the invitation to ${preview.workspace_name}. The workspace owner has been notified and the reserved seat was released.`}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/'}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors"
                  >
                    {isAuthenticated ? 'Go to Dashboard' : 'Back to Home'}
                  </Link>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200 capitalize">
                        Invitation {preview.status}
                      </h2>
                      <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                        This invitation is {preview.status} and can no longer be accepted. Please ask{' '}
                        {preview.inviter_name} to send a fresh invitation if needed.
                      </p>
                    </div>
                  </div>
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/'}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-700 text-xs font-bold text-rose-900 dark:text-rose-200 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition-colors"
                  >
                    {isAuthenticated ? 'Go to Dashboard' : 'Back to Home'}
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkspaceInvitePage;
