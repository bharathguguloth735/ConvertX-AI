# 📈 ConvertX AI — Service Level Objectives (SLOs) & Error Budgets

## 1. Executive Summary & SLO Targets

ConvertX AI establishes formal Google SRE-style Service Level Objectives (SLOs), Service Level Indicators (SLIs), and Error Budgets to guarantee high availability, low latency, and dependable document conversion.

| Service Tier | Metric | SLI (PromQL Measurement) | Target SLO | 30-Day Error Budget | Error Budget Burn Alerting |
|:---:|:---|:---|:---:|:---:|:---|
| **Tier 1** | **API Availability** | Successful responses (`status!~"5.."`) over total HTTP requests | **99.9%** | **43.2 minutes** of downtime | **Fast Burn**: >2% in 1h (PagerDuty)<br>**Slow Burn**: >5% in 6h (Slack) |
| **Tier 1** | **API Latency (P95)** | `histogram_quantile(0.95)` on non-batch endpoints | **< 250 ms** | 5% requests permitted > 250ms | **P95 Latency Breach**: > 250ms for 5m |
| **Tier 1** | **Conversion Success** | `celery_task_success_total` over total tasks | **99.5%** | **0.5%** infrastructure task failures | **Task Failure High**: > 0.5% failures over 10m |
| **Tier 2** | **Queue Lag (Wait Time)**| `celery_queue_oldest_task_age_seconds` | **< 60 s** | 1% jobs queued > 60s | **Queue Lag High**: Oldest job > 60s for 3m |

---

## 2. SLI PromQL Specifications

### Availability SLI
$$\text{Availability SLI} = \frac{\sum \text{rate}(http\_requests\_total\{status !~ "5.."\} [5m])}{\sum \text{rate}(http\_requests\_total [5m])}$$

### Latency SLI (Excluding Async File Conversions)
$$\text{Latency P95 SLI} = \text{histogram\_quantile}(0.95, \sum \text{rate}(http\_request\_duration\_seconds\_bucket\{endpoint !~ ".*convert.*|.*stream.*"\}[5m]) \text{ by } (le))$$

### Conversion Reliability SLI
$$\text{Conversion Reliability SLI} = \frac{\sum \text{rate}(celery\_task\_success\_total [15m])}{\sum \text{rate}(celery\_task\_success\_total [15m]) + \sum \text{rate}(celery\_task\_failure\_total [15m])}$$

---

## 3. Error Budget Policy & Enforcement

When error budgets are consumed:
1. **0% – 50% Budget Consumed**: Normal operations. Feature rollouts and canary deployments continue without restriction.
2. **50% – 80% Budget Consumed**: Yellow Alert. SRE team investigates slow burns; canary deployment bake times doubled (15m → 30m).
3. **80% – 100% Budget Consumed**: Red Alert. Feature freezes applied. Only security patches and bug fixes allowed until the 30-day rolling error budget recovers.
4. **100% Budget Exhausted**: Immediate P1 incident opened. Post-mortem required within 48 hours.

---

## 4. Kubernetes & Prometheus Integration
SLO rules and alerts are continuously evaluated in Kubernetes using the CoreOS `PrometheusRule` custom resource at:
[deploy/helm/convertxai/templates/prometheus-slos.yaml](file:///d:/ConvertX%20AI/docuflow-ai/deploy/helm/convertxai/templates/prometheus-slos.yaml).
