# SQL Copilot documentation

Reviewed on 20 December 2026 against application revision `952c393e`. The source documents below describe current behavior; release checks and historical benchmark results are tracked separately.

| Document | Use |
| --- | --- |
| [Project overview](../README.md) | Product surface, stack and entry points |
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



Personal interview preparation, deployment runbooks and LinkedIn materials are organized under the Git-ignored `local-only/` folder. Operational deployment configuration remains versioned under `deployment/`.
