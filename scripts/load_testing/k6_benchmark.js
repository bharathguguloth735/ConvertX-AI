import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * ConvertXAI — Grafana k6 Distributed Performance & Concurrency Benchmark
 *
 * Scenarios:
 *   - Ramp-up: 0 to 50 VUs over 30s
 *   - Sustained load: 50 VUs for 1m
 *   - Spike: 100 VUs for 30s
 *   - Cool-down: Ramp down to 0 over 15s
 *
 * Thresholds:
 *   - 95% of requests must complete within 500ms
 *   - 99% of requests must complete within 1500ms
 *   - Failed requests must be < 1%
 *
 * Run:
 *   k6 run scripts/load_testing/k6_benchmark.js
 */

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 100 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.TARGET_URL || 'http://localhost:8000';

export default function () {
  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'k6-load-benchmark/1.0',
    },
  };

  // 1. Health Probe
  const healthRes = http.get(`${BASE_URL}/health`, params);
  check(healthRes, {
    'health status is 200': (r) => r.status === 200,
  });

  // 2. Currencies Catalog
  const currRes = http.get(`${BASE_URL}/api/payments/currencies`, params);
  check(currRes, {
    'currencies status is 200': (r) => r.status === 200,
  });

  // 3. AI Summarize API
  const aiPayload = JSON.stringify({
    text: 'ConvertXAI provides cutting-edge document analysis, OCR, compression, and enterprise batch conversion.',
    style: 'short',
  });
  const aiRes = http.post(`${BASE_URL}/api/ai/summarize`, aiPayload, params);
  check(aiRes, {
    'ai summarize status is 200 or 403 (quota)': (r) => r.status === 200 || r.status === 403,
  });

  sleep(1);
}
