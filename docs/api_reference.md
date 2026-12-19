# API Reference

The Flask backend serves the SQL copilot, authentication, schema governance, live metadata, metrics, feedback, and frontend diagnostics APIs.

## Public

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | Service metadata and endpoint index |
| `GET` | `/health` | Backend and loaded-schema health |
| `GET` | `/observability/metrics` | Prometheus operational metrics; optional bearer token protection |
| `GET` | `/legacy` | Static legacy UI |
| `POST` | `/auth/signup` | Create user, session, and CSRF cookie |
| `POST` | `/auth/login` | Create session and CSRF cookie |
| `POST` | `/auth/forgot-password` | Create one-time reset token |
| `POST` | `/auth/reset-password` | Update password and revoke sessions |

## Authenticated

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/auth/me` | Current user and session expiry |
| `GET` | `/metrics` | Dashboard metrics with enforced user ownership and administrator scope |
| `POST` | `/auth/logout` | Revoke current session |
| `POST` | `/sql` | Generate validated read-only SQL |
| `GET` | `/runtime/config` | Provider and D-drive runtime path diagnostics |
| `GET` | `/schema/catalog` | Active workbook plus dynamic schema catalog |
| `GET` | `/schema/relationships` | Active relationship graph |
| `GET` | `/schema/er` | Mermaid ER diagram |
| `GET` | `/metadata/status` | Dynamic metadata refresh status and live tables |
| `GET` | `/enterprise-schema` | Synthetic enterprise-scale preview catalog |
| `POST` | `/schema-request` | Submit governed schema request or upload |
| `GET` | `/schema-requests` | User request queue; admins see all requests |
| `POST` | `/feedback` | Submit product feedback |
| `POST` | `/logs/frontend` | Store structured frontend diagnostics |

`/schema-request` accepts form or JSON fields such as `table_name`, `business_purpose`, `columns`, `relationships`, `sample_data`, and `business_rules`. File uploads support `.csv`, `.xlsx`, `.xls`, `.json`, `.sql`, and `.parquet` up to 5 MB.

## Administrator

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `PATCH` | `/schema-request/<id>/status` | Set `pending`, `approved`, `generated`, or `rejected` |
| `POST` | `/metadata/refresh` | Rebuild metadata indexes and reset planner state |
| `POST` | `/schema/studio/tables` | Create or upsert a dynamic live table |
| `PATCH` | `/schema/studio/tables/<table>` | Edit a dynamic live table |
| `DELETE` | `/schema/studio/tables/<table>` | Delete a dynamic live table |
| `POST` | `/schema/studio/apply-request/<id>` | Apply generated proposal to live metadata |
| `GET` | `/feedback` | Review all feedback |
| `GET` | `/diagnostics/provider` | Provider health and sanitized LLM metrics |
| `GET` | `/admin/private-schema` | Inspect the confidential runtime catalog and local embedding status |
| `POST` | `/admin/private-schema/import` | Import a validated private JSON catalog (2 MB maximum) |
| `POST` | `/admin/private-schema/reindex` | Rebuild the on-host private retrieval index |
| `POST` | `/admin/private-schema/search` | Test private schema retrieval without exposing it to ordinary users |
| `GET` | `/admin/users` | List accounts and current access state |
| `PATCH` | `/admin/users/<id>` | Change an account role or active state |
| `GET` | `/admin/audit-logs` | Review recent administrator audit events |

Private catalog endpoints and private tables in `/schema/*` are role-scoped to administrators. Private embeddings are generated locally. When `PRIVATE_SCHEMA_ALLOW_REMOTE_LLM=0`, administrator prompts also bypass remote model calls and shared LangSmith/Grafana query traces.

Unsafe authenticated methods require the `sql_copilot_csrf` cookie value in `X-CSRF-Token`.

`POST /sql` remains backward-compatible and now adds optional fields under `insights`: `query_complexity`, `confidence_band`, `provider_status`, `llm_trace`, `model_confidence`, `planner_confidence`, `validator_confidence`, `coverage_confidence`, `fallback_used`, `fallback_reason`, and `repair_attempts`. API keys are never returned.

`GET /observability/metrics` emits Prometheus exposition data rather than chat/session history. It contains aggregate request, latency, validation, cache, provider-readiness, and confidence metrics. If `METRICS_BEARER_TOKEN` is configured, callers must include `Authorization: Bearer <token>`. See [observability.md](observability.md) for the metric contract and Grafana dashboard.

`GET /metrics?range=month&scope=all` includes both public and confidential activity only for an authenticated administrator. Administrators can use `scope=public`, `scope=private`, or `scope=all`. Administrators may also use `scope=mine` to see only their own records. Requests from regular users are constrained to public records owned by their authenticated user ID, even when `scope=all` is supplied. `user_scoped` reports whether ownership filtering applies. Confidential activity remains in the separate private telemetry database and is marked `visibility: confidential` in administrator responses.

## Schema Studio Payload

```json
{
  "name": "vendor_observability",
  "domain": "Dynamic Enterprise Schema",
  "purpose": "Track vendor telemetry and SLA health.",
  "owner": "admin@example.com",
  "tags": ["dynamic", "vendor"],
  "columns": [
    {"name": "vendor_observability_id", "data_type": "INTEGER", "is_pk": true},
    {"name": "vendor_name", "data_type": "TEXT"},
    {"name": "sla_score", "data_type": "DECIMAL(18,2)"}
  ],
  "relationships": [
    {"from_column": "supplier_id", "to_table": "suppliers", "to_column": "supplier_id"}
  ]
}
```

Live changes are persisted to `DYNAMIC_SCHEMA_FILE` and refresh retrieval, graph, planner, and dashboard-visible catalog state without a backend restart.

## Dashboard client behavior

`GET /metrics` supplies the trend rows used by local text and All/Valid/Review activity filters, confidence distribution, fallback counts, and latency extrema. No new dashboard-launcher or confidence-distribution API exists. The launcher navigates to `/copilot?q=<encoded prompt>` and pre-fills the question without submitting it. A recorded `valid` flag is not evidence of live database execution. Presentation confidence buckets are documented separately from backend gates in [confidence and evaluation](confidence_and_evaluation.md).
