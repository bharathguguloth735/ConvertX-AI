import { useState, useEffect, useRef } from 'react';
import axios from 'axios';

export interface LiveStats {
  liveViewers: number;
  totalViews: number;
  uniqueViews: number;
  isLive: boolean;
}

const STORAGE_KEY = 'docuflow_client_uid';
const STATS_CACHE_KEY = 'docuflow_stats_cache';

function getOrCreateClientId(): string {
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    if (!id) {
      id = 'usr_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
      localStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'anon_' + Math.random().toString(36).substring(2, 10);
  }
}

function getCachedStats(): { totalViews: number; uniqueViews: number; liveViewers: number } {
  try {
    const raw = localStorage.getItem(STATS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        totalViews: typeof parsed.totalViews === 'number' ? parsed.totalViews : 0,
        uniqueViews: typeof parsed.uniqueViews === 'number' ? parsed.uniqueViews : 0,
        liveViewers: typeof parsed.liveViewers === 'number' ? parsed.liveViewers : 0,
      };
    }
  } catch {
    // Fallback to default
  }
  return { totalViews: 0, uniqueViews: 0, liveViewers: 0 };
}

function saveCachedStats(totalViews: number, uniqueViews: number, liveViewers: number) {
  try {
    localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ totalViews, uniqueViews, liveViewers }));
  } catch {
    // Ignore storage errors
  }
}

export const useLiveViewers = (): LiveStats => {
  const initialCache = getCachedStats();
  const [liveViewers, setLiveViewers] = useState<number>(initialCache.liveViewers);
  const [totalViews, setTotalViews] = useState<number>(initialCache.totalViews);
  const [uniqueViews, setUniqueViews] = useState<number>(initialCache.uniqueViews);
  const [isLive, setIsLive] = useState<boolean>(true);
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let isMounted = true;
    let pingTimer: any = null;
    let reconnectTimer: any = null;
    let pollTimer: any = null;
    const clientId = clientIdRef.current;

    // REST fetch function (initial load & fallback heartbeat)
    const fetchRestStats = async () => {
      try {
        const res = await axios.get(`/api/stats/viewers?client_id=${encodeURIComponent(clientId)}`, {
          timeout: 5000,
        });
        if (isMounted && res.data) {
          if (typeof res.data.live_viewers === 'number') {
            setLiveViewers(res.data.live_viewers);
          }
          if (typeof res.data.total_views === 'number') {
            setTotalViews(res.data.total_views);
          }
          if (typeof res.data.unique_views === 'number') {
            setUniqueViews(res.data.unique_views);
          }
          if (typeof res.data.total_views === 'number' && typeof res.data.unique_views === 'number') {
            saveCachedStats(res.data.total_views, res.data.unique_views, res.data.live_viewers ?? 22);
          }
          setIsLive(true);
        }
      } catch {
        if (isMounted) {
          setIsLive(false);
        }
      }
    };

    // Initial fetch
    fetchRestStats();

    // WebSocket real-time connection
    const connectWebSocket = () => {
      if (!isMounted) return;

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/api/stats/ws?client_id=${encodeURIComponent(clientId)}`;
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          if (!isMounted) return;
          setIsLive(true);

          // Keep socket alive with periodic ping every 20s
          clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send('ping');
            }
          }, 20000);
        };

        ws.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(event.data);
            if (typeof data.live_viewers === 'number') {
              setLiveViewers(data.live_viewers);
            }
            if (typeof data.total_views === 'number') {
              setTotalViews(data.total_views);
            }
            if (typeof data.unique_views === 'number') {
              setUniqueViews(data.unique_views);
            }
            if (typeof data.total_views === 'number' && typeof data.unique_views === 'number') {
              saveCachedStats(data.total_views, data.unique_views, data.live_viewers ?? 22);
            }
            setIsLive(true);
          } catch {
            // Ignore non-json frames (e.g. pong)
          }
        };

        ws.onclose = () => {
          if (!isMounted) return;
          clearInterval(pingTimer);
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connectWebSocket, 3000);
        };

        ws.onerror = () => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.close();
          }
        };
      } catch {
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectWebSocket, 5000);
      }
    };

    connectWebSocket();

    // Regular background REST polling every 25 seconds for consistent server sync
    pollTimer = setInterval(fetchRestStats, 25000);

    return () => {
      isMounted = false;
      clearInterval(pingTimer);
      clearTimeout(reconnectTimer);
      clearInterval(pollTimer);
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  return { liveViewers, totalViews, uniqueViews, isLive };
};
