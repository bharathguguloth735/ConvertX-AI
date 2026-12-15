import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Plus,
  Mail,
  UserCheck,
  Trash2,
  Stamp,
  Copy,
  Building2,
  Crown,
  Loader2,
  RefreshCw,
  X,
  ExternalLink,
  Radio,
  MessageSquare,
  Send,
  Activity,
  CircleDot,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { sanitizeEmailStatusMessage } from '@/utils/formatters';
import toast from 'react-hot-toast';
import { Link, useSearchParams } from 'react-router-dom';

interface WorkspaceMember {
  id: string;
  user_id: string;
  email: string;
  name: string;
  avatar_url?: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  status: string;
  joined_at: string;
  is_self: boolean;
}

interface WorkspaceInvite {
  id: string;
  email: string;
  role: string;
  status: string;
  expires_at: string;
  created_at: string;
  token?: string;
  accept_url?: string;
  decline_url?: string;
}

interface ReceivedInvite {
  id: string;
  invite_token: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  invited_email: string;
  role: string;
  inviter_name: string;
  status: string;
  expires_at: string;
  created_at?: string;
}

interface WorkspaceData {
  id: string;
  name: string;
  slug: string;
  plan: string;
  max_seats: number;
  used_seats: number;
  pending_invites_count: number;
  available_seats: number;
  brand_watermark_text?: string;
  brand_watermark_enabled: boolean;
  current_user_role: string;
  is_owner: boolean;
  can_manage: boolean;
}

export const WorkspacePage: React.FC = () => {
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlInviteToken = (searchParams.get('token') || '').trim();
  const urlInviteAction = (searchParams.get('action') || '').trim().toLowerCase();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [workspacesList, setWorkspacesList] = useState<any[]>([]);
  const [receivedInvites, setReceivedInvites] = useState<ReceivedInvite[]>([]);
  const [urlInvitePreview, setUrlInvitePreview] = useState<ReceivedInvite | null>(null);
  const [urlInviteError, setUrlInviteError] = useState<string | null>(null);
  const [urlInviteLoading, setUrlInviteLoading] = useState(false);
  const [processingInviteToken, setProcessingInviteToken] = useState<string | null>(null);
  const [pendingInviteActionId, setPendingInviteActionId] = useState<string | null>(null);

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member' | 'viewer'>('member');
  const [inviting, setInviting] = useState(false);
  const [lastGeneratedInviteToken, setLastGeneratedInviteToken] = useState<string | null>(null);
  const [lastGeneratedInviteMeta, setLastGeneratedInviteMeta] = useState<{
    emailSent?: boolean;
    emailError?: string | null;
    acceptUrl?: string;
    declineUrl?: string;
    message?: string;
  } | null>(null);

  // Settings state
  const [brandText, setBrandText] = useState('');
  const [brandEnabled, setBrandEnabled] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Create Workspace state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);

  // Real-Time Collaboration Presence, Comments, and Activity State
  const [activeCollaborators, setActiveCollaborators] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [myPresenceStatus, setMyPresenceStatus] = useState<'viewing' | 'editing' | 'reviewing'>('viewing');
  const collabWsRef = React.useRef<WebSocket | null>(null);

  const fetchWorkspaces = async () => {
    try {
      setLoading(true);
      const { data } = await apiClient.get('/workspaces');
      setWorkspacesList(data.workspaces || []);

      if (data.workspaces && data.workspaces.length > 0) {
        await selectWorkspace(data.workspaces[0].id);
      } else {
        setWorkspace(null);
        setMembers([]);
        setInvites([]);
      }
    } catch (err: any) {
      console.error('Failed to load workspaces:', err);
      toast.error('Unable to load team workspaces');
    } finally {
      setLoading(false);
    }
  };

  const selectWorkspace = async (workspaceId: string) => {
    try {
      const { data } = await apiClient.get(`/workspaces/${workspaceId}`);
      setWorkspace(data.workspace);
      setMembers(data.members || []);
      setInvites(data.invites || []);
      setBrandText(data.workspace.brand_watermark_text || '');
      setBrandEnabled(data.workspace.brand_watermark_enabled || false);
    } catch (err: any) {
      toast.error('Failed to fetch workspace details');
    }
  };

  const fetchReceivedInvites = async () => {
    try {
      const { data } = await apiClient.get('/workspaces/invites/mine');
      setReceivedInvites(Array.isArray(data?.items) ? data.items : []);
    } catch {
      setReceivedInvites([]);
    }
  };

  useEffect(() => {
    fetchWorkspaces();
    fetchReceivedInvites();
  }, []);

  useEffect(() => {
    if (!urlInviteToken) {
      setUrlInvitePreview(null);
      setUrlInviteError(null);
      return;
    }
    let active = true;
    const loadUrlInvite = async () => {
      setUrlInviteLoading(true);
      setUrlInviteError(null);
      try {
        const { data } = await apiClient.get('/workspaces/invites/preview', {
          params: { token: urlInviteToken },
        });
        if (active && data?.workspace_id) {
          setUrlInvitePreview({
            ...data,
            invite_token: urlInviteToken,
          });
        }
      } catch (err: any) {
        if (active) {
          setUrlInviteError(err?.response?.data?.detail || 'Invitation link is invalid or expired.');
          setUrlInvitePreview(null);
        }
      } finally {
        if (active) {
          setUrlInviteLoading(false);
        }
      }
    };
    loadUrlInvite();
    return () => {
      active = false;
    };
  }, [urlInviteToken]);

  const loadCollaborationData = async (workspaceId: string) => {
    await Promise.allSettled([
      apiClient.get(`/workspaces/${workspaceId}/presence`).then((res) => {
        if (res.data?.active_collaborators) setActiveCollaborators(res.data.active_collaborators);
      }),
      apiClient.get(`/workspaces/${workspaceId}/activity`).then((res) => {
        if (res.data?.activities) setActivities(res.data.activities);
      }),
      apiClient.get(`/workspaces/${workspaceId}/comments`).then((res) => {
        if (res.data?.comments) setComments(res.data.comments);
      }),
    ]);
  };

  const handleRefreshWorkspace = async () => {
    setRefreshing(true);
    try {
      const currentId = workspace?.id;
      const [wsRes] = await Promise.all([
        apiClient.get('/workspaces'),
        fetchReceivedInvites(),
      ]);
      const list = wsRes.data?.workspaces || [];
      setWorkspacesList(list);

      if (list.length > 0) {
        const targetId =
          currentId && list.some((w: any) => w.id === currentId)
            ? currentId
            : list[0].id;
        await Promise.all([
          selectWorkspace(targetId),
          loadCollaborationData(targetId),
        ]);
      } else {
        setWorkspace(null);
        setMembers([]);
        setInvites([]);
      }
      toast.success('Workspace refreshed');
    } catch (err) {
      console.error('Failed to refresh workspaces:', err);
      toast.error('Unable to refresh workspace data');
    } finally {
      setRefreshing(false);
    }
  };

  // Real-Time WebSocket Channel for Live Collaboration
  useEffect(() => {
    if (!workspace?.id) return;

    let ws: WebSocket | null = null;
    let pingInterval: any = null;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const clientName = user?.email?.split('@')[0] || 'Team Collaborator';
      ws = new WebSocket(`${protocol}//${host}/api/workspaces/${workspace.id}/ws?client_name=${encodeURIComponent(clientName)}`);
      collabWsRef.current = ws;

      ws.onopen = () => {
        pingInterval = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ action: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'init') {
            if (data.collaborators) setActiveCollaborators(data.collaborators);
            if (data.recent_activities) setActivities(data.recent_activities);
            if (data.recent_comments) setComments(data.recent_comments);
          } else if (data.type === 'presence_join') {
            setActiveCollaborators((prev) => {
              const filtered = prev.filter((c) => c.user_id !== data.collaborator.user_id);
              return [...filtered, data.collaborator];
            });
            setActivities((prev) => [
              {
                id: String(Date.now()),
                type: 'presence_join',
                description: `${data.collaborator.name} joined session`,
                timestamp: new Date().toISOString(),
              },
              ...prev,
            ]);
          } else if (data.type === 'presence_status') {
            setActiveCollaborators((prev) =>
              prev.map((c) =>
                c.user_id === data.user_id
                  ? { ...c, status: data.status, active_document: data.active_document ?? c.active_document }
                  : c,
              ),
            );
          } else if (data.type === 'presence_leave') {
            setActiveCollaborators((prev) => prev.filter((c) => c.user_id !== data.user_id));
          } else if (data.type === 'comment_added') {
            setComments((prev) => [data.comment, ...prev]);
          } else if (data.type === 'activity_created') {
            setActivities((prev) => [data.activity, ...prev]);
          }
        } catch {}
      };
    } catch (e) {
      console.warn('Real-time WS connection note:', e);
    }

    // Fallback load
    loadCollaborationData(workspace.id);

    return () => {
      if (pingInterval) clearInterval(pingInterval);
      collabWsRef.current = null;
      if (ws) ws.close();
    };
  }, [workspace?.id, user]);

  const handlePresenceStatusChange = (nextStatus: 'viewing' | 'editing' | 'reviewing') => {
    setMyPresenceStatus(nextStatus);
    if (collabWsRef.current && collabWsRef.current.readyState === WebSocket.OPEN) {
      collabWsRef.current.send(
        JSON.stringify({
          action: 'status_update',
          status: nextStatus,
          active_document: nextStatus === 'editing' ? workspace?.name || 'Workspace Document' : null,
        }),
      );
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !newCommentText.trim()) return;
    setIsPostingComment(true);
    try {
      const { data } = await apiClient.post(`/workspaces/${workspace.id}/comments`, {
        content: newCommentText.trim(),
        target_name: 'Workspace Document',
      });
      if (data.comment) {
        setComments((prev) => [data.comment, ...prev]);
        setNewCommentText('');
        toast.success('Collaborative note posted!');
      }
    } catch {
      toast.error('Failed to post note');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    setCreatingTeam(true);
    try {
      const { data } = await apiClient.post('/workspaces', {
        name: newTeamName.trim(),
      });
      toast.success(data.message || 'Workspace created successfully!');
      setIsCreateOpen(false);
      setNewTeamName('');
      await fetchWorkspaces();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to create workspace');
    } finally {
      setCreatingTeam(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      const { data } = await apiClient.post(`/workspaces/${workspace.id}/invites`, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setLastGeneratedInviteMeta({
        emailSent: data.email_sent,
        emailError: data.email_error,
        acceptUrl: data.accept_url,
        declineUrl: data.decline_url,
        message: data.message,
      });
      if (data.email_sent === false) {
        toast.error('Invitation saved, but email sending failed. We regret the inconvenience — you can share the invite link below.');
      } else {
        toast.success(`Email sent successfully! Invitation delivered to ${inviteEmail.trim()}`);
      }
      if (data.invite?.token) {
        setLastGeneratedInviteToken(data.invite.token);
      } else {
        setIsInviteOpen(false);
      }
      setInviteEmail('');
      await selectWorkspace(workspace.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to send invite');
    } finally {
      setInviting(false);
    }
  };

  const clearUrlInviteParams = () => {
    if (searchParams.has('token') || searchParams.has('action')) {
      const next = new URLSearchParams(searchParams);
      next.delete('token');
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  };

  const handleAcceptInviteToken = async (inviteToken: string) => {
    if (!inviteToken) return;
    setProcessingInviteToken(inviteToken);
    try {
      const { data } = await apiClient.post('/workspaces/invites/accept', {
        invite_token: inviteToken,
      });
      toast.success(data?.message || 'Workspace invitation accepted!');
      setReceivedInvites((prev) => prev.filter((item) => item.invite_token !== inviteToken));
      if (urlInviteToken === inviteToken) {
        setUrlInvitePreview((prev) => (prev ? { ...prev, status: 'accepted' } : null));
        clearUrlInviteParams();
      }
      await fetchWorkspaces();
      if (data?.workspace_id) {
        await selectWorkspace(data.workspace_id);
      }
      await fetchReceivedInvites();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to accept invitation');
    } finally {
      setProcessingInviteToken(null);
    }
  };

  const handleDeclineInviteToken = async (inviteToken: string) => {
    if (!inviteToken) return;
    setProcessingInviteToken(inviteToken);
    try {
      const { data } = await apiClient.post('/workspaces/invites/decline', {
        invite_token: inviteToken,
      });
      toast.success(data?.message || 'Marked invitation as Not Interested');
      setReceivedInvites((prev) => prev.filter((item) => item.invite_token !== inviteToken));
      if (urlInviteToken === inviteToken) {
        setUrlInvitePreview((prev) => (prev ? { ...prev, status: 'declined' } : null));
        clearUrlInviteParams();
      }
      await fetchReceivedInvites();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to decline invitation');
    } finally {
      setProcessingInviteToken(null);
    }
  };

  const handleResendInvite = async (inviteId: string) => {
    if (!workspace) return;
    setPendingInviteActionId(inviteId);
    try {
      const { data } = await apiClient.post(`/workspaces/${workspace.id}/invites/${inviteId}/resend`);
      if (data?.email_sent === false) {
        toast.error(sanitizeEmailStatusMessage(data.email_error || data.message));
      } else {
        toast.success('Email sent successfully! Invitation resent.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to resend invitation');
    } finally {
      setPendingInviteActionId(null);
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    if (!workspace) return;
    setPendingInviteActionId(inviteId);
    try {
      const { data } = await apiClient.delete(`/workspaces/${workspace.id}/invites/${inviteId}`);
      toast.success(data?.message || 'Invitation cancelled and seat released');
      await selectWorkspace(workspace.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to cancel invitation');
    } finally {
      setPendingInviteActionId(null);
    }
  };

  const handleRoleChange = async (memberId: string, newRole: string) => {
    if (!workspace) return;
    try {
      await apiClient.patch(`/workspaces/${workspace.id}/members/${memberId}`, {
        role: newRole,
      });
      toast.success(`Role updated to ${newRole}`);
      await selectWorkspace(workspace.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update member role');
    }
  };

  const handleRemoveMember = async (memberId: string, memberName: string) => {
    if (!workspace) return;
    if (!window.confirm(`Are you sure you want to remove ${memberName} from this workspace?`)) return;
    try {
      await apiClient.delete(`/workspaces/${workspace.id}/members/${memberId}`);
      toast.success('Member removed and seat reclaimed');
      await selectWorkspace(workspace.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to remove member');
    }
  };

  const handleSaveBrandSettings = async () => {
    if (!workspace) return;
    setSavingSettings(true);
    try {
      await apiClient.patch(`/workspaces/${workspace.id}`, {
        brand_watermark_text: brandText,
        brand_watermark_enabled: brandEnabled,
      });
      toast.success('Brand watermark settings saved successfully');
      await selectWorkspace(workspace.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  const usedPercentage = workspace
    ? Math.min(100, Math.round(((workspace.used_seats + workspace.pending_invites_count) / workspace.max_seats) * 100))
    : 0;

  return (
    <div className="space-y-5 sm:space-y-8 w-full">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Team Workspaces
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Collaborate with multi-tenant seat licensing, role-based controls, and centralized brand watermarks.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 self-start md:self-center">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm border border-slate-200 shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-brand-600 shrink-0" />
            <span>New Workspace</span>
          </button>
          <button
            type="button"
            onClick={handleRefreshWorkspace}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200 shadow-2xs transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            title="Refresh workspace data"
            aria-label="Refresh workspace data"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing || loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* URL Token Preview Card (/dashboard/workspace?token=...) */}
      {(urlInviteLoading || urlInvitePreview || urlInviteError) && (
        <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs p-5 space-y-3">
          {urlInviteLoading ? (
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Checking workspace invitation...</span>
            </div>
          ) : urlInviteError ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-700">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{urlInviteError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUrlInviteError(null);
                  clearUrlInviteParams();
                }}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Dismiss
              </button>
            </div>
          ) : urlInvitePreview ? (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Workspace Invitation
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {urlInvitePreview.role}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  Join {urlInvitePreview.workspace_name}
                </h2>
                <p className="text-xs text-slate-600">
                  Invited by <strong>{urlInvitePreview.inviter_name}</strong> for{' '}
                  <strong>{urlInvitePreview.invited_email}</strong> · Status:{' '}
                  <strong className="capitalize">{urlInvitePreview.status}</strong>
                </p>
              </div>

              {urlInvitePreview.status === 'pending' ? (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDeclineInviteToken(urlInvitePreview.invite_token)}
                    disabled={processingInviteToken === urlInvitePreview.invite_token}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      urlInviteAction === 'decline'
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Not Interested
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAcceptInviteToken(urlInvitePreview.invite_token)}
                    disabled={processingInviteToken === urlInvitePreview.invite_token}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {processingInviteToken === urlInvitePreview.invite_token ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Accept Invitation
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInvitePreview(null);
                    clearUrlInviteParams();
                  }}
                  className="self-start md:self-auto px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Pending Invitations Received by Current User */}
      {receivedInvites.length > 0 && (
        <div className="bg-white rounded-2xl border border-indigo-200/90 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-indigo-100 bg-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Invitations For You</h2>
              <p className="text-xs text-slate-600 font-medium">
                You have pending workspace invitations addressed to your account email.
              </p>
            </div>
            <span className="self-start sm:self-auto text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
              {receivedInvites.length} Pending
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {receivedInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 truncate">
                      {inv.workspace_name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {inv.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Invited by <span className="font-semibold text-slate-700">{inv.inviter_name}</span> · Expires{' '}
                    {new Date(inv.expires_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDeclineInviteToken(inv.invite_token)}
                    disabled={processingInviteToken === inv.invite_token}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Not Interested
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAcceptInviteToken(inv.invite_token)}
                    disabled={processingInviteToken === inv.invite_token}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {processingInviteToken === inv.invite_token ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Accept Invitation
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
          <p className="text-sm font-semibold">Loading team workspace data...</p>
        </div>
      ) : !workspace ? (
        /* Empty State */
        <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">No Active Workspaces Found</h2>
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Create an enterprise team workspace to invite your colleagues, share documents in a private vault, and apply centralized brand watermarks.
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Your First Workspace</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          {/* Main Column: Seat Metrics & Members Table */}
          <div className="lg:col-span-2 space-y-4 sm:space-y-6">
            {/* Live Real-Time Collaboration Presence Strip */}
            <div className="bg-white text-slate-900 rounded-2xl p-3.5 sm:p-5 shadow-xs border border-slate-200/90">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-2.5 sm:mb-3">
                <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <Radio className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
                      Live Team Collaboration Hub
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 sm:px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
                    {activeCollaborators.length > 0 ? `${activeCollaborators.length} Online Now` : '1 Online Now'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['viewing', 'editing', 'reviewing'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handlePresenceStatusChange(mode)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                        myPresenceStatus === mode
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Collaborator Avatars */}
              <div className="flex flex-wrap items-center gap-2">
                {(activeCollaborators.length > 0
                  ? activeCollaborators
                  : [{ user_id: 'self', name: user?.email?.split('@')[0] || 'You', status: myPresenceStatus }]
                ).map((collab: any, i: number) => (
                  <div
                    key={collab.user_id || i}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs max-w-full min-w-0"
                  >
                    {/* Green dot removed per user requirement */}
                    <span className="font-semibold text-slate-800 truncate">{collab.name}</span>
                    <span className="text-[10px] text-slate-500 shrink-0 whitespace-nowrap">
                      ({collab.status || 'viewing'}
                      {collab.active_document ? ` · ${collab.active_document}` : ''})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Workspace Overview & Seat Capacity Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4 sm:mb-5">
                <div>
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-900">{workspace.name}</h2>
                    <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                      {workspace.plan} Plan
                    </span>
                    {workspace.is_owner && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1 whitespace-nowrap">
                        <Crown className="w-3 h-3 text-amber-500" />
                        Owner
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 font-mono">
                    Slug: @{workspace.slug}
                  </p>
                </div>

                {workspace.can_manage && (
                  <button
                    type="button"
                    onClick={() => {
                      setLastGeneratedInviteToken(null);
                      setLastGeneratedInviteMeta(null);
                      setIsInviteOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer self-start sm:self-auto"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Invite Member</span>
                  </button>
                )}
              </div>

              {/* Seat Quota Progress Bar */}
              <div className="bg-slate-50 rounded-xl p-3 sm:p-4 border border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] sm:text-xs font-semibold text-slate-700 mb-2">
                  <span className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 shrink-0" />
                    <span>Seat Licensing Quota</span>
                  </span>
                  <span className="whitespace-nowrap shrink-0">
                    <strong className="text-slate-900 font-bold">
                      {workspace.used_seats + workspace.pending_invites_count}
                    </strong>{' '}
                    of{' '}
                    <strong className="text-slate-900 font-bold">{workspace.max_seats}</strong> Seats Used
                  </span>
                </div>

                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      usedPercentage >= 90 ? 'bg-rose-500' : 'bg-brand-600'
                    }`}
                    style={{ width: `${usedPercentage}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-500">
                  <span className="whitespace-nowrap">{workspace.available_seats} seats currently free</span>
                  <Link
                    to="/pricing"
                    className="text-indigo-600 hover:underline font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>Upgrade Plan for More Seats</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Team Members List */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900">Active Team Members</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Users with active access to workspace documents and collaborative engines.
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">
                  {members.length} {members.length === 1 ? 'Member' : 'Members'}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                        {m.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">{m.name}</span>
                          {m.is_self && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate font-mono">{m.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-start sm:self-auto pl-12 sm:pl-0 shrink-0">
                      {/* Role Selector */}
                      {workspace.can_manage && m.role !== 'owner' ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value)}
                          className="w-28 shrink-0 !min-h-[34px] py-1.5 pl-2.5 pr-8 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
                        >
                          <option value="admin">Admin</option>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider text-[10px] ${
                            m.role === 'owner'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : m.role === 'admin'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {m.role}
                        </span>
                      )}

                      {/* Remove Button */}
                      {workspace.can_manage && m.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.id, m.name)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Remove member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending Invites Section */}
            {invites.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">Pending Invitations</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Invited team members awaiting acceptance. Each pending invitation reserves 1 license seat.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {invites.map((inv) => {
                    const shareUrl =
                      inv.accept_url ||
                      (inv.token
                        ? `${window.location.origin}/workspace/invite?token=${encodeURIComponent(
                            inv.token
                          )}&action=accept`
                        : '');
                    const isRowBusy = pendingInviteActionId === inv.id;

                    return (
                      <div
                        key={inv.id}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                          <Mail className="w-4 h-4 text-rose-500 shrink-0" />
                          <span className="font-semibold text-slate-800 truncate">{inv.email}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                            {inv.role}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3">
                          <span className="text-[11px] text-slate-400 italic">
                            Expires {new Date(inv.expires_at).toLocaleDateString()}
                          </span>

                          {workspace.can_manage && (
                            <div className="flex items-center gap-1.5">
                              {shareUrl && (
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(shareUrl, 'Invite URL')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition-colors cursor-pointer"
                                  title="Copy invitation acceptance link"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Copy Link</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleResendInvite(inv.id)}
                                disabled={isRowBusy}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-60"
                                title="Resend invitation email"
                              >
                                {isRowBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Send className="w-3 h-3" />
                                )}
                                <span>Resend</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelInvite(inv.id)}
                                disabled={isRowBusy}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer disabled:opacity-60"
                                title="Cancel invitation and release seat"
                                aria-label={`Cancel invitation for ${inv.email}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar: Brand Watermark & Team Settings */}
          <div className="space-y-6">
            {/* Brand Watermark Engine */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Stamp className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">Enterprise Brand Watermark</h3>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed font-medium">
                Centrally stamp company branding or confidentiality markers across all exported team documents.
              </p>

              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Watermark Text
                  </label>
                  <input
                    type="text"
                    value={brandText}
                    onChange={(e) => setBrandText(e.target.value)}
                    disabled={!workspace.can_manage}
                    placeholder="e.g. Confidential — Acme Corp"
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all disabled:bg-slate-50"
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Apply to Team Exports</span>
                    <span className="text-[11px] text-slate-500">Auto-stamp on merged/edited PDFs</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={brandEnabled}
                    onChange={(e) => setBrandEnabled(e.target.checked)}
                    disabled={!workspace.can_manage}
                    className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                  />
                </div>

                {workspace.can_manage && (
                  <button
                    type="button"
                    onClick={handleSaveBrandSettings}
                    disabled={savingSettings}
                    className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Brand Settings</span>
                  </button>
                )}
              </div>
            </div>

            {/* Real-Time Collaborative Team Notes & Comments */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 truncate">Live Team Notes &amp; Chat</h3>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 whitespace-nowrap shrink-0">
                  {comments.length} {comments.length === 1 ? 'Note' : 'Notes'}
                </span>
              </div>

              {/* Add Note Form */}
              <form onSubmit={handlePostComment} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Leave a collaborative note..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <button
                  type="submit"
                  disabled={!newCommentText.trim() || isPostingComment}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Feed */}
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic text-center py-4">
                    No collaborative notes yet. Start a discussion with your team!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-slate-900">{c.user_name}</span>
                        <span className="text-slate-400 font-mono">
                          {c.timestamp ? new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'now'}
                        </span>
                      </div>
                      <p className="text-slate-700 font-medium leading-relaxed">{c.content}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Live Activity Stream */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Live Team Activity</h3>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {activities.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">No team events recorded yet.</p>
                ) : (
                  activities.map((a) => (
                    <div key={a.id} className="flex items-start gap-2 text-slate-600">
                      <CircleDot className="w-3 h-3 text-emerald-500 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{a.description}</p>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {a.timestamp ? new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Quick Workspace Switcher */}
            {workspacesList.length > 1 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Your Workspaces</h3>
                <div className="space-y-2">
                  {workspacesList.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => selectWorkspace(ws.id)}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between ${
                        ws.id === workspace.id
                          ? 'bg-indigo-50/80 border-indigo-300 font-bold text-indigo-900'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-medium'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="truncate block font-bold">{ws.name}</span>
                        <span className="text-[10px] text-slate-500">@{ws.slug}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 font-bold uppercase">
                        {ws.role}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Invite Modal */}
      <AnimatePresence>
        {isInviteOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">Invite Team Member</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsInviteOpen(false);
                    setLastGeneratedInviteToken(null);
                    setLastGeneratedInviteMeta(null);
                  }}
                  className="p-1.5 rounded-lg text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>

              {lastGeneratedInviteToken ? (
                <div className="space-y-4 py-2">
                  {lastGeneratedInviteMeta?.emailSent === false ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-bold text-sm mb-1 text-amber-950">
                          Email Sending Failed
                        </strong>
                        <p className="mb-1">
                          We regret the inconvenience. Your invitation has been saved, but we could not send the email right now.
                        </p>
                        <span className="text-[11px] text-amber-800">
                          You can share this direct link so your teammate can click Accept Invitation or Not Interested:
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed flex items-start gap-3">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block font-bold text-sm mb-1 text-emerald-950">
                          Email Sent Successfully
                        </strong>
                        <p>
                          Your invitation email has been sent successfully. You can also share this direct acceptance link or token with your colleague:
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 block">Invitation Acceptance Link:</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={
                          lastGeneratedInviteMeta?.acceptUrl ||
                          `${window.location.origin}/workspace/invite?token=${lastGeneratedInviteToken}&action=accept`
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 border border-slate-200 text-slate-700 select-all"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            lastGeneratedInviteMeta?.acceptUrl ||
                              `${window.location.origin}/workspace/invite?token=${lastGeneratedInviteToken}&action=accept`,
                            'Invite URL'
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shrink-0 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        title="Copy link"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 block">Or Invite Token:</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={lastGeneratedInviteToken}
                        className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 border border-slate-200 text-slate-700 select-all"
                      />
                      <button
                        type="button"
                        onClick={() => copyToClipboard(lastGeneratedInviteToken, 'Invite token')}
                        className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors shrink-0 cursor-pointer"
                        title="Copy token"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLastGeneratedInviteToken(null);
                        setLastGeneratedInviteMeta(null);
                        setInviteEmail('');
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Invite Another Member
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLastGeneratedInviteToken(null);
                        setLastGeneratedInviteMeta(null);
                        setIsInviteOpen(false);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendInvite} className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@company.com"
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Enter your colleague's email address. An invitation token and link will be generated instantly.
                    </p>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Role & Permissions
                    </label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="admin">Admin — Full management & member invitation</option>
                      <option value="member">Member — Read/write workspace files</option>
                      <option value="viewer">Viewer — Read-only document access</option>
                    </select>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsInviteOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={inviting}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {inviting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Send Invitation</span>
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Create Workspace Modal */}
      <AnimatePresence>
        {isCreateOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">Create Team Workspace</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="p-1.5 rounded-lg text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>

              <form onSubmit={handleCreateWorkspace} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Workspace Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder="e.g. Design Studio, Marketing Ops"
                    className="w-full min-h-[42px] h-[42px] px-3 py-2 rounded-xl text-xs border border-slate-200 focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Your current plan ({user?.plan || 'Free'}) determines the initial seat capacity.
                  </p>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingTeam}
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
                  >
                    {creatingTeam && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Create Workspace</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
