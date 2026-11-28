# FRAMORA AI Provider Specification

> **Status:** Draft — architecture proposal grounded in inspected project sources  
> **Version:** 1.0  
> **Last updated:** 2026-11-24  
> **Product:** FRAMORA — Where Ideas Become Motion.  
> **Target public launch:** 2027-01-01 (planning target, not a delivery commitment)  
> **Scale objective:** 100,000 registered users (not a concurrency or throughput guarantee)

## 1. Document Information

### 1.1 Purpose

Define the provider-independent AI infrastructure that FRAMORA will use to classify AI tasks, select approved providers and models, validate outputs, account for provider usage and cost, integrate with customer credits, and operate safely.

This is an architecture and engineering specification. It does not implement adapters, change application code, configure credentials, or certify any provider.

### 1.2 Scope

In scope: text reasoning and generation, structured production planning, optional image generation, intended voice generation, transcription/alignment, provider/model registry, routing, fallbacks, usage, pricing, credit integration, prompts, caching, security, observability, evaluation, administration, testing, and rollout.

Out of scope: deterministic video rendering itself, payment processor selection, final commercial prices, legal approval of provider terms, and arbitrary AI-generated code execution.

### 1.3 Source inventory and confidence

The following sources were present and inspected in the supplied repository snapshot:

- `PRD.md`
- `FEATURES.md`
- `DESIGN.md`
- `ARCHITECTURE.md`
- `docs/architecture/SYSTEM_DESIGN.md`
- `docs/SECURITY.md`
- `docs/database/DATABASE_SCHEMA.md`
- `docs/api/API_SPEC.md`
- `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`
- `server/lib/llm.ts`
- `server/index.ts`
- `.env.example`
- `package.json`
- Relevant route and data-model references described by the API and security specifications.

The original complete ChatGPT planning conversation was not available as a readable export in this execution. This specification therefore does not claim to have inspected it. Historical planning details are treated as confirmed only where repeated in accessible project documentation.

| Source | Use | Confidence |
|---|---|---|
| PRD | Approved product direction and provider requirements | High for written requirements; commercial details still open |
| SECURITY | Threat model and required controls | High |
| FEATURES | Current and target feature distinctions | High |
| SYSTEM_DESIGN / ARCHITECTURE | Technical boundaries | High |
| DATABASE_SCHEMA | Proposed AI usage and pricing data model | Proposed target, not deployed evidence |
| API_SPEC | Current endpoint and AI gateway status | High for inspected source snapshot |
| VIDEO_PIPELINE_AND_RENDERER_SPEC | AI-to-renderer boundary | Proposed target plus current renderer audit |
| `server/lib/llm.ts` | Existing provider adapter implementation | Direct source evidence |
| `.env.example` | Credential/configuration variable names only | Direct source evidence; values are not inspected |

### 1.4 Current status labels

- **CURRENT:** directly found in the inspected repository snapshot.
- **PRD-DIRECTION:** explicitly described in accessible product requirements.
- **PROPOSED:** architecture specified here, not implemented.
- **OPEN:** requires owner, security, legal, or finance decision.
- **UNVERIFIED:** capability, price, model, account entitlement, or provider term has not been verified.
- **FUTURE:** useful but not currently justified as an MVP dependency.

## 2. Executive Summary

FRAMORA requires a central server-side AI gateway. Product features should request capabilities such as `script.generate` or `production_plan.generate`; they must not choose arbitrary provider endpoints or pass provider credentials. The gateway resolves the task against an approved model registry, checks entitlement and budgets, selects a compatible provider/model, executes a normalized adapter, validates the result, records actual usage and provider cost, then coordinates credit settlement through a separate billing service.

**Current implementation is much smaller:** `server/lib/llm.ts` supports `local-deterministic`, optional OpenAI, and optional Anthropic text generation. The provider is selected by environment variables. It has a 30-second timeout and two total attempts, but no central task router, model registry, capability registry, effective-dated pricing, provider health/circuit breaker, normalized usage ledger, structured output enforcement, or customer credit integration. The default path is a deterministic local drafting engine.

PRD direction identifies Anthropic as a customer-facing option for complex scripts, storytelling, scene JSON and planning when enabled; cost-effective models or deterministic code for lightweight work; and ElevenLabs as the intended voice provider if enabled. The current repository does not prove an operational ElevenLabs integration. Image generation, transcription, embeddings, and other providers must not be assumed approved merely because they were discussed historically.

The gateway must never call text-to-video or AI video-generation services. AI may assist with scripts, analysis, and declarative scene plans; the deterministic renderer produces the video.

### 2.1 Non-negotiable principles

1. All customer-facing AI calls pass through trusted backend services.
2. Provider credentials remain server-side.
3. Business features depend on task capabilities, not provider-specific SDKs.
4. Every model must be approved for the exact task and capability.
5. No silent quality downgrade for critical production tasks.
6. Every output is parsed, schema-validated, business-validated, and safety-validated.
7. AI output is untrusted data, never executable code.
8. Actual provider usage and cost are distinct from customer credits.
9. Credit reservation and settlement are performed by the billing ledger, not adapters.
10. Retries and repair loops are bounded and idempotent where possible.
11. Free-tier quotas are not dependable commercial infrastructure.
12. No provider is production-approved solely because a basic API call succeeds.

## 3. Product and AI Scope

### 3.1 Production workflow integration

| Workflow step | AI responsibility | Non-AI responsibility |
|---|---|---|
| Input intake | Optional classification and brief extraction | Authentication, upload validation, ownership |
| Content analysis | Audience, purpose, narrative and constraints analysis | Persist normalized brief and validate |
| Script | Generate, revise, critique and structure narration | Versioning, deterministic counts and validation |
| Voice | Optional provider TTS when approved | User upload, media probing, storage |
| Production planning | Produce structured plan and scene data | Schema/business/capability validation |
| Storyboard | Optional scene descriptions or visual assistance | Deterministic preview and editing |
| Approval | No autonomous approval | User approval bound to exact immutable revision |
| Rendering | No AI video generation | Registered deterministic renderer and FFmpeg pipeline |
| QA | Optional diagnostic summary only | Technical QA gates and human review |

### 3.2 Explicitly excluded

- AI video generation and text-to-video APIs.
- Model-generated shell, Python, JavaScript, FFmpeg filtergraphs, filesystem paths, or unrestricted URLs.
- Provider adapters called directly from frontend code.
- Provider-supplied costs or token counts accepted from the browser.
- Unapproved voice cloning or identity replication.
- Automatic production-plan approval by an AI model.
- Using internal Claude Code subscription expenses as FRAMORA customer production costs.

## 4. Current Implementation Audit

### 4.1 Existing implementation

`server/lib/llm.ts` exports:

- `LlmProviderId = 'local-deterministic' | 'openai' | 'anthropic'`.
- `activeProvider()`.
- `generateDraft(...)`.
- `requestCorrection(...)`.

Observed behavior:

1. `VISTOON_LLM_PROVIDER` selects `openai` or `anthropic`.
2. OpenAI is considered configured only when `OPENAI_API_KEY` exists.
3. Anthropic is considered configured only when `ANTHROPIC_API_KEY` exists.
4. `VISTOON_LLM_MODEL` overrides the model identifier.
5. Current fallback model identifiers in source are `gpt-4o-mini` and `claude-3-5-sonnet-latest`.
6. If provider configuration is absent or unrecognized, deterministic local drafting is used.
7. OpenAI uses `POST https://api.openai.com/v1/chat/completions`.
8. Anthropic uses `POST https://api.anthropic.com/v1/messages` with `anthropic-version: 2023-06-01`.
9. Hosted calls use a 30-second timeout and two total attempts.
10. The adapter returns text, provider label, model label and latency.
11. The adapter does not return a normalized token-usage object or provider request ID.
12. Script generation and correction are the observed task use cases.

The source catches errors for each attempt and finally throws a generic provider-unavailable error containing the last error message. A production implementation must normalize and redact errors before they reach logs or users.

### 4.2 Environment conventions discovered

`.env.example` documents these names (not secret values):

- `VISTOON_LLM_PROVIDER`
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `VISTOON_LLM_MODEL`

The provider settings are commented optional examples. No evidence establishes that production credentials exist or that a provider is configured in any deployed environment. Preserve historical `VISTOON_*` identifiers until an explicitly approved compatibility migration.

### 4.3 Dependencies discovered

`package.json` does not list official OpenAI or Anthropic SDK dependencies. The current adapter uses built-in `fetch`. The package manifest does not demonstrate image-generation, ElevenLabs, speech-to-text, alignment, or embedding SDKs.

### 4.4 Current versus target matrix

| Capability | Current evidence | Target status |
|---|---|---|
| Deterministic script drafting | Present | Retain as clearly labeled local fallback/test adapter; do not misrepresent as hosted AI |
| OpenAI text | Optional adapter in source | Provider approval/model capability verification required |
| Anthropic text | Optional adapter in source | PRD customer-facing option when enabled; production governance incomplete |
| Structured scene planning | Not proven as complete gateway capability | PRD/renderer target; schema-gated |
| Image generation | No verified adapter | OPEN / future unless approved |
| ElevenLabs TTS | No verified adapter | Intended provider direction; not implemented in inspected snapshot |
| Speech transcription | No dedicated provider adapter/API found | OPEN |
| Forced alignment | No real alignment adapter found | OPEN |
| Embeddings/vector search | No demonstrated product requirement or adapter | Do not add by default |
| Provider usage/cost metering | Basic provider label and usage_records exist; not complete | Proposed normalized metering |
| Credit wallet/ledger | Not implemented in inspected snapshot | Proposed separate billing subsystem |

### 4.5 Known gaps and risks

- No centralized gateway service or task registry.
- Provider and model selection is a single environment choice, not task routing.
- No per-provider capability declarations.
- No model quality promotion gate.
- No effective-dated pricing lookup in the adapter.
- No normalized input/output/cached token extraction.
- No audio/image usage measurement.
- No provider request ID or reconciliation contract.
- No customer credit reservation or settlement.
- No circuit breaker or provider health state.
- No provider-specific concurrency limiter.
- No demonstrated prompt version registry.
- No demonstrated privacy policy by provider/task/data class.
- No dedicated admin provider configuration workflow.
- Existing SQLite `usage_records` is not a credit ledger.
- The current production startup guard remains in force; this specification does not authorize changing it.

## 5. Architecture Overview

### 5.1 Logical components

1. **Frontend:** submits feature intent and displays normalized results, status and user-visible quality/fallback notices. It never holds privileged provider credentials.
2. **Backend API:** authenticates, authorizes project ownership, validates request size and input, and creates a trusted task request.
3. **AI task orchestrator:** resolves task type, policy, prompt version, output schema and execution budget.
4. **AI Provider Gateway:** coordinates eligibility, routing, reservation, adapter execution, validation, metering and normalized response.
5. **Provider adapters:** translate the normalized request into provider-specific HTTP/API calls and normalize responses/errors.
6. **Model registry:** stores approved provider/model versions, capabilities, modalities, constraints and lifecycle status.
7. **Routing engine:** selects only eligible candidates and records why a candidate was chosen.
8. **Usage metering:** captures provider-reported usage and reconciliation state.
9. **Cost calculator:** applies the effective pricing version and records internal provider cost.
10. **Credit service:** atomically reserves, settles or releases customer credits via the separate immutable ledger.
11. **Observability:** emits sanitized metrics, traces and operational events.
12. **Admin configuration:** allows authorized operators to change approved provider/model/policy/pricing state with review and audit.

### 5.2 Architecture diagram

```mermaid
flowchart LR
  UI[FRAMORA UI] --> API[Backend API]
  API --> AUTH[Auth and Ownership]
  AUTH --> ORCH[AI Task Orchestrator]
  ORCH --> GW[AI Provider Gateway]
  GW --> REG[Provider and Model Registry]
  GW --> ROUTE[Policy and Routing Engine]
  GW --> CREDIT[Credit Service]
  CREDIT --> LEDGER[Credit Ledger]
  ROUTE --> ADAPTER[Provider Adapter Interface]
  ADAPTER --> AN[Anthropic Adapter]
  ADAPTER --> OA[OpenAI Adapter]
  ADAPTER --> VO[Approved Voice Adapter]
  ADAPTER --> IMG[Approved Image Adapter]
  AN --> EXT[External Provider APIs]
  OA --> EXT
  VO --> EXT
  IMG --> EXT
  GW --> VALIDATE[Output Validation]
  VALIDATE --> METER[Usage Metering and Cost]
  METER --> USAGE[AI Usage Records]
  GW --> OBS[Metrics, Traces, Alerts]
  ADMIN[Admin Control Plane] --> REG
  ADMIN --> ROUTE
```

Provider adapters in this diagram are target extension points. Only the OpenAI and Anthropic text adapters are evidenced in the current source.

### 5.3 Internal request contract

Internal services request a capability, not a provider:

```ts
type AiTaskRequest<TInput = unknown> = {
  requestId: string;
  taskType: string;
  feature: string;
  userId: string;                 // derived by trusted backend, never trusted from client
  projectId?: string;
  conversationId?: string;
  input: TInput;
  outputSchemaId?: string;
  outputSchemaVersion?: string;
  promptId: string;
  promptVersion: string;
  qualityTier: "standard" | "high" | "critical";
  dataClassification: "public" | "internal" | "user_private" | "sensitive";
  idempotencyKey: string;
  deadlineAt?: string;
  maxProviderCost?: { amountMinor: string; currency: string };
  userConsent?: {
    externalProviderProcessing: boolean;
    providerClass?: string;
  };
};
```

This is a proposed internal contract, not an existing public API request. Do not expose provider selection, cost, user ID, role or credit balance as client authority.

### 5.4 Trust boundaries

- User input and uploaded content are untrusted.
- Provider responses are untrusted.
- Prompt templates are privileged, versioned application configuration.
- Provider credentials are secret-manager material.
- The AI gateway is a privileged backend service.
- The renderer receives validated declarative scene data only; it must not receive arbitrary provider output or provider credentials.
- Billing ledger operations are owned by the billing service/database functions, not provider adapters.

## 6. AI Task Classification

Task categories must be stable identifiers. Feature code maps its action to a task category; the user cannot override the category to obtain a cheaper or more privileged model.

| Task ID | Category | Examples | Quality posture | MVP disposition |
|---|---|---|---|---|
| `reasoning.plan` | Complex reasoning and production planning | Narrative strategy, multi-step plan | High/critical; no silent downgrade | PRD direction |
| `script.generate` | Script/content generation | Full script, narration | Quality-sensitive | Current script path exists |
| `script.revise` | Script/content generation | Improve, shorten, expand | Quality-sensitive | Current correction path exists |
| `text.lightweight` | Lightweight text | Titles, tags, metadata | Cost optimized; deterministic first | Proposed |
| `plan.structured` | Structured data | Scene JSON, timeline plan | Strict schema and business validation | Target |
| `asset.image.generate` | Image generation | Still image, variation | Only approved image provider/capability | Open |
| `asset.image.edit` | Image editing | Edit/reference image | Only if verified | Open |
| `voice.generate` | Audio/voice | Text-to-speech | Explicit voice/provider approval | ElevenLabs intended |
| `speech.transcribe` | Transcription | Transcript and timestamps | Accuracy and language verified | Open |
| `speech.align` | Forced alignment | Word timestamps for supplied audio | Provenance required | Open |
| `embedding.create` | Embeddings/retrieval | Semantic index | Do not enable absent requirement | Future/open |

### 6.1 Complex reasoning and planning

Use an approved high-quality reasoning/text model with sufficient context and structured output support. PRD identifies a premium Anthropic class for complete scripts, complex storytelling, complex scene JSON, production planning and advanced repair when enabled. Exact model IDs, current availability, context size, price and rate limits remain unverified and must be loaded from verified provider documentation and account configuration.

### 6.2 Script and content generation

Support generation and revision with prompt versioning, deterministic word/character measurement, user-provided facts marked as unverified unless sourced, and immutable script versions. Provider output must not overwrite prior approved content without a new version.

### 6.3 Lightweight text tasks

Prefer deterministic code for formatting, character counting, metadata transforms and classification where rules suffice. If an LLM is justified, route to a model meeting a configurable quality floor. Cost optimization must not remove facts or constraints needed for correctness.

### 6.4 Structured data generation

Require strict JSON schema or equivalent constrained output where supported. Regardless of provider mode, application-side parsing, schema validation, business validation and registered renderer capability validation are mandatory. Invalid output is rejected or subjected to a bounded repair policy.

### 6.5 Image generation

No image provider is confirmed in the inspected approved source set. Before enabling, verify: text-to-image, image-to-image, editing, reference image, aspect ratios, resolution, seed/reproducibility, safety controls, content rights, usage units, privacy/retention, regions, price and cancellation. Character consistency must be measured rather than assumed.

### 6.6 Audio and voice generation

PRD describes ElevenLabs as the intended customer-facing voice provider if enabled. The API and security audits found no verified integration in the inspected snapshot. Voice selection must be restricted to a tested allowlist; language, voice, settings, duration and format compatibility must be checked before charge. Voice cloning requires a separate legal/consent/security decision and is not approved by this document.

### 6.7 Transcription and alignment

No dedicated transcription or real forced-alignment provider is verified. A future adapter must report language, timestamp granularity, confidence, speaker features (if approved), model/version, audio hash and provenance. Never label estimated proportional timestamps as real forced alignment.

### 6.8 Embeddings and retrieval

No vector database or embedding provider is justified by the current inspected product requirements. Add only when a specific feature requires semantic retrieval and its privacy, retention, deletion, quality and cost model is approved.

## 7. Provider and Model Registry

### 7.1 Registry entities

The logical registry contains:

- `provider`: stable provider identity, service class, terms/privacy review status, supported regions, credential reference, operational status.
- `provider_capability`: provider capability contract, modality, operation, input/output formats, limitations and verification evidence.
- `model`: stable internal model ID and provider model identifier/version.
- `model_capability`: capability-specific model constraints and evidence.
- `model_pricing_version`: effective-dated rate card reference.
- `model_approval`: approval scope, task classes, quality tier, environment, approver and expiry/review date.
- `provider_health_state`: current operational status, last check, circuit state and evidence.
- `routing_policy`: task-level candidate rules and fallback restrictions.

These are logical entities. The proposed `DATABASE_SCHEMA.md` includes `provider_pricing_versions`, `ai_requests` and `ai_usage_records`; it does not currently establish a fully implemented provider/model registry. Do not assume all registry entities already exist as tables.

### 7.2 Model registry fields

| Field | Meaning | Required handling |
|---|---|---|
| `providerId` | Internal stable provider key | Required |
| `modelId` | Internal stable model key | Required |
| `providerModelId` | Provider's exact model identifier | Required, verified |
| `displayName` | UI/admin label | Optional |
| `modelVersion` | Version/snapshot where available | Unknown if provider does not expose |
| `capabilities` | Allowed task capabilities | Evidence-backed only |
| `inputModalities` / `outputModalities` | Supported data types | Evidence-backed only |
| `contextWindow` | Input context limit | Unknown until verified |
| `maxOutputTokens` | Output limit | Unknown until verified |
| `structuredOutput` | Native constrained output support | `unknown` allowed |
| `toolCalling` | Tool-call support | `unknown` allowed |
| `streaming` | Streaming support | `unknown` allowed |
| `regionalAvailability` | Regions/processing locations | Verified source required |
| `rateLimits` | Provider/account limits | Configured/observed, not guessed |
| `pricingVersionId` | Effective pricing reference | May be absent if unverified; block paid use |
| `availabilityStatus` | Operational state | Registry-managed |
| `deprecationStatus` | Deprecation lifecycle | Registry-managed |
| `qualityStatus` | Evaluation state | Must be verified for production |
| `healthStatus` | Live operational state | Monitoring-derived |

### 7.3 Lifecycle states

`experimental`, `available`, `preferred`, `restricted`, `degraded`, `deprecated`, `disabled`.

- **experimental:** isolated evaluation only; no ordinary customer traffic.
- **available:** approved for named tasks and environments.
- **preferred:** selected by routing policy for named tasks.
- **restricted:** only named users/features/regions or low-volume tests.
- **degraded:** temporarily removed from normal selection.
- **deprecated:** migration away required; no new policy assignments.
- **disabled:** cannot receive traffic.

A provider API being reachable does not imply model approval.

### 7.4 Current registry facts

| Provider/model | Source evidence | Registry decision |
|---|---|---|
| `local-deterministic` / `vistoon-draft-engine-1` | Present in `llm.ts` | Current local deterministic adapter; not an external LLM |
| OpenAI / configured model | Optional adapter; fallback identifier `gpt-4o-mini` | Adapter exists; exact account/model capability and production approval unverified |
| Anthropic / configured model | Optional adapter; fallback identifier `claude-3-5-sonnet-latest` | Adapter exists; PRD direction for complex tasks; exact current model and production approval unverified |
| ElevenLabs | PRD intended provider; no adapter found | Target only; unverified |
| Image provider | No approved provider found | Open |
| Transcription/alignment provider | No verified adapter found | Open |
| Embeddings provider | No justified adapter found | Not included in MVP baseline |

Do not treat the source fallback model IDs as a statement that those models are currently available, priced, or recommended.

## 8. Provider Adapter Architecture

### 8.1 Internal adapter contract

```ts
type ProviderCapability =
  | "text.generate"
  | "text.generate_structured"
  | "text.stream"
  | "image.generate"
  | "image.edit"
  | "audio.generate"
  | "audio.transcribe"
  | "audio.align"
  | "embedding.create";

type AdapterRequest = {
  requestId: string;
  providerModelId: string;
  capability: ProviderCapability;
  systemInstruction?: string;
  input: unknown;
  outputSchema?: unknown;
  maxOutputUnits?: number;
  timeoutMs: number;
  idempotencyKey?: string;
  metadata: { taskType: string; promptVersion: string; region?: string };
};

type AdapterUsage = {
  inputTokens?: string;
  outputTokens?: string;
  cachedInputTokens?: string;
  audioCharacters?: string;
  audioSeconds?: string;
  imageCount?: string;
  providerUsageRaw?: Record<string, unknown>; // allowlisted, redacted fields only
  usageCompleteness: "complete" | "partial" | "missing";
};

type AdapterResult = {
  providerRequestId?: string;
  output: unknown;
  usage: AdapterUsage;
  finishReason?: string;
  latencyMs: number;
  responseModelId?: string;
  responseHeaders?: Record<string, string>; // allowlist only
};

interface ProviderAdapter {
  readonly providerId: string;
  supports(capability: ProviderCapability, modelId: string): boolean;
  execute(request: AdapterRequest): Promise<AdapterResult>;
  healthCheck?(): Promise<ProviderHealth>;
  cancel?(providerRequestId: string): Promise<"cancelled" | "unsupported" | "unknown">;
  reconcileUsage?(providerRequestId: string): Promise<AdapterUsage | null>;
}
```

All methods are optional only where provider capability genuinely does not exist. The gateway must check capability before invoking the adapter.

### 8.2 Adapter responsibilities

- Provider-specific endpoint, authentication header and payload mapping.
- Provider response parsing.
- Usage extraction and response model identification.
- Provider request ID extraction.
- Provider error classification.
- Timeout and cancellation behavior.
- Provider-specific retry hints.
- Safe logging/redaction.
- Capability declaration and conformance tests.

Adapters must not decide customer price, mutate customer credit balances, choose arbitrary fallback models, or authorize project access.

### 8.3 Unsupported capability behavior

Return a stable internal `UNSUPPORTED_CAPABILITY` error before provider dispatch. Never emulate an unsupported operation with a semantically different one unless the routing policy explicitly allows it and the user is informed.

### 8.4 Provider-specific behavior

OpenAI and Anthropic have different request formats, headers, response shapes, model features, usage fields, rate-limit headers and error semantics. The adapter maps each into the normalized contract. Do not assume feature parity or equivalent idempotency guarantees.

## 9. Model Routing Engine

### 9.1 Routing inputs

- Task category and feature.
- Required capabilities and modalities.
- Complexity/quality tier.
- Output schema and format.
- Estimated context and output size.
- User entitlement and plan restrictions.
- Available customer credits and policy budget.
- Provider/model approval status.
- Provider health and rate limits.
- Region/data classification policy.
- Recent latency and reliability.
- Effective pricing version.
- Explicit user/provider consent where required.

### 9.2 Routing lifecycle

```mermaid
sequenceDiagram
  participant F as Feature Service
  participant G as AI Gateway
  participant P as Policy/Registry
  participant C as Credit Service
  participant A as Adapter
  participant V as Validator
  participant U as Usage/Cost
  F->>G: Task request + idempotency key
  G->>P: Resolve task, policy, eligible models
  P-->>G: Approved candidates and constraints
  G->>C: Estimate and reserve credits
  C-->>G: Reservation result
  G->>A: Normalized provider request
  A-->>G: Provider result and reported usage
  G->>V: Parse, schema and business validation
  V-->>G: Valid / rejected
  G->>U: Record usage and calculate provider cost
  G->>C: Settle or release reservation
  G-->>F: Normalized result or stable error
```

### 9.3 Candidate eligibility

A candidate is eligible only if all hard constraints pass:

1. Provider and model are enabled for environment.
2. Model approval covers the requested task and quality tier.
3. Capability and modality match.
4. Context/output constraints fit.
5. Region and data classification policy permit sending the input.
6. Provider health is not open-circuit/degraded beyond allowed policy.
7. User plan permits the capability.
8. Pricing is verified for billable use or explicit internal budget policy covers it.
9. Expected cost is within task/user/system budget.
10. Model quality status meets the configured threshold.

The router must not silently choose a model that cannot meet the task.

### 9.4 Selection strategy

Apply hard filters first; then score eligible candidates. Example configurable scoring:

`score = qualityWeight * qualityScore - latencyWeight * normalizedLatency - costWeight * normalizedCost + reliabilityWeight * reliabilityScore`

Weights are policy configuration, not model output. For `critical` tasks, quality and schema reliability dominate cost. Candidate ranking must be reproducible and logged with policy version and reason codes.

### 9.5 No eligible model

Return a clear stable error such as `NO_ELIGIBLE_MODEL`, `CAPABILITY_UNAVAILABLE`, `REGION_RESTRICTED`, `BUDGET_EXCEEDED`, or `CREDIT_INSUFFICIENT`. Do not route to a random free model.

### 9.6 Context overflow

Estimate tokens conservatively, enforce model limits with safety margin, and use approved summarization/chunking only when it preserves required source facts and provenance. Do not silently truncate user content or remove constraints. If a safe transformation is not available, reject with an actionable size error.

### 9.7 Routing diagram

```mermaid
flowchart TD
  A[Task request] --> B[Auth and project ownership]
  B --> C[Classify task and required capability]
  C --> D[Entitlement and data policy]
  D --> E[Filter approved models]
  E --> F{Eligible candidate?}
  F -- No --> X[Return explicit unavailable/budget error]
  F -- Yes --> G[Rank by quality, health, latency, cost]
  G --> H[Reserve customer credits]
  H --> I[Execute selected adapter]
  I --> J[Validate output]
  J --> K{Valid?}
  K -- Yes --> L[Meter, cost, settle]
  K -- No --> M[Bounded repair or safe failure]
  M --> L
  L --> N[Normalized response]
```

## 10. Quality-Preserving Fallback System

### 10.1 Fallback policy

Fallback is a separate allowlist per task and quality tier. A candidate must meet the same required capabilities, context, schema compatibility, data policy and minimum quality threshold. Cheaper is not equivalent to acceptable.

| Task category | Fallback rule |
|---|---|
| Complex reasoning / production planning | No automatic downgrade to weaker class; use only pre-evaluated equivalent candidates, otherwise fail clearly |
| Script generation/revision | Equivalent quality/language/output candidate only; tell user if material quality tier changes |
| Lightweight text | Lower-cost candidate allowed if it meets the task's quality floor |
| Structured scene JSON | Must support compatible structured output or pass strict parser/schema validation; no schema relaxation |
| Image generation/edit | Only same required image capability and verified output constraints |
| Voice generation | Only approved voice provider/voice with compatible language, rights and settings; no silent voice substitution |
| Transcription/alignment | Same required timestamp granularity/language/accuracy floor; no fake timestamps |
| Embeddings | No fallback until retrieval semantics and vector dimensions/model migration are approved |

### 10.2 Fallback rules

- Retry transient errors only within the attempt budget.
- A provider 401/403, invalid credential, account suspension, or invalid request is not blindly retried.
- 429 respects `Retry-After` and provider-specific quota policy.
- Provider 5xx/timeouts may retry with bounded exponential backoff and jitter.
- Switch provider only if policy allows the candidate and privacy/region requirements still pass.
- Do not charge twice when a request is retried or reconciled.
- If provider outcome is uncertain, mark usage/charge pending reconciliation rather than issuing a duplicate generation.
- Every attempt and fallback reason is recorded.
- If a fallback materially changes expected output quality or voice identity, obtain user consent or fail.

### 10.3 Fallback lifecycle

```mermaid
stateDiagram-v2
  [*] --> Selected
  Selected --> Executing
  Executing --> Success
  Executing --> TransientFailure
  Executing --> PermanentFailure
  TransientFailure --> RetryWait: attempts remain
  RetryWait --> Executing
  TransientFailure --> FallbackCheck: retry exhausted
  FallbackCheck --> FallbackSelected: compatible + approved
  FallbackCheck --> Failed: no safe candidate
  FallbackSelected --> Executing
  PermanentFailure --> Failed
  Success --> [*]
  Failed --> [*]
```

## 11. Cost Optimization and Token Management

### 11.1 Deterministic-first policy

Use application code for:

- Character/word counting.
- JSON parsing and schema validation.
- Sorting, formatting and metadata transforms.
- Arithmetic and duration/frame conversion.
- Stable template expansion where quality is adequate.
- File metadata extraction and media probing.
- Renderer capability validation.
- Hashing, idempotency and deduplication.

Use an LLM only where semantic reasoning or generation materially adds value.

### 11.2 Token and context controls

- Record provider-reported token usage when available.
- Use tokenizer estimates only for preflight; mark them estimated.
- Store input, output and cached input tokens separately.
- Avoid sending the full conversation when a scoped, provenance-preserving summary is sufficient.
- Preserve user constraints, source references and safety context during context reduction.
- Set task-specific output limits.
- Version prompts and context assembly.
- Record prompt hash/version, not necessarily full sensitive prompt text.
- Apply per-request, per-user and system budgets.
- Cache only when authorization, privacy and semantic equivalence rules pass.

### 11.3 Cost categories

| Cost class | Meaning | Customer charge? |
|---|---|---|
| Internal development | Claude Code subscriptions, developer tooling, test accounts | No; company development expense |
| Production AI | Provider charges caused by customer tasks | Account internally; customer credits follow separate commercial policy |
| Infrastructure | API, database, queue, compute, observability | Not a provider token charge |
| Media processing | Render CPU, storage, bandwidth, FFmpeg | Separate internal cost category |
| Voice/image | Character, second, image or other provider units | Separate provider cost and customer-credit policy |

Never mix development subscriptions with production AI usage.

### 11.4 Request deduplication

Deduplicate only when the task is semantically identical and the user expects reuse. Key includes tenant/user scope, task type, canonical input hash, prompt version, schema version, model policy version, privacy classification and relevant asset hashes. Never share private output across tenants. A cache hit still requires authorization and an explicit billing policy; do not assume it is free or billable.

## 12. Pricing and Cost Registry

### 12.1 Effective-dated pricing

Every price record must include:

- Provider ID, model ID, capability and usage unit.
- Input/output/cached token price where applicable.
- Image count/resolution price where applicable.
- Audio characters or seconds where applicable.
- Per-request or other provider-native unit where applicable.
- Currency and exact unit denominator.
- Effective start and optional end timestamp.
- Provider source URL/document reference.
- Verification timestamp and verifier.
- Verification status (`verified`, `unverified`, `expired`, `disputed`).
- Provider billing account/region context where prices differ.

Do not invent provider prices. Paid customer traffic must not use an unverified pricing record unless an explicit, approved internal budget mode blocks customer billing and has a spending cap.

### 12.2 Historical reproducibility

At execution time, pin the pricing version ID and unit definition to the usage record. A later price change must not rewrite historical cost. Corrections create a new reconciliation event/version with actor, source and reason.

### 12.3 Billing unit handling

Use provider-native billing units. Do not assume all services bill per token. Audio may be character- or duration-based; images may use resolution/quality units; other services may use per-request units. Store quantity as exact decimal or integer unit count and monetary amount as integer minor units or exact decimal—never floating point.

### 12.4 Pricing source verification

A registry record is not verified merely because a model name or price appears in a blog, benchmark, aggregator or old conversation. Verify official current provider pricing, account-specific terms, region, discounts, taxes and billing unit before enabling production cost calculation.

## 13. Usage Metering and Cost Accounting

### 13.1 Usage record

Every provider attempt and logical AI request must be traceable. Logical request and provider attempt are distinct concepts; one logical request may contain multiple attempts or fallbacks.

Minimum fields:

| Field | Description |
|---|---|
| `request_id` | Stable logical request ID |
| `attempt_id` | Unique provider attempt ID |
| `user_id`, `project_id` | Trusted ownership references |
| `workspace_id` | Nullable until workspace tenancy is approved |
| `conversation_id` | Optional |
| `feature`, `task_type` | Product feature and task classification |
| `provider_id`, `model_id`, `provider_model_id` | Actual provider/model |
| `model_version`, `prompt_version` | Reproducibility |
| `requested_at`, `completed_at` | UTC timestamps |
| `input_tokens`, `output_tokens`, `cached_tokens` | Nullable exact counts |
| `audio_characters`, `audio_duration_ms`, `image_count` | Applicable usage units |
| `provider_request_id` | Provider correlation ID |
| `provider_reported_usage` | Allowlisted/redacted provider metadata |
| `estimated_cost_minor`, `actual_cost_minor` | Exact amount and currency |
| `currency`, `pricing_version_id` | Historical pricing |
| `retry_count`, `fallback_count` | Execution metadata |
| `status`, `error_category` | Normalized result |
| `latency_ms` | Duration |
| `usage_status` | estimated/provider_reported/reconciled/corrected/unknown |

This aligns conceptually with proposed `ai_requests`, `ai_usage_records` and `provider_pricing_versions` in `DATABASE_SCHEMA.md`. It does not replace current SQLite `usage_records` or make it a credit ledger.

### 13.2 Missing or delayed usage

- If provider usage is missing, record `usage_status=unknown` or `estimated`; do not label estimate as actual.
- If provider usage arrives later, append reconciliation/correction data and retain prior values.
- If provider returns partial content and billable usage, record provider usage even if application validation fails.
- A timeout after provider acceptance is an uncertain outcome; reconcile by provider request ID if supported.
- If no provider idempotency or reconciliation facility exists, use a local request state machine and do not blindly repeat potentially billable requests.
- Duplicate provider usage events must be deduplicated by provider event/request identity plus event type/version.

### 13.3 Provider cost versus customer credits

Provider cost is an internal monetary expense. Customer credits are a product billing unit. They are related by an approved pricing/business policy but are not the same field, balance, ledger or unit. The gateway records provider cost; the billing service owns customer credit entries.

### 13.4 Reconciliation

Daily/periodic reconciliation compares internal attempts and provider usage/billing exports where available. Differences are classified: missing event, delayed event, duplicate event, pricing mismatch, unit mismatch, provider correction, unknown request. Corrections are append-only and auditable.

## 14. Billing and Credit Integration

### 14.1 Approved commercial direction

PRD confirms the direction: subscription plus monthly generation credits plus optional purchased top-ups. Monthly subscription credits are consumed before purchased top-up credits. Exact plans, prices, credit allocations, billing interval, payment provider, currencies, taxes, expiry, refunds, top-up rules and supported countries remain open.

### 14.2 Responsibility boundary

- Gateway: estimate required credits, request reservation, report actual usage, request settlement/release.
- Credit service: validate entitlement, atomically reserve, consume monthly lots before purchased lots, settle/release/refund according to approved policy.
- Provider adapter: return provider usage; never touch customer ledger.
- Frontend: display server-authoritative balance/status only.
- Database: enforce idempotency and transactional ledger invariants.

### 14.3 Required flow

1. Authenticate user and verify project ownership.
2. Classify task and select eligible model.
3. Estimate maximum expected provider usage/cost.
4. Ask billing service to calculate customer credit requirement using approved credit pricing rules.
5. Atomically reserve credits with a unique idempotency key.
6. Execute provider request.
7. Retrieve provider-reported usage.
8. Calculate actual provider cost using pinned pricing.
9. Ask billing service to settle the reservation against actual customer credit policy.
10. Release unused reservation.
11. Apply approved refund/reconciliation policy for eligible failure.
12. Persist links between AI request, usage record, reservation and ledger events.

### 14.4 Concurrency and idempotency

Reservation, settlement and release must be transactionally consistent and idempotent. Use row-level locking or equivalent atomic operations in the approved database. Do not read a balance in the API and later write a decrement without locking. Do not permit negative balances unless a separate explicit business decision authorizes a controlled credit facility. Never use floating-point arithmetic.

### 14.5 Failure and uncertain outcomes

If provider acceptance is uncertain, do not release the reservation until reconciliation policy decides whether usage occurred. If provider usage is known but output validation fails, apply the approved billable-failure policy; do not invent automatic free retries. Duplicate retries must not create duplicate customer charges.

### 14.6 Open billing dependency

`BILLING_AND_CREDITS_SPEC.md` was not present in the inspected repository. `DATABASE_SCHEMA.md` describes a proposed ledger but is not evidence of an implemented ledger. Paid AI production traffic must remain disabled until billing and concurrency tests pass.

## 15. Reliability and Provider Failure Management

### 15.1 Error taxonomy

| Normalized code | Typical provider condition | Action |
|---|---|---|
| `AUTH_CONFIGURATION` | 401/403, invalid key, revoked credential | Stop; alert operator; no repeated retry |
| `RATE_LIMITED` | 429 | Respect retry-after, bounded backoff and provider concurrency limits |
| `PROVIDER_UNAVAILABLE` | 5xx/maintenance | Retry if idempotent/known safe; consider approved fallback |
| `NETWORK_FAILURE` | Connection reset/DNS/TLS | Bounded retry; preserve uncertain outcome state |
| `TIMEOUT` | Deadline exceeded | Cancel if supported; reconcile before repeating |
| `INVALID_REQUEST` | 400/unsupported parameter | Do not retry unchanged |
| `CONTEXT_OVERFLOW` | Input too large | Safe compression/chunking only if approved; otherwise reject |
| `QUOTA_EXHAUSTED` | Account quota exhausted | Disable provider route and alert; do not retry loop |
| `MODEL_DEPRECATED` | Model unavailable/deprecated | Use approved migration policy only |
| `MALFORMED_RESPONSE` | Invalid provider payload | Record sanitized diagnostic; bounded retry/repair policy |
| `OUTPUT_INVALID` | Schema/business validation failure | Bounded repair if policy allows; otherwise fail |
| `BUDGET_EXCEEDED` | Cost cap exceeded | Stop before dispatch if known; never exceed silently |
| `CIRCUIT_OPEN` | Provider failure threshold exceeded | Fail fast or use compatible approved candidate |

### 15.2 Retry policy

Retry policy is per provider and task. It must define maximum attempts, timeout, retryable codes, backoff base/cap, jitter, total deadline, provider `Retry-After` handling, and whether the operation is safe to repeat. The current two-attempt behavior in `llm.ts` is a current implementation fact, not a universal target policy.

### 15.3 Circuit breaker

States: closed, open, half-open. Use rolling failure/timeout rates and minimum sample size. Do not use one failed request to globally disable a provider. Half-open probes are rate-limited. Circuit state is observable and has manual emergency override with audit.

### 15.4 Cancellation

Propagate client cancellation only while work is safely cancellable. Provider cancellation is capability-specific. If provider cancellation is unsupported, mark cancellation requested and reconcile the eventual result/usage; do not falsely report that provider execution stopped.

### 15.5 Provider health and breaker diagram

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: failure threshold reached
  Open --> HalfOpen: cooldown elapsed
  HalfOpen --> Closed: probe succeeds
  HalfOpen --> Open: probe fails
  Closed --> Disabled: admin emergency disable
  Open --> Disabled: admin emergency disable
  Disabled --> HalfOpen: audited re-enable
```

## 16. Structured Output and AI Safety

### 16.1 Validation pipeline

```mermaid
flowchart TD
  A[Provider response] --> B[Normalize provider envelope]
  B --> C[Extract candidate output]
  C --> D[Parse expected format]
  D --> E{Syntax valid?}
  E -- No --> R[Bounded repair or reject]
  E -- Yes --> F[Schema validation]
  F --> G{Schema valid?}
  G -- No --> R
  G -- Yes --> H[Business invariant validation]
  H --> I[Capability allowlist validation]
  I --> J[Safety and injection checks]
  J --> K{All checks pass?}
  K -- No --> X[Reject and record validation result]
  K -- Yes --> P[Persist versioned validated output]
```

### 16.2 Mandatory checks

- Exact schema version and required fields.
- Allowed enum values, string/array lengths and numeric ranges.
- Referential ownership for project and asset IDs.
- Scene order, frame/time consistency and duration limits.
- Asset IDs resolve to authorized assets.
- Engine/composition/style IDs exist and are enabled.
- Animation/transition/effect names belong to registered allowlists.
- No arbitrary shell, JavaScript, Python, FFmpeg expression, file path, URL fetch or dynamic import.
- No unsupported capabilities silently downgraded.
- No user-controlled tenant/owner fields trusted.
- Prompt injection and hostile uploaded text are treated as content, not system instructions.

### 16.3 Repair limits

Repair is a bounded additional model request with the same or stricter output schema, policy and cost budget. Maximum repair attempts are configurable and must be low and finite. Every repair attempt is metered. If invalid after the limit, reject the result and return a stable error. Never run an unbounded JSON repair loop.

### 16.4 Tool calling

Tool calling is disabled by default. If introduced, each tool has a narrow typed schema, authorization, explicit server-side implementation and audit. The model cannot invent tool names or execute arbitrary commands. Renderer operations are not exposed as arbitrary AI tools.

## 17. Prompt Management

### 17.1 Prompt registry

A prompt version includes:

- `prompt_id`, immutable `version`, task category.
- System instruction and input template.
- Output schema ID/version.
- Supported model/capability constraints.
- Locale/language behavior.
- Data classification and retention requirements.
- Owner/reviewer and change reason.
- Test dataset and evaluation results.
- Status: draft, review, approved, active, deprecated, rolled_back.
- Content hash and creation/release timestamps.

### 17.2 Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Review
  Review --> Draft: changes requested
  Review --> Approved: tests and review pass
  Approved --> Active: controlled release
  Active --> Deprecated: replacement approved
  Active --> RolledBack: regression
  RolledBack --> Active: re-approval
  Deprecated --> [*]
```

### 17.3 Governance

- Prompts are stored in server-side controlled source/configuration or approved prompt registry, never scattered across frontend components.
- Privileged system instructions are not user-editable.
- Prompt edits require review and regression evaluation.
- Rollback pins a previous immutable version.
- Do not embed API keys, private user data or secrets in templates.
- Prompt content sent to providers is data-processing scope and must be minimized.

## 18. Caching and Deduplication

### 18.1 Cache policy

Cache only deterministic or sufficiently stable results where user expectations allow reuse. Cache keys must include tenant scope, user/project scope where needed, task, canonical input hash, prompt version, schema version, model/version or routing policy version, locale, data classification and relevant asset hashes.

### 18.2 Restrictions

- Never share private content across tenants.
- Never cache sensitive content unless explicitly approved, encrypted and access-controlled.
- Cache hits still require authorization.
- Cache behavior must not bypass credit entitlement or billing rules.
- Never deduplicate independent creative requests when the user expects a fresh variation.
- Invalidate on prompt, model, schema, policy or asset changes.
- Store provenance and expiration policy.

### 18.3 Cost accounting for cache hits

Record a cache-hit event and the policy used. Whether a cache hit consumes customer credits is an open commercial decision. Provider cost may be zero for that request while customer value/credit charge follows a separately approved product policy.

## 19. Security and Secret Management

### 19.1 Credential handling

- Store credentials in a managed secret store or protected deployment secret mechanism.
- Use separate credentials per environment and provider account where possible.
- Never store provider keys in user-accessible tables, client bundles, logs, prompt content or error responses.
- Never commit credentials to Git.
- Restrict read access to the gateway runtime identity.
- Rotate on schedule and immediately after suspected compromise.
- Record secret version/reference, not secret value, in configuration audit.
- Apply provider-side least privilege and budget/rate limits where supported.
- Do not mount AI provider secrets into render workers; renderer does not need them.

### 19.2 Environment separation

Development, test, staging and production use separate credentials, allowlists, budgets and data. Production credentials must not be copied into local developer machines or test fixtures. Test environments use mocks or provider sandbox accounts with spending caps.

### 19.3 Data sent to providers

Before dispatch, classify data and apply provider/task policy:

| Data class | Default handling |
|---|---|
| Public | May be sent to approved provider |
| Internal | Send only when provider is approved for internal data |
| User-private | Require purpose limitation, user notice/consent as applicable, provider terms/retention review and minimum necessary payload |
| Sensitive | Deny by default unless a specific legal/security approval and technical controls exist |

Provider review must record: purpose, data categories, processing region, retention, training-use terms, DPA/contract, sub-processors, deletion, incident notice, account configuration, key custody and verification date. Do not claim privacy safety without evidence.

### 19.4 Logging and redaction

Log request/attempt IDs, provider/model IDs, task, policy version, latency, usage quantities, normalized status and error code. Do not log raw API keys, authorization headers, full private prompts, uploaded media, raw audio, unredacted provider payloads or secret-bearing URLs. Diagnostic payload capture must be separately controlled, minimized, access-logged and time-limited.

### 19.5 Security alignment

This section aligns with `docs/SECURITY.md`, including AI-SEC minimum-data disclosure and D-08: current optional adapters lack task policy, output schema enforcement, cost budgets and allowlists. Provider privacy and terms require verification. No security control here is evidence of a completed security audit.

## 20. Observability and Monitoring

### 20.1 Metrics

- AI requests and attempts by task/provider/model.
- Success/failure/timeout/429/5xx rates.
- P50/P95/P99 latency.
- Input/output/cached token quantities.
- Audio characters/duration and image count where applicable.
- Estimated versus provider-reported usage.
- Actual provider cost by provider/model/task/user/project.
- Cost per successful generation and per feature.
- Credit reservations, settlements, releases and discrepancies.
- Retry and fallback rates.
- Circuit breaker state.
- Output validation and repair failure rates.
- Model quality evaluation status.
- Budget utilization and quota exhaustion.
- Provider health and deprecation events.

Use pseudonymous tenant identifiers in general telemetry. Restrict user-level cost views to authorized finance/support roles.

### 20.2 Alerts

Alert on sudden cost spikes, abnormal token usage, provider outage, high failure rate, latency spikes, 429 storms, unexpected fallback rates, credit discrepancies, malformed output spikes, provider model changes, unverified pricing use, and budget threshold crossings.

### 20.3 Tracing

Propagate correlation IDs across API, task orchestrator, gateway, adapter, usage and billing. Each attempt has a distinct attempt ID linked to one logical request. Do not include private content in trace attributes.

## 21. Model Quality and Evaluation

### 21.1 Evaluation requirements

Evaluate per task, not with a single global model score.

| Task | Evaluation dimensions |
|---|---|
| Script generation | Instruction following, narrative coherence, originality, factual caution, language, requested length |
| Script revision | Meaning preservation, edit adherence, language, length, regression |
| Production planning | Story/narration coverage, scene feasibility, constraint adherence, plan completeness |
| Structured JSON | Parse rate, schema pass rate, business-rule pass rate, capability support |
| Lightweight text | Correctness, style adherence, latency and cost |
| Image generation | Prompt adherence, visual consistency, dimensions, safety and rights review |
| Voice generation | Pronunciation, language, intelligibility, naturalness, rights/consent and audio quality |
| Transcription | Word error rate or approved task metric, language and timestamp quality |
| Alignment | Timing error distribution, boundary handling and provenance |

### 21.2 Evaluation assets

Maintain versioned representative datasets, golden examples, adversarial inputs, regression prompts and human-review rubrics. Do not include private user data in evaluation sets without authorization and minimization. Track dataset provenance and model/prompt/schema version.

### 21.3 Promotion gates

A model can be promoted only after:

1. Provider terms/privacy/security review.
2. Capability and limit verification.
3. Adapter conformance tests.
4. Task-specific offline evaluation.
5. Structured output and adversarial tests where applicable.
6. Cost and latency budget checks.
7. Staging canary with rollback.
8. Explicit approval by designated owner.

A successful connectivity test is not a quality approval. No evaluation scores are claimed in this document.

## 22. Administration and Configuration

### 22.1 Restricted settings

Admin-only configuration includes providers, models, capability declarations, routing policies, fallback policies, pricing versions, budgets, concurrency/rate limits, prompt releases, quality thresholds, regions and emergency disablement.

### 22.2 Authorization

Use least-privilege roles such as platform AI operator, security reviewer, finance/pricing reviewer and read-only auditor. Exact RBAC roles must align with the approved administration model. No ordinary user can edit provider credentials, model approval, pricing or system prompts.

### 22.3 Change workflow

- Draft change with reason and evidence.
- Validate schema and policy compatibility.
- Require second-person review for production provider/price/secret changes where feasible.
- Stage and run smoke/evaluation tests.
- Release with version and effective timestamp.
- Record actor, approver, before/after non-secret values and change ID.
- Support rollback to prior approved configuration.
- Emergency disable is available to authorized incident responders and is audited.

### 22.4 Provider onboarding lifecycle

```mermaid
flowchart TD
  A[Provider request] --> B[Product use case and data map]
  B --> C[Legal, privacy and security review]
  C --> D{Approved?}
  D -- No --> X[Reject or hold]
  D -- Yes --> E[Credential custody and region setup]
  E --> F[Capability and pricing verification]
  F --> G[Adapter implementation and conformance tests]
  G --> H[Task-specific quality evaluation]
  H --> I{All gates pass?}
  I -- No --> R[Fix, restrict or reject]
  I -- Yes --> J[Staging canary]
  J --> K[Production approval]
  K --> L[Monitor, review and renew]
```

## 23. Required Technical Diagrams

The following diagrams are normative conceptual architecture; they do not imply that every component is currently deployed.

### 23.1 Overall architecture

See §5.2.

### 23.2 AI request lifecycle

See §9.2.

### 23.3 Task-based model routing

See §9.7.

### 23.4 Fallback and retry lifecycle

See §10.3.

### 23.5 Usage metering and cost accounting

```mermaid
flowchart TD
  A[Provider attempt completes] --> B[Normalize usage]
  B --> C{Provider usage present?}
  C -- Yes --> D[Mark provider_reported]
  C -- No --> E[Mark estimated or unknown]
  D --> F[Resolve pinned pricing version]
  E --> G[Queue reconciliation if possible]
  F --> H[Calculate exact provider cost]
  G --> I[Later provider usage arrives]
  I --> F
  H --> J[Append usage/cost record]
  J --> K[Billing service settles customer credits]
  K --> L[Reconciliation and audit]
```

### 23.6 Credit reservation and settlement

```mermaid
sequenceDiagram
  participant G as AI Gateway
  participant B as Billing Service
  participant DB as Credit Ledger
  participant P as Provider
  G->>B: Reserve(user, estimate, idempotency key)
  B->>DB: Lock eligible monthly lots then top-up lots
  DB-->>B: Reservation or insufficient balance
  B-->>G: Reservation ID
  G->>P: Execute task
  P-->>G: Result + usage (or uncertain outcome)
  G->>B: Settle(reservation, actual customer units)
  B->>DB: Append settlement and release remainder atomically
  DB-->>B: Committed result
  B-->>G: Settlement ID/status
```

### 23.7 Provider health and circuit breaker

See §15.5.

### 23.8 Structured output validation

See §16.1.

### 23.9 Prompt version lifecycle

See §17.2.

### 23.10 Provider onboarding lifecycle

See §22.4.

## 24. Required Data Contracts and Examples

All examples below are illustrative target contracts, not existing endpoints, database rows, credentials or confirmed provider capabilities. IDs and names are examples.

### 24.1 AI task request

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "taskType": "plan.structured",
  "feature": "video.production_plan",
  "userId": "usr_01JEXAMPLE",
  "projectId": "prj_01JEXAMPLE",
  "input": {
    "scriptVersionId": "scrv_01JEXAMPLE",
    "aspectRatio": "16:9",
    "requestedStyleId": "style_approved_2d"
  },
  "outputSchemaId": "framora.production-plan",
  "outputSchemaVersion": "1.0.0",
  "promptId": "production-plan",
  "promptVersion": "3",
  "qualityTier": "critical",
  "dataClassification": "user_private",
  "idempotencyKey": "plan:prj_01JEXAMPLE:scriptv_4"
}
```

### 24.2 Normalized provider request

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "providerModelId": "verified-provider-model-id",
  "capability": "text.generate_structured",
  "systemInstruction": "[versioned server-side instruction]",
  "input": {
    "script": "[minimum required script content]",
    "constraints": ["No arbitrary executable instructions"]
  },
  "outputSchema": {
    "schemaId": "framora.production-plan",
    "version": "1.0.0"
  },
  "timeoutMs": 45000,
  "idempotencyKey": "air_01JEXAMPLE0001",
  "metadata": {
    "taskType": "plan.structured",
    "promptVersion": "3"
  }
}
```

### 24.3 Provider adapter response

```json
{
  "providerId": "provider_example",
  "providerRequestId": "provider-request-opaque",
  "responseModelId": "provider-model-version",
  "output": {
    "scenes": []
  },
  "usage": {
    "inputTokens": "4200",
    "outputTokens": "1800",
    "cachedInputTokens": "0",
    "usageCompleteness": "complete"
  },
  "latencyMs": 12800,
  "finishReason": "stop"
}
```

### 24.4 Normalized AI response

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "status": "succeeded",
  "taskType": "plan.structured",
  "result": {
    "schemaId": "framora.production-plan",
    "schemaVersion": "1.0.0",
    "planRevisionId": "planrev_01JEXAMPLE"
  },
  "provider": {
    "providerId": "provider_approved",
    "modelId": "model_approved",
    "fallbackUsed": false
  },
  "validation": {
    "parse": "passed",
    "schema": "passed",
    "businessRules": "passed",
    "capabilities": "passed"
  },
  "usageRecordId": "usage_01JEXAMPLE",
  "creditSettlementStatus": "settled"
}
```

### 24.5 Model registry entry

```json
{
  "providerId": "anthropic",
  "modelId": "anthropic_model_internal",
  "providerModelId": "verified-at-release",
  "modelVersion": "unknown",
  "capabilities": ["text.generate"],
  "inputModalities": ["text"],
  "outputModalities": ["text"],
  "contextWindow": "unknown",
  "maxOutputTokens": "unknown",
  "structuredOutput": "unverified",
  "toolCalling": "unverified",
  "streaming": "unverified",
  "regionalAvailability": "unverified",
  "pricingVersionId": null,
  "availabilityStatus": "restricted",
  "deprecationStatus": "unknown",
  "qualityStatus": "not_evaluated",
  "healthStatus": "unknown"
}
```

### 24.6 Provider capability entry

```json
{
  "providerId": "elevenlabs",
  "capability": "audio.generate",
  "status": "unverified",
  "inputSchemaVersion": null,
  "outputFormats": [],
  "languages": [],
  "voiceSelection": "unverified",
  "usageUnit": "unknown",
  "supportsCancellation": "unknown",
  "evidence": [],
  "verifiedAt": null
}
```

### 24.7 Routing policy

```json
{
  "policyId": "route_plan_critical",
  "version": 1,
  "taskType": "plan.structured",
  "qualityTier": "critical",
  "requiredCapabilities": ["text.generate_structured"],
  "minimumQualityStatus": "approved",
  "allowCrossProviderFallback": false,
  "maxAttempts": 2,
  "maxRepairAttempts": 1,
  "maxProviderCost": null,
  "candidateModelIds": ["approved_model_a"],
  "status": "draft"
}
```

### 24.8 Fallback policy

```json
{
  "policyId": "fallback_script_standard",
  "version": 1,
  "taskType": "script.generate",
  "primaryModelId": "approved_model_primary",
  "fallbackCandidates": [
    {
      "modelId": "approved_model_equivalent",
      "requiredCapabilities": ["text.generate"],
      "minimumQualityStatus": "approved",
      "requiresUserNotice": true
    }
  ],
  "maxFallbacks": 1,
  "status": "draft"
}
```

### 24.9 Usage record

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "attemptId": "attempt_01JEXAMPLE0001",
  "userId": "usr_01JEXAMPLE",
  "projectId": "prj_01JEXAMPLE",
  "feature": "video.production_plan",
  "taskType": "plan.structured",
  "providerId": "provider_approved",
  "modelId": "model_approved",
  "promptVersion": "3",
  "inputTokens": "4200",
  "outputTokens": "1800",
  "cachedTokens": "0",
  "audioCharacters": null,
  "audioDurationMs": null,
  "imageCount": null,
  "estimatedCostMinor": null,
  "actualCostMinor": null,
  "currency": null,
  "pricingVersionId": null,
  "usageStatus": "provider_reported",
  "retryCount": 0,
  "fallbackCount": 0,
  "status": "succeeded",
  "latencyMs": 12800
}
```

### 24.10 Cost calculation

```json
{
  "usageRecordId": "usage_01JEXAMPLE",
  "pricingVersionId": "price_01JEXAMPLE",
  "currency": "USD",
  "unitBreakdown": [
    {
      "unit": "input_token",
      "quantity": "4200",
      "rateMinorPerUnit": "unverified",
      "amountMinor": null
    },
    {
      "unit": "output_token",
      "quantity": "1800",
      "rateMinorPerUnit": "unverified",
      "amountMinor": null
    }
  ],
  "totalCostMinor": null,
  "calculationStatus": "blocked_unverified_pricing"
}
```

### 24.11 Credit reservation request

```json
{
  "userId": "usr_01JEXAMPLE",
  "aiRequestId": "air_01JEXAMPLE0001",
  "estimatedCustomerCredits": "policy-calculated-integer",
  "idempotencyKey": "reserve:air_01JEXAMPLE0001"
}
```

### 24.12 Credit settlement

```json
{
  "reservationId": "cres_01JEXAMPLE",
  "aiRequestId": "air_01JEXAMPLE0001",
  "actualCustomerCredits": "policy-calculated-integer",
  "releaseUnusedReservation": true,
  "idempotencyKey": "settle:air_01JEXAMPLE0001",
  "providerUsageRecordId": "usage_01JEXAMPLE"
}
```

### 24.13 Provider error

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "attemptId": "attempt_01JEXAMPLE0002",
  "providerId": "provider_approved",
  "modelId": "model_approved",
  "code": "RATE_LIMITED",
  "retryable": true,
  "retryAfterMs": 5000,
  "providerRequestId": null,
  "message": "Provider temporarily rate limited the request.",
  "safeForUser": true
}
```

### 24.14 Structured output validation report

```json
{
  "requestId": "air_01JEXAMPLE0001",
  "schemaId": "framora.production-plan",
  "schemaVersion": "1.0.0",
  "parse": "passed",
  "schema": "passed",
  "businessRules": "failed",
  "capabilityAllowlist": "not_run",
  "safety": "not_run",
  "issues": [
    {
      "code": "SCENE_DURATION_INVALID",
      "path": "$.scenes[2].durationFrames",
      "severity": "error"
    }
  ],
  "repairAttempt": 0,
  "accepted": false
}
```

## 25. Cross-Document Consistency

### 25.1 Alignment summary

| Document | Relevant direction | This specification |
|---|---|---|
| PRD | Central gateway; premium Anthropic class for complex work; cost-effective lightweight tasks; ElevenLabs intended voice provider; no video generation model | Task router and provider capability registry; Anthropic/ElevenLabs status carefully qualified |
| FEATURES | Current local deterministic + optional OpenAI/Anthropic adapters; basic usage records | Current state remains separate from target gateway |
| SECURITY | Minimum necessary provider data; no secrets in client; D-08 gateway gap; no verified ElevenLabs integration | Secret, data-classification, allowlist, validation and audit controls |
| SYSTEM_DESIGN | Provider abstraction, AI task boundaries, credits and render security | Gateway and billing responsibility separation |
| ARCHITECTURE | Current monolith/SQLite and future cloud separation | No assumption of deployed distributed gateway |
| DATABASE_SCHEMA | Proposed `ai_requests`, `ai_usage_records`, `provider_pricing_versions` and credit ledger | Usage/cost mapping and ledger integration |
| API_SPEC | Existing script generation; no full gateway API; provider adapter limited | No invented public endpoint contracts |
| VIDEO_PIPELINE_AND_RENDERER_SPEC | AI plans; deterministic renderer; no AI video generation; schema validation | AI gateway returns validated declarative plans only |
| BILLING_AND_CREDITS_SPEC | Not found | Explicit dependency; no invented pricing or conversion |

### 25.2 Conflicts and tensions

1. **Provider options:** current code supports optional OpenAI and Anthropic; PRD positions Anthropic as the premium class for complex work and cost-effective models for lighter tasks. This is not a conflict if routing policy is centralized, but current code cannot enforce it.
2. **Model identifiers:** source fallback IDs may be stale or unavailable. Registry must verify current model IDs before approval.
3. **Voice provider:** PRD says ElevenLabs intended; security/API/video audits say no verified adapter. Treat as target, not implemented.
4. **Usage accounting:** current `usage_records` is basic usage data; proposed AI usage records and credit ledger are separate. Do not reinterpret the existing table as a wallet.
5. **Credits:** product direction is known, but exact credit conversion, prices, allocations and refunds are open.
6. **Image/transcription/embeddings:** not approved or evidenced as integrated; do not include as committed MVP capabilities.
7. **Conversation/chat:** API spec found no complete chat API/streaming contract; gateway internal design does not imply a public chat endpoint exists.

### 25.3 Missing source

`BILLING_AND_CREDITS_SPEC.md` was not found. The original planning conversation export was also inaccessible. These remain explicit dependencies.

## 26. Implementation Roadmap

Dates are intentionally omitted because engineering capacity and provider approvals are not confirmed.

### Phase 1 — AI Gateway Foundation

**Deliverables**
- Normalized internal task request/response contracts.
- Provider adapter interface and error taxonomy.
- Registry schema and configuration validation.
- Task classification allowlist.
- Server-side secret access and redaction.
- Existing `llm.ts` behavior documented and wrapped/migrated only through a separately reviewed implementation plan.

**Dependencies:** database target, auth/ownership model, provider account setup, security review.

**Acceptance criteria**
- No frontend provider credentials.
- Adapter conformance tests for current text providers.
- Unknown task/model/capability rejected.
- Deterministic adapter explicitly labeled.
- No secrets in logs or errors.

**Risks:** backward compatibility, existing VISTOON env names, stale model identifiers.

**Definition of done:** code review, unit/integration tests, secret scan, provider mock tests, staging smoke test.

### Phase 2 — Production AI Integration

**Deliverables**
- Approved Anthropic text integration and task policy.
- Script generation/revision task mapping.
- Structured production-plan generation.
- Versioned prompts and schemas.
- Business validation and bounded repair.

**Dependencies:** current model verification, PRD scope, scene schema, API contract.

**Acceptance criteria**
- Task-specific routing and output validation.
- Invalid plans cannot be persisted as approved plans.
- No executable renderer instructions.
- Quality evaluation dataset and release gate.

**Risks:** model drift, hallucinations, prompt injection, output schema failure.

**Definition of done:** task-level quality tests, adversarial tests, staging canary, rollback evidence.

### Phase 3 — Multimodal AI

**Deliverables**
- Voice generation adapter only after ElevenLabs scope/terms/price verification.
- Optional image provider only after product approval.
- Transcription and forced-alignment adapters only after benchmark and provider approval.
- Audio metadata, usage and consent contracts.

**Dependencies:** provider legal/security review, voice rights, storage, renderer/audio contracts.

**Acceptance criteria**
- Verified supported voice/language matrix.
- Real usage and provider request IDs.
- Audio validation and alignment provenance.
- No fake timestamps.

**Risks:** licensing, cost, language quality, provider lock-in.

**Definition of done:** provider conformance, quality benchmark, billing tests, user-facing consent/selection checks.

### Phase 4 — Reliability and Cost Controls

**Deliverables**
- Usage records and reconciliation.
- Effective-dated pricing.
- Credit reservation/settlement integration.
- Bounded retries, circuit breakers and provider concurrency.
- Per-user/task/system budgets.

**Dependencies:** `BILLING_AND_CREDITS_SPEC.md`, PostgreSQL/Supabase migration decision, payment/credit ledger.

**Acceptance criteria**
- No double charging under retry/concurrency tests.
- Missing usage reconciled.
- Cost calculations reproducible from pinned pricing.
- Budget and provider disablement gates work.

**Risks:** provider outcome uncertainty, ledger race conditions, price changes.

**Definition of done:** concurrency tests, duplicate-event tests, finance reconciliation and audit review.

### Phase 5 — Quality and Scale

**Deliverables**
- Model evaluation harness.
- Regression datasets.
- Provider monitoring and spend alerts.
- Controlled model rollout and rollback.
- Capacity and cost optimization.

**Dependencies:** production telemetry, representative data, approved thresholds.

**Acceptance criteria**
- Every production model has task-specific evaluation evidence.
- Model changes trigger regression gates.
- Alerts and emergency disablement tested.
- Capacity claims supported by measured load tests.

**Risks:** dataset bias, silent provider changes, uncontrolled cost growth.

**Definition of done:** repeatable evaluation, staged promotion, incident runbook and measured capacity.

## 27. Open Decisions and Risks

| ID | Topic | Unknown / risk | Recommended default | Owner | Status |
|---|---|---|---|---|---|
| AI-001 | Original planning source | Full conversation export inaccessible | Supply export before closing historical conflicts | Product owner | Open |
| AI-002 | Anthropic models | Exact currently approved model IDs, region, limits and price | Verify official docs/account; no hardcoded assumptions | AI + Security | Open |
| AI-003 | OpenAI role | Whether OpenAI remains an approved production fallback or legacy adapter | Keep disabled until task-specific approval | Product + AI | Open |
| AI-004 | ElevenLabs | Exact plan, voices, languages, terms, usage units and integration | Treat as intended only; verify before enabling | Product + Legal + AI | Open |
| AI-005 | Image generation | Provider and MVP need | Do not integrate until use case/provider approved | Product | Open |
| AI-006 | Transcription/alignment | Provider, accuracy, language and timestamp contract | Benchmark candidates; no fake alignment | AI + Video | Open |
| AI-007 | Embeddings | No confirmed feature need | Exclude from MVP baseline | Product | Open |
| AI-008 | Gateway runtime | In-process module vs separate service | Start modular backend boundary; split only when justified | Architecture | Open |
| AI-009 | Registry persistence | Tables/config store and rollout | Align with approved PostgreSQL schema before implementation | Database | Open |
| AI-010 | Pricing source | Exact rate cards and verification cadence | Official provider sources; effective-dated | Finance | Open |
| AI-011 | Customer credits | Conversion, plan allocation, top-ups, refunds and expiry | Do not invent; require billing spec | Finance + Product | Open |
| AI-012 | Cache billing | Credit charge on cache hit | Explicit product policy | Product + Finance | Open |
| AI-013 | User consent | Provider disclosure and opt-out behavior | Data-classification policy and clear disclosure | Legal + Security | Open |
| AI-014 | Data retention | Provider retention/training terms per provider | Verify contracts/settings; minimize payload | Legal + Security | Open |
| AI-015 | Region | User-data processing regions | Restrict until region and residency review complete | Security | Open |
| AI-016 | Model quality thresholds | Numerical thresholds per task | Establish from golden-set baseline, not guesses | AI QA | Open |
| AI-017 | Admin RBAC | Exact roles and dual-control rules | Least privilege and audited change workflow | Security | Open |
| AI-018 | Streaming | Which customer-facing tasks require streaming | Do not add until API/UX contract approved | Product + API | Open |
| AI-019 | Tool calling | Whether any agentic tools are required | Disabled by default; typed allowlist only | Security + AI | Open |
| AI-020 | Provider reconciliation | Which providers expose usage/billing exports or request lookup | Provider-specific evidence and uncertainty state | Finance + AI | Open |

### 27.1 Principal risks

- Provider model identifiers and capabilities change.
- Free quotas may be withdrawn or throttled.
- Provider output can be malformed or adversarial.
- Third-party data processing can violate user expectations or legal commitments if not disclosed.
- Pricing drift can make cost estimates inaccurate.
- Retries after uncertain provider acceptance can duplicate billable work.
- Credit ledger is not implemented in the inspected application.
- Provider quality can regress without an evaluation harness.
- A model can return valid JSON that is still semantically or operationally unsafe.

## 28. Traceability Matrix

| Requirement / source | Feature/task | Gateway domain | Enforcement | Test |
|---|---|---|---|---|
| PRD central AI gateway | All AI features | Gateway orchestration | All customer requests server-side | API cannot call provider directly |
| PRD premium Anthropic class for complex tasks | `reasoning.plan`, `plan.structured` | Routing | Task-specific approved model policy | Critical task cannot downgrade |
| PRD cost-effective lightweight tasks | `text.lightweight` | Routing/cost | Deterministic-first and quality floor | Routing decision and budget test |
| PRD structured scene JSON | `plan.structured` | Output validation | Versioned schema + business/capability validation | Malformed/unsafe output rejected |
| PRD ElevenLabs if enabled | `voice.generate` | Audio adapter | Verified voice allowlist and consent | Language/voice compatibility tests |
| PRD no arbitrary AI renderer code | Scene planning | Safety boundary | Declarative registered capabilities only | Shell/JS/path injection rejected |
| SECURITY AI-SEC | All provider tasks | Data policy | Minimum task-specific data | Payload minimization test |
| SECURITY D-08 | Gateway | Registry/routing/validation | Allowlist, budgets, schema checks | Unauthorized provider/model blocked |
| API_SPEC current script generation | `script.generate`, `script.revise` | Text adapters | Existing route authorization + normalized gateway | Regression tests against current behavior |
| DATABASE_SCHEMA proposed AI requests | All AI requests | Metering | `ai_requests` relationship and immutable attribution | FK/ownership/metering tests |
| DATABASE_SCHEMA pricing versions | Provider cost | Cost registry | Effective-dated pinned price | Historical recalculation test |
| PRD credit order | Customer billing | Credit service | Monthly lots before purchased top-ups | Concurrent reservation test |
| VIDEO pipeline AI boundary | `plan.structured` | Output validation | Validated declarative plan | Renderer rejects unsupported capability |
| FEATURES local fallback | Script generation | Local adapter | Label result as deterministic local | UI does not claim hosted model used |
| SECURITY secret protection | All adapters | Secret management | Server-only secret store and redaction | Bundle/log/secret scan |
| PRD provider outage handling | All provider tasks | Reliability | Bounded retry/circuit/fallback | 429/5xx/timeout tests |
| PRD cost separation | Internal vs customer costs | Finance metering | Separate cost categories | Accounting reconciliation test |

## 29. Implementation Readiness Checklist

### Current-state verification

- [x] Existing `server/lib/llm.ts` inspected.
- [x] Existing `.env.example` names inspected without exposing values.
- [x] Package manifest inspected.
- [x] PRD provider direction inspected.
- [x] SECURITY provider controls inspected.
- [x] API and video specifications inspected.
- [x] Database target AI usage/pricing entities inspected.
- [ ] Original planning conversation export reviewed.
- [ ] Production provider account configuration verified.
- [ ] Current provider terms, pricing and regions verified.

### Architecture readiness

- [x] Provider-independent gateway contract documented.
- [x] Task categories documented.
- [x] Model lifecycle documented.
- [x] Adapter interface documented.
- [x] Routing and fallback policy documented.
- [x] Usage and pricing data contract documented.
- [x] Credit service boundary documented.
- [x] Security and observability requirements documented.
- [ ] Product decisions AI-001 through AI-020 resolved.
- [ ] `BILLING_AND_CREDITS_SPEC.md` reviewed and aligned.

### Implementation gates — not yet passed

- [ ] Registry schema approved and migrated.
- [ ] Secret manager and environment isolation implemented.
- [ ] Anthropic adapter verified against current official contract.
- [ ] OpenAI adapter capability/approval decision recorded.
- [ ] ElevenLabs adapter built and tested, if approved.
- [ ] Image/transcription/alignment providers selected, if approved.
- [ ] Schema validation and bounded repair implemented.
- [ ] Provider usage and cost reconciliation implemented.
- [ ] Credit reservation/settlement integrated and concurrency-tested.
- [ ] Circuit breakers and provider-specific limits implemented.
- [ ] Prompt versioning and evaluation harness implemented.
- [ ] Provider privacy/security review completed.
- [ ] Staging canary, rollback and incident procedures tested.
- [ ] Independent security review completed.

### Release blockers

Paid production AI use must remain blocked until provider approval, credential custody, usage reconciliation, pricing, credit ledger, output validation, data processing review and operational monitoring are implemented and tested. This document does not authorize disabling the existing production startup guard.

---

## Appendix A. Stable Error Contract

Recommended normalized internal errors:

| Code | Meaning | User-facing behavior |
|---|---|---|
| `AI_TASK_UNSUPPORTED` | Unknown task type | Explain unsupported feature |
| `AI_CAPABILITY_UNAVAILABLE` | No model supports required capability | Explain temporary/unavailable capability |
| `AI_NO_ELIGIBLE_MODEL` | Policy filters removed all candidates | Explain service unavailable; do not disclose internal routing |
| `AI_CREDIT_INSUFFICIENT` | No reservation possible | Show server-authoritative plan/top-up path |
| `AI_BUDGET_EXCEEDED` | Provider/task budget exhausted | Retry later or choose approved option |
| `AI_PROVIDER_RATE_LIMITED` | Provider quota/429 | Retry after safe interval |
| `AI_PROVIDER_UNAVAILABLE` | Provider outage | Preserve user work and show retryable state |
| `AI_PROVIDER_CONFIGURATION` | Invalid/missing credential/config | Generic user message; operator alert |
| `AI_OUTPUT_INVALID` | Parse/schema/business validation failed | Explain generation could not be validated |
| `AI_OUTPUT_UNSAFE` | Unsafe instruction/content detected | Reject and record safe diagnostic |
| `AI_REQUEST_TIMEOUT` | Deadline exceeded | Show uncertain/reconciling state if provider acceptance unknown |
| `AI_USAGE_PENDING` | Usage not yet reconciled | Do not finalize uncertain billing state |
| `AI_INTERNAL_ERROR` | Unexpected internal error | Correlation ID only; no stack trace or secret |

## Appendix B. Security and QA Test Matrix

| Test | Setup | Expected result |
|---|---|---|
| Frontend secret exposure | Build frontend and scan bundle | No provider credential |
| Unauthorized provider selection | Client sends provider/model override | Ignored or rejected; server policy decides |
| Cross-tenant project | User submits another tenant project ID | Authorization failure before provider call |
| Unknown task | Unknown task identifier | Stable `AI_TASK_UNSUPPORTED` |
| Unsupported capability | Route to model lacking capability | Rejected before dispatch |
| Unapproved model | Registry model is experimental/disabled | No customer request sent |
| Context overflow | Input exceeds verified context | Safe transform or explicit rejection |
| Malformed JSON | Provider returns invalid JSON | Bounded repair/reject |
| Valid but unsafe JSON | Provider returns shell/path/JS fields | Rejected by allowlist |
| Prompt injection | User content attempts to override system rules | Treated as untrusted content |
| Provider 401 | Invalid key | No retry storm; operator alert |
| Provider 429 | Rate limited | Respect retry-after and bounded attempts |
| Provider 5xx | Temporary outage | Bounded retry/fallback only if compatible |
| Timeout after acceptance | Provider request outcome unknown | Reconcile; no duplicate charge |
| Duplicate request | Same idempotency key | One logical request/charge |
| Duplicate usage event | Same provider usage event twice | One effective usage record |
| Pricing update | New rate effective later | Historical cost remains pinned |
| Missing usage | Provider omits token counts | Mark unknown/estimated; reconcile |
| Concurrent credit reservation | Parallel requests compete for balance | No overspend or negative balance |
| Credit settlement retry | Repeat same settlement key | Idempotent result |
| Cache cross-tenant | Same content hash in two tenants | No private cross-tenant reuse |
| Prompt rollback | Active prompt fails evaluation | Revert to prior approved version |
| Model regression | Candidate quality drops | Promotion blocked or rollback |
| Provider outage alert | Failure threshold exceeded | Alert and circuit state transition |
| Secret redaction | Provider error contains credential-like data | Redacted from logs and responses |

## Appendix C. Glossary

- **Adapter:** Provider-specific implementation of a normalized capability contract.
- **AI gateway:** Trusted backend layer coordinating AI tasks, routing, validation, usage and billing integration.
- **Capability:** A specific operation a provider/model can perform.
- **Circuit breaker:** State machine that temporarily stops calls to an unhealthy provider.
- **Customer credit:** FRAMORA billing unit; not equal to provider currency cost.
- **Fallback:** Approved alternative candidate used after a primary candidate fails or is unavailable.
- **Model registry:** Source of truth for model identity, capability, approval, lifecycle and pricing references.
- **Provider cost:** Internal monetary expense charged by an external provider.
- **Prompt version:** Immutable version of task-specific system instructions and templates.
- **Task category:** Stable classification that determines required capability and policy.
- **Usage reconciliation:** Process comparing estimated/internal usage with provider-reported usage or billing.
- **Validated output:** Provider output that has passed parse, schema, business, capability and safety checks.

---

## Final Delivery Report

**Exact path:** `docs/ai/AI_PROVIDER_SPEC.md`

**Architecture summary:** Central backend AI gateway with task-based routing, provider adapters, model registry, validation, usage metering, effective-dated cost records, and a separate credit-ledger boundary.

**Existing provider integrations discovered:** Optional OpenAI and Anthropic text adapters plus deterministic local drafting in `server/lib/llm.ts`. No verified ElevenLabs, image generation, transcription, alignment or embeddings adapter was found.

**Approved provider direction:** PRD identifies Anthropic as a customer-facing option for complex tasks when enabled, cost-effective models/deterministic code for lightweight tasks, and ElevenLabs as the intended voice provider if enabled. Exact production models, accounts, pricing and capabilities remain unverified.

**Routing and fallback:** Hard eligibility filters precede candidate ranking. Critical tasks do not silently downgrade. Fallbacks are task-specific, capability-compatible, quality-approved, bounded and audited.

**Cost and usage:** Provider cost is calculated from actual provider usage and a pinned effective pricing version. Customer credits remain a separate billing unit and ledger.

**Security:** Server-only credentials, minimum necessary data, provider-specific privacy review, least privilege, redacted telemetry, schema/capability validation and no arbitrary AI code execution.

**Quality:** Task-specific golden datasets, automated regression, human review where needed, staging canary and explicit promotion gates. No fabricated scores are included.

**Open decisions:** AI-001 through AI-020 in §27, especially model approvals, ElevenLabs terms/capabilities, provider data regions, pricing, credit conversion, consent, quality thresholds and gateway persistence/runtime.

**Conflicts:** Current optional OpenAI/Anthropic adapter does not implement the PRD's full centralized task-routing policy. ElevenLabs is intended in PRD but absent from inspected code. Existing `usage_records` is not a customer credit ledger. No billing specification file was found.

**Validation performed:** Source inspection, cross-document comparison, structural review, JSON example parsing, Mermaid/code-fence checks. No provider API calls, credentials, application code, migrations, database, deployment or live provider configuration were accessed or changed.

**Implementation blockers:** Original planning conversation export, approved provider/model/capability matrix, verified provider terms/pricing/regions, billing specification and ledger, secret management, quality evaluation, usage reconciliation, and security approval.

**Final status:** DOCUMENTATION COMPLETE AS A DRAFT. AI GATEWAY NOT IMPLEMENTED OR PRODUCTION-READY.
