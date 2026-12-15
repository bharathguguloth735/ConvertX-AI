import { create } from 'zustand';

export interface PushNotification {
  id: string;
  event_type: string;
  title: string;
  message: string;
  severity: 'success' | 'error' | 'info' | 'warning' | string;
  job_id?: string | null;
  output_file_id?: string | null;
  action_url?: string | null;
  timestamp: string;
  read: boolean;
}

export interface LocalNotificationInput {
  id?: string;
  event_type?: string;
  title: string;
  message: string;
  severity?: 'success' | 'error' | 'info' | 'warning';
  action_url?: string | null;
}

interface NotificationState {
  notifications: PushNotification[];
  unreadCount: number;
  connected: boolean;
  setConnected: (connected: boolean) => void;
  setNotifications: (items: PushNotification[]) => void;
  mergeNotifications: (items: PushNotification[]) => void;
  addNotification: (item: PushNotification) => void;
  pushLocalNotification: (input: LocalNotificationInput) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
}

const STORAGE_KEY = 'convertxai_push_notifications_v1';

const computeUnread = (items: PushNotification[]) =>
  items.reduce((acc, item) => (item.read ? acc : acc + 1), 0);

function readPersistedNotifications(): PushNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

function persistNotifications(items: PushNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

const initialItems = readPersistedNotifications();

export const useNotificationStore = create<NotificationState>()((set) => ({
  notifications: initialItems,
  unreadCount: computeUnread(initialItems),
  connected: false,

  setConnected: (connected) => set({ connected }),

  setNotifications: (items) => {
    const sliced = items.slice(0, 50);
    persistNotifications(sliced);
    set({ notifications: sliced, unreadCount: computeUnread(sliced) });
  },

  mergeNotifications: (items) =>
    set((state) => {
      if (!Array.isArray(items) || items.length === 0) return state;
      const byId = new Map<string, PushNotification>();
      for (const existing of state.notifications) {
        byId.set(existing.id, existing);
      }
      for (const incoming of items) {
        const prev = byId.get(incoming.id);
        if (!prev) {
          byId.set(incoming.id, incoming);
        } else {
          byId.set(incoming.id, {
            ...incoming,
            read: Boolean(prev.read || incoming.read),
          });
        }
      }
      const merged = Array.from(byId.values())
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 50);
      persistNotifications(merged);
      return { notifications: merged, unreadCount: computeUnread(merged) };
    }),

  addNotification: (item) =>
    set((state) => {
      if (state.notifications.some((n) => n.id === item.id)) {
        return state;
      }
      const next = [item, ...state.notifications].slice(0, 50);
      persistNotifications(next);
      return { notifications: next, unreadCount: computeUnread(next) };
    }),

  pushLocalNotification: (input) =>
    set((state) => {
      const nowMs = Date.now();
      const duplicateRecent = state.notifications.find(
        (n) =>
          n.title === input.title &&
          n.message === input.message &&
          Math.abs(nowMs - new Date(n.timestamp).getTime()) < 5000
      );
      if (duplicateRecent) return state;

      const item: PushNotification = {
        id: input.id || `local-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        event_type: input.event_type || 'workspace.activity',
        title: input.title,
        message: input.message,
        severity: input.severity || 'success',
        action_url: input.action_url ?? null,
        timestamp: new Date(nowMs).toISOString(),
        read: false,
      };
      const next = [item, ...state.notifications].slice(0, 50);
      persistNotifications(next);
      return { notifications: next, unreadCount: computeUnread(next) };
    }),

  markRead: (id) =>
    set((state) => {
      const next = state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
      persistNotifications(next);
      return { notifications: next, unreadCount: computeUnread(next) };
    }),

  markAllRead: () =>
    set((state) => {
      const next = state.notifications.map((n) => ({ ...n, read: true }));
      persistNotifications(next);
      return { notifications: next, unreadCount: 0 };
    }),

  clearAll: () => {
    persistNotifications([]);
    set({ notifications: [], unreadCount: 0 });
  },
}));
