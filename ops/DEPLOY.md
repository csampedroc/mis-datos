# Deploy

The site runs on Cloudflare Workers as static assets. The API and `cloudflared` run with Docker Compose on an Oracle Cloud Always Free ARM64 VM. The VM opens no inbound ports: the tunnel connects out to Cloudflare.

## Cloudflare

1. The `misdatos.ec` zone is Active in the project account.
2. Zero Trust → Networks → Tunnels: create a tunnel named `misdatosec` (connector: Docker) and copy its token.
3. In the tunnel, add a route (published application) `api.misdatos.ec` → service URL `http://api:8000`.
4. The site is the Worker `misdatos` described in `wrangler.jsonc`, on the account subdomain `misdatosec.workers.dev`. Create it once from a local build: `pnpm build && npx wrangler deploy`. Then:
   - give the repository the secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (Account: Workers Scripts: Edit only). The CI workflow deploys `main` with `wrangler deploy` and uploads each PR as a version with the preview alias `pr-<number>`, served at `https://pr-<number>-misdatos.misdatosec.workers.dev`, which `MISDATOS_PREVIEW_ORIGIN_PATTERN` allows;
   - in the Worker, Settings → Domains & Routes: add the custom domains `misdatos.ec` and `www.misdatos.ec`;
   - in the zone, Rules → Redirect Rules: redirect `www.misdatos.ec/*` to `https://misdatos.ec/${1}` with 301, keeping the query string.
5. The Workers AI token keeps only the Workers AI scope.

## VM

1. Create an Ampere A1 instance (2 OCPU, 12 GB, Ubuntu ARM64; anything up to 4 OCPU and 24 GB stays in Always Free) and keep only SSH open in its security list.
2. Install Docker Engine with the Compose plugin and add the deploy user to the `docker` group.
3. Copy `ops/docker-compose.yml`, `ops/docker-compose.prod.yml` and the `ops/alloy/` folder to `~/misdatos/`, and write `~/misdatos/.env` (mode 600):

   ```
   CLOUDFLARE_ACCOUNT_ID=...
   CLOUDFLARE_API_TOKEN=...
   TUNNEL_TOKEN=...
   ```

4. Start the stack:

   ```
   cd ~/misdatos
   docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
   ```

   Every service drops all Linux capabilities, cannot gain privileges, runs on a read-only filesystem with `tmpfs` where it writes, and has a memory and process limit. Alloy runs as its own `alloy` user (uid 473), so its `tmpfs` belongs to that uid. A service that fails with `Read-only file system` or `Permission denied` after an image upgrade needs that path added to its `tmpfs`.

5. Ubuntu installs updates every day, but a new kernel waits for a reboot. Create `/etc/apt/apt.conf.d/52misdatos-auto-reboot`, so the VM reboots at 08:00 UTC (03:00 in Ecuador) only when an update requires it:

   ```
   Unattended-Upgrade::Automatic-Reboot "true";
   Unattended-Upgrade::Automatic-Reboot-Time "08:00";
   ```

   The containers start again on their own; a reboot takes the API down for about a minute.

## CI

`main` requires two checks, `ci` and `api`.

- `.github/workflows/ci.yml` (site) runs lint, types, unit tests, build and Playwright on every PR and on `main`, and Lighthouse on PRs only. A PR that only changes `api/`, `corpus/`, `evals/` or `ops/` skips them all, and `ci` still reports the result. It then deploys the site.
- `.github/workflows/api.yml` runs the API checks on every PR. On `main` it runs only when `api/`, `corpus/`, `evals/`, `ops/`, the rights guides or the workflow itself change, and a pass triggers the API deploy.
- The `site` job runs inside the `mcr.microsoft.com/playwright` image, whose tag must match `@playwright/test` in `package.json`: bump both together.
- Dependabot opens its PRs once a month.

## GitHub

`.github/workflows/deploy.yml` runs after the API workflow passes on `main`, or by hand. It pushes the `linux/amd64` and `linux/arm64` image to `ghcr.io/<owner>/misdatos-api`, copies the compose files to the VM, restarts the stack and removes the Docker images the VM no longer uses. Every published image stays in GHCR, tagged with its commit SHA.

1. After the first push, make the `misdatos-api` package public, so the VM pulls it without credentials.
2. Create the environment `production` with these secrets:
   - `DEPLOY_HOST`: the VM's public IP.
   - `DEPLOY_USER`: the deploy user.
   - `DEPLOY_SSH_KEY`: a private ed25519 key used only for deploys; its public key goes in the deploy user's `authorized_keys`.
   - `DEPLOY_KNOWN_HOSTS`: the output of `ssh-keyscan <host>`.

## Metrics

Grafana Alloy (the `alloy` service, profile `metrics`) scrapes `api:8000/metrics` inside the Docker network and pushes the series to Grafana Cloud. It opens no port, and the metric labels are closed lists, so no case content leaves the VM.

1. Create a free Grafana Cloud stack. In its Prometheus details, copy the remote write URL and the username (a number).
2. Create an access policy token with the `metrics:write` scope only.
3. Add to `~/misdatos/.env`:

   ```
   COMPOSE_PROFILES=metrics
   GRAFANA_CLOUD_PROMETHEUS_URL=...
   GRAFANA_CLOUD_PROMETHEUS_USER=...
   GRAFANA_CLOUD_TOKEN=...
   ```

4. Run the deploy workflow by hand, so the VM reads the new variables.
5. In Grafana Cloud, Dashboards → Import: upload `ops/grafana/misdatos-triage.json` and pick the stack's Prometheus data source.

A VM without `COMPOSE_PROFILES=metrics` never starts Alloy. Removing the variable later does not stop a running Alloy, because `--remove-orphans` keeps services that are still defined; stop it with `docker compose -f docker-compose.yml -f docker-compose.prod.yml rm -sf alloy`. The counters live in the API process, so they restart from zero on every deploy.

## Left over from the RAG

On a VM that ran the RAG, the first deploy without it removes the `postgres` and `index` containers (`--remove-orphans`) but keeps the volumes `misdatos_pgdata` and `misdatos_models`, and `POSTGRES_PASSWORD` in `.env`. Nothing uses them.

## Check

- `curl https://api.misdatos.ec/v1/ready` answers `{"status":"ready"}`.
- `curl https://api.misdatos.ec/metrics` is refused: metrics are answered only inside the Docker network.
- `/cuentame` on `https://misdatos.ec` gets an answer.
