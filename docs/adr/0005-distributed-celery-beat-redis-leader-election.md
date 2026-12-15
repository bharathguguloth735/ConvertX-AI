# ADR 0005: Distributed Celery Beat Scheduler with Redis Leader Election

## Deciders
Principal DevOps Engineer, SRE Lead, Backend Architect

## Context
ConvertX AI relies on periodic scheduled tasks for mission-critical platform hygiene:
1. Enforcing the strict **2-hour temporary file deletion retention policy** for privacy compliance.
2. Resetting free tier daily conversion quotas at midnight UTC.
3. Synchronizing JWT token revocation blacklists across worker replicas.
4. Dispatching subscription renewal and webhook retry tasks.

By default, Celery Beat does not support multi-replica deployments. Running multiple Celery Beat pods causes duplicate cron task executions (e.g., deducting billing credits twice). However, running a single Celery Beat pod in Kubernetes creates an intolerable **Single Point of Failure (SPOF)**: if the pod crashes, is evicted, or hangs, periodic tasks halt until Kubernetes reschedules it.

## Decision
We implement **High-Availability Distributed Celery Beat Scheduling using Redis Atomic Mutex Leader Election** via `DistributedRedisBeatScheduler`:

```mermaid
stateDiagram-v2
    [*] --> Standby: Pod Boots in Kubernetes
    Standby --> Leader: Acquire Redis Lock (SET NX EX 15s) Success
    Standby --> Standby: Lock Held by Another Node (Sleep & Retry)
    
    state Leader {
        [*] --> ScheduleTasks: Start ClockTick
        ScheduleTasks --> Heartbeat: Send Lock Keep-Alive (every 5s)
        Heartbeat --> ScheduleTasks: Renewed Successfully
    }
    
    Leader --> Standby: Network Drop / Lock Renewal Failed
    Leader --> [*]: Pod Shutdown / Termination
    
    note right of Standby
        Standby continuously monitors
        celery:beat:leader_lock.
        Takes over within 15s of leader death.
    end note
```

### 1. Atomic Mutex Lease Mechanism
- All Celery Beat pods boot concurrently across distinct Kubernetes worker nodes.
- Each pod generates a unique `scheduler_id` (UUID + hostname).
- The scheduler executes an atomic Redis command:
  ```
  SET celery:beat:leader_lock <scheduler_id> NX EX 15
  ```
- **Only the elected leader pod** is granted execution rights to evaluate periodic task schedules and enqueue jobs.

### 2. Active-Passive Heartbeat & Automatic Failover
- The active leader renews its lock lease every 5 seconds (`EXPIRE celery:beat:leader_lock 15`).
- Passive standby replicas monitor the key without dispatching tasks.
- If the active leader pod terminates or suffers network isolation, its lock key expires within 15 seconds.
- A standby pod immediately acquires the expired lock and assumes leadership with zero manual intervention and zero missed schedules.

## Consequences

### Positive
- **Eliminates SPOF**: Zero downtime for periodic data purging and quota maintenance.
- **Exactly-Once Dispatch**: Guarantees tasks are never triggered multiple times across replicas.
- **Seamless Rolling Updates**: Kubernetes can safely terminate and restart scheduler pods during cluster upgrades.

### Negative
- **Redis Dependency**: Requires high-availability Redis to coordinate leader election.

## References in Codebase
- Distributed Scheduler Implementation: [backend/app/workers/distributed_beat.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/workers/distributed_beat.py)
- Unified Celery App Configuration: [backend/app/workers/celery_app.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/workers/celery_app.py)
- Helm Celery Deployment: [deploy/helm/convertxai/templates/celery-beat-deployment.yaml](file:///d:/ConvertX%20AI/docuflow-ai/deploy/helm/convertxai/templates/celery-beat-deployment.yaml)
- Verification Suite: [backend/tests/test_realtime_websocket_and_beat.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/tests/test_realtime_websocket_and_beat.py)