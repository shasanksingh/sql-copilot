# Backend Architecture

The backend is a Flask application exposed through ASGI. Root `main.py` remains a compatibility export while runtime code lives under `backend/`.

```text
backend/
  app.py                       API, auth middleware, SQL orchestration, metrics
  observability.py             optional LangSmith tracing and Prometheus metrics
  auth.py                      identity, sessions, resets, feedback, structured logs
  llm_providers.py             provider selection and fallback policy
  runtime_config.py            relocatable runtime, cache, SQLite, model paths
  synthetic_enterprise_data.py enterprise catalog, schema proposals, request repository
  main.py                      ASGI exports
  data/RAG_DOC.xlsx            active schema source
  static/index.html            legacy UI at /legacy
  requirements.txt             runtime dependencies
  requirements-rl.txt          optional RL dependencies
```

## Entrypoints

```powershell
python -m uvicorn main:asgi_app --host 127.0.0.1 --port 5000
python -m uvicorn backend.main:asgi_app --host 127.0.0.1 --port 5000
```

## Request Boundary

`before_request` leaves only API metadata, health, legacy UI, and authentication entry points public. All other routes require a valid JWT whose session ID is active in SQLite. Unsafe authenticated methods also require the CSRF token to match the cookie, request header, and stored session.

The API accepts either the access cookie or an `Authorization: Bearer` token. Browser clients use the cookie path. Administrator routes additionally require `role=admin`.

Credentialed CORS is restricted to the exact `FRONTEND_ORIGIN`. Responses add:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- restrictive camera, microphone, and geolocation permissions

## Identity Storage

`AuthStore` initializes a WAL-mode SQLite database at `AUTH_DB_PATH`. `AUTH_JWT_SECRET` supplies a managed signing key of at least 32 bytes in production; local development generates and persists one in `app_settings`.

| Table | Responsibility |
| --- | --- |
| `app_settings` | Persistent generated JWT signing secret |
| `users` | Identity, bcrypt hash, role, timestamps, active state |
| `sessions` | JWT ID, CSRF token, expiry, revocation, client metadata |
| `password_resets` | SHA-256 token digest, 30-minute expiry, one-time usage |
| `feedback` | User product feedback |
| `audit_logs` | Administrative changes |
| `frontend_logs` | Structured client diagnostics |
| `auth_logs` | Signup, login, and reset events |
| `ui_errors` | Client error boundary reports |
| `session_logs` | Session creation and revocation |
| `feedback_logs` | Feedback and schema request activity |

The schema request repository defaults to the same database and owns `schema_requests`. Existing databases are migrated in place with ownership, request kind, and attachment metadata columns.

Passwords require uppercase, lowercase, a number, and 8-128 characters. Standard sessions expire after 8 hours; Remember Me sessions expire after 30 days. Logout revokes one session. Password reset revokes every active session for the user.

## API Roles

Public:

```text
GET  /
GET  /health
GET  /legacy
POST /auth/signup
POST /auth/login
POST /auth/forgot-password
POST /auth/reset-password
```

Authenticated:

```text
GET  /auth/me
GET  /metrics
POST /auth/logout
POST /sql
GET  /schema/catalog
GET  /schema/relationships
GET  /schema/er
GET  /metadata/status
GET  /enterprise-schema
GET  /runtime/config
POST /schema-request
GET  /schema-requests
POST /feedback
POST /logs/frontend
```

Administrator:

```text
PATCH /schema-request/<id>/status
POST  /metadata/refresh
POST  /schema/studio/tables
PATCH /schema/studio/tables/<table>
DELETE /schema/studio/tables/<table>
POST  /schema/studio/apply-request/<id>
GET   /feedback
GET   /diagnostics/provider
```

Normal users only receive their own schema requests. Administrators receive the full queue and can set `pending`, `approved`, `generated`, or `rejected`.

## Input Controls

- Auth fields are normalized and length constrained before storage.
- SQL requests are constrained by the existing read-only validator.
- Feedback is limited to 5,000 characters.
- CSV, Excel, JSON, SQL DDL, and Parquet are accepted by schema request uploads.
- Uploads are capped at 5 MB and filenames are reduced to a basename.
- Uploaded samples are inferred into table, column, type, relationship, index, and preview metadata before proposal generation.
- Attachment contents remain server-side; list responses expose only metadata and `has_attachment`.
- Login, signup, and password reset routes use a sliding-window IP limiter.

## Runtime Paths

| Path or variable | Purpose |
| --- | --- |
| `AUTH_DB_PATH` | Identity, sessions, feedback, and logs |
| `SCHEMA_REQUEST_DB_PATH` | Schema governance queue |
| `AGENT_FEEDBACK_DB_PATH` | Agent feedback and RL telemetry |
| `SCHEMA_FILE` | Active workbook schema |
| `SQL_COPILOT_RUNTIME_DIR` | Base generated-data directory |
| `SQL_COPILOT_CACHE_DIR` | Shared cache root |
| `SQL_COPILOT_SQLITE_DIR` | SQLite database root |
| `SQL_COPILOT_LOG_DIR` | Agent/API/planner log root |
| `SQL_COPILOT_TEMP_DIR` | Backend temp root, also assigned to `TEMP` and `TMP` |
| `SQL_COPILOT_MODEL_DIR` | Optional model and checkpoint root |
| `SQL_COPILOT_FAISS_DIR` | FAISS index root |
| `DYNAMIC_SCHEMA_FILE` | Persisted live Schema Studio overlay |
| `RL_MODEL_PATH` | Optional PPO model |

`GET /runtime/config` exposes the selected provider and resolved runtime paths for authenticated troubleshooting. The D-drive template keeps runtime data under `D:\Projects\EnterpriseSQLCopilot\.runtime` and optional model artifacts under `D:\AIModels`.

## Dynamic Metadata Engine

The workbook remains the immutable base schema. Schema Studio writes live additions to `DYNAMIC_SCHEMA_FILE`, then refreshes:

- `schema_tables`, column order, types, descriptions, and table metadata
- relationship graph and Mermaid ER output
- table and column retrieval documents
- BM25 immediately, and FAISS when embeddings are configured
- dynamic planner hints, default display columns, and the cached `EnterpriseSQLCopilot` instance

This lets admins apply generated schema proposals, upload-inferred schemas, or manual table definitions without restarting the backend. Excel-backed tables are protected from live overwrite and delete operations.

## LLM Provider Policy

`backend/llm_providers.py` accepts built-in NVIDIA, custom OpenAI-compatible, Ollama, and local deterministic providers. The NVIDIA provider uses the direct NVIDIA HTTP chat-completions adapter with `NVIDIA_API_KEY`, `NVIDIA_MODEL`, and `NVIDIA_BASE_URL`. Custom providers can still use the generic `LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, and `LLM_API_BASE` aliases. Providers that are missing credentials, unavailable, rate limited, timed out, network-blocked, or not yet adapter-backed fall back to deterministic SQL generation instead of failing startup.

The ordinary enterprise SQL path calls remote providers from inside `EnterpriseSQLCopilot` after deterministic intent detection, entity extraction, schema linking, join discovery, and plan validation. The separate generic Spider path can also use a provider when policy permits; private administrator scope omits it when remote use is blocked. Model output must be structured JSON and still passes planner alignment, read-only SQL validation, coverage, and confidence gating.

## Semantic Planning

The planner resolves common SQL behavior from schema metadata and query structure:

- measure mapping for revenue, invoice amount, payment amount, project budget, and logged hours
- date grain and range mapping for month, quarter, week, today, due dates, end dates, payment dates, log dates, and deployment dates
- readable dimensions such as employee name, client name or tier, project name, priority, severity, payment method, industry, and environment
- role-aware foreign keys, including `assigned_to`, `reported_by`, and `deployed_by`
- multi-hop joins where the requested dimension is not directly attached to the measure table
- grouped counts, ranked aggregates, and partitioned running totals

Coverage treats aggregate measure columns as selected query output and does not require display labels from every joined table in an aggregate result.

## Observability Contract

`GET /observability/metrics` exposes Prometheus metrics for query throughput, duration, validation outcome, cache result, provider readiness, and response confidence. It is available only for the internal Prometheus scrape path and can be protected with `METRICS_BEARER_TOKEN`. Caddy blocks this observability path on the public Oracle API hostname, while `GET /metrics` serves authenticated dashboard JSON.

`backend/observability.py` also creates an optional LangSmith chain run for each SQL request. `LANGSMITH_TRACING=true` and `LANGSMITH_API_KEY` enable it. `LANGSMITH_REDACT_CONTENT=true` keeps prompts and SQL out of traces by default while retaining operational metadata such as duration, confidence, selected tables, validation, and cache state.

The authenticated application metrics endpoint continues to provide dashboard trend data derived from agent feedback and telemetry. See [observability.md](observability.md) for the Prometheus metric names, Grafana profile, and privacy controls.

## Deployment Boundaries

Production requires HTTPS, `APP_ENV=production`, `AUTH_JWT_SECRET`, the exact `FRONTEND_ORIGIN`, and secure cookies. Reset-token delivery must be integrated with an email provider; production does not expose tokens by default.

The built-in rate limiter is process-local, and SQLite targets local or single-node operation. Multi-worker or horizontally scaled deployment needs shared rate limiting and a shared transactional database.

## Metrics ownership and generic fallback

`GET /metrics` requires authentication. Ordinary users receive only their own public activity. Administrators may request `scope=all`, `public`, `private`, or `mine`; `mine` applies the administrator user ID. Query search/status filtering in the dashboard is client-side over returned trend rows.

Unknown-table generic fallback may run locally for an administrator even when a low-confidence accidental private-table match was selected. A genuine private-schema anchor remains protected, and `PRIVATE_SCHEMA_ALLOW_REMOTE_LLM=0` omits the provider from generic retrieval. See [confidence and evaluation](confidence_and_evaluation.md) and release notes (local-only material).
