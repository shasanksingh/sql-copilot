# NVIDIA provider configuration

NVIDIA is an optional server-side provider. The current source default is `nvidia/nemotron-3.5-lightning-30b-a3b`; this historical filename is retained for existing links. The deterministic planner, schema graph, SQL validator, coverage agents, and confidence coordinator remain authoritative.

## Environment

Use a root `.env` or shell variables. The backend loads `.env` before provider initialization. Do not put real keys in source files.

```dotenv
SQL_COPILOT_LLM_PROVIDER=nvidia
NVIDIA_API_KEY=
SQL_COPILOT_CHAT_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
LLM_TIMEOUT_SECONDS=30
LLM_MAX_RETRIES=2
LLM_TEMPERATURE=0
LLM_TOP_P=1
LLM_MAX_TOKENS=4096
MAX_GENERATION_RETRIES=3
```

The generic aliases `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, and `LLM_API_BASE` are reserved for intentionally configured custom OpenAI-compatible providers. NVIDIA should use `NVIDIA_API_KEY`, `NVIDIA_MODEL`, and `NVIDIA_BASE_URL`.

The NVIDIA path uses `NvidiaHttpChatCompletionsProvider` and Python HTTP requests to the OpenAI-compatible chat-completions endpoint. It does not require the OpenAI SDK for that adapter. Model, URL, timeout, retry and token limits are configuration-driven. Do not infer the active deployment model from historical report filenames; inspect the sanitized health response.

Only `message.content` is parsed as structured JSON. Provider-specific reasoning fields are not logged or exposed to users.

## Fallback

Startup does not fail when the key is absent, invalid, rate limited, timed out, or unavailable. The provider layer categorizes the failure, records sanitized metrics, and the SQL path falls back to deterministic generation.

No API key, authorization header, credential, password, or session secret is sent to the frontend, logs, diagnostics, SQLite telemetry, or benchmark reports.

## Runtime Status

- `GET /health` includes shallow provider status.
- `GET /runtime/config` includes provider configuration and D-drive runtime paths.
- `GET /diagnostics/provider` is admin-only and can optionally run `?deep=1`.
- `GET /metrics` includes provider request count, success rate, fallback rate, p50/p95 latency, repair attempts, token usage when provided by the adapter, and sanitized error categories.
- Optional LangSmith tracing captures the request lifecycle after SQL generation. With `LANGSMITH_REDACT_CONTENT=true` (the default), it does not send prompt text or generated SQL to the trace workspace.

## Model Role

The model receives only a bounded context:

- validated query plan IR
- selected tables
- allowed columns and types
- relevant relationships
- business terms, measures, and filters
- deterministic SQL candidate

The model returns structured JSON for plan review, SQL generation, SQL repair, and SQL critique. Generated SQL is accepted only after planner-alignment checks and the deterministic SQL validator approve it.

For Prometheus metric names, Grafana setup, trace privacy, and the Oracle deployment profile, see [observability.md](observability.md).
