# Cloudflare frontend, Oracle Flask backend, and NVIDIA

The Cloudflare Worker hosts the Next.js frontend and proxies API routes to Flask on an Oracle Cloud Always Free VM. This keeps browser requests and authentication cookies on one public origin while Flask receives the Worker URL as the request origin for its CORS allowlist.

## Configuration layout

| Location | Purpose | Commit status |
| --- | --- | --- |
| `.runtime/secrets/provider.env` | Active local NVIDIA configuration | Ignored |
| `.env` | Optional local backend override loaded first | Ignored / absent in this checkout |
| `frontend/.env.production` | Build-time Worker URL for the browser | Ignored |
| `deployment/oracle/.env.production` | Oracle Flask server secrets and production settings | Ignored |

Use the corresponding `*.example` file as a template. Never commit `NVIDIA_API_KEY` or `AUTH_JWT_SECRET`.

## Frontend configuration

Before deploying the Worker, copy `frontend/.env.production.example` to `frontend/.env.production`:

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://sql-copilot-frontend.singhshasank50.workers.dev
```

This URL is embedded into the browser bundle at build time. The Worker accepts API requests at that same origin, then forwards them to its `API_ORIGIN` secret. A Worker address with `:5000` is invalid.

## Flask CORS configuration

On the Oracle VM, set the following in `deployment/oracle/.env.production`:

```dotenv
APP_ENV=production
FRONTEND_ORIGIN=https://sql-copilot-frontend.singhshasank50.workers.dev
FRONTEND_ORIGINS=https://sql-copilot-frontend.singhshasank50.workers.dev
AUTH_COOKIE_SECURE=1
AUTH_JWT_SECRET=<at-least-32-byte-secret>
NVIDIA_API_KEY=<nvidia-api-key>
SQL_COPILOT_REMOTE_LLM=1
```

Add any future custom frontend domain as an additional comma-separated `FRONTEND_ORIGINS` value. The Flask app already permits credentialed CORS only for this allowlist.

## Oracle VM deployment

Use the Docker, Caddy, and persistent runtime setup in [the Oracle deployment bundle](../deployment/oracle/README.md). The VM needs a public HTTPS name (for example `api.example.com`) before its URL can be stored in the Worker `API_ORIGIN` secret.

## Current provider and release verification

The current source default and the deployed `/health` report use `nvidia/nemotron-3.5-lightning-30b-a3b` through the direct HTTP chat-completions adapter. Earlier GPT-OSS experiments are historical reports, not evidence of the present model's accuracy. A configured/ready health status is not a live completion benchmark.

`https://sql-copilot.pages.dev` proxies the existing Worker. API calls use the configured Worker origin, which forwards to `https://api.130-210-26-151.nip.io`. Application-only changes normally deploy the Worker and Oracle service; the Pages proxy needs a new deployment only when its own files change.

Use the [current runbook](cloudflare_oracle_deployment_guide.md) for source-only images, SQLite backup, readiness, SSH recovery and rollback. See [release notes](release_notes.md) for actual completed checks.
