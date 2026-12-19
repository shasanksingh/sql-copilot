# Enterprise Query Planning

The production query path is planner-first:

```text
USER
-> intent gate
-> entity resolution
-> business vocabulary
-> schema retrieval and table ranking
-> schema graph
-> multi-hop join discovery
-> query plan IR
-> optional NVIDIA model assist
-> SQL validator
-> coverage
-> confidence
-> clarification or response
```

The LLM never discovers the schema from scratch and cannot bypass the read-only policy.

## Join Graph

Tables are graph nodes and foreign keys are edges. `SchemaGraphEngine` supports BFS path candidates with configurable depth through `SQL_COPILOT_MAX_JOIN_DEPTH` and scores paths by:

- foreign-key path depth
- role-specific relationship matches such as `assigned_to`, `reported_by`, `created_by`, `approved_by`, `reviewed_by`, and `deployed_by`
- ambiguity penalties for parallel relationships when the query does not specify a role

The planner prefers the smallest graph that satisfies selected tables and dimensions, but does not hardcode a two-table or three-table limit.

## Plan Validation

Before optional LLM SQL generation, the plan is checked for:

- known tables
- known selected, grouped, filtered, and aggregated columns
- known relationships
- connected table graph

If validation fails, the model is skipped and the response is gated by deterministic validation and confidence.

## Dynamic Schema

Schema Studio changes rebuild metadata and reset the cached `EnterpriseSQLCopilot` instance. The refreshed graph, BM25/FAISS retrieval, table hints, default display columns, and relationship map become active without a backend restart.

## Listings and projection matching

Table-name terms and generic words such as data/details do not alone establish an explicit column request. The planner excludes table terms while matching projection hints. A single-table plan with no joins, filters, aggregates, grouping, ordering or limit that selects all table columns is normalized to `SELECT *`. Explicit projections and other operations retain their planned form. Cache namespace `enterprise-v20` prevents pre-fix plans from being reused.

Current no-active-LLM scoring applies structural deductions after component scoring. See [confidence and evaluation](confidence_and_evaluation.md). An explicit grouped request such as `Count associate_assignments by assignment_status` is covered by release smoke checks; a natural-language variant must produce a correct aggregate or safe clarification rather than a detailed listing.
