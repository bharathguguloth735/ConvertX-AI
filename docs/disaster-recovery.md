# 🛡️ ConvertX AI — Enterprise Disaster Recovery (DR) Runbook

## 1. Objectives & Metrics
- **RTO (Recovery Time Objective)**: **< 15 minutes** (Maximum allowable downtime for full service restoration).
- **RPO (Recovery Point Objective)**: **< 5 minutes** (Maximum allowable data loss window).
- **Service Tier**: Tier 1 Mission-Critical Document Processing & User Data Platform.

---

## 2. Infrastructure Architecture & Topology

| Component | Primary Region (`us-east-1`) | Secondary Region (`us-west-2`) | Replication / Sync Mechanism |
|-----------|------------------------------|--------------------------------|------------------------------|
| **Compute** | EKS Cluster `us-east-1-primary` | EKS Cluster `us-west-2-dr` | GitOps ArgoCD / Flux Helm Mirroring |
| **Relational DB** | Aurora PostgreSQL 16 Multi-AZ | Aurora Global Database Read Replica | Sub-second storage replication (< 1s lag) |
| **NoSQL DB** | MongoDB Atlas Primary (`us-east-1`) | MongoDB Atlas Multi-Region Replica (`us-west-2`) | Continuous multi-region consensus sync |
| **Cache & Queues** | ElastiCache Redis 7 Primary | ElastiCache Redis 7 Multi-AZ Global Datastore | Async cross-region replication (< 5s lag) |
| **Object Storage** | S3 `convertxai-uploads-primary` | S3 `convertxai-uploads-dr` | S3 Cross-Region Replication (CRR) + Versioning |
| **DNS & Edge** | Cloudflare Global Anycast Edge | Cloudflare Global Anycast Edge | Cloudflare Load Balancing Health-Checks & Traffic Steering |

---

## 3. Disaster Scenarios & Failover Procedures

### Scenario A: Primary Cloud Region Total Outage

```mermaid
sequenceDiagram
    autonumber
    participant Mon as Prometheus / Cloudflare Health Check
    participant Eng as SRE Incident Commander
    participant DNS as Cloudflare Traffic Steering
    participant DB as Aurora PostgreSQL Global DB
    participant K8s as EKS Secondary Cluster (us-west-2)

    Mon->>Eng: PagerDuty Alert (Primary Region Down, P99 > 5000ms / 5xx > 10%)
    Eng->>Eng: Confirm Outage via Cloudflare & AWS Health Dashboard
    Eng->>DB: Promote Secondary Aurora Replica to Primary Master
    DB-->>Eng: Aurora Promotion Completed (< 2 min)
    Eng->>K8s: Scale Up Worker & API Pod Deployments (HPA minReplicas=20)
    Eng->>DNS: Shift Cloudflare DNS Traffic Steering Pool to us-west-2
    DNS-->>Eng: 100% Traffic routed to us-west-2 Edge (< 60s)
    Eng->>Eng: Run `python scripts/smoke_test.py --target-url https://api.convertxai.com`
```

#### Step-by-Step Execution:
1. **Declare Incident**:
   Open Incident Bridge on Slack `#incident-war-room`.
2. **Promote Secondary Database**:
   ```bash
   aws rds failover-global-cluster \
     --global-cluster-identifier convertxai-global-db \
     --target-db-cluster-identifier arn:aws:rds:us-west-2:123456789012:cluster:convertxai-db-replica
   ```
3. **Promote Redis Datastore**:
   ```bash
   aws elasticache failover-global-replication-group \
     --global-replication-group-id convertxai-redis-global \
     --primary-region us-west-2 \
     --primary-replication-group-id convertxai-redis-replica
   ```
4. **Scale Up Secondary EKS Capacity**:
   ```bash
   kubectl --context us-west-2 scale deployment convertxai-api --replicas=15 -n convertxai
   kubectl --context us-west-2 scale deployment convertxai-celery-worker --replicas=25 -n convertxai
   ```
5. **Failover Cloudflare Traffic Steering**:
   ```bash
   curl -X PATCH "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/load_balancers/$LB_ID" \
     -H "Authorization: Bearer $CF_API_TOKEN" \
     -d '{"default_pools": ["pool-us-west-2-dr"], "fallback_pool": "pool-us-west-2-dr"}'
   ```
6. **Execute Verification Smoke Tests**:
   ```bash
   python scripts/smoke_test.py --target-url "https://api.convertxai.com"
   ```

---

## 4. Point-In-Time Database Recovery (PITR)

If data corruption or accidental mutation occurs:
1. Identify exact corruption timestamp $T_{incident}$.
2. Restore Aurora DB to $T_{incident} - 60s$:
   ```bash
   aws rds restore-db-cluster-to-point-in-time \
     --source-db-cluster-identifier convertxai-production-db \
     --target-db-cluster-identifier convertxai-recovery-pitr \
     --restore-to-time 2026-11-23T01:30:00Z \
     --vpc-security-group-ids sg-0123456789abcdef
   ```
3. Validate recovered state against read-only queries.
4. Repoint API connection string via AWS Secrets Manager or Kubernetes ExternalSecrets.

---

## 5. Failback & Post-Mortem Procedure
1. Verify primary region stability for > 60 minutes with zero synthetic probe errors.
2. Establish reverse replication from secondary to primary.
3. Schedule low-traffic maintenance window (02:00 UTC).
4. Shift traffic gradually via Cloudflare weighted pools (10% → 50% → 100%).
5. Complete Root Cause Analysis (RCA) within 48 hours.
