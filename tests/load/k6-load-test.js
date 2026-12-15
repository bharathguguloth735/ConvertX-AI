import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

// Custom metrics
const errorRate = new Rate('errors');
const healthLatency = new Trend('health_latency', true);
const authLatency = new Trend('auth_latency', true);
const apiErrors = new Counter('api_errors');

// Test configuration with multiple scenarios
const allScenarios = {
  // Smoke test - basic functionality
  smoke: {
    executor: 'constant-vus',
    vus: 1,
    duration: '30s',
    startTime: '0s',
    tags: { scenario: 'smoke' },
  },
  // Load test - normal traffic
  load: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '1m', target: 20 },   // Ramp up
      { duration: '3m', target: 20 },   // Steady state
      { duration: '1m', target: 50 },   // Peak
      { duration: '2m', target: 50 },   // Sustained peak
      { duration: '1m', target: 0 },    // Ramp down
    ],
    startTime: '30s',
    tags: { scenario: 'load' },
  },
  // Stress test - beyond normal capacity
  stress: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '1m', target: 100 },
      { duration: '2m', target: 100 },
      { duration: '1m', target: 200 },
      { duration: '2m', target: 200 },
      { duration: '2m', target: 0 },
    ],
    startTime: '9m',
    tags: { scenario: 'stress' },
  },
};

const selectedScenario = __ENV.K6_SCENARIO;
if (selectedScenario && !allScenarios[selectedScenario]) {
  throw new Error(`Unknown K6_SCENARIO: ${selectedScenario}`);
}

export const options = {
  scenarios: selectedScenario
    ? { [selectedScenario]: allScenarios[selectedScenario] }
    : allScenarios,
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1500'],  // 95% under 500ms, 99% under 1.5s
    http_req_failed: ['rate<0.05'],                    // Less than 5% error rate
    errors: ['rate<0.1'],                              // Custom error rate under 10%
    health_latency: ['p(95)<100'],                     // Health check under 100ms
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';

export default function () {
  group('Health Checks', () => {
    const healthRes = http.get(BASE_URL + '/health');
    healthLatency.add(healthRes.timings.duration);
    check(healthRes, {
      'health status is 200': (r) => r.status === 200,
      'health response has ok status': (r) => JSON.parse(r.body).status === 'ok',
    }) || errorRate.add(1);

    const readyRes = http.get(BASE_URL + '/health/ready');
    check(readyRes, {
      'readiness status is 200': (r) => r.status === 200,
    }) || errorRate.add(1);
  });

  group('Public Endpoints', () => {
    const rootRes = http.get(BASE_URL + '/');
    check(rootRes, {
      'root returns 200': (r) => r.status === 200,
      'root has app name': (r) => JSON.parse(r.body).app === 'ConvertXAI',
    }) || errorRate.add(1);

    const metricsRes = http.get(BASE_URL + '/metrics');
    check(metricsRes, {
      'metrics returns 200': (r) => r.status === 200,
    }) || errorRate.add(1);
  });

  group('Authentication Flow', () => {
    const uniqueId = `k6_${__VU}_${__ITER}_${Date.now()}`;

    // Registration
    const regPayload = JSON.stringify({
      email: uniqueId + '@loadtest.com',
      username: 'lt_' + uniqueId.slice(0, 20),
      password: 'LoadTest123!',
      full_name: 'K6 Load Test User',
    });

    const regRes = http.post(BASE_URL + '/api/auth/register', regPayload, {
      headers: { 'Content-Type': 'application/json' },
    });
    authLatency.add(regRes.timings.duration);

    if (regRes.status === 200 || regRes.status === 201) {
      // Login with the created user
      const loginPayload = JSON.stringify({
        email: uniqueId + '@loadtest.com',
        password: 'LoadTest123!',
      });

      const loginRes = http.post(BASE_URL + '/api/auth/login', loginPayload, {
        headers: { 'Content-Type': 'application/json' },
      });
      authLatency.add(loginRes.timings.duration);

      check(loginRes, {
        'login returns 200': (r) => r.status === 200,
        'login returns access token': (r) => {
          try { return JSON.parse(r.body).access_token !== undefined; } catch { return false; }
        },
      }) || apiErrors.add(1);

      if (loginRes.status === 200) {
        try {
          const token = JSON.parse(loginRes.body).access_token;
          // Authenticated request
          const meRes = http.get(BASE_URL + '/api/auth/me', {
            headers: { Authorization: 'Bearer ' + token },
          });
          check(meRes, {
            'profile returns 200': (r) => r.status === 200,
          }) || apiErrors.add(1);
        } catch (e) {
          apiErrors.add(1);
        }
      }
    }
  });

  sleep(1);
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'load-test-results.json': JSON.stringify(data, null, 2),
  };
}
