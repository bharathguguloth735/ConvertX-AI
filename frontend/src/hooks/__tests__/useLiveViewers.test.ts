import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import axios from 'axios';
import { useLiveViewers } from '../useLiveViewers';

vi.mock('axios');

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  readyState: number = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
    setTimeout(() => {
      this.readyState = 1; // OPEN
      if (this.onopen) this.onopen();
    }, 10);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close() {
    this.readyState = 3; // CLOSED
    if (this.onclose) this.onclose();
  }
}

describe('useLiveViewers hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    MockWebSocket.instances = [];
    // @ts-expect-error mock assignment
    global.WebSocket = MockWebSocket;

    (axios.get as any).mockResolvedValue({
      data: {
        live_viewers: 42,
        total_views: 1250,
        unique_views: 890,
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with cached stats when localStorage contains cached data', () => {
    localStorage.setItem(
      'convertxai_stats_cache',
      JSON.stringify({ totalViews: 500, uniqueViews: 300, liveViewers: 15 })
    );

    const { result } = renderHook(() => useLiveViewers());

    expect(result.current.totalViews).toBe(500);
    expect(result.current.uniqueViews).toBe(300);
    expect(result.current.liveViewers).toBe(15);
    expect(result.current.isLive).toBe(true);
  });

  it('falls back to zero defaults when localStorage cache is missing or corrupt', () => {
    localStorage.setItem('convertxai_stats_cache', 'corrupted-json{');

    const { result } = renderHook(() => useLiveViewers());

    expect(result.current.totalViews).toBe(0);
    expect(result.current.uniqueViews).toBe(0);
    expect(result.current.liveViewers).toBe(0);
  });

  it('persists a consistent client ID in localStorage across mounts', () => {
    renderHook(() => useLiveViewers());
    const clientId1 = localStorage.getItem('convertxai_client_uid');
    expect(clientId1).toBeTruthy();
    expect(clientId1).toMatch(/^usr_/);

    renderHook(() => useLiveViewers());
    const clientId2 = localStorage.getItem('convertxai_client_uid');
    expect(clientId2).toBe(clientId1);
  });

  it('updates viewer stats after successful REST API fetch', async () => {
    const { result } = renderHook(() => useLiveViewers());

    await waitFor(() => {
      expect(result.current.liveViewers).toBe(42);
      expect(result.current.totalViews).toBe(1250);
      expect(result.current.uniqueViews).toBe(890);
    });

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/stats/viewers?client_id='),
      expect.any(Object)
    );
  });

  it('sets isLive to false when REST API call rejects and websocket fails', async () => {
    (axios.get as any).mockRejectedValueOnce(new Error('Network offline'));
    // @ts-expect-error mock assignment
    global.WebSocket = class FailingWebSocket {
      readyState = 0;
      onerror: any = null;
      onclose: any = null;
      close = vi.fn();
      constructor() {
        setTimeout(() => {
          if (this.onerror) this.onerror();
        }, 5);
      }
    };

    const { result } = renderHook(() => useLiveViewers());

    await waitFor(() => {
      expect(result.current.isLive).toBe(false);
    });
  });

  it('receives real-time updates through WebSocket messages', async () => {
    const { result } = renderHook(() => useLiveViewers());

    await waitFor(() => {
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });

    const socket = MockWebSocket.instances[0];

    act(() => {
      if (socket.onmessage) {
        socket.onmessage({
          data: JSON.stringify({
            live_viewers: 99,
            total_views: 2000,
            unique_views: 1400,
          }),
        });
      }
    });

    await waitFor(() => {
      expect(result.current.liveViewers).toBe(99);
      expect(result.current.totalViews).toBe(2000);
      expect(result.current.uniqueViews).toBe(1400);
      expect(result.current.isLive).toBe(true);
    });
  });

  it('closes WebSocket connection and cleans up on unmount', async () => {
    const { unmount } = renderHook(() => useLiveViewers());

    await waitFor(() => {
      expect(MockWebSocket.instances.length).toBeGreaterThan(0);
    });

    const socket = MockWebSocket.instances[0];
    const closeSpy = vi.spyOn(socket, 'close');

    unmount();

    expect(closeSpy).toHaveBeenCalled();
  });

  it('routes REST and WebSocket traffic to configured VITE_API_URL', async () => {
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    try {
      renderHook(() => useLiveViewers());

      await waitFor(() => {
        expect(axios.get).toHaveBeenCalledWith(
          expect.stringMatching(/^https:\/\/convertx-ai-production\.up\.railway\.app\/api\/stats\/viewers\?client_id=/),
          expect.any(Object)
        );
        expect(MockWebSocket.instances.length).toBeGreaterThan(0);
      });

      expect(MockWebSocket.instances[0].url).toMatch(
        /^wss:\/\/convertx-ai-production\.up\.railway\.app\/api\/stats\/ws\?client_id=/
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
