# 🚨 ConvertX AI — Enterprise Incident Response Runbook & On-Call Playbook

> **Target Audience:** SREs, DevOps Engineers, and On-Call Software Engineers  
> **Escalation SLA:** SEV-1 < 15 min | SEV-2 < 30 min | SEV-3 < 2 hr | SEV-4 < 24 hr

---

## 1. Incident Severity Classification Matrix

| Severity | Definition | Examples | Response SLA | Comms Cadence |
|---|---|---|:---:|:---:|
| **SEV-1 (Critical)** | Catastrophic outage affecting core file conversion, user auth, or persistent data loss. | Total API downtime, database primary failure, severe security breach. | **< 15 min** | Every 15 min |
| **SEV-2 (Major)** | Major functionality impaired with no immediate workaround; high error rate. | Celery worker processing halted, payment gateway down, AI cascade failure. | **< 30 min** | Every 30 min |
| **SEV-3 (Moderate)** | Non-critical functionality degraded; viable workaround exists. | Single tool failure (e.g., GIF generator), slow background email dispatch. | **< 2 hours** | Every 2 hours |
| **SEV-4 (Minor)** | Minor cosmetic or documentation issues, negligible user impact. | UI typo, minor analytics lag, non-impacting metrics glitch. | **< 24 hours** | On resolution |

---

## 2. Incident Roles & Command Structure

During a SEV-1 or SEV-2 incident, three explicit roles are assigned:

1. **Incident Commander (IC)**:
   - Owns the incident bridge, decision-making, and resource allocation.
   - Shields the team from external interruptions and assigns tasks.
2. **Technical Lead (TL)**:
   - Leads technical diagnosis, root-cause investigation, and patch execution.
3. **Communications Lead (CL)**:
   - Updates the status page, notifies stakeholders, and coordinates user messaging.

---

## 3. Diagnostic & Remediation Playbooks

### 🔧 Playbook A: PostgreSQL Connection Pool Exhaustion & Deadlocks

**Symptoms:** `/health/ready` returns 503; logs show `QueuePool limit of size 20 overflow 10 reached, connection timed out`.

**Immediate Actions:**
1. Check active database connections:
   ```bash
   kubectl exec -it deployment/postgres -n docuflow -- psql -U postgres -d convertxai -c "
   SELECT count(*), state FROM pg_stat_activity GROUP BY state;"
   ```
2. Identify slow or blocking queries:
   ```sql
   SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
   FROM pg_stat_activity
   WHERE (now() - pg_stat_activity.query_start) > interval '10 seconds'
     AND state != 'idle';
   ```
3. Terminate runaway blocking queries:
   ```sql
   SELECT pg_terminate_backend(pid) FROM pg_stat_activity
   WHERE duration > interval '30 seconds' AND state != 'idle' AND query NOT ILIKE '%VACUUM%';
   ```
4. If connection leak persists, scale API pods or increase pool size via Helm:
   ```bash
   helm upgrade convertxai deploy/helm/convertxai --set api.poolSize=40 --reuse-values
   ```

---

### 🔧 Playbook B: Redis Broker Disconnection / OOM Eviction

**Symptoms:** Worker jobs not starting; logs indicate `redis.exceptions.ConnectionError` or `OOM command not allowed when used memory > 'maxmemory'`.

**Immediate Actions:**
1. Check Redis memory usage:
   ```bash
   kubectl exec -it deployment/redis -n docuflow -- redis-cli INFO memory
   ```
2. Identify memory-heavy keys:
   ```bash
   kubectl exec -it deployment/redis -n docuflow -- redis-cli --bigkeys
   ```
3. If memory is exhausted, enforce eviction policy:
   ```bash
   kubectl exec -it deployment/redis -n docuflow -- redis-cli CONFIG SET maxmemory-policy allkeys-lru
   ```
4. Clear transient worker result backlogs if non-critical:
   ```bash
   kubectl exec -it deployment/redis -n docuflow -- redis-cli UNLINK celery-task-meta-*
   ```

---

### 🔧 Playbook C: Celery Queue Starvation / Worker Backlog

**Symptoms:** Queue Processing Lag SLO (>60s) alert fires; conversion jobs remain in `PENDING` state.

**Immediate Actions:**
1. Inspect queue lengths across Celery queues:
   ```bash
   kubectl exec -it deployment/celery-worker-pdf -n docuflow -- celery -A app.worker.celery_app inspect active
   ```
2. Scale up Celery worker replicas dynamically:
   ```bash
   kubectl scale deployment/celery-worker-pdf -n docuflow --replicas=8
   kubectl scale deployment/celery-worker-media -n docuflow --replicas=6
   ```
3. Purge poison pills (tasks repeatedly causing segmentation faults):
   ```bash
   celery -A app.worker.celery_app purge -Q dead_letter
   ```

---

### 🔧 Playbook D: AI Provider 429 Cascade Exhaustion

**Symptoms:** AI requests fail across Groq, Gemini, and OpenAI; circuit breakers tripped.

**Immediate Actions:**
1. Check provider circuit breaker health:
   ```bash
   curl -s http://localhost:8000/api/ai/analytics | jq .provider_health
   ```
2. Verify local Ollama offline fallback provider status:
   ```bash
   curl -s http://localhost:11434/api/tags
   ```
3. If local Ollama is offline, start local worker or switch to emergency provider key:
   ```bash
   kubectl set env deployment/api OPENAI_API_KEY=sk-secondary-backup-key
   kubectl rollout restart deployment/api -n docuflow
   ```

---

### 🔧 Playbook E: Cloudflare Origin Down (Error 521 / 522)

**Symptoms:** Cloudflare edge returns 521/522; ingress traffic fails to reach cluster.

**Immediate Actions:**
1. Verify Ingress Controller health:
   ```bash
   kubectl get pods -n ingress-nginx
   ```
2. Check external IP / load balancer status:
   ```bash
   kubectl get svc -n ingress-nginx
   ```
3. Test direct origin connection (bypassing CDN):
   ```bash
   curl -k -H "Host: convertx.ai" https://<ORIGIN_LB_IP>/health/live
   ```

---

## 4. Blameless Post-Mortem Template

Every SEV-1 and SEV-2 incident requires a completed blameless post-mortem within 48 hours:

```markdown
# Incident Post-Mortem: [YYYY-MM-DD Incident Title]

## Summary
- **Date & Time:** YYYY-MM-DD HH:MM UTC
- **Duration:** XX minutes
- **Severity:** SEV-1 / SEV-2
- **Lead / Incident Commander:** [Name]
- **Impact:** [X% of users experienced conversion delays; Y jobs impacted]

## Timeline (UTC)
- **HH:MM** - Anomaly detected via Prometheus Alert [AlertName]
- **HH:MM** - Incident Commander paged; triage started
- **HH:MM** - Root cause identified
- **HH:MM** - Remediation applied
- **HH:MM** - Service restored and verified

## Root Cause
[Detailed 5-Whys technical analysis explaining what happened without assigning individual blame]

## Action Items
| Action Item | Type | Owner | Due Date | Ticket |
|---|---|---|---|---|
| Fix connection leak in batch task | Preventative | @dev | YYYY-MM-DD | #1234 |
| Add Prometheus alert for pool size > 85% | Detection | @sre | YYYY-MM-DD | #1235 |
```