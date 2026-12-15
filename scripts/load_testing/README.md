# ConvertXAI Load Testing & Concurrency Benchmarking

This directory contains automated stress testing and benchmarking tools for ConvertXAI APIs.

## 1. Locust (Python-based distributed load testing)
Simulates realistic user workflows with randomized request patterns.

```bash
# Install Locust
pip install locust

# Run with Web UI (available at http://localhost:8089)
locust -f scripts/load_testing/locustfile.py --host=http://localhost:8000

# Run in headless mode (CI / headless servers)
locust -f scripts/load_testing/locustfile.py --headless -u 100 -r 10 --run-time 1m --host=http://localhost:8000
```

## 2. k6 (Grafana high-performance load testing engine)
Executes deterministic multi-stage spike and endurance stress tests with strict latency percentiles.

```bash
# Install k6: https://k6.io/docs/get-started/installation/
# Run benchmark
k6 run scripts/load_testing/k6_benchmark.js

# Custom target URL
TARGET_URL=https://staging.convertxai.com k6 run scripts/load_testing/k6_benchmark.js
```
