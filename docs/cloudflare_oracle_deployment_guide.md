# SQL Copilot Cloudflare and Oracle VM Deployment Guide

This guide deploys the SQL Copilot Next.js frontend to a Cloudflare Worker and the Flask API to an Oracle Cloud VM. The Worker serves the browser application and forwards API requests to the Oracle VM over HTTPS. Caddy terminates TLS on the VM and proxies requests to the Flask container bound to localhost.

Reviewed on 20 December 2026 for application revision `952c393e`. This Markdown runbook is the canonical deployment source. See [release notes](release_notes.md) for completed checks.

## Deployment values for this project

| Item | Current value |
| --- | --- |
| GitHub repository | `https://github.com/shasanksingh/sql-copilot.git` |
| Cloudflare Worker | `sql-copilot-frontend` |
| Public Pages URL | `https://sql-copilot.pages.dev` |
| Frontend URL | `https://sql-copilot-frontend.singhshasank50.workers.dev` |
| Oracle VM public IP | `130.210.26.151` |
| Oracle API hostname | `api.130-210-26-151.nip.io` |
| Oracle API URL | `https://api.130-210-26-151.nip.io` |
| VM user | `ubuntu` |
| Repository path on VM | `/opt/sql-copilot` |
| Backend deployment path | `/opt/sql-copilot/deployment/oracle` |

Replace these values if the VM address, Worker name, account subdomain, or repository changes.

## Request path

```text
Browser
  -> Cloudflare Worker and Next.js frontend
  -> Worker API proxy using the API_ORIGIN secret
  -> Caddy HTTPS endpoint on the Oracle VM
  -> Flask API container on 127.0.0.1:8000
  -> NVIDIA API when remote generation is enabled
```

The Pages project proxies the existing Worker; application-only updates normally require a Worker deploy, not a separate Pages deploy. The browser API client should call the configured Worker URL. This keeps login cookies and API requests on the same public origin.

## Prerequisites

You need the following before deployment:

- An Oracle Cloud account with a running Ubuntu VM and a public IPv4 address.
- A VCN, public subnet, internet gateway, and a route for `0.0.0.0/0` to the internet gateway.
- Oracle security-list ingress for TCP ports `22`, `80`, and `443`.
- A private SSH key that matches the public key attached to the VM.
- A Cloudflare account with Workers enabled.
- Node.js and npm on the deployment workstation.
- A valid NVIDIA API key for the production backend.
- Git installed on the workstation and VM.

Use your own public IP with a `/32` CIDR for SSH when possible. Ports `80` and `443` can accept `0.0.0.0/0`. Do not expose ports `8000`, `3000`, or `9090` publicly.

## Prepare Oracle Cloud networking

In the Oracle Cloud console, confirm the following resources.

1. The VM has a public IPv4 address.
2. The subnet route table contains `0.0.0.0/0` with the internet gateway as its target.
3. The subnet security list contains stateful TCP ingress rules for ports `80` and `443` from `0.0.0.0/0`.
4. Port `22` is allowed from your workstation IP, preferably as a `/32` CIDR.
5. The subnet permits public IP addresses.

## Connect to the Oracle VM from Windows

Open PowerShell. Set the path to your private key and restrict its Windows permissions.

```powershell
$key = "$env:USERPROFILE\.ssh\oracle-sql-copilot"
$me = "$env:USERDOMAIN\$env:USERNAME"

icacls $key /inheritance:r
icacls $key /grant:r "${me}:(R)"
icacls $key
ssh -i "$key" ubuntu@130.210.26.151
```

If SSH reports that another Windows group can read the key, remove the exact group named in the error and retry.

```powershell
icacls $key /remove:g "SHASHANK\CodexSandboxUsers"
ssh -i "$key" ubuntu@130.210.26.151
```

## Prepare Ubuntu

Run the following commands after connecting to the VM.

```bash
sudo apt-get update
sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg git openssl iptables-persistent
```

Create swap on a small Always Free VM to reduce out-of-memory failures during image builds.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

## Install Docker Engine and Docker Compose

```bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | sudo gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

ARCH=$(dpkg --print-architecture)
CODENAME=$(. /etc/os-release && echo "$VERSION_CODENAME")
echo "deb [arch=$ARCH signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $CODENAME stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker version
sudo docker compose version
```

## Install Caddy

```bash
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor --yes \
  -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update
sudo apt-get install -y caddy
sudo systemctl enable --now caddy
```

## Clone the repository

```bash
sudo install -d -o ubuntu -g ubuntu /opt/sql-copilot
git clone --depth 1 https://github.com/shasanksingh/sql-copilot.git /opt/sql-copilot
cd /opt/sql-copilot
git log -1 --oneline
```

If the repository already exists, update it instead.

```bash
cd /opt/sql-copilot
git switch main
git pull --ff-only origin main
```

## Configure production environment variables

The backend production file is server-only. Never commit it and never place its secrets in frontend variables.

```bash
cd /opt/sql-copilot/deployment/oracle
cp .env.production.example .env.production
chmod 600 .env.production
```

Create secure values before editing the file.

```bash
openssl rand -hex 32
openssl rand -base64 36
```

Use an installed editor, or install Nano first.

```bash
sudo apt-get install -y nano
nano /opt/sql-copilot/deployment/oracle/.env.production
```

Set at least the following values.

```dotenv
APP_ENV=production
FRONTEND_ORIGIN=https://sql-copilot-frontend.singhshasank50.workers.dev
FRONTEND_ORIGINS=https://sql-copilot-frontend.singhshasank50.workers.dev
AUTH_COOKIE_SECURE=1
AUTH_JWT_SECRET=<generated-secret>

NVIDIA_API_KEY=<nvidia-api-key>
SQL_COPILOT_LLM_PROVIDER=nvidia
SQL_COPILOT_REMOTE_LLM=1
SQL_COPILOT_LLM_BASE_URL=https://integrate.api.nvidia.com/v1
SQL_COPILOT_CHAT_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
LLM_TIMEOUT_SECONDS=35
LLM_MAX_TOKENS=1200
LLM_MAX_RETRIES=1
LLM_TOP_P=0.95
LLM_REASONING_BUDGET=0

PRIVATE_SCHEMA_FILE=/app/.runtime/private-schema/catalog.json
PRIVATE_AGENT_FEEDBACK_DB_PATH=/app/.runtime/sqlite/private_sql_agent_feedback.sqlite
PRIVATE_SCHEMA_ALLOW_REMOTE_LLM=0

LANGSMITH_TRACING=false
LANGSMITH_REDACT_CONTENT=true
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=<generated-grafana-password>
GRAFANA_ROOT_URL=http://127.0.0.1:3000
```

Keep `PRIVATE_SCHEMA_ALLOW_REMOTE_LLM=0` unless the data owner explicitly approves sending private schema context to the remote model.

## Configure optional administrator bootstrap files

Administrator bootstrap credentials and the private schema catalog are runtime files and must not be committed. If these files are required, create them on a trusted workstation and copy them to the VM over SSH.

The server-side administrator file uses this format.

```dotenv
BOOTSTRAP_ADMIN_NAME=<administrator-name>
BOOTSTRAP_ADMIN_EMAIL=<administrator-email>
BOOTSTRAP_ADMIN_PASSWORD=<strong-one-time-password>
```

Copy the files from Windows PowerShell.

```powershell
$key = "$env:USERPROFILE\.ssh\oracle-sql-copilot"
scp -i "$key" "D:\secure\admin.env" ubuntu@130.210.26.151:/tmp/admin.env
scp -i "$key" "D:\secure\catalog.json" ubuntu@130.210.26.151:/tmp/catalog.json
```

Install them with container-readable ownership and restrictive permissions.

```bash
cd /opt/sql-copilot/deployment/oracle
sudo install -d -m 700 -o 10001 -g 10001 runtime/secrets runtime/private-schema
sudo install -m 600 -o 10001 -g 10001 /tmp/admin.env runtime/secrets/admin.env
sudo install -m 600 -o 10001 -g 10001 /tmp/catalog.json runtime/private-schema/catalog.json
```

After the first administrator login, rotate the bootstrap password or remove it from `runtime/secrets/admin.env`, then restart the API.

## Start the Flask API

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml up -d --build flask_api
sudo docker compose -f compose.yml ps
sudo docker compose -f compose.yml logs --tail=150 flask_api
curl -fsS http://127.0.0.1:8000/health
```

The container deliberately publishes Flask only on `127.0.0.1:8000`.

## Configure Caddy and HTTPS

The current project uses a `nip.io` hostname that resolves from the embedded IP address. Replace the hostname if the VM public IP changes.

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
api.130-210-26-151.nip.io {
    @metrics path /observability/metrics
    respond @metrics "Metrics are not public." 403

    reverse_proxy 127.0.0.1:8000
}
EOF

sudo caddy fmt --overwrite /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
sudo systemctl status caddy --no-pager
```

Caddy obtains and renews the TLS certificate automatically when the hostname resolves to the VM and ports `80` and `443` are reachable.

## Configure the Ubuntu firewall

Oracle networking and the VM firewall must both permit web traffic.

```bash
sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT
sudo mkdir -p /etc/iptables
sudo sh -c 'iptables-save > /etc/iptables/rules.v4'
sudo systemctl enable --now netfilter-persistent
sudo iptables -S INPUT
```

Verify the public API.

```bash
curl --retry 5 --retry-delay 3 -fsS https://api.130-210-26-151.nip.io/health
```

## Deploy the frontend to Cloudflare

Run the frontend deployment commands on the Windows workstation.

```powershell
cd D:\Projects\EnterpriseSQLCopilot\frontend
npm ci
npx wrangler login
npx wrangler whoami
```

Create the build-time production file from the example.

```powershell
Copy-Item .env.production.example .env.production
notepad .env.production
```

The file must contain the Worker URL, not the Oracle URL.

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://sql-copilot-frontend.singhshasank50.workers.dev
```

Set the server-side Worker secret that points to the Oracle API.

```powershell
"https://api.130-210-26-151.nip.io" | npx wrangler secret put API_ORIGIN
npx wrangler secret list
```

Build and deploy the OpenNext Worker.

```powershell
npx opennextjs-cloudflare build --dangerouslyUseUnsupportedNextVersion
npx opennextjs-cloudflare deploy
```

The compatibility flag is currently required because the installed Next.js version is `15.5.28` while the installed OpenNext adapter does not list it as supported. Remove the flag after upgrading to a supported Next.js and OpenNext combination. Do not use `npm run deploy` until that version check passes.

## Verify the complete deployment

Run these checks from the workstation.

```powershell
curl.exe -fsS https://api.130-210-26-151.nip.io/health
curl.exe -fsS https://sql-copilot-frontend.singhshasank50.workers.dev/health
```

The second request passes through the Worker proxy. Then complete this browser test.

1. Open `https://sql-copilot-frontend.singhshasank50.workers.dev`.
2. Create a test account or sign in with an existing account.
3. Generate a read-only SQL query.
4. Confirm that the query appears in recent activity.
5. Sign in as an administrator and confirm that the administrator dashboard and private schema controls are visible only to the administrator account.
6. Sign out and confirm that protected pages return to the login page.

## Start optional Prometheus and Grafana services

Set a strong `GRAFANA_ADMIN_PASSWORD` in `.env.production` before starting the profile.

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml --profile observability up -d prometheus grafana
sudo docker compose -f compose.yml ps
```

Keep Grafana and Prometheus bound to localhost. Open an SSH tunnel from Windows.

```powershell
$key = "$env:USERPROFILE\.ssh\oracle-sql-copilot"
ssh -i "$key" -L 3000:127.0.0.1:3000 ubuntu@130.210.26.151
```

Open `http://127.0.0.1:3000` and sign in with the Grafana credentials from the VM environment file.

## Update an existing deployment

Validate the intended source revision locally: run the Python regression suite with isolated runtime paths and local/no-remote-provider settings, then frontend lint and the OpenNext production build. Record the full application commit, frontend build ID, and previous running image before replacement. Deploy committed, reviewed application source; keep unrelated local files intact.

The VM working directory contains production runtime state. Do not use that directory as an unrestricted Docker build context. The existing Compose file uses image name `oracle-flask_api:latest` for the `flask_api` service. Build from explicit tracked paths instead:

```bash
set -euo pipefail
cd /opt/sql-copilot
git diff --quiet
git diff --cached --quiet
sudo -n docker image tag oracle-flask_api:latest oracle-flask_api:before-release
git pull --ff-only origin main
git rev-parse HEAD
# Confirm this full revision is the reviewed application release before proceeding.
git archive HEAD backend agentic rl main.py spider_text_sql.csv \
  | sudo -n docker build --file backend/Dockerfile \
      --tag oracle-flask_api:candidate \
      --label org.opencontainers.image.revision="$(git rev-parse HEAD)" -
```

Run the candidate without production volumes, credentials, or network before switching. The release smoke harness must use disposable SQLite state and verify startup, signup/login/logout, session revocation, CSRF, regular/admin access, per-user metrics ownership, deterministic listings, grouped aggregates or safe clarification, confidence differences, and Spider entity matching. A startup-only minimum is:

```bash
sudo -n docker run --rm --network none --memory 512m \
  -e SQL_COPILOT_DISABLE_RUNTIME_SECRETS=1 -e LLM_PROVIDER=local \
  -e SQL_COPILOT_REMOTE_LLM=0 \
  -e SQL_COPILOT_RUNTIME_DIR=/tmp/deploy-validation \
  oracle-flask_api:candidate \
  python -c 'from backend.app import app; assert app.test_client().get("/health").status_code==200'
```

Back up SQLite through its online backup API while the old service is running. Copying only a live `.sqlite` file can omit WAL data. This command writes the snapshot to a protected directory on the existing persistent runtime volume:

```bash
sudo -n docker exec -i oracle-flask_api-1 python - <<'PY'
import os, sqlite3
from datetime import datetime, timezone
from pathlib import Path
source = Path(os.environ['SQL_COPILOT_SQLITE_DIR'])
target_root = Path('/app/.runtime/backups') / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
target_root.mkdir(parents=True, mode=0o700)
count = 0
for path in source.rglob('*'):
    if not path.is_file() or path.suffix not in {'.db', '.sqlite', '.sqlite3'}:
        continue
    target = target_root / path.relative_to(source)
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect('file:' + path.as_posix() + '?mode=ro', uri=True) as live:
        with sqlite3.connect(target) as backup:
            live.backup(backup)
    count += 1
assert count, 'No SQLite databases found'
print('SQLite databases backed up:', count)
PY
```

These same-volume snapshots protect against a failed application update; maintain a separately managed backup for VM/volume loss. Preserve `.env.production`, private metadata and runtime secret files. Never commit or print their contents.

Switch only the API service, retain monitoring services, and wait for readiness:

```bash
sudo -n docker image tag oracle-flask_api:candidate oracle-flask_api:latest
sudo -n docker compose -f deployment/oracle/compose.yml up -d --no-deps --no-build flask_api
curl -fsS --retry 20 --retry-all-errors --retry-delay 3 --max-time 10 http://127.0.0.1:8000/health
```

On the small VM, cold startup can produce temporary connection resets or empty replies. Retry readiness and inspect service status if it never becomes healthy. Long builds should run in a logged `nohup` job or durable terminal session so workstation disconnects do not interrupt deployment.

Publish the already validated frontend from Windows:

```powershell
cd D:\Projects\EnterpriseSQLCopilot\frontend
npx opennextjs-cloudflare build --dangerouslyUseUnsupportedNextVersion
npx opennextjs-cloudflare deploy
```

Keep the existing `API_ORIGIN` secret. Reauthorize Wrangler only if its session has expired. Deploy `deployment/cloudflare-pages-proxy` separately only when the proxy itself changes.

After both deployments, confirm `/health` through Oracle, Worker and Pages. Anonymous `/auth/me`, `/metrics`, and `/admin/private-schema` must return 401. Anonymous `/dashboard` must redirect to login. Compare `/BUILD_ID` on both frontend URLs with `frontend/.next/BUILD_ID`, and confirm that the running container image ID equals the tested image. See [release notes](release_notes.md) for the current check results.

## Roll back the Oracle API

The saved image restores application code without rebuilding or rewriting Git history:

```bash
cd /opt/sql-copilot
sudo -n docker image tag oracle-flask_api:before-release oracle-flask_api:latest
sudo -n docker compose -f deployment/oracle/compose.yml up -d --no-deps --no-build flask_api
curl -fsS --retry 20 --retry-all-errors --retry-delay 3 http://127.0.0.1:8000/health
```

Keep the matching image tag/revision in the release record. If a release introduces incompatible data migrations, verify schema compatibility before a code-only rollback and plan a controlled data restore separately. Use the previous Cloudflare Worker deployment/version for a frontend rollback, then rerun public checks.

## Restore SSH access after losing a laptop key

The private key cannot be recovered from its public key or downloaded from the VM. Generate a new pair locally, protect the private file and retain a secure backup:

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\oracle-sql-copilot"
```

Use an existing authorized administrator/recovery channel to append the new `.pub` line to the intended Linux user's `~/.ssh/authorized_keys`. Preserve existing keys, set directory mode 700 and file mode 600 with the user's ownership, and confirm a fresh SSH session before removing obsolete access.

OCI instance details expose the serial console under the instance console-connection area (the OS Management tab in the console used for this deployment). Launch Cloud Shell connection attaches a serial terminal; it does not bypass the guest operating-system login. Use OCI's recovery procedure for the actual Ubuntu image if no OS login is available. Temporary recovery boot parameters must not become the normal production boot configuration. A working SSH session is the normal deployment channel.

## Troubleshooting commands

### SSH rejects the private key

```powershell
icacls $key
icacls $key /inheritance:r
icacls $key /grant:r "${me}:(R)"
```

Remove any additional group named by the SSH error.

### Flask is not healthy

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml ps
sudo docker compose -f compose.yml logs --tail=200 flask_api
curl -v http://127.0.0.1:8000/health
```

### HTTPS cannot connect

```bash
sudo systemctl status caddy --no-pager
sudo journalctl -u caddy --no-pager -n 100
sudo ss -lntp | grep -E ':80|:443|:8000'
sudo iptables -S INPUT
```

Also confirm the Oracle security list, public IP, internet gateway, and route table.

### Cloudflare reports that the production API is not configured

```powershell
cd D:\Projects\EnterpriseSQLCopilot\frontend
npx wrangler secret list
"https://api.130-210-26-151.nip.io" | npx wrangler secret put API_ORIGIN
npx opennextjs-cloudflare deploy
```

### The browser reports a CORS or login-cookie error

Confirm the exact Worker URL in both backend variables, then restart Flask.

```dotenv
FRONTEND_ORIGIN=https://sql-copilot-frontend.singhshasank50.workers.dev
FRONTEND_ORIGINS=https://sql-copilot-frontend.singhshasank50.workers.dev
AUTH_COOKIE_SECURE=1
```

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml up -d --force-recreate flask_api
```

### The NVIDIA provider is unavailable

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml logs --tail=200 flask_api
grep -E '^(SQL_COPILOT_|LLM_)' .env.production
curl -fsS http://127.0.0.1:8000/health
```

Do not print or paste the value of `NVIDIA_API_KEY` into logs, screenshots, tickets, or chat messages.

### The VM runs out of memory

```bash
free -h
swapon --show
sudo docker stats --no-stream
```

Confirm that swap is active. On a 1 GB VM, stop optional observability services while rebuilding the API if memory remains insufficient.

```bash
cd /opt/sql-copilot/deployment/oracle
sudo docker compose -f compose.yml stop prometheus grafana
```

## Production security checklist

- Keep `.env.production`, `runtime/secrets/admin.env`, private schema files, SSH keys, and API keys out of Git.
- Keep Flask, Grafana, and Prometheus bound to `127.0.0.1` or the private Docker network.
- Permit only ports `22`, `80`, and `443` through Oracle networking and the VM firewall.
- Restrict SSH ingress to the administrator workstation IP when possible.
- Use HTTPS for `API_ORIGIN`; the Worker rejects a non-HTTPS origin.
- Keep `AUTH_COOKIE_SECURE=1` in production.
- Keep `LANGSMITH_REDACT_CONTENT=true` unless an approved policy allows prompt and SQL content in external traces.
- Rotate the NVIDIA, JWT, administrator, Grafana, and LangSmith credentials after any suspected exposure.
- Back up `/opt/sql-copilot/deployment/oracle/runtime` before replacing the VM or its boot volume.
- Test `/health`, login, SQL generation, dashboard activity, and role isolation after every deployment.
