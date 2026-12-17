import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { PushNotification, useNotificationStore } from '@/store/notificationStore';
import { buildApiWsUrl } from '@/utils/apiUrls';

/**
 * Establishes real-time WebSocket push notifications with HTTP persistence hydration
 * and automatic polling/focus sync fallback when offline or reconnecting.
 */
export function useJobNotifications(): void {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const { setConnected, mergeNotifications, addNotification } = useNotificationStore();
  const reconnectAttemptRef = useRef(0);

  useEffect(() => {
    // Wait until in-memory accessToken has hydrated so we don't fire unauthenticated HTTP or WS handshakes on reload
    if (!isAuthenticated || !accessToken || typeof window === 'undefined') {
      setConnected(false);
      return;
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const syncFromHttp = async () => {
      if (cancelled) return;
      try {
        const res = await apiClient.get('/jobs/notifications');
        if (!cancelled && Array.isArray(res.data?.items)) {
          mergeNotifications(res.data.items as PushNotification[]);
        }
      } catch {
        // Ignore transient network / auth refresh windows
      }
    };

    syncFromHttp();

    const onFocus = () => {
      syncFromHttp();
    };
    window.addEventListener('focus', onFocus);

    const connect = () => {
      if (cancelled || typeof WebSocket === 'undefined') return;
      try {
        const query = accessToken ? `?token=${encodeURIComponent(accessToken)}` : '';
        ws = new WebSocket(buildApiWsUrl(`/ws/notifications${query}`));

        ws.onopen = () => {
          reconnectAttemptRef.current = 0;
          setConnected(true);
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ action: 'ping' }));
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === 'notifications_init' && Array.isArray(payload.items)) {
              mergeNotifications(payload.items as PushNotification[]);
            } else if (payload.type === 'push_notification' && payload.notification) {
              const notif = payload.notification as PushNotification;
              addNotification(notif);
              if (notif.severity === 'error') {
                toast.error(`${notif.title}: ${notif.message}`);
              } else if (notif.severity === 'info') {
                toast(`${notif.title}: ${notif.message}`);
              } else {
                toast.success(`${notif.title}: ${notif.message}`);
              }
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          setConnected(false);
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!cancelled) {
            const delayMs = Math.min(30000, 2000 * Math.pow(2, reconnectAttemptRef.current));
            reconnectAttemptRef.current += 1;
            reconnectTimer = setTimeout(connect, delayMs);
          }
        };

        ws.onerror = () => {
          setConnected(false);
        };
      } catch {
        setConnected(false);
      }
    };

    connect();
    pollTimer = setInterval(() => {
      if (!useNotificationStore.getState().connected) {
        syncFromHttp();
      }
    }, 30000);

    return () => {
      cancelled = true;
      setConnected(false);
      window.removeEventListener('focus', onFocus);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (pollTimer) clearInterval(pollTimer);
      ws?.close();
    };
  }, [isAuthenticated, accessToken, setConnected, mergeNotifications, addNotification]);
}
