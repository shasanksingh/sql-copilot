# Confidence and evaluation

Reviewed against application revision `952c393e` on 20 December 2026. Confidence is deterministic evidence scoring, not a calibrated probability or an LLM self-assessment.

## Enterprise component score

`agentic/confidence_coordinator.py` combines intent 25%, entity 20%, column 15%, join 15%, aggregation 10%, semantic 10%, and validation 5%. `CONFIDENCE_WEIGHTS_JSON` can override weights, which are normalized. The score is clamped to 0-100 after diagnostic penalties.

Penalties include invalid SQL (25), unresolved concepts (12 each, cap 30), ambiguity (6 each, cap 20), low column/join/entity/semantic coverage, missing displays (20 for one, up to 40), missing joins (`min(50,20+10*n)`), and incomplete joins (`min(30,10+10*n)`). See the implementation for exact low-coverage formulas.

## Final adjustment without an active LLM

For a valid ordinary plan with `llm_trace.active=false`, `EnterpriseSQLCopilot.run` starts with the rounded component score and subtracts:

| Plan feature | Deduction |
| --- | ---: |
| Each join | 2 |
| Filters | 1.5 each, capped at 4 |
| Any aggregation | 2 |
| Any grouping | 1.5 |
| Any ordering | 1 |
| Projection other than SELECT star | 1 |

The result is rounded and capped at **98**. If the pre-adjustment score already reaches the configured low threshold, that threshold becomes a floor for this adjustment; otherwise the floor is zero. Other ordinary no-active-LLM results receive the 98 cap without structural deductions. An attempted model call may leave `active=true` even if deterministic SQL is retained. Specialized business-rule paths have their own handling.

Illustration with raw score 100: a plain listing has final 98; a grouped COUNT with explicit projection deducts 4.5 and rounds to 96. These examples assume valid plans and no other operations or penalties. `model_confidence` is separate. Final `confidence` and `confidence_breakdown.overall` can differ from pre-adjustment diagnostics such as `system_confidence` and `total_confidence`.

## Backend approval bands and UI buckets

Enterprise defaults are HIGH >=90, MEDIUM >=75 and <90, LOW <75, configurable through `CONFIDENCE_HIGH_THRESHOLD` and `CONFIDENCE_LOW_THRESHOLD`. Unresolved concepts, ambiguity, or invalid SQL remain independent gates; a number alone does not approve a query.

The dashboard distribution instead uses High >=85, Moderate >=65 and <85, Needs review <65. These are presentation buckets over existing trend rows, not recalculated scores or backend approval bands. Direct means `fallback_used=false`; it does not prove no LLM ran. Latencies measure application response time, not database execution.

## Generic Spider drafts

Nearest-example drafts start at **61**. A simple locally matched entity listing uses **68**. An anchored fallback caps its existing score at 68. The generic API caps the score at **80** and currently labels these drafts MEDIUM even below the enterprise threshold of 75. This inconsistency must not be mistaken for enterprise-schema validation. A generic draft may mention tables or attributes absent from the active schema.

## Verification and benchmarks

Run `python -m pytest -q` in an isolated runtime for regression checks. Release smoke checks exercise authentication, CSRF, roles, metrics ownership, deterministic SQL, grouping, confidence differences, and real Spider corpus entity matching without a network or provider key. Public checks verify health, access rejection, login redirects, and build identity. See release notes (local-only material).

`python tools/enterprise_query_benchmark.py` runs the enterprise benchmark. Add `--with-provider` only when intentionally evaluating a configured remote provider. Historical reports in `reports/` retain the model, date and conditions of that run; they are not current-release accuracy claims. No remote-provider accuracy benchmark is implied by deployment readiness.

Evaluation should include held-out questions, expected schema/AST checks, execution-result equivalence against controlled data, rejection/clarification quality, and confidence calibration. Experimental flags include `USE_SCHEMA_GRAPH`, `USE_BUSINESS_LOGIC`, `USE_HYBRID_RETRIEVAL`, `USE_LLM_PLANNER`, `USE_LLM_CRITIC`, and `USE_VALIDATOR`; production keeps validator safety enabled.
