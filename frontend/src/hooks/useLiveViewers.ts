/**
 * @fileoverview Real-time live viewer counter and site telemetry tracker hook.
 * Connects over WebSocket with keep-alive pings and automatic REST polling fallback.
 */

import { useState, useEffect, useRef } from 'react';
import axios from 'axios';

/**
 * Real-time viewer statistics and status returned by `useLiveViewers`.
 */
export interface LiveStats {
  /**
   * Approximate number of concurrent active users currently connected to ConvertXAI.
   */
  liveViewers: number;

  /**
   * Cumulative page views recorded across all sessions.
   */
  totalViews: number;

  /**
   * Cumulative count of unique client sessions recorded by the platform.
   */
  uniqueViews: number;

  /**
   * Boolean flag indicating whether the real-time telemetry stream is actively connected.
   */
  isLive: boolean;
}

const STORAGE_KEY = 'convertxai_client_uid';
const STATS_CACHE_KEY = 'convertxai_stats_cache';

/**
 * Retrieves the persistent pseudo-anonymous client identifier from localStorage,
 * or generates and caches a new unique identifier if none exists.
 *
 * @internal
 * @returns {string} Unique client identifier token.
 */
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

/**
 * Reads previously cached telemetry statistics from localStorage for instant offline/initial rendering.
 *
 * @internal
 * @returns {{ totalViews: number; uniqueViews: number; liveViewers: number }} Cached statistics snapshot.
 */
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

/**
 * Persists current viewer telemetry statistics to localStorage.
 *
 * @internal
 * @param {number} totalViews - Total page views count.
 * @param {number} uniqueViews - Unique visitors count.
 * @param {number} liveViewers - Current concurrent live viewers count.
 */
function saveCachedStats(totalViews: number, uniqueViews: number, liveViewers: number) {
  try {
    localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ totalViews, uniqueViews, liveViewers }));
  } catch {
    // Ignore storage errors
  }
}

/**
 * `useLiveViewers` custom hook
 *
 * Subscribes to real-time viewer telemetry via dual-mode networking:
 * 1. Immediate initial REST fetch against `/api/stats/viewers`.
 * 2. Persistent full-duplex WebSocket connection (`/api/stats/ws`) with 20-second heartbeat keep-alive pings.
 * 3. Automatic 3-second reconnection backoff on socket closure or disconnect.
 * 4. Background REST synchronization interval every 25 seconds for reliable metric parity.
 *
 * @example
 * ```tsx
 * const LiveCounterBadge: React.FC = () => {
 *   const { liveViewers, isLive } = useLiveViewers();
 *
 *   return (
 *     <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
 *       <span className={`w-2 h-2 rounded-full ${isLive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500'}`} />
 *       <span>{liveViewers} Active Users</span>
 *     </div>
 *   );
 * };
 * ```
 *
 * @returns {LiveStats} Current aggregate viewer statistics, unique visits, and live status.
 */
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
