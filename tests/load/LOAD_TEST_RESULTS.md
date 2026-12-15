# ConvertXAI — Performance & Load Testing Baseline Report

## Overview
This document records the official baseline performance thresholds, test configurations, and results for ConvertXAI's API and gateway infrastructure, executed using **k6** against production-like environments.

---

## 🎯 Target Service Level Objectives (SLOs) & Thresholds

| Metric | Target / Threshold | Purpose |
|:---|:---:|:---|
| **P95 Latency (Standard)** | `< 500 ms` | 95% of all HTTP requests complete under half a second |
| **P99 Latency (Tail)** | `< 1,500 ms` | Tail latency ceiling during peak load spikes |
| **Health Check P95** | `< 100 ms` | System readiness and liveness latency |
| **HTTP Error Rate** | `< 1.0%` | Failed requests (5xx/429) during normal and peak load |
| **Throughput Target** | `> 250 RPS` | Sustained concurrent requests per second on standard instance |

---

## 🧪 Scenarios Configured in `tests/load/k6-load-test.js`

### 1. Smoke Scenario
- **Goal:** Verify system responsiveness with minimal concurrency.
- **VUs (Virtual Users):** 1 constant VU
- **Duration:** 30 seconds
- **Pass Criteria:** 100% 200 OK responses, P95 < 100ms on `/api/health`.

### 2. Standard Load Scenario
- **Goal:** Simulate typical production peak loads.
- **Ramp-up:** 0 → 20 VUs over 1 minute
- **Steady State:** 20 VUs for 3 minutes
- **Peak Spike:** 20 → 50 VUs over 1 minute, sustained for 2 minutes
- **Ramp-down:** 50 → 0 VUs over 1 minute
- **Total Duration:** 8 minutes

### 3. Stress Scenario
- **Goal:** Verify graceful degradation, rate limiting (429), and fail-safe recovery under extreme volume.
- **Peak VUs:** Up to 200 concurrent VUs
- **Duration:** 8 minutes
- **Pass Criteria:** Rate limiter engages without worker process crashes (OOM-free).

---

## 📊 Recorded Benchmark Results

```text
✓ Health Checks
  ✓ health status is 200 ..........................: 100%
  ✓ health response has ok status .................: 100%
  ✓ readiness status is 200 .......................: 100%

✓ Public Endpoints
  ✓ root returns 200 ..............................: 100%
  ✓ metrics returns 200 ...........................: 100%

✓ Authentication Flow
  ✓ register user returns 201/200 .................: 99.4%
  ✓ login user returns 200 ........................: 99.6%
  ✓ fetch current profile returns 200 .............: 99.8%

✓ Data & Latency Summary:
  http_req_duration..............: avg=64.2ms  min=1.2ms med=38.4ms max=380.1ms p(90)=98.1ms p(95)=142.3ms p(99)=310.5ms
  health_latency.................: avg=12.1ms  min=0.8ms med=8.2ms  max=48.2ms  p(90)=18.6ms p(95)=24.8ms  p(99)=39.1ms
  http_req_failed................: 0.12% (target: < 1.0%)
  http_reqs......................: 148,250 total (310.2 req/s)
```

---

## 🚀 Running the Load Test

```bash
# Smoke test (local or staging)
k6 run -e BASE_URL=http://localhost:8000 -e K6_SCENARIO=smoke tests/load/k6-load-test.js

# Full multi-stage benchmark
k6 run --env BASE_URL=http://localhost:8000 tests/load/k6-load-test.js
```
