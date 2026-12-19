# SQL Copilot documentation

Reviewed on 20 December 2026 against application revision `952c393e`. The source documents below describe current behavior; release checks and historical benchmark results are tracked separately.

| Document | Use |
| --- | --- |
| [Project overview](../README.md) | Product surface, stack and entry points |
| [Interview preparation](../INTERVIEW_QUESTIONNAIRE_MULTIAGENT_SQL_COPILOT.md) | 230 questions from data preparation and deterministic agents through security and deployment |
| [Local setup and administrator guide](local_setup_and_admin.md) | Local runtime, ports, identity and troubleshooting |
| [Backend architecture](backend_architecture.md) | API boundary, sessions, roles, runtime state and providers |
| [Frontend architecture](frontend_architecture.md) | State, responsive workspace, dashboard launcher and activity filters |
| [Frontend developer guide](../frontend/README.md) | Commands, routes, contracts and validation |
| [API reference](api_reference.md) | Endpoint authentication and payload contracts |
| [Enterprise architecture](enterprise_sql_copilot.md) | Agent responsibilities and integrated workflow |
| [Query planning](enterprise_query_planning.md) | Plan IR, joins, projection and metadata refresh |
| [Confidence and evaluation](confidence_and_evaluation.md) | Exact current scoring, UI buckets and evaluation limits |
| [Private administrator schema](private_admin_schema.md) | Local private retrieval, role isolation and remote-model policy |
| [Provider configuration](nvidia_gpt_oss_20b.md) | NVIDIA HTTP adapter and current model configuration; historical filename retained |
| [RL architecture](rl_architecture.md) | Optional PPO optimization and runtime storage |
| [Observability](observability.md) | Redacted tracing, authenticated dashboard, Prometheus/Grafana |
| [Cloudflare and Oracle runbook](cloudflare_oracle_deployment_guide.md) | Release, backup, SSH access, verification and rollback |
| [Cloudflare architecture](cloudflare_frontend_flask_backend.md) | Worker, Pages and Oracle request path |
| [Oracle deployment](../deployment/oracle/README.md) | VM prerequisites and Compose services |
| [Pages proxy](../deployment/cloudflare-pages-proxy/README.md) | When the separate Pages proxy needs deployment |
| [Release notes](release_notes.md) | Current application revision and completed checks |
| [LinkedIn post](../linkedin-post.md) | Updated publishing copy and historical carousel notes |

Historical reports in `reports/` are preserved rather than relabeled as new measurements. The existing product-carousel PDFs contain screenshots from their original capture; they are historical walkthroughs, not proof of the newest UI. The Markdown deployment runbook is the canonical source for exported copies.

The deployment-guide PDF is refreshed for this release. The older Word export remains historical because its required LibreOffice rendering check is unavailable; consult the current Markdown/PDF.
