# ConvertXAI - k6 Load Testing

This directory contains load, stress, and smoke testing suites for the ConvertXAI API using [k6](https://k6.io/).

---

## 1. Installation

Install k6 using your operating system's package manager or download directly:

### Windows
- **Chocolatey**:
  ```powershell
  choco install k6
  ```
- **Winget**:
  ```powershell
  winget install k6 --source winget
  ```
- **Direct Download**:
  Download the Windows installer / binary from [https://k6.io/docs/get-started/installation/](https://k6.io/docs/get-started/installation/).

### macOS
- **Homebrew**:
  ```bash
  brew install k6
  ```

### Linux (Debian / Ubuntu)
```bash
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

### Docker
```bash
docker run --rm -i grafana/k6 run - <k6-load-test.js
```

---

## 2. Test Scenarios Overview

`k6-load-test.js` is structured into three execution scenarios:

1. **Smoke Test (`smoke`)**
   - **VUs**: 1
   - **Duration**: 30s
   - **Purpose**: Verify endpoints respond and basic auth flow works before applying heavy load.
2. **Load Test (`load`)**
   - **VUs**: Ramps 0 -> 20 -> 50 -> 0
   - **Duration**: ~8 minutes total
   - **Purpose**: Measure system behavior and latencies under typical and peak traffic conditions.
3. **Stress Test (`stress`)**
   - **VUs**: Ramps 0 -> 100 -> 200 -> 0
   - **Duration**: ~8 minutes total (starts at 9m mark)
   - **Purpose**: Identify breaking points, resource bottlenecks, and stability limits.

### Tested Endpoints
- `GET /health` (Liveness)
- `GET /health/ready` (Readiness)
- `GET /` (Root app info)
- `GET /metrics` (Prometheus metrics)
- `POST /api/auth/register` (User registration)
- `POST /api/auth/login` (Authentication)
- `GET /api/auth/me` (Authenticated user profile)

---

## 3. How to Run

### Run Locally (Default: `http://localhost:8000`)
```bash
k6 run k6-load-test.js
```

### Run Against Different Environments
Set the `BASE_URL` environment variable using the `-e` flag:

- **Staging / Remote**:
  ```bash
  k6 run -e BASE_URL=https://staging.convertxai.com k6-load-test.js
  ```
- **Production**:
  ```bash
  k6 run -e BASE_URL=https://convertxai.com k6-load-test.js
  ```

### Run Only a Specific Scenario
To run only the smoke test or load test without waiting through all stages:
```bash
k6 run -e BASE_URL=http://localhost:8000 -e K6_SCENARIO=smoke k6-load-test.js
```

---

## 4. Interpreting Results

After test execution, k6 outputs a summary table in the terminal and saves a detailed report to `load-test-results.json`.

### Key Metrics to Monitor
- **`http_req_duration`**: Total request time from request send to response receipt.
  - `p(95)`: 95th percentile latency (Threshold: `< 500ms`).
  - `p(99)`: 99th percentile latency (Threshold: `< 1500ms`).
- **`http_req_failed`**: Percentage of failed HTTP requests (status != 2xx/3xx).
  - Threshold: `< 0.05` (less than 5% failure rate).
- **`health_latency`**: Custom metric tracking response time for `/health`.
  - Threshold: `p(95) < 100ms`.
- **`errors`**: Custom rate metric for assertion checks.
  - Threshold: `< 0.1` (less than 10%).
- **`api_errors`**: Custom counter measuring failures specifically in auth and API workflows.

### Evaluating Threshold Status
- **Green (Checkmark `✓`)**: All thresholds passed; API meets reliability and SLA standards under the tested load.
- **Red (Cross `✗`)**: One or more thresholds failed; indicates performance degradation, memory/CPU saturation, or connection drops under high concurrency.
