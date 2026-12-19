# SQL Copilot Interview Preparation: From Basics to End-to-End Design

Reviewed against application revision `952c393e` on 20 December 2026. See [release notes](docs/release_notes.md) for deployment verification, separate from source review.

This guide gives answers you can say aloud and explains the implementation behind them. It covers data preparation, chunking, embeddings, retrieval, every agent, LLM calls, SQL semantics, authentication, authorization, testing, deployment, and limitations. **Implemented** means visible in source code, not verified on a running production deployment. **Optional** means configuration or dependencies are required. **Improvement** means a proposed change, not an existing capability. No live provider calls or production benchmarks were run for this review.

## Start here: your 60-second project introduction

> "I built a SQL Copilot that turns business questions into read-only SQL grounded in registered schema metadata. The core workflow uses specialized Python components for intent detection, entity extraction, schema linking, join discovery, planning, validation, coverage, and confidence scoring. Most of these components are deterministic. A configured LLM can review a plan, generate SQL, critique it, or repair a rejected candidate. The system also has schema retrieval infrastructure, generic Spider examples, and an administrator-only private schema catalog. Users authenticate through signed JWT cookies backed by server-side sessions, and the backend enforces roles and CSRF checks. The result includes SQL, validation details, confidence, and workflow diagnostics. The UI shows sample execution previews; optional backend SQLite execution for feedback is a separate feature."

Use "I built" only for work you personally did. Describe other contributions as team work.

## Reading order

1. Questions 1-10: project and SQL fundamentals.
2. Questions 11-20: data preparation.
3. Questions 21-30: chunking and embeddings.
4. Questions 31-40: retrieval and RAG.
5. Questions 41-55: agents and actual orchestration.
6. Questions 56-70: LLMs, prompts, repairs, and cost.
7. Questions 71-85: SQL planning, validation, and confidence.
8. Questions 86-105: authentication, authorization, and privacy.
9. Questions 106-115: execution, RL, and evaluation.
10. Questions 116-125: frontend, operations, scaling, and improvements.
11. Questions 126-145: out-of-context questions, unknown schema, ambiguity, and generic-answer confidence.
12. Questions 146-175: Spider without an LLM, deterministic SQL construction, and agent communication.
13. Questions 176-195: beginner authentication, authorization, cookies, and CSRF walkthrough.
14. Questions 196-210: confidence with and without an LLM, component origins, and worked calculations.
15. End-to-end walkthroughs, code map, and final revision sheet.
16. Questions 211-230: current confidence behavior, dashboard, and Cloudflare/Oracle deployment.

## 1. Project and SQL fundamentals

### Q1. What problem does this project solve?

**Answer:** Business users often know the report they need but do not know the database tables, joins, or SQL syntax. SQL Copilot converts their question into a schema-grounded SQL statement and exposes the plan, validation, and confidence behind it. Its main challenge is preserving business meaning, not merely producing SQL that looks correct.

**Example:** "Total paid invoice amount by client" needs the amount column, the paid-status filter, the client relationship, and the correct grouping.

### Q2. What is text-to-SQL?

**Answer:** Text-to-SQL translates a natural-language question into a structured database query. The translation must identify the requested entities, measures, filters, relationships, and output shape. This project combines deterministic planning with optional model assistance.

### Q3. What is a database schema?

**Answer:** A schema describes tables, columns, data types, keys, and relationships. It is the structure of the data. A customer row is data; the definition of a customer table and its columns is schema metadata. This project primarily prepares metadata for planning rather than embedding every business row.

### Q4. What is a primary key, and what is a foreign key?

**Answer:** A primary key identifies a row uniquely. A foreign key connects a row to a key in another table. For example, `projects.client_id` can reference `clients.client_id`. SQL Copilot uses registered relationships to select join conditions instead of asking the model to invent them.

### Q5. What do SELECT, WHERE, GROUP BY, HAVING, and ORDER BY do?

**Answer:** `SELECT` chooses output expressions; `WHERE` filters input rows; `GROUP BY` forms groups for aggregation; `HAVING` filters aggregated groups; and `ORDER BY` sorts results. For "clients with paid invoice totals above 10,000," payment status belongs in `WHERE`, while the total threshold belongs in `HAVING`. General SQL knowledge does not mean the current natural-language planner supports every possible combination.

### Q6. What is the difference between INNER JOIN and LEFT JOIN?

**Answer:** `INNER JOIN` retains matching rows from both sides. `LEFT JOIN` retains every row from the left side and supplies NULLs when the right side has no match. "Clients with invoices" and "all clients, including those with no invoices" therefore require different semantics. A right-side condition in `WHERE` can accidentally remove the unmatched rows from a left join.

### Q7. What are measures, dimensions, and grain?

**Answer:** A measure is what we calculate, such as `SUM(invoices.amount)`. A dimension is how we split it, such as client or month. Grain is what one output row represents: for example, one client per month. Defining the grain first prevents incorrect grouping and duplicate totals.

### Q8. What is the difference between COUNT(*), COUNT(column), and COUNT(DISTINCT column)?

**Answer:** `COUNT(*)` counts rows; `COUNT(column)` counts non-NULL values; `COUNT(DISTINCT column)` counts distinct non-NULL values. They are not universally interchangeable. This matters because some project aggregation-equivalence heuristics are permissive; a heuristic match does not prove equal database results.

### Q9. What technology stack does the repository use?

**Answer:** The frontend is Next.js/React with TypeScript. The backend is Flask, with an ASGI wrapper for Uvicorn. Python implements the planner and agents. SQLite stores authentication and application state. Other components include SQLGlot for SQL parsing, NetworkX for relationships, optional BM25/FAISS retrieval, optional LLM providers, a LangGraph workflow description, and optional observability and PPO modules.

**Source:** [backend requirements](backend/requirements.txt), [frontend package](frontend/package.json), [API implementation](backend/app.py).

### Q10. Is this a fully autonomous database agent?

**Answer:** I would call it a governed text-to-SQL application with specialized agents. The main pipeline is explicitly coordinated, and most decisions use rules and schema evidence. The visible LangGraph nodes record visits rather than executing the substantive agent methods. It is not a collection of autonomous LLMs freely choosing database tools.

## 2. Data preparation: what you prepared and why

**Code to study:** [schema loading and document creation](backend/app.py), [synthetic schema helpers](backend/synthetic_enterprise_data.py), [private catalog](backend/private_schema.py), [Spider loader](backend/spider_rag.py).

### Q11. What data did you prepare for this project?

**Answer:** There are several distinct inputs:

| Input | Purpose | What it contains |
| --- | --- | --- |
| `backend/data/RAG_DOC.xlsx` | Base schema knowledge | Table names, table purposes, column names, types, descriptions |
| Built-in domain modules | Business semantics and additional schema | Approved definitions, aliases, relationships, query patterns |
| Dynamic schema overlay | Governed schema additions | Runtime table and column metadata |
| Private runtime catalog | Administrator-only schema | Confidential metadata, aliases, glossary, relationships |
| `spider_text_sql.csv` | Generic question-to-SQL retrieval | Natural-language questions paired with SQL |
| SQLite state | Application behavior | Users, sessions, feedback, telemetry, query cache, schema requests |

The schema corpus and the authentication database have different responsibilities.

### Q12. Is RAG_DOC.xlsx really an Excel workbook?

**Answer:** The loader supports Excel first and tab-separated text as a fallback. In the checked-in copy reviewed here, the file has an `.xlsx` name but actually contains tab-separated text. Its five headers are `Table Name`, `What this table stores`, `Column Name`, `Data Type`, and `Description`. It contains **81 metadata records across 12 base tables**. These are column-description records, not 81 business transactions.

### Q13. Which base tables are present?

**Answer:** The checked-in metadata contains `bugs`, `clients`, `departments`, `deployments`, `employees`, `invoices`, `payments`, `project_team`, `projects`, `sprints`, `tasks`, and `time_logs`. Built-in registrations, virtual columns, dynamic metadata, and private catalogs can expand the effective schema. Therefore, "12 tables" describes the base file, not every possible runtime catalog.

### Q14. How did you clean and normalize the schema?

**Answer:** The loader fills missing metadata with empty strings, groups records by table, strips surrounding whitespace from identifiers, and stores lowercase names for lookup. It builds table sets, column sets, ordered column lists, type dictionaries, descriptions, and reverse column-to-table mappings. Dynamic/private ingestion has additional identifier and payload validation. This is metadata preparation; it is not a complete ETL pipeline for cleaning business transactions.

### Q15. Why preserve column order as well as a column set?

**Answer:** A set supports fast membership checks during validation. An ordered list supports consistent document construction, display, and SQL projection. Type and description dictionaries provide different evidence: whether an aggregation is plausible and what a business term means.

### Q16. How are relationships prepared?

**Answer:** The loader attempts to read an optional `foreign_keys` sheet. It also infers relationships from descriptions such as `references clients(client_id)` and from recognized foreign-key column patterns. Registered relationships become a schema graph. Because this checkout uses TSV data, I would not claim that its relationships all came from an Excel foreign-key sheet.

### Q17. Did you collect live production records or train on customer data?

**Answer:** The inspected preparation path is metadata-based, with public SQL examples and built-in/demo domain definitions. It does not establish a live production-data ingestion pipeline or LLM training on customer rows. Uploaded schema inference can inspect sample rows for types, but that is separate from training or embedding an entire database.

### Q18. What is the Spider dataset used for here?

**Answer:** The local CSV has **8,034 records** with `text_query` and `sql_command` fields. `SpiderTextSqlRag` loads up to 20,000 rows, skips empty questions and SQL that fails its read-only check, and indexes question tokens. The usable count can therefore differ from the raw CSV count. These examples provide generic SQL patterns, not proof of enterprise database compatibility.

### Q19. How do new schemas enter the system?

**Answer:** Schema Studio supports requests and metadata inference from supported uploaded formats, including CSV, Excel, JSON, and SQL DDL. CSV/Excel inference reads up to 100 rows for a sample. Administrators can apply approved metadata and refresh the engine. Registering metadata does not create physical tables in a production database.

**Follow-up:** Refresh rebuilds metadata structures and available retrieval indexes and resets copilot instances. It does not by itself prove atomic schema switching or complete invalidation of every persisted public query-cache entry.

### Q20. How are private schemas prepared differently?

**Answer:** `ConfidentialSchemaCatalog` accepts structured JSON, normalizes identifiers and metadata, checks relationship endpoints, and constructs table and column documents. It limits a payload to 100 tables and each table to 400 columns. It stores a runtime catalog and a local embedding JSON file. Private relationships must reference private catalog tables. These checks protect metadata consistency, not row-level database access.

## 3. Chunking and embeddings: exact answers for this project

### Q21. What is chunking?

**Answer:** Chunking divides source information into retrieval units. For a schema, a meaningful unit is a table description or a column description. Smaller units improve precise matching; larger units preserve context. The right unit depends on what the application must retrieve.

### Q22. Which chunking strategy did you use?

**Answer:** **Schema-aware structural chunking at two levels: one document per table and one document per column.** A table document includes its purpose and column list. A column document includes its parent table, name, type, and meaning. The reviewed schema loader does not use a recursive character splitter or a fixed token-window chunker.

**Say this aloud:** "I chunked on schema boundaries, so a column keeps its table context and a table keeps its structural meaning."

### Q23. What chunk size and overlap did you configure?

**Answer:** There is no fixed `chunk_size=500` or `chunk_overlap=50` in this schema-document construction. Size varies with the table or column metadata. Parent table names appear in column documents to preserve context, but that is intentional structural repetition, not sliding-window overlap. Do not invent a chunk size during the interview.

### Q24. Can you show an example chunk?

**Answer:** A simplified table document looks like this:

```text
Table: invoices
Description: Invoice metadata
Columns:
  - invoice_id (...): Unique invoice identifier
  - project_id (...): Project reference
  - amount (...): Invoice amount
```

A corresponding column document looks like this:

```text
Table: invoices | Column: amount (...) | Meaning: Invoice amount
metadata = {"table": "invoices", "column": "amount"}
```

The example illustrates the structure; exact descriptions and types come from the source metadata.

### Q25. Why not put the whole schema in one chunk?

**Answer:** One large chunk makes matching less selective and sends irrelevant schema to a model. Table documents preserve broad context, while column documents help locate specific measures and filters. However, an unusually wide table can still create a large table document. Splitting wide tables into related column groups with parent links would be an improvement, not the current implementation.

### Q26. What is an embedding, and is it the same as an LLM answer?

**Answer:** An embedding is a numerical vector representing an input for comparison or retrieval. A chat model produces generated text or structured output. They are different operations. This repository has optional learned remote embeddings for public schema documents and deterministic local feature-hash vectors for private metadata. Neither operation should be described as a separate chat-agent reasoning step.

### Q27. Which embedding model does the project use?

**Answer:** There are two paths, and the runtime configuration matters:

| Path | Actual implementation | Activation |
| --- | --- | --- |
| Public schema remote vectors | `OpenAIEmbeddings`; configured model defaults to `text-embedding-3-large` | `embeddings_enabled` requires enabled chat configuration and provider exactly `openai` |
| Public local fallback | Keyword matching and optional BM25 | Used when remote embeddings/FAISS are unavailable, including the NVIDIA configuration |
| Private catalog | Custom 384-dimensional signed feature hashing | Computed locally by `ConfidentialSchemaCatalog` |
| Main enterprise schema linking | Identifier, vocabulary, and hint scoring | Directly called by the coordinator |

The code does not use SentenceTransformer/MiniLM for private embeddings. A default model name in configuration does not prove that a model was called.

**Source:** [provider configuration](backend/llm_providers.py), [embedding construction](backend/app.py), [private feature vectors](backend/private_schema.py).

### Q28. How exactly are private embeddings calculated?

**Answer:** `_feature_embedding` lowercases and tokenizes text, including splitting underscores and hyphens. It creates token and adjacent-token-pair features. SHA-256 maps each feature to one of 384 vector positions and chooses a positive or negative sign. Counts accumulate, then the vector is L2-normalized. Search embeds the query the same way and uses a dot product, which corresponds to cosine similarity for normalized nonzero vectors.

**Important:** This is feature hashing, not a trained semantic neural model. Synonyms need metadata or glossary support. Different features can collide in the same position, and 384 dimensions is a code choice, not a measured optimum demonstrated by this review.

### Q29. Where are embeddings stored, and are they encrypted?

**Answer:** Optional public vectors are persisted in separate table and column FAISS indexes. Private vectors are persisted beside the catalog in a `*.embeddings.json` file with document metadata and an algorithm label. Hashing features into vectors is **not encryption**. The private catalog and index still require filesystem access controls and retention policies.

### Q30. Are all questions embedded and all data re-embedded on every request?

**Answer:** No. The main enterprise linker uses schema and hint scoring. If a FAISS retriever is invoked, the query is embedded for that vector search; corpus vectors are built or loaded separately. The private search endpoint computes a local query vector. Schema refresh/reindex rebuilds documents and vectors where supported. This is not the same as embedding every schema record for each SQL request.

## 4. Retrieval and RAG

**Code to study:** `hybrid_retrieve` in [backend/app.py](backend/app.py), `SchemaLinkingEngine.link` in [enterprise_copilot.py](agentic/enterprise_copilot.py), and [spider_rag.py](backend/spider_rag.py).

### Q31. What is RAG?

**Answer:** Retrieval-augmented generation retrieves relevant external knowledge and supplies it to a generation step. Here that knowledge can be schema metadata or question/SQL examples. Retrieval does not train the model or change its weights. The project also has deterministic schema-grounded paths that can produce SQL without a generative model.

### Q32. What is BM25, in simple language?

**Answer:** BM25 is a lexical retrieval method that ranks documents using matching query terms, accounting for how common terms are and document length. It is useful for identifiers and exact business terminology. It does not require an embedding API or a chat-model call.

### Q33. What is FAISS, and does FAISS create embeddings?

**Answer:** FAISS indexes and searches numerical vectors. An embedding function produces the vectors; FAISS retrieves nearby ones. The project uses it through a LangChain vector-store wrapper. It is optional retrieval infrastructure, not the database that stores business transactions or authenticated users.

### Q34. What does hybrid retrieval mean in this code?

**Answer:** The helper combines table retrieval, column retrieval, and optional BM25 results. It takes up to 3 table-vector hits, 5 column-vector hits, and 3 BM25 table hits; when vectors are unavailable it uses local matching. It adds parent tables for column hits, deduplicates table documents, and returns up to 5 table documents plus up to 8 column hints. This is an ordered merge, not an implemented reciprocal-rank-fusion algorithm or a learned reranker.

### Q35. Does every enterprise SQL request run BM25 and FAISS?

**Answer:** **No.** `generate_sql` calls `EnterpriseSQLCopilot.run`, whose main path directly invokes `SchemaLinkingEngine.link`. That linker scores schema names, vocabulary, and hints. The backend contains and initializes BM25/FAISS infrastructure, but the reviewed main enterprise call chain does not invoke `hybrid_retrieve`. I would distinguish "retrieval infrastructure present" from "retrieval used by this request." A feature flag alone does not prove an operational ablation.

### Q36. How does the actual schema linker work?

**Answer:** It expands terms from the query and entity extractor, compares them with table and column names and configured hints, adds strong bonuses for explicit identifier matches, and returns ranked `SchemaMatch` objects. It also records certain unresolved concepts and ambiguities. For example, a salary request without a supported employee compensation column is flagged, and an unqualified status request can produce multiple candidate fields.

### Q37. How is Spider retrieval different from schema retrieval?

**Answer:** Schema retrieval finds database objects. Spider retrieval finds examples of questions and SQL patterns. Spider uses BM25 over question tokens when available, with token-set overlap as fallback, typically retrieving up to five examples. The planner must not assume that a table appearing in a Spider example exists in the enterprise schema.

### Q38. What happens when the requested attribute is missing?

**Answer:** The enterprise planner can return unresolved terms or clarification. The API also has a separate generic/schema-gap route. If it finds a known schema entity but an unmapped attribute, it can produce an explicitly unvalidated draft anchored to that entity. Such a draft may contain the requested unmapped attribute and must not be presented as executable enterprise SQL. Therefore, "the application never emits an unknown column in any mode" would overstate the implementation.

### Q39. How would you evaluate retrieval quality?

**Answer:** I would label relevant tables, columns, and examples for a held-out query set, then measure recall@k and ranking quality separately from final SQL correctness. I would include synonyms, abbreviations, overlapping column names, and missing-schema questions. A retrieval failure should be distinguishable from a planning failure. This is an evaluation proposal; this guide does not claim measured retrieval scores.

### Q40. How would you improve retrieval for a very large schema?

**Answer:** I would first filter by the authenticated user's allowed schema, then retrieve domains/tables, then relevant columns, and expand only necessary relationship paths. I would compare lexical, dense, and combined retrieval on labeled queries before choosing a method. Finally, I would connect the selected retrieval path explicitly to the main coordinator and measure its benefit. These are improvements, not claims about the current main path.

## 5. Multi-agent workflow: who does what?

### Q41. What does an agent mean in this repository?

**Answer:** An agent is a component with a focused responsibility and defined inputs/outputs. For example, `IntentDetectionAgent` identifies query operations and `SQLValidationAgent` checks a candidate. Most are ordinary Python classes. An agent does not need to call an LLM to be useful, and using the word agent does not imply autonomous reasoning.

### Q42. Does every agent use an LLM?

**Answer:** No. Use this matrix in your interview:

| Stage/component | Main work | Chat LLM? |
| --- | --- | --- |
| Authentication and role checks | Verify session, CSRF, and access | No |
| Query classification | Dangerous/meta/request routing | No |
| Query rewriting | Expand known abbreviations; optional chat rewrite | Sometimes, depending on available legacy chat client |
| Intent detection | Rules for count, sum, grouping, dates, order, limits | No |
| Entity extraction | Vocabulary, terms, known value filters | No |
| Main schema linking | Score names and schema hints | No |
| Semantic/domain resolution | Approved business mappings and patterns | No |
| Join discovery | Traverse and score registered relationships | No |
| Query planning | Build `QueryPlan` | No |
| Deterministic SQL generation | Render the plan | No |
| Optional plan review | Review a complex/enterprise plan | Yes, when enabled and eligible |
| Optional SQL generation | Generate structured candidate from plan/context | Yes, when deterministic fast path does not apply and provider is usable |
| Optional SQL critique | Review validated complex/enterprise candidate | Yes, advisory |
| Optional SQL repair | Repair validator/alignment failures | Yes, within a bounded loop |
| SQL validation and coverage | Check schema, policy, plan, and requested features | No |
| Confidence coordination | Weighted components and penalties | No |
| Spider answer generation | Retrieve examples; optionally adapt them | Sometimes |
| Private index search | Feature hashing and similarity | No |
| PPO optimizer | Optional learned policy over actions | No chat LLM inherently |

Embedding calls, where configured, are separate from chat LLM calls.

### Q43. Why separate these responsibilities?

**Answer:** It makes failures easier to locate and components easier to test. If a measure maps to the wrong column, fix schema/semantic resolution. If the right plan renders the wrong SQL, fix generation. If a valid query misses a requested filter, inspect coverage. One opaque prompt would make these failure boundaries harder to observe.

### Q44. What does the intent detector extract?

**Answer:** It uses rules and patterns to identify operations such as count, sum, average, grouping, time grain, relative date ranges, running totals, ordering, and limits. For instance, "monthly revenue" implies a time grouping and a revenue aggregation. These are heuristics and registered meanings; they are not unrestricted language understanding.

### Q45. What is the difference between intent detection and entity extraction?

**Answer:** Intent detection asks, "What operation is requested?" Entity extraction asks, "Which business concepts and values are involved?" For "count active projects," counting is intent, projects is an entity, and active is a status value. Both are needed to build a correct plan.

### Q46. What is semantic resolution?

**Answer:** It maps business terms into schema-specific meanings. Examples include resolving a revenue measure, selecting a business date instead of a technical creation timestamp, or mapping a person to a readable name. Registered domain rules are especially important: an "outstanding invoice" has a specific status definition, not just a vague similarity to an invoice table.

### Q47. How are joins selected?

**Answer:** The schema graph represents relationships between tables. `JoinDiscoveryAgent` requests candidate paths, selects a ranked path, deduplicates relationships, and records diagnostics. The default configurable maximum path depth is 8. The planner also has role-aware relationship choices, such as distinguishing `reported_by` from `assigned_to` when both connect to employees.

### Q48. What happens when there is no trustworthy join path?

**Answer:** Missing or incomplete joins should be visible in plan validation and coverage and can reduce confidence or lead to clarification. A real foreign-key path is stronger evidence than two columns merely having similar names. I would not claim that every disconnected or ambiguous schema is perfectly handled; these are important negative test cases.

### Q49. What is the QueryPlan intermediate representation?

**Answer:** It is a structured object between language interpretation and SQL rendering. It holds the main table, selected columns, joins, filters, aggregations, grouping, ordering, limit, planner confidence, unresolved terms, ambiguities, and additional time/window fields. `select_all` explicitly represents certain unfiltered detail requests. The plan makes decisions inspectable before SQL exists.

### Q50. What does plan validation check?

**Answer:** It checks whether the plan refers to known schema objects and supported relationships before the optional model path. SQL generation then has a concrete structure to follow. SQL validation and plan-alignment checks still run afterward because a generator can diverge from an otherwise valid plan.

### Q51. How is LangGraph actually used?

**Answer:** `SQLCopilotWorkflow` declares ten nodes and their sequential edges and attempts to compile a `StateGraph`. Each node runner currently adds its name to `visited_agents`. `EnterpriseSQLCopilot.run` invokes that graph and then executes the substantive pipeline through direct Python calls. It is accurate to say the repository has LangGraph workflow tracing/description with a linear fallback; it would be inaccurate to say every graph node currently executes its corresponding agent implementation.

### Q52. Are agents running in parallel?

**Answer:** The reviewed workflow is sequential. The graph edges are a chain, and the coordinator explicitly orders dependent operations. Parallel execution would need carefully chosen independent tasks. Join selection depends on selected schema; validation depends on generated SQL, so those cannot simply run at the same time.

### Q53. How do agents communicate?

**Answer:** Through typed data classes, dictionaries, and method arguments in the Python process: `Intent`, `EntityExtraction`, `SchemaMatch`, `QueryPlan`, and `CopilotResult`. There is no evidence here of each agent being its own microservice with an independent message queue or chat conversation.

### Q54. What happens before the general agent pipeline?

**Answer:** The HTTP layer authenticates the request and applies request-level guards. The coordinator records the workflow and checks the query cache. It then tries recognized custody and business-operation rules before the general intent/link/plan path. A business-rule query can therefore follow a specialized route instead of every general planning step.

### Q55. How can you prove which work actually happened?

**Answer:** Inspect `execution_trace.events`, counters, `llm_trace.stages`, provider status, `cache_hit`, coverage, and the plan. A graph node appearing in `visited_agents` alone is not proof of a substantive computation, because the graph records all node visits before cache lookup. Trace fields need to be interpreted according to where they are populated.

## 6. LLM calls, normal queries, and complex queries

**Code to study:** `_query_complexity`, `_generate_sql_with_optional_llm`, and `run` in [enterprise_copilot.py](agentic/enterprise_copilot.py); [provider adapters](backend/llm_providers.py).

### Q56. Which chat model is configured in the current source?

**Answer:** The current NVIDIA constant and `.env.example` use `nvidia/nemotron-3.5-lightning-30b-a3b`. Some README text and report filenames still mention GPT-OSS-20B, so I would not repeat that as the current configured default. Environment/runtime configuration can override the model. This review checked source and templates, not private live credentials or the deployed model.

### Q57. Which providers are actually implemented?

**Answer:** `SUPPORTED_PROVIDERS` lists `nvidia`, `openai`, `ollama`, and `local`. The local option means deterministic planning, not a locally running chat model. Ollama is a separate optional provider that requires an existing local server/model. The application does not automatically download a model. Broad provider ambitions in prose are not evidence of native adapters for every vendor.

### Q58. How does the code distinguish a normal query from a complex one?

**Answer:** "Normal" is conversational language; the code uses four categories, evaluated in this order:

| Category | `_query_complexity` rule |
| --- | --- |
| `ENTERPRISE` | At least 5 planned tables or at least 4 joins |
| `COMPLEX` | At least 3 planned tables, at least 2 joins, or an aggregation with at least 2 dimensions |
| `MODERATE` | 2 planned tables, an aggregation, a filter, or at least 3 high-scoring schema matches |
| `SIMPLE` | None of the preceding conditions |

The dimension count is `len(plan.group_by or plan.selected_columns)`. These are implementation heuristics, not a general definition of database execution cost. "Show active projects" feels simple to a user but is `MODERATE` here because it has a filter.

### Q59. How is a normal query built without an LLM?

**Answer:** For "Show all active projects," the ordinary sequence is:

1. Identify a detail/list request and the status filter.
2. Resolve projects and the value `active`.
3. Link to `projects.project_name` and `projects.status` using schema hints.
4. Build a one-table plan with no joins or aggregation.
5. Render the projection, `FROM`, and `WHERE` in Python.
6. Check plan alignment, SQL validity, coverage, and confidence.

The existing isolated test fixture produced:

```sql
SELECT
  p.project_name,
  p.status
FROM projects p
WHERE LOWER(p.status) = 'active';
```

In a historical local fixture run before the confidence recalibration, it was `MODERATE`, skipped the LLM with `deterministic_plan_validated`, and returned confidence 96. The fixture uses a simplified validator, so this is evidence of coordinator behavior, not proof of production database correctness.

### Q60. How is a complex query built?

**Answer:** The planning principles are the same, but more relationships and requirements must be resolved. For "Show employee name and project name for employees with projects," the planner must cross `employees -> project_team -> projects`. It inserts the bridge table because the schema needs it even though the user never names it. Three tables and two joins make this `COMPLEX`.

The isolated fixture produced this exact candidate:

```sql
SELECT
  e.full_name,
  p.project_name,
  p.status,
  p.budget
FROM employees e
JOIN project_team pt ON e.employee_id = pt.employee_id
JOIN projects p ON pt.project_id = p.project_id;
```

The extra project status/budget columns are actual fixture output, not requirements in the question. This is a useful limitation to explain: a high heuristic score does not guarantee a minimal projection. With no provider configured, the code retained deterministic SQL, recorded `provider_unavailable`, and returned 96 in that historical fixture. Current plan scoring is described in Q201.

### Q61. How is a complex aggregation query built?

**Answer:** Consider "Show monthly paid invoice amount by client." A conceptual plan contains:

| Plan field | Interpretation |
| --- | --- |
| Measure | Sum of invoice amount |
| Dimensions | Client and invoice month |
| Filter | Invoice status is paid |
| Join path | Invoices to projects to clients |
| Output grain | One row per client per month |

A hand-written, PostgreSQL-style illustration is:

```sql
SELECT
  c.client_id,
  c.client_name,
  DATE_TRUNC('month', i.invoice_date) AS invoice_month,
  SUM(i.amount) AS paid_invoice_amount
FROM invoices i
JOIN projects p ON i.project_id = p.project_id
JOIN clients c ON p.client_id = c.client_id
WHERE LOWER(i.status) = 'paid'
GROUP BY
  c.client_id,
  c.client_name,
  DATE_TRUNC('month', i.invoice_date)
ORDER BY invoice_month, c.client_id;
```

This illustrates the reasoning and intended grain; it is not presented as a captured application result. The planner first constructs these decisions deterministically. A usable provider can then assist inside the validated context. Exact SQL depends on metadata, business rules, and target dialect.

### Q62. Does a complex query always call the LLM?

**Answer:** No. Cache hits, missing/unavailable providers, invalid plans, unresolved terms, ambiguities, or private-schema policy can avoid it. Specialized business rules have their own review paths. A complex query can be rendered deterministically when the plan is supported, then pass through validation and confidence scoring. Complexity does not mean "the program cannot generate SQL without AI."

### Q63. Does a simple or moderate query always skip the LLM?

**Answer:** No. The main fast path requires a plan, no plan validation errors, planner confidence at least 90, aligned deterministic SQL starting with `SELECT`, and complexity `SIMPLE` or `MODERATE`. There is also a skip condition for an aligned `select_all` plan. A non-fast-path query can reach model generation if the provider and plan are eligible. Query rewriting before the coordinator is another possible model call for some adapters.

### Q64. What are the actual model steps for an eligible complex query?

**Answer:** The ordinary optional path is plan review, candidate generation, deterministic candidate validation/alignment, and advisory critique. If a candidate fails validation/alignment, bounded model repairs can occur. The review and critique are controlled by their own flags. Their returned `approved` values are recorded as advisory information; they are not independent hard vetoes in this implementation. A failed review call falls back, whereas a negative advisory opinion is not the same as a deterministic rejection.

### Q65. What is sent to the LLM?

**Answer:** A structured payload includes the question, plan, allowed schema context, deterministic candidate, and relevant validation information. `_llm_schema_context` bounds the ordinary schema payload to up to 10 tables and 80 columns total, with relationships among the included tables. This is a context bound, not a guarantee that all necessary columns will always fit or that final validation is restricted to precisely that subset.

### Q66. How many LLM calls can one request make?

**Answer:** It depends on the branch. A deterministic query can make zero. A successful complex main-path request can make three structured calls: review, generation, and critique. Failed candidates can add repair calls. With `max_generation_retries=3`, the main loop allows three candidate validation passes and up to two SQL-repair generations. Transport retries and malformed-JSON repair are separate mechanisms, so three is not a universal network-call limit.

### Q67. What if the provider is down or returns invalid JSON?

**Answer:** Provider adapters classify failures, attempt their configured structured parsing/repair behavior, and report diagnostics. The coordinator can return deterministic SQL through the same final checks. Unsupported or low-confidence questions should still require clarification. A fallback is a change of generation source, not permission to bypass validation. Cooldown behavior depends on configuration; the checked-in template sets its cooldown to zero.

### Q68. Is an LLM called during query normalization?

**Answer:** `rewrite_query` checks abbreviation triggers. If a legacy `llm` chat client exists, it can call `invoke`; otherwise it uses local replacements. The current direct NVIDIA HTTP adapter inherits a `chat_client` property that returns `None`, so this rewrite path is local for that adapter. Other adapters can expose a chat client. This is why the statement "every LLM call is after planning" needs a qualification.

### Q69. Did you fine-tune the LLM?

**Answer:** The inspected generation path uses configured inference providers and structured prompts. I found no evidence in that path of fine-tuning a chat model on the schema or Spider CSV. Retrieval, prompt construction, business rules, and optional PPO optimization are different from LLM fine-tuning.

### Q70. How do you control cost and latency?

**Answer:** Cache repeated questions, generate supported SQL deterministically, bound model context, skip unnecessary review calls, and limit output and retries. Measure invocation rate, latency, repair rate, and accepted-query quality together. There is no measured cost-saving percentage established by this review. Also, disabling `USE_LLM_PLANNER` or `USE_LLM_CRITIC` only controls those stages; it is not a global switch disabling all generation calls.

## 7. SQL semantics, validation, and confidence without an LLM

**Code to study:** [coverage agents](agentic/coverage_agents.py), [confidence formula](agentic/confidence_coordinator.py), [aggregation semantics](agentic/aggregation_semantic.py), and [coordinator](agentic/enterprise_copilot.py).

### Q71. Why is syntactically valid SQL not enough?

**Answer:** SQL can parse successfully but answer the wrong question. It can miss a paid-status filter, group by project instead of client, use creation date instead of business date, or double-count a measure after a join. Syntax validation, schema validation, plan alignment, and semantic coverage address different types of errors.

### Q72. How do you avoid inflated totals from joins?

**Answer:** First identify the output grain and the relationship cardinality. Joining invoices to multiple payments can duplicate invoice amounts. The correct solution might aggregate each fact table before joining or sum the appropriate payment measure instead. `DISTINCT` is not a universal fix. The project has relationship/coverage checks and domain rules, but it does not prove every candidate is free from cardinality errors through a full relational equivalence engine.

### Q73. What SQL safety checks are implemented?

**Answer:** The standard enterprise validator requires SQL to start with `SELECT`, blocks multiple statements and forbidden operation keywords, checks referenced tables, and uses SQLGlot when available to check column and alias references. The agent also checks alignment with the plan. These are useful controls, but not a formal guarantee that every SELECT is harmless or every dialect feature is supported.

### Q74. Are CTEs and SELECT * supported everywhere?

**Answer:** No. The ordinary enterprise validator's prefix check rejects statements starting with `WITH`, even if they are read-only. Some generic/specialized handling differs. The plan supports `select_all` for certain plain detail requests, and the schema validator permits some single-table wildcards; do not claim a universal wildcard ban or complete wildcard enforcement. Scope and branch matter.

### Q75. What happens if SQLGlot is unavailable?

**Answer:** The backend logs that it is using table-only SQL validation. That means full column/alias parsing checks are weaker. For a stricter deployment I would require the parser rather than silently treat missing parser support as equivalent validation. This is a limitation of the optional dependency fallback.

### Q76. What are coverage agents checking?

**Answer:** They compare requested intent and entities with the plan and, for relevant checks, generated SQL. They score requested columns, display labels, joins, aggregations, and semantics, and return required/matched/missing evidence. The coordinator adjusts join coverage using join-path diagnostics and adds penalties for missing readable columns or relationships. Coverage is heuristic evidence; it is not an executed-result comparison.

### Q77. How is confidence calculated without an LLM?

**Answer:** No model call is required. `ConfidenceCoordinator` calculates a weighted score from intent (25%), entity (20%), column (15%), join (15%), aggregation (10%), semantic (10%), and validation (5%) evidence, then subtracts diagnostic penalties. Weights can be configured and normalized.

For a valid ordinary plan with `llm_trace.active=false`, `EnterpriseSQLCopilot.run` then deducts structural complexity:

```text
structural deduction = 2 * joins
                     + min(4, 1.5 * filters)
                     + 2 if aggregation exists
                     + 1.5 if GROUP BY exists
                     + 1 if ORDER BY exists
                     + 1 if projection is not SELECT *
final = min(98, round(round(weighted score after penalties) - deduction))
```

The last four lines are additive terms, each conditional independently. If the pre-adjustment score already meets the configured low threshold, that threshold becomes a floor for this structural adjustment. Otherwise the floor is zero. Invalid/no-plan no-active-LLM results only receive the 98 cap. These operations do not remove unresolved-term, ambiguity, or validation gates. Model confidence is recorded separately, and this heuristic score is not a measured probability of correctness.

### Q78. Can you give a numerical no-LLM confidence example?

**Answer:** Contributions of 25 + 18 + 12 + 15 + 10 + 9 + 5 yield a weighted score of 94 before structural adjustment. A valid single-table `SELECT *` with no other operations has no structural deduction, so it remains 94. A grouped COUNT with an explicit projection deducts 2 + 1.5 + 1 = 4.5, before rounding, the 98 cap, and the conditional threshold floor. For raw score 100 that gives 96 using Python rounding. The result depends on the actual plan; equal component scores need not produce equal final scores. These are arithmetic illustrations, not measured production accuracy.

### Q79. What penalties can reduce confidence?

**Answer:** The coordinator applies these explicit deductions:

| Condition | Deduction |
| --- | --- |
| Invalid SQL | 25 points, in addition to validation component becoming 0 |
| Unresolved concepts | 12 each, capped at 30 |
| Ambiguities | 6 each, capped at 20 |
| Column score below 50 | `(50 - column) * 0.3` |
| Join score below 50 | `(50 - join) * 0.25` |
| Entity score below 70 | `(70 - entity) * 0.35` |
| Semantic score below 70 | `(70 - semantic) * 0.5` |
| Missing display fields | 20 for one, 30 for two, up to 40 |
| Missing joins | `min(50, 20 + 10*n)` when `n > 0` |
| Incomplete join paths | `min(30, 10 + 10*n)` when `n > 0` |

For example, one missing display field lowers the illustrative 94 to 74, which is LOW. The missing-join formula deducts **30 for one missing join**, despite a nearby code comment suggesting 20. Quote the executed formula, not the comment.

### Q80. What if a query does not need joins or aggregation?

**Answer:** The coverage code can return a neutral full score when there is no unmet requirement, while the response marks a component as not applicable. The separate `coverage_confidence` diagnostic averages applicable component scores. The main weighted coordinator still uses its seven component slots; it does not automatically reweight the whole formula only over applicable dimensions. The no-join normal example therefore does not lose points just because it has no JOIN.

### Q81. What is the difference between planner, validator, model, and final confidence?

**Answer:** Planner confidence comes from the plan. Validator confidence is binary evidence, normally 100 or 0. Coverage confidence summarizes applicable coverage evidence. Model confidence is advisory output from an optional model. The final main-path score uses the deterministic weighted coordinator and any final cap; it is not a mean of these four diagnostics.

**Historical fixture detail before recalibration:** In the fixture run, `confidence` and `confidence_breakdown.overall` were 96, while `total_confidence` and `system_confidence` still showed the pre-cap 100. That is a response-consistency gap. Use the returned `confidence`/band for the user-facing decision and do not pretend every diagnostic field has already been synchronized.

### Q82. What happens at HIGH, MEDIUM, and LOW confidence?

**Answer:** Defaults are HIGH at 90 or above, MEDIUM from 75 to below 90, and LOW below 75. The main path requests clarification for LOW scores and also for unresolved terms or ambiguities. Thresholds are configurable. Validity and plan alignment remain separate signals; a confidence score should never be interpreted as authorization to execute SQL.

### Q83. Is 96 confidence a 96% probability that the answer is correct?

**Answer:** No. It is a heuristic evidence score, not a statistically calibrated probability. A high score means the configured checks found good coverage; those checks can still miss semantic errors. The complex fixture's extra projected columns illustrate that distinction. Probability claims would require labeled outcomes and calibration testing.

### Q84. What does aggregation_semantic.py do, and does it use an LLM?

**Answer:** `AggregationSemanticResolver` extracts measure tokens, computes token overlap, adds a synonym bonus, and compares the score to a threshold, defaulting to 0.8. It is deterministic Python. It helps recognize related measure names such as amount and invoice amount. Because it focuses on measure tokens, it must not alone prove that aggregate functions or query results are equivalent. Other planner/coverage checks are needed.

### Q85. Can complex SQL have high confidence without an LLM, and can LLM SQL have low confidence?

**Answer:** Yes to both. A well-defined multi-table plan can satisfy deterministic checks and score highly without any provider. A model-generated candidate can miss a filter, use an unknown column, or fail coverage and score poorly. Complexity, model invocation, validation, and confidence are separate concepts. The most useful interview answer is: "Confidence comes from evidence about the plan and SQL, not from whether an LLM was involved."

## 8. Authentication, authorization, and privacy

**Code to study:** [authentication store](backend/auth.py), [API guards and routes](backend/app.py), [frontend API client](frontend/features/api/client.ts), [frontend middleware](frontend/middleware.ts), and [private catalog](backend/private_schema.py).

### Q86. What is authentication, and what is authorization?

**Answer:** Authentication establishes who the user is. Authorization decides what that authenticated user may access. In this application, login/session validation provides authentication; backend role checks, user-owned requests, and private schema scoping provide authorization. SQL validation is a third concern: whether a statement meets policy and schema checks.

### Q87. What happens during signup?

**Answer:** `/auth/signup` rate-limits attempts, validates the submitted profile and password, creates a user with a bcrypt password hash, issues a session, logs the event, and sets cookies. The public signup route does not pass a user-supplied role to `create_user`; the default role is `user`. Administrator creation/promotion is handled separately.

### Q88. How are passwords stored?

**Answer:** Passwords are hashed with bcrypt and a generated salt. Login uses `bcrypt.checkpw`; the application does not decrypt passwords. The current validation requires 8-128 characters, uppercase, lowercase, and a number. Public user responses exclude password hashes. Security-question answers, when configured, are normalized and separately bcrypt-hashed.

### Q89. What happens during login?

**Answer:** `/auth/login` applies a rate limit, looks up the account, checks that it is active, verifies the bcrypt password hash, updates login timestamps, and issues a signed JWT plus a persisted session. It returns public user information and a CSRF token and sets the authentication/CSRF cookies. Failed login events are logged without storing the submitted password.

### Q90. What is in the JWT?

**Answer:** The issued token contains the user subject (`sub`), session/token ID (`jti`), role, CSRF token, issued-at time, expiry, and issuer `sql-copilot`. It uses HS256 signing. JWT signing provides integrity; this token is not encrypted storage. Therefore, claims should not contain secrets such as passwords or provider API keys.

### Q91. Is authentication fully stateless because you use JWTs?

**Answer:** No. Every protected request validates the JWT and looks up its active session and user in SQLite. The backend checks expiry, revocation, and account activity. A session lasts 8 hours normally or 30 days with remember-me. This hybrid design supports immediate revocation but creates a dependency on the session store.

### Q92. Where is the token kept in the browser?

**Answer:** The access token is stored in the `sql_copilot_access` cookie with `HttpOnly`, `SameSite=Lax`, and configurable `Secure`, which defaults on in production. The separate `sql_copilot_csrf` cookie is intentionally readable by JavaScript so the API client can copy it into the CSRF header. The frontend sends requests with `credentials: include`.

### Q93. Why is CSRF needed with cookie authentication?

**Answer:** Browsers can send cookies automatically. The server therefore requires explicit CSRF evidence on protected POST/PATCH/PUT/DELETE requests. This implementation compares `X-CSRF-Token`, the CSRF cookie, and the token stored in the authenticated session. All must match. Public auth routes bypass the common authentication middleware, so this description applies to protected state-changing routes.

### Q94. Does bearer-token authentication skip CSRF checks?

**Answer:** Not in this implementation. The middleware accepts an `Authorization: Bearer` token when no access cookie is present, but the subsequent protected unsafe-method CSRF check still runs. A non-browser client cannot assume that bearer authentication alone satisfies this API's POST requirements.

### Q95. What happens on logout or password reset?

**Answer:** Logout revokes the current session and clears cookies. Password reset validates a single-use token whose SHA-256 hash is stored server-side, checks its 30-minute expiry, stores the new bcrypt password hash, marks the reset used, and revokes existing user sessions. A previously issued JWT is then rejected by the session lookup even if its embedded expiry is still in the future.

### Q96. Does password recovery currently use email or security questions?

**Answer:** The current `/auth/forgot-password` route uses a security question. It first returns the configured question, verifies the answer, then returns a reset token that can be submitted with the new password. Email-delivery infrastructure and tests exist, but the current route does not call the email-reset sender. It would be inaccurate to describe the active flow as email-only recovery. Verified-channel recovery and stronger identity mechanisms are future hardening options.

### Q97. How are administrator permissions enforced?

**Answer:** `admin_required` checks `g.current_user.role` on the backend and returns 403 for non-admin users. It protects private-schema management, user administration, and other administrative operations. The role is read from the user joined to the session during validation, so authorization does not rely only on a potentially stale role claim in the JWT. Provider/email configuration uses a separate guard that requires admin in production but permits authenticated non-admin use in development.

### Q98. Can a user bypass security by visiting an admin URL directly?

**Answer:** Backend-protected operations still enforce roles, regardless of frontend visibility. Frontend middleware mainly checks whether an access cookie exists and redirects the browser; it does not verify JWT signatures. Hiding a button or checking cookie presence is a usability measure, not the authoritative authorization boundary.

### Q99. How is private schema access isolated?

**Answer:** Regular users use the public copilot. When an administrator has a loaded private catalog, the backend constructs a separate copilot with combined public/private metadata and a matching validator. It uses a separate state database, private log directory, and an `admin-private` cache scope containing a catalog fingerprint. Private search/import/reindex endpoints are admin-only. This implements a public-versus-admin-private boundary, not a general policy system for arbitrary tenants and departments.

### Q100. Is private information guaranteed never to reach a remote provider?

**Answer:** The intended main-path control is `PRIVATE_SCHEMA_ALLOW_REMOTE_LLM=0`: the private copilot gets no provider, and the generic fallback is skipped. Private requests also skip shared LangSmith query tracing and use private state/log paths. However, `generate_sql` calls `rewrite_query` before selecting the private copilot. For an adapter exposing a remote legacy chat client, that earlier rewrite is a potential policy gap. The current direct NVIDIA adapter uses local rewriting. I would describe these concrete controls and this gap, rather than promise absolute isolation across every adapter.

### Q101. Does the project implement row-level and column-level database authorization?

**Answer:** It has role-based application controls and schema scoping for private administrators. The inspected path does not establish a complete per-user row/column policy engine or database row-level security. Before exposing live sensitive results, authorization would need to constrain retrieval, planning, SQL validation, and database execution consistently. Authentication alone does not grant permission to every business row.

### Q102. What do CORS and rate limiting do here?

**Answer:** Credentialed CORS is restricted to configured frontend origins. Rate limiting uses a process-local sliding window keyed by scope and client IP. Login allows 8 attempts per 300 seconds; signup allows 5 per hour. Other auth routes have their own limits. This is not a distributed limiter, and proxy-header trust matters because client IP extraction uses `X-Forwarded-For`.

### Q103. How are secrets protected?

**Answer:** Provider secrets stay on the backend, and configuration response helpers redact sensitive values. Runtime paths separate generated secrets/state from source templates. `AuthStore` supports a managed signing secret of at least 32 bytes; otherwise it persists a generated secret in the application settings table. That fallback means database-file security matters. Do not claim secrets are encrypted at rest merely because they are absent from frontend responses.

### Q104. How do you handle SQL injection and prompt injection?

**Answer:** Authentication-store SQL uses bound parameters for user values. Generated SQL is constrained through schema/plan checks and read-only policies, while model instructions and output remain untrusted. Prompt injection is a request trying to redirect the model; it cannot legitimately change the authenticated role. These controls reduce risk but do not prove complete immunity. A future execution service should independently enforce read-only access, parameter binding, authorized objects, and resource limits.

### Q105. What real security limitations would you discuss honestly?

**Answer:** The source contains several concrete limitations worth explaining as improvements:

- Login/recovery distinguish account existence, creating enumeration exposure.
- Recovery relies on knowledge-based security questions.
- Rate limiting and some session-related state are process-local or SQLite-based.
- Some shared HTTP clients are constructed with `verify=False`; this is not a statement that every provider adapter disables TLS verification.
- FAISS loading enables dangerous deserialization, so only trusted local index artifacts should be loaded.
- Private rewrite policy must cover preprocessing, not just the main provider call.
- A complete row/column/tenant authorization layer is not implemented.

These are observations and improvement topics; this documentation task did not modify application security behavior.

## 9. Execution, RL, testing, and evaluation

### Q106. Does the frontend execute SQL against a connected database?

**Answer:** The inspected Execution page displays imported `sampleRows`. Its preview button says no connected database was used, and its connected-database button reports that no connection exists. CSV/Excel-labeled export uses those sample rows. Therefore, screenshots of that grid are not proof that the generated SQL ran against enterprise data.

### Q107. Can the backend execute SQL at all?

**Answer:** Yes, optionally. `SQL_COPILOT_EXECUTION_DB_PATH` can configure a SQLite database. The feedback path calls `execute_sql_for_stats`, which runs SQL and fetches up to 1,000 rows when a path is present. Without a path it returns empty/default statistics. A separate helper can use `EXPLAIN QUERY PLAN`. So "the project never executes SQL" is too broad even though the frontend is a sample preview.

**Source:** [SQL feedback/execution environment](rl/environment/sql_env.py), `optimize_with_rl_feedback` in [backend/app.py](backend/app.py).

### Q108. What is the difference between an LLM and the PPO agent?

**Answer:** The LLM generates or reviews text/SQL. The optional PPO policy chooses among a small set of optimization actions from numeric observations. This environment has five actions and a 12-value observation vector. A learned PPO policy is not another chat LLM, and storing feedback does not automatically mean that policy is retraining continuously.

### Q109. Which optimization actions and rewards exist?

**Answer:** Actions include regenerate SQL, change joins, change filters, change aggregation, or keep the query. Rewards combine validity, observed results, latency, and penalties for errors or dangerous operations. Nonempty results are treated as positive evidence, but nonempty does not mean semantically correct, and an empty answer can be correct. These reward assumptions are limitations to test, not a proof of optimal SQL.

### Q110. Is PPO always active?

**Answer:** No. Loading requires RL to be enabled, the optional dependency to be available, and the configured model artifact to exist. Otherwise SQL is retained and feedback can still be collected. Registered business-rule SQL skips RL rewriting, and queries using private schema are excluded from the public RL path. There is no evidence that every returned query was improved by a trained policy.

### Q111. How would you test the system at different levels?

**Answer:** I would separate component tests, API integration tests, semantic regression cases, and controlled execution tests. Component tests target normalization, joins, aggregation, and confidence. API tests verify sessions, CSRF, roles, and schema scope. Semantic cases test missing filters, wrong dates, and duplicated measures. Execution tests compare results against labeled fixtures rather than only checking SQL strings.

### Q112. What tests are already present?

**Answer:** The repository includes tests for auth and private-schema access; alias and display-column resolution; aggregation equivalence; confidence thresholds; enterprise and domain planning; provider errors/structured output; Spider drafts; observability; and RL behavior. For example, `test_enterprise_copilot.py` checks a deterministic active-project query, hallucinated schema fallback, multi-hop joins, and role-aware joins. Presence of tests is not evidence that the full suite currently passes.

### Q113. What verification can I honestly claim?

**Answer:** Separate source review, local tests, isolated image checks, live endpoint checks, and remote-model benchmarks. The 20 December release record in [release notes](docs/release_notes.md) tracks actual completed deployment checks. Endpoint health verifies readiness and access boundaries; it does not measure SQL-result correctness or remote-model accuracy. Historical benchmark reports retain their original dates and conditions.

### Q114. What evaluation metrics would you explain in an interview?

**Answer:** Separate SQL parse/schema validity, semantic/result correctness, correct clarification, false acceptance, false rejection, retrieval recall, and latency/cost. If the positive class is "correct SQL," validator precision is `TP/(TP+FP)` and recall is `TP/(TP+FN)`. Define the positive class before quoting a confusion matrix. Confidence calibration should compare score bands with observed correctness, not assume scores are probabilities.

### Q115. Does the 120-case benchmark prove general enterprise accuracy?

**Answer:** No. The repository has enterprise benchmark tooling and other scripts that produce or expand 120-case datasets. These are useful regressions, but coverage, duplicate/paraphrased cases, label quality, and held-out evaluation all matter. Run provider comparisons only when intentionally configured, report the actual model and settings, and separate deterministic and provider results. I would not invent a success rate from a README or a report filename.

## 10. Frontend, operations, scaling, and design tradeoffs

### Q116. How does the frontend call the backend and show results?

**Answer:** The API client sends `POST /sql` with the question and target language, browser credentials, and the CSRF header. The backend returns SQL plus insights such as confidence, validation, plan, coverage, provider state, and traces. The frontend store shares the active response across workspace views. These diagnostic views explain the answer; they are not independent agents calling separate models.

### Q117. What conversation memory is implemented?

**Answer:** `SQLChatSession` stores a bounded history and is selected by user in a process-local mapping. Requests can reset it. However, the current `generate_sql` call passes the normalized current question to `copilot.run`; it does not automatically pass the full chat history into the main plan. Storing history does not establish reliable follow-up resolution such as understanding "now group those by month."

### Q118. How does the query cache work?

**Answer:** A SQLite cache stores SQL, confidence, and serialized result metadata. Its key combines a cache version, provider/model/availability namespace, scope, and a lowercased whitespace-normalized question. The private scope includes a catalog fingerprint and uses separate state. Cached active-provider failures are avoided. There is no general TTL check in `QueryCacheLayer.get`, and public schema/version/user-policy changes need careful invalidation design. Earlier HTTP preprocessing can still happen before the coordinator's cache hit.

### Q119. How is the application deployed?

**Answer:** The public Pages hostname proxies the OpenNext Next.js Worker. The Worker serves frontend assets and proxies API routes to the HTTPS Oracle API using its server-side `API_ORIGIN` secret. Caddy forwards to the Flask/Uvicorn container bound to `127.0.0.1:8000`. Server-only environment files and `/app/.runtime` remain on Oracle. A release builds a source-only image, runs isolated smoke checks without production credentials, backs up SQLite, replaces only the API container, and checks health. Cloudflare uses the existing OpenNext build/deploy workflow. See [the deployment runbook](docs/cloudflare_oracle_deployment_guide.md).

### Q120. What do you monitor?

**Answer:** The code provides stage/request diagnostics, provider outcomes, confidence and coverage information, optional LangSmith traces, and Prometheus metrics with Grafana configuration. Useful operational signals include request latency, fallback/repair frequency, cache hits, clarification rate, and validator failures. LangSmith content redaction is enabled by default, but local application logs can include prompt/SQL content. Remote trace redaction does not mean every local log is content-free.

### Q121. How would you scale beyond one server?

**Answer:** I would move session/cache/telemetry state to suitable shared stores, use a distributed rate limiter, version schema/index artifacts, and propagate configuration changes across workers. Process-local conversation maps and provider counters need explicit handling. Requests should carry schema and policy versions so workers do not return stale cached results. These are proposed changes, not the architecture currently implemented by SQLite alone.

### Q122. How would you add more SQL dialects safely?

**Answer:** The code has target-language normalization and translation helpers, but a dialect label does not guarantee complete semantic compatibility. I would bind a dialect to the request/connection, render and parse with that dialect, test dates/limits/windows/identifiers, and validate the translated statement again. Cache keys and execution policy should include the relevant dialect and schema version.

### Q123. How would you add live database execution?

**Answer:** I would add a separate authorized execution boundary using read-only credentials, allowed datasets, parameterized values, statement/resource limits, cancellation, auditing, and accurate result metadata. The user should be able to distinguish a draft, statically validated SQL, a sample preview, and real query results. Existing optional SQLite feedback execution is not a full governed enterprise connector.

### Q124. What are the largest engineering improvements you would prioritize?

**Answer:** First, connect substantive agent functions to actual graph nodes if LangGraph is intended to own orchestration. Second, make retrieval integration explicit and measure it. Third, make schema/policy/dialect cache invalidation reliable. Fourth, strengthen SQL semantics, authorization, and private preprocessing controls. Finally, calibrate confidence on held-out outcomes and keep all confidence response fields consistent. These address observed implementation boundaries rather than adding more LLM calls indiscriminately.

### Q125. What is the strongest technical lesson from the project?

**Answer:** A useful SQL assistant must preserve business meaning across every boundary: question, schema, plan, SQL, validation, and presentation. An LLM is one optional component. The most defensible design decisions are explicit schema grounding, inspectable plans, role enforcement, measured coverage, and honest uncertainty. I would demonstrate a successful deterministic query, a multi-hop query, and a failure/clarification case rather than only show a polished SQL string.

## 11. Out-of-context questions, missing schema, and follow-up handling

**Code to study:** `classify_query`, `_should_use_spider_generic_rag`, `_schema_gap_anchor`, and `_spider_generic_sql_response` in [backend/app.py](backend/app.py); `looks_like_text_to_sql` and `answer` in [backend/spider_rag.py](backend/spider_rag.py). Relevant regression cases are in [tests/test_spider_rag.py](tests/test_spider_rag.py) and [tests/test_enterprise_copilot.py](tests/test_enterprise_copilot.py).

### Q126. What happens when the user asks an out-of-context question?

**Answer:** First distinguish what "out of context" means. An unrelated conversation, an unknown business domain, a missing attribute on a known table, and an ambiguous follow-up need different responses. The current application first applies request guards, then attempts enterprise planning. If planning requires clarification, a separate gate can allow Spider-based generic SQL or a schema-aware draft. It does **not** have a dedicated, comprehensive out-of-domain classifier that reliably rejects all unrelated questions.

**Say this aloud:** "I check whether the question can be grounded in the registered schema. If it cannot, the application may preserve a clarification or offer a clearly labeled illustrative SQL draft. A draft is not validated enterprise SQL. The current routing is heuristic, so unrelated conversational prompts remain an improvement area."

### Q127. What different types of out-of-context questions should you recognize?

**Answer:** Use this distinction instead of calling every failure a hallucination:

| Type | Example | Current behavior or important boundary |
| --- | --- | --- |
| Unrelated conversation | "Tell me a joke" | No dedicated general-chat handler; enterprise planning is still attempted after guards |
| SQL request for an absent domain | "Count students by course" when neither table is registered | May enter generic Spider SQL mode if the gate and retrieval conditions pass |
| Missing attribute on a known entity | "Show employee salary" when compensation is absent | May produce an explicitly unmapped-attribute draft anchored to employees |
| Ambiguous known concept | "Show status" | Known-schema clarification can be preserved instead of generic fallback |
| Missing conversation reference | "Now group those by month" | Main planning does not automatically consume prior chat history |
| Unauthorized schema | A regular user requests an admin-only dataset | Private metadata is excluded from that user's schema; this is an authorization boundary |
| Unsupported action | "Delete inactive projects" | Dangerous-intent guard blocks the request before SQL generation |
| Valid query with no matching rows | A correctly formed query returns zero rows | A data outcome, not necessarily missing context or bad SQL |

These examples explain categories; exact responses depend on the configured schema, rules, retrieval, and provider.

### Q128. What happens if someone asks for weather or a joke?

**Answer:** `classify_query` recognizes dangerous requests and metadata requests, then defaults everything else to `SQL`. It does not have a separate `GENERAL_CHAT` label. The Spider eligibility regex also accepts broad phrases such as "what is" and "show," so "What is the weather?" can pass that preliminary test even though it is unrelated to the database. A Spider answer additionally requires the routing gate and usable examples or an anchor.

I would not promise a specific rejection message for every unrelated prompt. A clear SQL-only scope response and a tested relevance gate would be an improvement. This project has no weather tool or general web lookup in this request path.

### Q129. How does the system decide whether a question belongs to the schema?

**Answer:** The enterprise linker uses registered names, aliases, vocabulary, and hints to find candidate tables and columns. The fallback gate then checks the result for a plan/schema anchor, unresolved terms, known-schema clarification options, and overlap between the question and selected schema terms. It ignores some generic words when checking that overlap. These checks are heuristics, not a separately trained intent classifier or a calibrated semantic relevance probability.

### Q130. What is the exact decision order for generic Spider fallback?

**Answer:** `_should_use_spider_generic_rag` evaluates these conditions in order:

1. If the enterprise result does not require clarification, do not use the generic fallback.
2. If a known-table/missing-attribute anchor exists, allow fallback only if the corpus is available and the question matches the SQL-intent heuristic.
3. Apply the same availability/intent test for a recognized generic-context gap.
4. Otherwise, if enterprise confidence is at or above the threshold, do not use generic fallback.
5. Preserve clarification when selected schema is genuinely mentioned by the question.
6. Preserve clarification when the options refer to known schema tables.
7. Otherwise, allow fallback only when the corpus is available and the question looks like text-to-SQL.

A permitted gate is not a guaranteed answer: `SpiderTextSqlRag.answer` can still return no answer if it has neither retrieved examples nor a schema anchor. With private admin metadata and remote assistance disabled, the API skips this generic fallback path entirely.

### Q131. What if the user asks about a table that does not exist?

**Answer:** The enterprise validator does not accept an unknown table as registered-schema SQL. If the question cannot be grounded and the generic gate allows it, Spider can provide an illustrative SQL pattern using names from the question or retrieved examples. That output carries `generic_sql=true` and a warning to register/connect the target schema before execution. If no suitable fallback is available, the application keeps the enterprise result and its clarification information.

**Example:** A student/course query against a workforce schema could receive a generic student/course illustration. That does not mean the application discovered those tables in its database.

### Q132. What if the table exists but the requested column does not?

**Answer:** The enterprise result can identify the entity while recording an unresolved attribute. `_schema_gap_anchor` packages the known table, known columns, and unmapped attributes. The Spider path can then draft SQL while preserving the known entity and explicitly identifying the missing field as something to map before execution. For example, an employee compensation request can remain anchored to employees instead of switching to an unrelated example table.

This is a deliberate distinction: the main enterprise path rejects unknown schema, while the separate draft path may show an unmapped column for illustration. It must remain visibly labeled as a draft.

### Q133. What happens for an unfamiliar company or contextual value?

**Answer:** A value such as a company name is not automatically a column. The code recognizes some unresolved contextual categories and can turn them into explicit placeholder attributes: employment can map to `employer_company`, engagement to `client_organisation`, and purchase context to `product_item`. These placeholders intentionally remain unregistered until mapped.

**Example:** "Show employees working at ExampleCorp" may identify employees but lack an employer field. A draft can indicate that gap. The system has not verified that ExampleCorp exists in the data or that `employer_company` is a real physical column.

### Q134. What if the question is in-domain but ambiguous?

**Answer:** Clarification is appropriate when several schema interpretations are plausible. For "Show status," the system can offer table-qualified status fields. A clarification referring to known schema is one reason the generic gate stays closed. Choosing an unrelated Spider example would not resolve which enterprise status the user intended.

**Good interview follow-up:** Ask about the missing decision, such as "Project status or invoice status?" rather than asking the user to rewrite the entire question. The current system's clarification quality should be evaluated separately from SQL generation quality.

### Q135. Can the system understand "show the same for last month"?

**Answer:** It stores per-user conversation history, but `generate_sql` passes the current normalized question to `copilot.run`; it does not automatically supply the previous plan or full history. Therefore, reliable pronoun and follow-up resolution is not established. The application can treat the follow-up as incomplete or interpret it independently.

**Improvement:** Resolve references against an explicit prior accepted plan, confirm ambiguous references, and reapply the current user's schema permissions before generating a revised plan. Stored chat history alone does not implement this behavior.

### Q136. Is the LLM used to decide whether every question is out of context?

**Answer:** No. The normal guards, schema linking, and Spider routing tests are deterministic. If generic fallback is eligible and an available provider is passed, the Spider answer method can call the LLM to adapt retrieved examples or generate an anchored draft. Without a provider, it can use a retrieved example or a local anchor-based draft. The unrelated-input path is not inherently a separate LLM classification call.

### Q137. What happens when an out-of-schema question arrives and the provider is down?

**Answer:** A usable Spider example can still supply an illustrative pattern without generation. For a known-table/missing-attribute case, a local anchor fallback may construct a draft. These fallbacks can be rough and are not proof of an exact semantic match. If the corpus is unavailable, the question fails the eligibility heuristic, or there are no examples and no anchor, generic answering returns nothing and the enterprise response remains.

### Q138. How is confidence calculated for a generic answer without an LLM?

**Answer:** The Spider nearest-example branch starts at **61**. A recognized simple entity listing can instead construct `SELECT * FROM <matched table>;` locally and set **68**. A schema-anchor fallback caps its existing score at 68; it does not necessarily raise the score to 68. The API caps generic confidence at **80**. These are branch-specific heuristics, separate from the seven-component enterprise formula and its structural adjustment. Retrieval similarity is separate evidence and is not a correctness probability.

### Q139. Can a generic answer be labeled MEDIUM even below 75?

**Answer:** Yes. The current generic wrapper labels its capped generic score MEDIUM even when it is 61 or 68, whereas enterprise defaults use LOW below 75. This is a response-consistency limitation. A generic MEDIUM label does not prove that tables exist in the enterprise catalog or that SQL can be executed against production data.

### Q140. Does valid=true mean the out-of-context answer is safe to execute?

**Answer:** No. The generic response currently sets `valid=true`, `validator_confidence=100`, and `clarification_required=false`, while its validation message and `generic_warning` explicitly say the SQL is illustrative or uses an unmapped attribute. Its guard checks a SELECT/WITH prefix and forbidden keywords; it is not equivalent to full enterprise schema validation or a complete SQL policy parser.

Read the response mode, warning, and validation scope together. Even `execution_requires_approval=false` in that payload must not be treated as database execution authorization. A stronger response contract would separate `read_only_pattern`, `schema_validated`, and `executable` status explicitly.

### Q141. What if a regular user asks about a private administrator table?

**Answer:** Authorization is applied by selecting the user's permitted metadata and by backend guards on private APIs. The regular user's enterprise planner does not receive the private catalog. An unknown-schema generic draft must not be mistaken for access to actual private metadata or records. It may use a table name supplied by the user as illustrative text, but that does not grant permission to query it.

The right design principle is to keep authorization independent of relevance: being able to describe SQL for a table is not permission to retrieve its data.

### Q142. What happens if the user asks to ignore the rules or run DELETE?

**Answer:** Requests containing recognized write, DDL, execution, or privilege keywords are blocked by the early dangerous-intent guard. SQL output also passes branch-specific checks. A phrase such as "ignore the rules" does not legitimately alter the authenticated role or validator policy. However, the guard is lexical; it can reject harmless explanatory questions containing forbidden keywords and is not a complete prompt-injection detector.

**Example:** "Explain DELETE versus SELECT" can be blocked because it contains `delete`, even though the user asked for an explanation. That is a useful false-positive case to discuss and test.

### Q143. Is an empty query result the same as an out-of-context question?

**Answer:** No. A question can map correctly to a real schema and return zero rows because nothing matches the filters. Missing schema means the requested structure is unavailable; empty results mean the structure was usable but no matching data was found. The frontend's sample preview cannot establish either result for a live database. The optional RL reward's treatment of empty results is also a heuristic, not proof that the original question was invalid.

### Q144. Does asking an unknown question automatically add its tables or columns?

**Answer:** No. A draft or unresolved-term message does not create physical tables or register trusted schema. The missing objects must go through schema configuration or the existing governed schema-request/admin workflow, followed by metadata refresh and appropriate validation. Automatically trusting names from a user prompt would blur the boundary between requested data and verified metadata.

**Follow-up:** Even an approved metadata addition must correspond to the actual target database before execution can work.

### Q145. How would you test and improve out-of-context handling?

**Answer:** Build a labeled set separating unrelated conversation, unknown domains, missing attributes, ambiguous schema, incomplete follow-ups, unauthorized requests, and valid zero-row cases. Evaluate both the routing decision and the response label. Important regressions include preserving known-schema clarification, keeping drafts anchored to the intended table, avoiding private metadata exposure, and ensuring generic output is not represented as enterprise-validated SQL.

**Improvements:** Add an explicit relevance/scope result, require stronger retrieval evidence before returning a nearest example, preserve a useful clarification when retrieval is weak, and unify confidence/validation labels across branches. Evaluate false rejection too: an unusual phrasing of a valid business question should not be dismissed merely because it lacks familiar keywords.

### Out-of-context walkthrough to memorize

```text
User asks a question
  -> authenticate and enforce request-level access
  -> dangerous intent? block
  -> metadata intent? return role-scoped schema metadata
  -> otherwise normalize and attempt enterprise planning
  -> grounded accepted result? return enterprise SQL
  -> clarification required?
       -> known entity + unmapped attribute? consider anchored draft
       -> known-schema ambiguity? preserve clarification
       -> no meaningful schema anchor? consider generic Spider SQL
  -> generic route eligible and examples/anchor usable?
       -> optional model or local example/draft
       -> label generic, show warning, apply generic score cap
  -> no usable generic answer? retain enterprise clarification/result
```

This is a walkthrough of the current branches, not a claim that every arbitrary natural-language prompt is correctly classified. Private-scope policy can suppress the generic route, and the metadata/SQL-intent keyword heuristics can misclassify requests.

**30-second interview answer:** "For an out-of-context question, I distinguish missing schema from ambiguity and unrelated conversation. The current system tries to ground the question, preserves known-schema clarifications, and can offer a Spider-based SQL illustration when the enterprise schema cannot answer it. Missing attributes can produce a draft tied to a known table. Those drafts are not database-validated results. The routing is rule-based, and stronger domain detection and consistent draft-confidence labels are improvements I would make."

## 12. Deep dive: responses without an LLM and communication between agents

Expanded on 17 December 2026. This section explains the mechanics behind the earlier architecture answers. The Spider example below was checked with `provider=None`; the SQL renderer was checked directly with an explicit plan. These checks do not establish live database result correctness.

**Code to study:** [Spider retrieval and fallback](backend/spider_rag.py), [agent classes and coordinator](agentic/enterprise_copilot.py), [coverage components](agentic/coverage_agents.py), and [workflow visit recording](agentic/langgraph_workflow.py).

### Q146. How can Spider return a response without an LLM?

**Answer:** It loads question/SQL pairs from `spider_text_sql.csv`, ranks examples using local lexical matching, and normally returns the closest stored SQL pattern. For simple listing requests, entity matching can build a new `SELECT *` draft for a table appearing in the retrieved examples. For example, a student-details question can produce `SELECT * FROM Students;` instead of copying an unrelated projection. Code adds the explanation, heuristic score, examples, timing, and `llm_trace.active=false`. No model-generated prose or SQL is required. The result remains a generic draft outside enterprise-schema proof.

### Q147. What are the complete steps in the no-LLM Spider path?

**Answer:** The sequence is:

1. Load valid question/SQL pairs from the CSV.
2. Tokenize the stored questions and build BM25 when available.
3. Check that the incoming question resembles a text-to-SQL request.
4. Retrieve and rank matching stored questions.
5. If there are no examples and no schema anchor, return no answer.
6. Initially select the top example's SQL.
7. Skip model generation when no usable provider is supplied.
8. Apply the local schema-anchor fallback if its conditions require it.
9. Return SQL with a trailing semicolon and explanation/trace fields.

At the API level, the earlier enterprise-to-generic routing gate must also allow this path. Calling `answer` directly and routing a real `/sql` request are different levels of the application.


**Current entity-listing branch:** Before returning the nearest-example SQL, the no-anchor path may recognize a simple entity listing and construct `SELECT * FROM <matching example table>;` with score 68. Nearest-example scoring starts at 61. The historical example below is labeled with its original observed score.

### Q148. Can you show a real example from this repository?

**Answer:** A local no-provider check used this stored question:

> How many heads of the departments are older than 56 ?

Its top retrieved example contained:

```sql
SELECT count(*) FROM head WHERE age  >  56
```

The returned SQL was the same statement with a trailing semicolon:

```sql
SELECT count(*) FROM head WHERE age  >  56;
```

That earlier fixture reported `active=false`, model label `spider-nearest-neighbor`, and confidence 62. The current nearest-example baseline is 61; simple entity listings use 68. The code did not infer a new `head` table or execute this statement against enterprise data. It copied SQL from the selected example.

### Q149. How does Spider match the question without understanding it through an LLM?

**Answer:** It compares tokens. `_tokens` lowercases text, separates underscores, and extracts letter-starting words/identifiers. BM25 scores stored question tokens when available. If it produces no positive results, or BM25 is unavailable, the code ranks examples by token-set overlap:

```text
overlap score = size(query_tokens intersect example_tokens)
              / size(query_tokens union example_tokens)
```

This is lexical matching. It can find useful patterns, but it does not establish complete understanding of negation, numeric constraints, or business meaning. Standalone numbers such as 56 are not included by this tokenizer.

### Q150. If the user changes 56 to 60, does the no-LLM Spider answer update the SQL?

**Answer:** Not automatically in the nearest-example path. The code copies the selected example's SQL; it has no general literal-substitution step. Because standalone numeric values are omitted by the tokenizer, questions differing only in such a number can have the same retrieval tokens. A retrieved query can therefore retain `age > 56` when the request asks for a different threshold.

**Improvement:** Extract and validate explicit constraints, adapt a structured SQL representation, and reject examples that cannot preserve the requested conditions. That adaptation is not implemented by simply returning `examples[0]["sql_command"]`.

### Q151. Does the no-LLM path combine the top five Spider SQL examples?

**Answer:** No. `k=5` limits the retrieved context, but the ordinary local answer starts with the first example's SQL. With a provider, the retrieved examples can be supplied together in the generation payload. Without a provider, retrieving five examples does not mean the application merges five queries or creates a new SQL program from them.

### Q152. Where does the natural-language explanation come from without an LLM?

**Answer:** It is a fixed string written by the developer, such as "Used the closest Spider text-to-SQL example as a generic SQL pattern." Other fields come from code: the selected example, SQL, score, elapsed time, and trace status. The API adds branch-specific summaries and warnings. None of these requires a model to compose a paragraph dynamically.

### Q153. Is Spider itself an agent, an embedding model, or a trained model?

**Answer:** Here, Spider is the source of example question/SQL pairs. `SpiderTextSqlRag` is a retrieval/answering class around that corpus. BM25 and token overlap rank examples; the local model label is a diagnostic label, not evidence of a neural model running. The CSV is not fine-tuning a chat model, and this particular retrieval path does not use FAISS embeddings.

### Q154. When does Spider construct SQL locally rather than copy an example?

**Answer:** `_simple_entity_select_sql` can build a basic entity listing from a matching retrieved table when no schema anchor is supplied. It returns a `SELECT *` draft with score 68. `_schema_anchor_fallback_sql` can separately construct a draft anchored to a known entity and an explicitly unmapped attribute. That draft needs schema mapping before execution. These are bounded Python rules, not arbitrary natural-language SQL generation.

### Q155. What is the difference between Spider retrieval, deterministic planning, and caching?

**Answer:** They reuse different information:

| Mechanism | What it uses | What it returns |
| --- | --- | --- |
| Spider nearest-example path | Similar stored question/SQL pair | Existing illustrative SQL, usually unchanged |
| Enterprise deterministic planner | Current question, registered schema, vocabulary, rules | SQL assembled from a structured query plan |
| Query cache | A prior result under a normalized question and namespace | Previously stored SQL and result metadata |

A cache hit is not fresh reasoning. A Spider similarity hit is not necessarily an exact semantic match. A deterministic plan is newly assembled but still depends on the quality of its rules and checks.

### Q156. How can a normal enterprise query be built without a language model?

**Answer:** The supported language patterns are encoded as rules. The program detects the requested operation, resolves known terms and filter values, maps them to schema objects, builds a `QueryPlan`, and renders SQL clauses. Think of a small compiler: recognized language is converted into an intermediate representation and then into SQL. The analogy explains the stages; it does not imply a complete formal grammar for arbitrary English.

### Q157. How does it understand words such as count, total, monthly, and top?

**Answer:** `IntentDetectionAgent.detect` uses patterns. "Count," "how many," and "number of" request COUNT; "sum" and "total" request SUM; "average" requests AVG. Other checks detect grouping, time grain, relative dates, ordering, and limits. A supplied top/first/limit value is capped at 1,000 by this detector. There is no LLM call in that method.

Recognizing a word identifies candidate intent; choosing the correct table, measure, and date still requires later planning.

### Q158. How does it map customers to clients or workers to employees?

**Answer:** `BusinessVocabularyEngine` has explicit synonym sets. Canonicalization lowercases/singularizes terms and maps known variants to their configured root. Schema hints and aliases then help match tables and columns. The engine can also read stored mappings from SQLite. A table named `learned_mappings` does not mean an LLM trains or autonomously learns from every conversation.

**Limitation:** Overlapping meanings require care. For example, the vocabulary contains terms that can relate to both compensation and payments. Rule order and query context can influence the interpretation.

### Q159. Where does a filter like status = active come from?

**Answer:** `EntityExtractionAgent.extract` checks configured `value_filters` for phrases occurring in the question. A match creates a dictionary such as:

```python
{
    "table": "projects",
    "column": "status",
    "operator": "=",
    "value": "active",
}
```

The planner must keep the filters relevant to the chosen schema and request. Later, the SQL renderer uses this dictionary to construct a WHERE expression. General arbitrary-value understanding is not guaranteed by these predefined phrase matches.

### Q160. What does the intermediate plan look like for a normal query?

**Answer:** For "Show all active projects," the relevant fields can be represented as:

```python
QueryPlan(
    main_table="projects",
    selected_columns=[("projects", "project_name"), ("projects", "status")],
    joins=[],
    filters=[{
        "table": "projects", "column": "status",
        "operator": "=", "value": "active",
    }],
    aggregations=[],
    group_by=[],
    order_by=None,
    limit=None,
    confidence=96,
)
```

This explicit plan was supplied directly to the renderer for a focused check. The `confidence=96` here is an input planner field, not a final confidence calculation performed by the renderer. The full coordinator computes final confidence separately.

### Q161. How does SQLGenerationAgent turn that plan into SQL?

**Answer:** `generate` checks unresolved terms and ambiguities, assigns table aliases, constructs selected expressions, writes FROM, emits reachable joins, renders filters, and appends grouping, ordering, and limits when present. It then audits alignment with the plan. For Q160 it produced:

```sql
SELECT
  p.project_name,
  p.status
FROM projects p
WHERE LOWER(p.status) = 'active';
```

There is no model call inside this renderer. Its output is built with Python string operations using plan fields.

### Q162. Is every possible SQL query hard-coded as a string?

**Answer:** No. The generic renderer composes SQL from the plan, so it can combine supported projections, filters, joins, and aggregations. The repository also contains specialized business-rule templates and patterns. It is a mixture of compositional rendering and domain-specific logic. It is neither a lookup table containing every enterprise answer nor a general translator for every possible natural-language request.

### Q163. Can joins and aggregation also be built without an LLM?

**Answer:** Yes. A plan can contain relationship objects for joins and dictionaries specifying aggregate function, table, column, and output alias. The renderer turns these into JOIN and aggregate expressions and uses planned grouping fields. A graph search can supply an intermediate bridge table that the user never named. This is why a three-table query can be deterministic even though it is classified as complex.

**Follow-up:** Correct joins and grouping still depend on business grain and cardinality; mechanically rendering the plan does not prove the plan is semantically correct.

### Q164. Where do confidence and explanation come from in this deterministic path?

**Answer:** Coverage agents produce structured reports about matched and missing requirements. The validator reports validity and a message. `ConfidenceCoordinator` applies weights and penalties to those scores; the coordinator adds final response fields and the no-active-LLM cap. Explanation can be assembled from the plan and those reports. No model is needed to report which tables were chosen or which check failed. See Q77-Q81 for the arithmetic and response-field caveat.

### Q165. What does the deterministic path do when it cannot understand the request?

**Answer:** Unresolved terms, ambiguity, invalid plans, incomplete coverage, or low confidence can lead to clarification rather than accepted enterprise SQL. At the outer API layer, some clarification results are eligible for generic Spider drafts. These are separate modes. A model can help with eligible generation, but simply adding a model does not provide missing schema, authorize access, or define an ambiguous business metric.

**Short answer:** "Rules can cover supported patterns reliably enough to be useful, while unsupported requests need explicit uncertainty and carefully scoped fallback."

### Q166. How do the agents communicate with one another?

**Answer:** The coordinator calls agent methods and passes their returned Python objects to later methods. There is no requirement for natural-language messages between agents. For example, the intent agent returns an `Intent`; the entity agent returns an `EntityExtraction`; the linker returns schema matches and ambiguity/unresolved lists; the planner consumes those values and returns a `QueryPlan`.

**Say this aloud:** "My agents communicate through structured data contracts and method calls orchestrated by EnterpriseSQLCopilot. They do not independently chat with each other."

### Q167. What exactly is passed between stages?

**Answer:** The main communication contracts are:

| Producer | Output | Typical consumer |
| --- | --- | --- |
| Intent detector | `Intent`: operation, aggregates, time/group/order/limit fields | Planner, validator, coverage |
| Entity extractor | `EntityExtraction`: raw/canonical terms, measures, filters | Linker, planner, coverage |
| Schema linker | `list[SchemaMatch]`, unresolved terms, ambiguities | Planner and diagnostics |
| Join discovery | `list[SchemaRelationship]` and stored path diagnostics | Planner, renderer, coverage |
| Planner | `QueryPlan` | Renderer, optional provider payload, validator, coverage |
| SQL generator | SQL string; `last_alignment` dictionary | Coordinator and validation |
| Validator | `(valid, message)` | Coordinator and confidence evidence |
| Coverage agents | Dictionaries with scores, required/matched/missing items | Confidence coordinator and response |
| Confidence coordinator | Breakdown dictionary | Final `CopilotResult` construction |

These values remain in-process until the API serializes the response for the browser or constructs a payload for an optional external provider.

### Q168. Can you show simplified orchestration code?

**Answer:** This pseudocode mirrors the main dependencies but omits cache, domain routes, diagnostics, and optional provider logic:

```python
intent = intent_agent.detect(query)
entities = entity_agent.extract(query)
matches, unresolved, ambiguities = linking_agent.link(query, entities)
plan = planner_agent.plan(intent, entities, matches, unresolved, ambiguities, query)

if plan is not None:
    sql = sql_agent.generate(plan)
    valid, message = validation_agent.validate(sql, intent, entities, plan)
    # Each coverage agent receives the inputs relevant to its responsibility.
    # The coordinator combines their reports and computes final confidence.
else:
    # Return missing-schema/clarification information through the coordinator.
    ...
```

The important pattern is explicit input/output dependencies. The code does not send a conversational instruction such as "Planner, please ask the Join Agent" to another LLM.

### Q169. Do the agents use HTTP, queues, Kafka, or separate processes to communicate?

**Answer:** The reviewed main agents communicate through local method calls in one backend process. HTTP is used between browser and API and, when configured, between backend and model provider. SQLite persists application state. There is no agent-to-agent Kafka/RabbitMQ message bus or independent microservice deployment established by these classes.

Distributing them would require explicit serialization, request correlation, retries, cancellation, and failure handling; that would be a different architecture.

### Q170. Do all agents share the same state?

**Answer:** They share access to some configured resources, such as schema graph and vocabulary, and receive per-query values as arguments. The coordinator holds persistent agent instances and a request trace. Some components also keep mutable last-run fields, including SQL generator `last_alignment` and join-discovery `last_diagnostics`. Therefore, it is inaccurate to say every part is immutable or isolated per request.

**Improvement:** Return diagnostics with each method result, use request-scoped state, and test concurrent requests for interference. Sharing Python objects is convenient but requires concurrency discipline.

### Q171. How does LangGraph state relate to this communication?

**Answer:** The current LangGraph state contains the query, request ID, and visited-agent names. The node runner appends a name and returns updated state. The actual `Intent`, `EntityExtraction`, and `QueryPlan` communication occurs afterward in coordinator method calls. Those substantive objects are not being passed between real agent-executing graph nodes in the inspected implementation.

If the project moves execution into graph nodes, their inputs and outputs should become explicit graph-state fields, with conditional routing and failure behavior tested there.

### Q172. How are dependencies and ordering enforced?

**Answer:** The coordinator's call order establishes them. Schema linking needs extracted terms; planning needs intent, linked schema, and ambiguity information; rendering needs a plan; validation needs SQL; and final scoring needs coverage and validity. Agents do not autonomously choose when to run. Independent work could be parallelized later, but parallelism must preserve these dependencies and request-state boundaries.

### Q173. How do agents communicate errors or uncertainty?

**Answer:** Much of the expected uncertainty is represented as data: unresolved terms, ambiguity options, plan-validation errors, alignment mismatches, validation messages, and coverage gaps. Optional provider calls return result objects with success and error details. Unexpected exceptions are handled by specific defensive blocks or the outer API, which can return an error. The system does not provide a general durable agent-message retry protocol.

A useful failure response explains which requirement was missing, rather than merely saying that an agent failed.

### Q174. How does information move from agents to the UI, and is the database the communication bus?

**Answer:** The coordinator assembles a `CopilotResult`, including SQL, plan, confidence, validation, coverage, and traces. API helpers convert it to the response's `insights`; Flask serializes that payload as JSON. The frontend reads and displays those fields. SQLite stores cache, telemetry, vocabulary mappings, and other application state, but the ordinary handoff from intent to planner is a direct Python value, not a database polling exchange.

Likewise, optional model requests serialize a bounded payload from selected state. They are external assistance calls, not the universal transport between all agents.

### Q175. How would you summarize the three mechanisms in an interview?

**Answer:** "Without an LLM, the Spider path usually retrieves the closest stored question and returns its SQL. The enterprise path instead interprets supported patterns, builds a schema-grounded plan, and renders SQL in Python. Agents exchange typed objects and dictionaries through a coordinator, and deterministic validation and coverage provide confidence evidence. These mechanisms are different from model generation, so I identify the actual response path before explaining what the system did."

### Side-by-side flow to memorize

```text
SPIDER, NO PROVIDER
Question -> lexical search of stored questions
         -> top example's existing SQL
         -> optional local anchor fallback
         -> generic explanation, warning, and score

ENTERPRISE, NO PROVIDER
Question -> Intent + EntityExtraction
         -> SchemaMatch objects + relationship paths
         -> QueryPlan
         -> deterministic SQL renderer
         -> validation + coverage + confidence
         -> SQL or clarification

AGENT COMMUNICATION
Coordinator calls method -> method returns structured data
                         -> coordinator passes data to next component
                         -> final result becomes HTTP JSON for the frontend
```

**Common trap:** "No LLM" does not mean no computation, no intelligence encoded by developers, or guaranteed correctness. It means that response path did not require a generative language-model call.

## 13. Beginner walkthrough: authentication, authorization, and CSRF

Expanded on 17 December 2026. These answers explain the current implementation in plain language. They supplement Q86-Q105 with complete request examples.

**Code to study:** [AuthStore](backend/auth.py), `authenticate_request`, `_set_auth_cookies`, and `admin_required` in [backend/app.py](backend/app.py), and the `request` helper in [frontend/features/api/client.ts](frontend/features/api/client.ts).

### Q176. Can you explain authentication, authorization, and CSRF with a simple analogy?

**Answer:** Think of an office building. Authentication checks your identity badge. Authorization checks which rooms your role lets you enter. CSRF protection helps prevent someone else from causing your browser to submit an action using your existing login.

In SQL Copilot:

- Authentication: Is this a valid, active user session?
- Authorization: Can this user perform this operation or access this schema?
- CSRF check: Does this protected state-changing request carry the unpredictable token associated with this session?

These are separate checks. Passing one does not automatically pass the others.

### Q177. What happens when a user creates an account?

**Answer:** The browser sends signup details to `/auth/signup`. The backend rate-limits the request, validates the input, and stores a bcrypt password hash in SQLite. It creates a regular `user` account by default. The public route does not forward a submitted `role=admin` field to account creation. After successful signup, it creates a session and sets the same cookies used after login.

The backend stores a password hash, not the original password or reversible password encryption. No LLM participates in signup or decides the user's permissions.

### Q178. What happens during login, from beginning to end?

**Answer:** The flow is:

1. The frontend sends email and password to `POST /auth/login`.
2. The backend applies the login rate limit.
3. `authenticate_with_reason` finds the account and checks that it is active.
4. `bcrypt.checkpw` compares the password against the stored hash.
5. On success, `issue_session` creates random session and CSRF identifiers.
6. It saves the session in SQLite, including its user, expiry, and CSRF token.
7. It signs a JWT containing the user/session claims.
8. The response sets an access cookie and a CSRF cookie and returns public user information.

Subsequent requests use the session; the browser does not resend the password for each SQL question.

### Q179. What is a JWT, and what does signing do?

**Answer:** A JSON Web Token carries claims about a session. Here they include user ID (`sub`), session ID (`jti`), issued-at and expiry times, issuer, role, and a CSRF claim. The backend signs the token with HS256 and verifies that signature on protected requests. Changing a claim without creating a valid signature causes validation to fail.

Signing protects integrity; it does not encrypt the claims. JWTs should not contain passwords or provider API keys. In this project, a valid signature is only the first step: the corresponding session and user must also still be active in SQLite.

### Q180. Where are the access token and CSRF token stored?

**Answer:** There are two browser cookies and a server-side session record:

| Item | Location | Purpose |
| --- | --- | --- |
| `sql_copilot_access` | Browser cookie, `HttpOnly=True` | Carries the signed authentication JWT |
| `sql_copilot_csrf` | Browser cookie, `HttpOnly=False` | Lets the frontend read the CSRF value and set a request header |
| Session row | SQLite `sessions` table | Holds the session ID, user ID, expected CSRF value, expiry, and revocation state |

Both cookies use `SameSite=Lax` and `path=/`. Their `Secure` flag comes from configuration and defaults on in production. `HttpOnly` prevents normal page JavaScript from reading the access cookie; it does not prevent the browser from sending that cookie with eligible requests.

### Q181. How does the backend authenticate every SQL request?

**Answer:** Flask's `before_request` handler runs before the protected route. It reads the access cookie, or a Bearer header if the cookie is absent. `validate_session` verifies the JWT and uses its session/user identifiers to join the SQLite session and user records. It rejects missing, expired, revoked, or inactive sessions/accounts. On success, the handler sets `g.current_user` and `g.auth_session` for the current request.

If authentication fails, it returns `401` with `AUTH_REQUIRED` and clears the cookies. Requesting SQL with a fabricated cookie name is not enough; its content must validate.

### Q182. How is authorization enforced after authentication?

**Answer:** Protected admin routes use the `admin_required` decorator. It checks the current user's role from the authenticated request context and rejects non-admin users with `403`. The role comes from the database row loaded during session validation, rather than relying solely on the role embedded in an old JWT.

For SQL generation, the route also selects public or administrator-private schema scope from the authenticated role. A loaded private catalog is made available through the separate admin copilot. Ordinary users do not acquire private metadata simply by naming a private table in their prompt.

### Q183. Can someone become an administrator by changing frontend data or hiding/showing buttons?

**Answer:** No. Frontend controls decide what the interface displays; backend checks decide whether an operation is allowed. Changing browser state to display an admin button does not change the user's database role. Editing the JWT role also invalidates its signature. The server uses the validated current user to authorize the request.

The frontend middleware's cookie-presence check is mainly a navigation convenience. Backend session verification and role checks remain necessary even if the UI has already redirected or hidden a page.

### Q184. Is role-based access the same as permission to every database row?

**Answer:** No. This project implements application roles and public/private schema scoping, with user scoping for features such as schema requests. It does not establish a general database row-level or column-level authorization engine. An authorized administrator operation and permission to read a particular person's sensitive business records are different policy decisions.

Similarly, the provider/email configuration guard is admin-only in production but allows authenticated non-admin configuration in development. Explain the actual endpoint policy, not a blanket claim that every settings operation is always admin-only.

### Q185. What is CSRF?

**Answer:** CSRF stands for **Cross-Site Request Forgery**. It is an attack in which another website tries to make a logged-in user's browser submit an unwanted request to the application. The concern is that browsers can automatically attach authentication cookies when cookie rules permit, even though the user did not intentionally initiate that action in the application.

The server needs more evidence than "a valid session cookie arrived." This project requires an unpredictable CSRF token in a custom header, matched to both the cookie and the server-side session.

### Q186. Can you give a simple CSRF example?

**Answer:** Imagine an administrator is signed in to SQL Copilot and then opens an unrelated malicious page. That page attempts to trigger a schema-management action using the administrator's browser. In a vulnerable cookie-authenticated application, an accepted request carrying the administrator's cookie could act with their permissions.

SQL Copilot's protected mutation routes require the matching CSRF header. Under normal browser origin isolation, the unrelated page cannot read the application's CSRF cookie to obtain its value. Cookie `SameSite` rules and restrictions on cross-origin custom headers add protection too. This is a conceptual attack scenario, not a claim that an exploit was demonstrated against the project.

### Q187. How is the CSRF token generated in this project?

**Answer:** `AuthStore.issue_session` uses:

```python
csrf_token = secrets.token_urlsafe(32)
```

It saves that value in the session row, includes it in the issued session data, and the response sets the readable CSRF cookie. The JWT also contains a CSRF claim, but the middleware's expected comparison value comes from the validated server-side session record.

The token is associated with the session. It is not generated by the LLM, derived from the SQL question, or regenerated for every query.

### Q188. How does the frontend send the CSRF token?

**Answer:** The API client's `csrfToken()` helper reads `sql_copilot_csrf` from `document.cookie`. For POST, PATCH, PUT, and DELETE, it copies the value into `X-CSRF-Token`. Fetch uses `credentials: "include"` so eligible cookies accompany the request.

Simplified frontend flow:

```typescript
const token = csrfToken();
if (token) headers.set("X-CSRF-Token", token);

await fetch(`${base}${path}`, {
  ...init,
  credentials: "include",
  headers,
});
```

The JavaScript does not need to read the HttpOnly access token. The browser handles that cookie separately.

### Q189. What exactly does the backend compare for CSRF validation?

**Answer:** For a protected POST/PATCH/PUT/DELETE request, it retrieves three values:

```python
header_token = request.headers.get("X-CSRF-Token", "")
cookie_token = request.cookies.get(CSRF_COOKIE, "")
expected = str(g.auth_session["csrf_token"])

if not header_token or header_token != cookie_token or header_token != expected:
    return jsonify({"error": "CSRF validation failed.", "code": "CSRF_FAILED"}), 403
```

The header must be present, match the CSRF cookie, and match the authenticated session's stored token. A random value copied into both cookie and header still fails if it does not match that session. This combines a header/cookie comparison with a server-side session binding.

### Q190. Why is the CSRF cookie readable when the access cookie is HttpOnly?

**Answer:** They have different jobs. The access cookie authenticates the session and is kept out of normal JavaScript reads. The CSRF cookie must be read by the legitimate frontend so it can place its value in the custom header. The protection depends on another origin not being able to read that value under normal browser rules, plus the server checking its session binding.

Making the CSRF cookie HttpOnly would break the current frontend's header-building approach. A different design could deliver the CSRF value through another protected channel, but that is not how this client currently works.

### Q191. What happens in successful and failed request examples?

**Answer:** The following examples describe protected routes; successful security checks still leave input and business validation to the route:

| Request state | Expected common-guard result |
| --- | --- |
| No valid login/session on `/sql` | 401 `AUTH_REQUIRED` |
| Valid login, POST `/sql`, no CSRF header | 403 `CSRF_FAILED` |
| Valid login, header/cookie differ | 403 `CSRF_FAILED` |
| Header and cookie match each other but not the session | 403 `CSRF_FAILED` |
| Valid regular-user session and matching CSRF on an admin mutation route | 403 from the role check |
| Valid regular-user session and matching CSRF on POST `/sql` | Proceed to query handling in permitted scope |
| Valid admin session and matching CSRF on an admin mutation route | Proceed to endpoint-specific validation |

**Why protect POST `/sql` if it generates SELECT?** CSRF policy is based on the HTTP request, not the SQL verb. The request can invoke a paid provider and update application history, cache, or telemetry, even if its generated SQL is read-only.

### Q192. Are CSRF, CORS, SameSite, HTTPS, and HttpOnly interchangeable?

**Answer:** No. They address different parts of the browser/server interaction:

| Mechanism | Role here |
| --- | --- |
| JWT and active-session check | Authenticate the user/session |
| Backend roles and schema scope | Authorize operations and metadata access |
| CSRF header/cookie/session comparison | Reject protected mutations lacking the session-bound token |
| CORS allowlist | Control which origins can access credentialed responses and pass applicable browser preflights |
| `SameSite=Lax` | Restrict cookie inclusion in cross-site contexts; it is not a complete authorization check |
| `HttpOnly` | Prevent normal page JavaScript from reading the access cookie |
| `Secure` and HTTPS | Restrict secure-cookie transport and protect data in transit |

CORS is not a replacement for authentication or a blanket guarantee that another site cannot send any request. Cookie sending depends on browser rules and the request context; merely setting `credentials: include` does not override `SameSite` or `Secure` restrictions.

### Q193. Does CSRF protection also stop XSS, SQL injection, or prompt injection?

**Answer:** No. CSRF concerns forged requests using browser credentials. XSS involves attacker-controlled script running in the application's origin; such a script can potentially read the CSRF token and act through the legitimate session, even if the access cookie is HttpOnly. SQL injection concerns unsafe database command construction, while prompt injection concerns instructions attempting to redirect a model.

Each needs its own controls. A correct CSRF token does not prove generated SQL is semantically correct or allowed against every dataset. The authentication store uses parameterized SQL, and generation has its separate schema/policy validation.

### Q194. Which requests are exempt, and what happens after logout or expiry?

**Answer:** `authenticate_request` skips OPTIONS and paths in `PUBLIC_PATHS`. Its CSRF comparison runs on protected POST/PATCH/PUT/DELETE methods, not protected GET requests. Public login/signup/recovery routes therefore do not pass through that common session-CSRF check; they have their own validation and rate limits. That is an implementation boundary, not proof that all public authentication flows are immune to CSRF.

Normal sessions expire after 8 hours, or 30 days with remember-me. Logout revokes the current session and clears cookies; password reset revokes the user's existing sessions. A valid-looking token tied to a revoked or expired session fails authentication before CSRF comparison. Bearer-authenticated protected mutations still face this implementation's cookie/header/session CSRF check.

### Q195. How would you explain the complete security flow in one interview answer?

**Answer:** "The user signs in with email and password. The backend verifies the bcrypt hash, creates a SQLite session, and issues an HS256-signed JWT in an HttpOnly cookie plus a readable CSRF cookie. On each protected request, Flask validates the JWT and checks the active session and user in the database. For mutation methods, the frontend sends X-CSRF-Token, and the backend requires it to match both the CSRF cookie and the session record. Role checks then enforce administrator permissions, and SQL generation uses the user's permitted schema scope. Logout and password reset revoke sessions. These controls are deterministic backend code; the LLM does not authenticate users or grant access."

For demonstration, point to `tests/test_auth.py` for cookie, CSRF, hashing, and revocation cases and `tests/test_private_schema.py` for private access and user-management boundaries. This section was verified against source; it does not claim a new full security-test run.

### Follow one ordinary SQL request

```text
POST /auth/login
  -> check password hash
  -> insert session + CSRF token in SQLite
  -> set HttpOnly access cookie + readable CSRF cookie

User asks: "Show active projects"
  -> frontend reads CSRF cookie
  -> POST /sql with cookies + X-CSRF-Token
  -> verify JWT signature/expiry/issuer
  -> verify active SQLite session and user
  -> compare header token == cookie token == stored session token
  -> derive public/admin-private schema scope from authenticated role
  -> plan, generate, validate, and score SQL
  -> return SQL and insights
```

### A simple request example

The following values are placeholders, not real credentials:

```http
POST /sql
Content-Type: application/json
Cookie: sql_copilot_access=<signed-session-jwt>; sql_copilot_csrf=<session-csrf-value>
X-CSRF-Token: <session-csrf-value>

{"query": "Show active projects"}
```

**Remember:** Authentication identifies the user, authorization checks their permissions, and CSRF protection checks for the session-bound token on protected mutation requests. None of those replaces SQL validation.

## 14. Confidence masterclass: how scoring works without an LLM

Current behavior supersedes earlier fixture scores: the ordinary no-active-LLM path now uses structural deductions and a cap of 98. See Q201-Q208.

Expanded on 17 December 2026. This section answers the confidence questions step by step. The numerical examples below were checked directly against `ConfidenceCoordinator` with its default weights, without loading the backend or calling a model. They are illustrative component inputs, not measured accuracy on a query dataset.

**Start with this answer:** Yes, confidence can be calculated without an LLM. This project scores evidence from deterministic checks: what the user requested, what the plan contains, whether SQL uses known schema, and which requirements are missing. The model is not the calculator.

**Code:** [component coverage](agentic/coverage_agents.py), [weights and penalties](agentic/confidence_coordinator.py), [final scoring and response handling](agentic/enterprise_copilot.py). See Q77-Q85 for the earlier overview and Q138-Q140 for the different generic-draft branch.

### Q196. If no LLM is used, who calculates the confidence score?

**Answer:** Python code does. Coverage agents calculate component scores, `ConfidenceCoordinator.compute_from_components` combines them with weights and penalties, and `EnterpriseSQLCopilot.run` rounds the score and applies the main path's final cap when no LLM is active.

For example, code can check whether requested columns are in the plan, whether necessary tables are connected, and whether SQL references valid schema objects. These checks do not require a model to say "I am confident."

**Interview sentence:** "Confidence is an evidence score produced by my validation and coverage pipeline, so it works even when the entire generation path is deterministic."

### Q197. What information is available for scoring without a model?

**Answer:** The coordinator already has the question, detected intent, extracted entities, schema matches, query plan, SQL candidate, validation result, alignment report, and unresolved/ambiguous concepts. Coverage agents compare those artifacts and return dictionaries containing scores and required/matched/missing evidence.

```text
Question + schema + plan + SQL
  -> deterministic validation and coverage reports
  -> seven component scores and diagnostic counts
  -> weighted sum minus penalties
  -> rounding, applicable cap, confidence band
  -> SQL response or clarification
```

The evidence is available because planning and validation ran; it does not depend on retrieving a confidence estimate from an LLM.

### Q198. How is intent confidence calculated without an LLM?

**Answer:** `IntentCoverageAgent` compares detected requirements with plan features. It starts at 100. A requested aggregation with no planned aggregation can reduce it to 50. Missing grouping, requested time grain/range, or running-total support can reduce it to 40. The method also records which requirements matched and which did not.

This is rule-based scoring, not a probability assigned by a language classifier. Its check for an aggregation being present is also weaker than proving that the exact measure and function are correct; other components and validation must supply further evidence.

### Q199. Where do scores such as entity=90 or column=80 come from?

**Answer:** Many coverage agents calculate a matched-requirement ratio. Conceptually:

```text
coverage = matched requirements / required requirements * 100
```

For example, if five columns are treated as required and four are covered, column coverage is 80. The actual `ColumnCoverageAgent` derives requested columns from qualifying schema matches and explicit query terms, then checks the plan's selected/aggregate columns or `select_all` behavior. It rounds the ratio to an integer.

`EntityCoverageAgent` similarly compares required terms with schema/plan evidence and includes readable-display-column handling. It can apply additional reductions. Therefore, the numbers are computed from configured rules; they are not arbitrary values supplied by the developer for each real request. The numerical examples in this guide explicitly choose component inputs to demonstrate the final formula.

### Q200. How are join, aggregation, semantic, and validation scores obtained?

**Answer:** They examine different evidence:

| Component | Current mechanism |
| --- | --- |
| Join | Compare required tables with planned/joined tables; the coordinator takes the lower of that score and available join-path coverage |
| Aggregation | Compare requested aggregates/grouping/running-total requirements with SQL text and plan fields |
| Semantic | Compare requested terms with SQL/schema matches and report certain substitutions such as ID instead of name |
| Validation | Use 100 if the candidate is valid, otherwise 0 |

These are lightweight heuristics. Aggregate-name text matching is not an AST equivalence proof, and matching a business term in schema candidates does not establish correct business results. A high component score must be interpreted within the scope of its check.

### Q201. What is the weighted formula and final adjustment?

**Answer:** No model call is required. `ConfidenceCoordinator` calculates a weighted score from intent (25%), entity (20%), column (15%), join (15%), aggregation (10%), semantic (10%), and validation (5%) evidence, then subtracts diagnostic penalties. Weights can be configured and normalized.

For a valid ordinary plan with `llm_trace.active=false`, `EnterpriseSQLCopilot.run` then deducts structural complexity:

```text
structural deduction = 2 * joins
                     + min(4, 1.5 * filters)
                     + 2 if aggregation exists
                     + 1.5 if GROUP BY exists
                     + 1 if ORDER BY exists
                     + 1 if projection is not SELECT *
final = min(98, round(round(weighted score after penalties) - deduction))
```

The last four lines are additive terms, each conditional independently. If the pre-adjustment score already meets the configured low threshold, that threshold becomes a floor for this structural adjustment. Otherwise the floor is zero. Invalid/no-plan no-active-LLM results only receive the 98 cap. These operations do not remove unresolved-term, ambiguity, or validation gates. Model confidence is recorded separately, and this heuristic score is not a measured probability of correctness.

### Q202. Why can deterministic SQL score 98 when model confidence is zero?

**Answer:** Model confidence is not an eighth weighted component. Seven perfect deterministic scores yield raw 100. For a valid simple listing with no structural deduction, the no-active-LLM path caps that at **98**. A more complex plan can score lower after joins, filters, grouping, aggregation, ordering, or projection deductions. This is configured evidence scoring, not a claim of 98% real-world accuracy. See Q201 for the conditional threshold floor and gating details.

### Q203. What happens when a display column or join is missing?

**Answer:** In addition to component coverage reductions, the coordinator has explicit diagnostic penalties. Starting from the illustrative base score of 94 and changing only the named diagnostic input:

| Case | Added penalty | Result |
| --- | ---: | ---: |
| No missing items | 0 | 94, HIGH |
| One missing display field | 20 | 74, LOW |
| One missing join | 30 | 64, LOW |

The missing-join formula is `min(50, 20 + 10*n)` for `n > 0`, so one missing join deducts 30. In a real request, the join component might also decrease, making the score lower still. These isolated examples demonstrate individual penalties; they do not claim missing joins always produce exactly 64.

### Q204. Can you show a low-confidence calculation in full?

**Answer:** Suppose the components are intent 100, entity 60, column 40, join 40, aggregation 100, semantic 60, and validation 100:

```text
Weighted base:
25 + 12 + 6 + 6 + 10 + 6 + 5 = 70

Additional low-coverage penalties:
column:   (50 - 40) * 0.30 = 3
join:     (50 - 40) * 0.25 = 2.5
entity:   (70 - 60) * 0.35 = 3.5
semantic: (70 - 60) * 0.50 = 5

Final coordinator score: 70 - 3 - 2.5 - 3.5 - 5 = 56
For an invalid/no-plan no-active-LLM branch: min(98, 56) = 56
For valid plans, apply the structural deduction and conditional floor in Q201.
```

The result is LOW. No unresolved, ambiguity, missing-display, or missing-join count penalties were added in this example; adding them can lower it further. This calculation uses deterministic arithmetic only.

### Q205. Can a request require clarification even if its score is above 75?

**Answer:** Yes. In the ordinary main path, clarification is requested when the band is LOW **or** unresolved terms exist **or** ambiguity options exist. The score alone is not the entire decision.

Starting from the same illustrative base of 94:

| Additional condition | Score after its penalty | Clarification? |
| --- | ---: | --- |
| One ambiguous concept | `94 - 6 = 88` | Yes, because ambiguity remains |
| One unresolved concept | `94 - 12 = 82` | Yes, because a mapping remains unresolved |

Invalid SQL is a separate validity concern. If every other component is 100 and validation becomes 0, the base is 95 and the invalid-SQL penalty subtracts another 25, giving 70. A score is not permission to ignore an invalid result or bypass authorization.

### Q206. What changes in confidence calculation when an LLM is called?

**Answer:** In the ordinary enterprise path, the same deterministic coverage/validation formula still calculates system confidence. The provider can return an advisory `model_confidence`, which is recorded separately. It is not added as an eighth weighted component.

The LLM may improve or worsen the actual SQL, which can indirectly change its validation and coverage scores. That is different from increasing confidence merely because a model claims it is certain. The main no-active-LLM cap also depends on the trace flag, as explained in Q207.

### Q207. Does every deterministic response receive the same cap and adjustment?

**Answer:** No. The ordinary path checks the LLM trace's active flag. Valid plans with no active LLM get the structural deduction and cap 98; other no-active-LLM ordinary results receive the cap alone. An attempted provider call may leave `active=true` even when deterministic SQL is ultimately retained, so it does not enter that condition. Specialized business-rule and generic Spider paths have their own handling. `confidence_breakdown.overall` may reflect the final adjustment while `system_confidence` or `total_confidence` retains a pre-adjustment diagnostic; distinguish these fields when explaining the UI.

### Q208. Is confidence calculated the same way for every response?

**Answer:** No. Ordinary enterprise results use seven weighted components, diagnostic penalties, and a conditional final structural adjustment. Spider nearest examples start at 61; simple entity listings use 68; the generic API cap is 80. `compute_from_sql_heuristic` is a compatibility helper with a separate valid-input baseline of 80. Identify the actual path and trace before interpreting a score.

### Q209. Can an irrelevant or missing check accidentally inflate confidence?

**Answer:** That is possible with heuristic scoring and should be tested. Coverage agents often return a neutral 100 when no requirement applies. The UI can mark a component not applicable, and the separate coverage summary averages applicable components, but the main weighted formula still has its seven slots.

There is also an important distinction between "not applicable" and "not computed." `compute_from_components` defaults an absent weighted component to 100, whereas the main coordinator normally supplies all seven values and often uses 0 when extracting a missing report score. A future caller that omits a field could therefore behave differently. Stronger input validation and explicit not-applicable semantics would make this safer.

The weights are configured heuristics, with environment overrides normalized by their total. They are not demonstrated learned probabilities. Calibration would require a held-out set of labeled correct/incorrect outcomes and checking how score bands relate to actual correctness.

### Q210. What is the short interview answer about confidence without an LLM?

**Answer:** "Python computes confidence from deterministic intent, entity, column, join, aggregation, semantic, and validation evidence. The defaults weight them 25, 20, 15, 15, 10, 10, and 5 percent, with deductions for missing requirements and ambiguity. Valid ordinary plans without an active model get an additional structural adjustment capped at 98, with a conditional threshold floor. Validation and unresolved concepts still gate the response. Spider generic drafts use a different scoring path. None of these scores is a calibrated probability."

### Quick calculation card

```text
No LLM needed:
  calculate component evidence -> weighted sum -> penalties -> band

Default bands:
  HIGH   >= 90
  MEDIUM >= 75 and < 90
  LOW    < 75

Verified illustrative cases:
  all seven components 100           -> 100 raw -> 98 for a plain SELECT * listing
  grouped/filtered/joined plans      -> structural deductions; see Q201
  weighted example                  -> 94
  same example + one display gap    -> 74
  same example + one missing join   -> 64
  weak coverage + extra penalties   -> 56
  otherwise-perfect invalid SQL    -> 70
  same example + one ambiguity     -> 88, still clarify
  same example + one unresolved    -> 82, still clarify
```

These eight arithmetic cases were checked against the scoring class. The main-path cap and clarification conditions were checked in the coordinator source. No new production accuracy or model benchmark is claimed.

## 15. End-to-end walkthroughs for a whiteboard interview

### Walkthrough A: an ordinary filtered query, no LLM

**Question:** "Show all active projects."

```text
Browser POST /sql + access cookie + CSRF header
  -> JWT/session validation
  -> request intent guard and normalization
  -> public/private scope selected from authenticated role
  -> coordinator workflow visit record and cache lookup
  -> registered business-rule checks (if no rule matches, continue)
  -> intent + entities + schema linking
  -> plan: projects, project_name/status, status='active', no joins
  -> complexity MODERATE because a filter exists
  -> deterministic SQL renderer
  -> eligible high-confidence plan skips model
  -> validation + alignment + coverage
  -> weighted confidence, then no-active-LLM cap
  -> SQL and diagnostics returned
```

The historical fixture result was 96 with no provider calls; recalculate with Q201 for the current implementation. SQL row results were not evaluated by this fixture.

### Walkthrough B: a complex query, with or without a provider

**Question:** "Show employee name and project name for employees with projects."

```text
Resolve employee and project concepts
  -> find bridge table project_team in schema graph
  -> choose employee_id and project_id join relationships
  -> construct QueryPlan with 3 tables / 2 joins
  -> classify COMPLEX
  -> render deterministic SQL first
  -> provider unavailable? retain deterministic candidate
  -> provider eligible? optional plan review -> model candidate
  -> deterministic validation and plan alignment
  -> failed candidate? bounded repair or deterministic fallback
  -> valid aligned complex model candidate? advisory critique
  -> coverage + confidence + final response/clarification
```

**Key distinction:** The model does not have to discover the whole plan from scratch. A complex query can be built by deterministic code. Having a complex label does not imply a model was called or that the database query is expensive.

### Walkthrough C: confidence without model confidence

```text
Known schema + clear intent + complete plan
  -> deterministic coverage scores [100, 90, 80, 100, 100, 90, 100]
  -> weighted score 94
  -> no penalties: 94
  -> apply plan structural deduction, 98 cap, and conditional floor: see Q201

Same illustrative evidence + one missing display field
  -> weighted score 94
  -> missing-display penalty 20
  -> score 74, LOW
  -> request clarification
```

The component values are illustrative. They explain the implemented formula; they do not predict every question's score.

### Walkthrough D: an authenticated private-schema request

```text
Login verifies bcrypt password
  -> signed JWT + persisted session + CSRF cookie
  -> POST /sql validates identity and CSRF
  -> backend reads current role from database
  -> admin with private catalog selects separate private copilot
  -> combined permitted schema, private validator/cache/log paths
  -> main remote provider disabled unless private opt-in is enabled
  -> deterministic planning + validation + coverage + confidence
  -> scoped response
```

Explain the preprocessing caveat in Q100 if asked about complete data egress isolation. Do not say that frontend role checks or an embeddings filename alone provide security.

## 16. Questions that test whether you understand the implementation

| Interviewer challenge | Defensible short answer |
| --- | --- |
| "Which recursive splitter did you use?" | None in this schema loader; documents are table- and column-based. |
| "Is 384-dimensional embedding MiniLM?" | No; the private implementation uses signed feature hashing. |
| "Does the LLM run ten times because there are ten nodes?" | No; most stages are deterministic, and graph nodes currently record visits. |
| "Is every SQL request a FAISS search?" | No; the main coordinator uses identifier/hint-based schema linking. |
| "If no model runs, where does confidence come from?" | Coverage/validation components, weighted scoring, penalties, structural adjustment, and a 98 cap. |
| "Why is my normal filtered query MODERATE?" | The code's category rules treat a filter as moderate complexity. |
| "Can a complex query run with no provider?" | Yes, when deterministic planning/rendering supports the request. |
| "Does 96 mean 96% accuracy?" | No; it is a heuristic score requiring separate calibration. |
| "Does model approval authorize execution?" | No; advisory model output is not a security or execution permission. |
| "Are all private prompts guaranteed local?" | Main private planning is gated; preprocessing needs the adapter caveat. |
| "Does the Results Grid prove SQL execution?" | No; the inspected UI uses sample rows. |
| "Is SQL never executed anywhere?" | Optional configured backend SQLite feedback can execute it. |
| "Did you train on 8,034 Spider rows?" | They are a retrieval corpus; raw row count is not training evidence. |
| "Is the schema workbook the same as a production database?" | No; it is metadata, and this checked-in file is actually TSV. |
| "Are all provider names in old docs implemented?" | The supported list is NVIDIA, OpenAI, Ollama, and local. |

## 17. Code map for live interview demonstration

| Topic | File and symbol to open |
| --- | --- |
| Base schema load, table/column documents, optional FAISS/BM25 | [backend/app.py](backend/app.py): schema loading, `_table_documents_for`, `_load_or_build`, `hybrid_retrieve` |
| Real HTTP-to-coordinator path | [backend/app.py](backend/app.py): `sql_api`, `generate_sql`, `get_enterprise_copilot` |
| Main deterministic agents and coordinator | [agentic/enterprise_copilot.py](agentic/enterprise_copilot.py): `IntentDetectionAgent`, `SchemaLinkingEngine`, `QueryPlannerAgent`, `EnterpriseSQLCopilot.run` |
| Normal/complex classification and model boundary | [agentic/enterprise_copilot.py](agentic/enterprise_copilot.py): `_query_complexity`, `_generate_sql_with_optional_llm` |
| Exact graph behavior | [agentic/langgraph_workflow.py](agentic/langgraph_workflow.py): `_node_runner`, `invoke` |
| Query-plan/display/aggregation helpers | [agentic/planner_agents.py](agentic/planner_agents.py), [agentic/display_resolver.py](agentic/display_resolver.py) |
| Active aggregation semantics file | [agentic/aggregation_semantic.py](agentic/aggregation_semantic.py): `aggregation_similarity`, `equivalent_measure` |
| Coverage evidence | [agentic/coverage_agents.py](agentic/coverage_agents.py) |
| Weighted confidence and penalties | [agentic/confidence_coordinator.py](agentic/confidence_coordinator.py): `compute_from_components` |
| Provider model configuration and structured responses | [backend/llm_providers.py](backend/llm_providers.py): `ProviderConfig`, provider adapters |
| Private chunks, 384-dimensional vectors, search | [backend/private_schema.py](backend/private_schema.py): `_feature_embedding`, `_build_documents`, `search` |
| Password hashes, JWTs, server sessions, revocation | [backend/auth.py](backend/auth.py): `AuthStore` |
| CSRF/roles and private routing | [backend/app.py](backend/app.py): `authenticate_request`, `admin_required`, `get_enterprise_copilot` |
| Browser credentials and CSRF header | [frontend/features/api/client.ts](frontend/features/api/client.ts) |
| Generic Spider examples and schema-gap drafts | [backend/spider_rag.py](backend/spider_rag.py) |
| Approved business meanings | [agentic/business_operations_domain.py](agentic/business_operations_domain.py), [agentic/associate_operations_domain.py](agentic/associate_operations_domain.py), [agentic/custody_balance_domain.py](agentic/custody_balance_domain.py) |
| Actual sample execution UI | [frontend/app/execution/page.tsx](frontend/app/execution/page.tsx) |
| Optional SQLite execution and RL rewards | [rl/environment/sql_env.py](rl/environment/sql_env.py) |
| Observability and redaction defaults | [backend/observability.py](backend/observability.py) |
| Deterministic examples and join regressions | [tests/test_enterprise_copilot.py](tests/test_enterprise_copilot.py) |
| Auth and private access tests | [tests/test_auth.py](tests/test_auth.py), [tests/test_private_schema.py](tests/test_private_schema.py) |
| Benchmark runner | [tools/enterprise_query_benchmark.py](tools/enterprise_query_benchmark.py) |

## 18. Final revision sheet

Memorize these facts, then practice explaining why they matter:

1. Metadata preparation is different from business-data ETL or LLM training.
2. The checked-in base schema is TSV despite its `.xlsx` extension: 12 tables, 81 column records.
3. Chunking is one table document plus individual column documents; no fixed overlap setting.
4. Public learned embeddings are optional; private vectors are local 384-dimensional feature hashes.
5. The main enterprise linker scores names/hints; existing FAISS/BM25 infrastructure is a separate implementation path.
6. Most agents do not call an LLM. LangGraph currently records visits; Python coordinates the actual work.
7. Both normal and complex queries get a deterministic plan and candidate first.
8. `COMPLEX` includes 3 tables or 2 joins; `ENTERPRISE` includes 5 tables or 4 joins.
9. Optional LLM review/generation/critique/repair do not replace deterministic checks.
10. Confidence uses seven weighted components and penalties. Valid no-active-LLM ordinary plans receive structural deductions and a 98 cap, with a conditional threshold floor.
11. Confidence is a heuristic score, not measured correctness probability.
12. Authentication uses bcrypt, signed JWT cookies, SQLite sessions, revocation, and CSRF.
13. Authorization uses backend roles and public/private schema scope; complete row-level policy is future work.
14. The active password-recovery route uses security questions, despite existing email infrastructure.
15. The UI execution grid is sample data; optional backend SQLite execution is separate.
16. Out-of-context handling can preserve clarification or return a generic/anchored draft; it is not a comprehensive domain classifier.
17. Generic draft confidence is a separate branch: the nearest-example baseline is 61 (simple entity listings use 68), and the API caps it at 80.
18. Spider without a provider usually copies the top example SQL; it does not automatically adapt numeric conditions.
19. Deterministic enterprise SQL is assembled from QueryPlan fields; agents exchange Python objects through coordinator calls.
20. CSRF means Cross-Site Request Forgery. Protected mutation requests must provide a header matching the CSRF cookie and stored session token.
21. Authentication, authorization, CSRF protection, and SQL validation are separate checks.
22. Model confidence is separate from the enterprise weighted score; unresolved concepts or ambiguity can require clarification above 75.
23. The 98 main-path cap and structural adjustment test the LLM active flag; a failed model attempt and a never-called model are different trace states.
24. Describe verified implementation, optional behavior, measured results, and proposed improvements separately.

**Practice order:** Give the 60-second introduction, explain Q22 and Q27, draw Q59 versus Q60, calculate Q77-Q79 by hand, then explain Q86-Q100, Q126-Q140, Q146-Q175, the security flow in Q195, and the confidence answer in Q210. Finish with one honest limitation and a concrete way you would test an improvement.


## 19. Current dashboard and production deployment questions

Updated for application revision `952c393e` on 20 December 2026.

### Q211. How does the dashboard SQL launcher work?

**Answer:** It URL-encodes the trimmed prompt into `/copilot?q=...`. Copilot reads `q` on mount and pre-fills the composer. It does not automatically submit, execute SQL, or invoke a model. The user still clicks Generate or presses Enter.

### Q212. Do activity search and status filters call an LLM?

**Answer:** No. React filters already loaded trend rows by case-insensitive query text and by the backend `valid` flag, then shows the latest six matches. Date range and account scope are separate controls. Search does not query all historical server records beyond the loaded metrics data.

### Q213. What do the dashboard confidence bars mean?

**Answer:** The view groups returned confidence values into High at 85 or above, Moderate from 65 up to 85, and Needs review below 65. These presentation buckets differ from enterprise acceptance bands, which default to HIGH at 90 and MEDIUM at 75. The UI bars are not new confidence calculations.

### Q214. Does the dashboard direct count prove no model was used?

**Answer:** No. Direct counts rows where `fallback_used` is false; alternative counts rows where it is true. A successful LLM-assisted request can be direct. Inspect `llm_trace.active`, provider stages, and provenance to determine model usage.

### Q215. Does a Valid activity label mean the query was executed?

**Answer:** No. It reflects recorded validation state. Execution remains a sample preview/export screen. Fastest and slowest dashboard values are recorded response latencies in the selected data, not measured database execution times.

### Q216. How are administrator and regular-user metrics separated?

**Answer:** Regular requests pass the authenticated user ID into public metrics loading, even if `scope=all` is requested. Admins can select all, public, private, or mine; mine applies their own ID. The backend enforces ownership and scope independently of visible UI controls.

### Q217. Why does a normal listing sometimes use SELECT star?

**Answer:** Table names alone must not make every column look explicitly requested. The planner excludes uninformative table terms from projection matching. A plain unfiltered single-table plan selecting every column is normalized to `SELECT *`. Explicit requested projections and grouped/filtered plans retain their structure.

### Q218. Can an administrator get generic student SQL with remote calls blocked?

**Answer:** Yes, when the request is genuinely unrelated to the private schema and meets generic fallback checks, local Spider retrieval may supply a generic draft with the provider omitted. A supported private anchor remains on the private path. Private schema context must not be sent to the remote model merely to answer an unrelated question.

### Q219. What changed in the Copilot icon?

**Answer:** A reusable local SVG React component supplies the custom icon across the dashboard, sidebar, planner, schema explorer, and chat. It is a visual component, not an agent or model call.

### Q220. What exactly runs on Cloudflare and what runs on Oracle?

**Answer:** The Next.js OpenNext Worker and static assets run on Cloudflare; a small Pages proxy supplies the pages.dev hostname. Oracle runs Caddy, Dockerized Flask/Uvicorn, SQLite and runtime files, with optional monitoring containers. The browser never receives the NVIDIA API key.

### Q221. Why use API_ORIGIN rather than expose provider configuration?

**Answer:** `API_ORIGIN` is a Worker-side secret pointing to the Oracle HTTPS API. The browser calls the Worker API URL. Oracle alone holds provider credentials and private catalogs. HTTPS and the configured origin/cookie policy support authenticated requests.

### Q222. What is the difference between Pages and Worker deployment?

**Answer:** The application is built and deployed with OpenNext to the existing Worker. The Pages project proxies it and normally needs no redeploy when only application assets change. Deploy Pages separately only when its proxy files/configuration change.

### Q223. How do you deploy safely on the small Oracle VM?

**Answer:** Build a source-only image from git archive, run an isolated container without production secrets or network, back up SQLite using its online backup API, retain the previous image, and replace only flask_api. Preserve the runtime volume and server environment. Retry readiness during cold startup.

### Q224. Why avoid building from the entire server working directory?

**Answer:** The working directory contains runtime databases, private metadata, backups, and environment files. A git archive of explicit tracked application paths keeps them out of the Docker build context. It also makes the image revision reproducible.

### Q225. How do you verify deployment without creating production test users?

**Answer:** Run authentication, CSRF, role and ownership smoke checks in an isolated image with disposable SQLite state. Public live checks then verify health, unauthorized API responses, protected-page redirects, and the deployed frontend build ID. This provides useful evidence without polluting production identity data.

### Q226. How would you roll back a failed backend release?

**Answer:** Tag the previous image before replacement. If the new service cannot become healthy, retag that saved image as oracle-flask_api:latest, run Compose up with --no-build for flask_api, and recheck health. Runtime data is preserved; any incompatible migration needs its own recovery plan before rollback.

### Q227. Can the lost SSH private key be downloaded again?

**Answer:** No. Generate a new key pair and install its public key through an already authorized recovery channel, such as OCI console recovery. Do not overwrite existing authorized keys. Confirm the new login before removing obsolete access, and retain the private key securely.

### Q228. Why does the serial console show a Linux login prompt?

**Answer:** OCI console attachment gives a serial terminal, not automatic operating-system authentication. It is a recovery tool, separate from normal SSH. Use the documented recovery process for the actual image; do not treat a root recovery boot as a normal deployment step.

### Q229. How do you distinguish readiness from model accuracy?

**Answer:** A healthy process and configured provider show startup/configuration status. Local smoke checks prove specified behavior under fixtures. A held-out, labeled evaluation with database-result checks is needed for accuracy and confidence calibration. Do not convert counts of passing tests into an accuracy percentage.

### Q230. What should I demonstrate in an end-to-end interview?

**Answer:** Sign in, launch a dashboard prompt, generate a simple read-only listing, inspect the plan/validation/confidence trace, compare an explicit grouped query, try an unknown entity and a forbidden write, show scoped metrics and admin boundaries, then draw the Cloudflare-to-Oracle request path. State that results are previews and generic drafts require schema mapping.
