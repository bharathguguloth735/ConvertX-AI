# 🚀 ConvertXAI — Kubernetes & Helm Deployment Strategies

> **Overview**: Guide to zero-downtime release strategies supported in the ConvertXAI Helm chart.  
> **Supported Strategies**: Rolling Update, Progressive Canary Rollouts, and Instantaneous Blue-Green Cutovers.

---

## 1. Strategy Comparison

| Strategy | Zero Downtime | Blast Radius Control | Resource Overhead | Rollback Speed | Recommended Scenario |
|---|---|---|---|---|---|
| **RollingUpdate** | ✅ Yes | Medium (pod-by-pod) | Low (+25% surge) | Medium | Standard feature updates & bug fixes |
| **Canary** | ✅ Yes | **Lowest (progressive % traffic)** | Low (1-2 canary pods) | **Fast (<10s weight reset)** | High-risk releases, database model changes |
| **Blue-Green** | ✅ Yes | High (isolated staging cluster) | High (2x full replica sets) | **Instantaneous (<1s selector switch)** | Major version jumps, breaking API changes |

---

## 2. Progressive Canary Deployments

Canary releases deploy a small subset of pods running the new release alongside existing production pods, routing a controlled fraction of traffic via NGINX Ingress annotations.

### 2.1 Configuration in `values.yaml`

```yaml
deploymentStrategy:
  type: "Canary"
  canary:
    enabled: true
    weight: 15                     # Route 15% of public traffic to canary
    header: "X-Canary"             # Optional: QA header bypass
    headerValue: "always"
    replicaCount: 2
    image:
      repository: ghcr.io/convertxai/api
      tag: "v1.2.0-canary"
      pullPolicy: Always
```

### 2.2 CLI Progressive Stepping

Use the included rollout management utility:

```bash
# Check current canary metrics
python deploy/helm/scripts/manage_rollout.py canary-status

# Step 1: Route 10% traffic to canary
python deploy/helm/scripts/manage_rollout.py canary-set-weight --weight 10
helm upgrade convertxai ./deploy/helm/convertxai

# Step 2: Step to 25% traffic after 30 minutes of clean telemetry
python deploy/helm/scripts/manage_rollout.py canary-set-weight --weight 25
helm upgrade convertxai ./deploy/helm/convertxai

# Step 3: Step to 50% traffic
python deploy/helm/scripts/manage_rollout.py canary-set-weight --weight 50
helm upgrade convertxai ./deploy/helm/convertxai

# Step 4: Promote canary to primary production (100% traffic)
python deploy/helm/scripts/manage_rollout.py canary-promote
helm upgrade convertxai ./deploy/helm/convertxai
```

---

## 3. Blue-Green Zero-Downtime Releases

Blue-Green maintains two distinct, identical deployment fleets (`blue` and `green`). The Kubernetes Service selector points to whichever color is currently active.

### 3.1 Configuration in `values.yaml`

```yaml
deploymentStrategy:
  type: "BlueGreen"
  blueGreen:
    enabled: true
    activeColor: "blue"            # Service routes to Blue
    blue:
      imageTag: "v1.1.0"
      replicaCount: 3
    green:
      imageTag: "v1.2.0"
      replicaCount: 3
```

### 3.2 Cutover & Instant Rollback

```bash
# 1. Verify Green fleet is completely healthy and passing probes
kubectl get pods -l app.kubernetes.io/name=convertxai-api,color=green

# 2. Switch public traffic to Green
python deploy/helm/scripts/manage_rollout.py bluegreen-switch --color green
helm upgrade convertxai ./deploy/helm/convertxai

# 3. If any anomaly is observed, instant 1-second rollback:
python deploy/helm/scripts/manage_rollout.py bluegreen-switch --color blue
helm upgrade convertxai ./deploy/helm/convertxai
```
