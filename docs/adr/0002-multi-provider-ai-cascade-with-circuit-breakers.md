# ADR 0002: Multi-Provider AI Cascade with Circuit Breakers

## Deciders
Lead AI Engineer, Platform Reliability Engineer, Security Architect

## Context
ConvertX AI provides core AI features including interactive document Q&A (RAG), summarization, optical character recognition (OCR), resume analysis, and multilingual translation. Relying exclusively on a single commercial AI provider exposes the platform to catastrophic failure modes:

1. **Rate Limiting & Quota Depletion**: Upstream commercial APIs enforce strict Requests-Per-Minute (RPM) and Tokens-Per-Minute (TPM) limits, returning HTTP 429 errors during traffic spikes.
2. **Provider Outages**: Commercial cloud services experience periodic degradation, regional network partitions, and unexpected downtime.
3. **Latency & Cost Disparities**: Heavy models (e.g., GPT-4o) are cost-prohibitive for high-frequency summarization tasks, while ultra-fast LPU providers (Groq) excel at low latency.
4. **Air-Gapped & Offline Deployments**: Enterprise deployments and local developers require a local fallback that runs with zero cloud connectivity.

## Decision
We implement a **5-Tier Autonomous Fallback Cascade with Real-Time Circuit Breakers**:

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Client
    participant Mgr as AIProviderManager
    participant Groq as Tier 1: Groq (Llama 3)
    participant Gemini as Tier 2: Google Gemini
    participant OpenAI as Tier 3: OpenAI (GPT-4o)
    participant Ollama as Tier 4: Local Ollama
    participant Mock as Tier 5: Dev Mock

    User->>Mgr: POST /api/ai/ask-document
    Mgr->>Mgr: Check Circuit Breaker States
    
    alt Groq Available (Circuit Closed)
        Mgr->>Groq: Generate Completion
        alt Groq Returns 200 OK
            Groq-->>Mgr: Response Text
            Mgr-->>User: Final Answer (Provider: groq)
        else Groq 429 Rate Limit / Timeout
            Groq-->>Mgr: Error / Timeout (Record Failure)
            Mgr->>Gemini: Fallback to Tier 2
        end
    end

    alt Gemini Available
        Gemini-->>Mgr: Success / Failure
    end

    alt Fallback to Tier 4 (Local Ollama)
        Mgr->>Ollama: POST http://localhost:11434/api/generate
        Ollama-->>Mgr: Offline Generated Output
        Mgr-->>User: Final Answer (Provider: ollama)
    end
```

### 1. Provider Priority Chain
1. **Tier 1: Groq (`llama3-8b-8192` / `llama3-70b-8192`)**: Ultra-fast LPU inference (500+ tokens/sec) for instant document summarization and classification.
2. **Tier 2: Google Gemini (`gemini-1.5-flash` / `gemini-1.5-pro`)**: Massive context window (1M tokens) for multi-document synthesis and cross-modal reasoning.
3. **Tier 3: OpenAI (`gpt-4o-mini` / `gpt-4o`)**: Industry-standard accuracy for structured JSON extraction and complex financial invoice parsing.
4. **Tier 4: Local Ollama / Llama.cpp (`http://localhost:11434`)**: Privacy-first, zero-cloud offline fallback for air-gapped on-premise environments.
5. **Tier 5: Dev Mock Synthesizer**: Safe local development fallback preventing crashes when no API keys are configured.

### 2. Circuit Breaker Mechanism
- Tracked per provider via `ProviderHealth`.
- **Threshold**: 3 consecutive failures (timeouts or HTTP 5xx) trip the circuit breaker.
- **Duration**: Provider is quarantined for 60 seconds. All incoming requests immediately skip the quarantined provider, avoiding latency penalties.
- **Recovery**: After 60 seconds, a single request probes the provider. A successful response resets the failure counter to 0.

## Consequences

### Positive
- **99.99% Availability**: Outages at any single cloud provider are invisible to end users.
- **Cost & Latency Optimization**: Requests execute on the fastest, least expensive provider first.
- **Zero-Cloud Capability**: Complete local document understanding via local Ollama.

### Negative
- **Output Variance**: Subtle stylistic variations across models (Llama 3 vs Gemini vs GPT-4o).
- **Latency on Tripping**: The initial failing request incurs a timeout before falling back to the next tier.

## References in Codebase
- Provider Manager: [backend/app/services/ai/provider_manager.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/services/ai/provider_manager.py)
- AI Provider Facade: [backend/app/services/ai/ai_provider.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/services/ai/ai_provider.py)
- Analytics API: [backend/app/api/ai.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/api/ai.py)