# misdatos

Civic tool to exercise personal data rights under Ecuador's LOPDP. Code standards live in the user's global preferences; this file holds only what is specific to this repo.

## Layout

- `/` — static site: Astro + Preact islands, content collections in `src/content/`, PDF generation with pdf-lib.
- `api/` — FastAPI triage API (v0.2): `app/corpus.py` (ingest), `app/rag/` (embeddings, index, retrieval).
- `corpus/` — `sources.yaml`, reviewed transcriptions in `text/`, generated `processed/`, `guides -> ../src/content/rights`.
- `odd/tasks/` — feature documents (gitignored); the v0.2 spec is `odd/tasks/misdatos-v0-2.spec.md`.

## Commands

- Site (Node 24 via nvm, pnpm): `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm test:e2e`, `pnpm build`.
- API (from `api/`): `uv run ruff check .`, `uv run ruff format .`, `uv run mypy app scripts tests`, `uv run pytest`.
- Corpus: `uv run python -m scripts.ingest` rebuilds `corpus/processed/`; add `--index` to update Postgres (`MISDATOS_DATABASE_URL`).
- Retrieval eval (from `api/`, after `--index`): `PYTHONPATH=. uv run python ../evals/run_retrieval.py` measures the original query only; `--rewrite` adds the LLM rewrite as the API does it (needs the Cloudflare variables, spends neurons); CI fails below recall@6 0.85 or when `min_similarity` (calibrated at 0.77 for e5-large) would skip the model for a cited case. `--index` drops and rebuilds the `chunks` table when its schema or embedding dimension changes.
- LLM: `/v1/triage` calls Workers AI only when `MISDATOS_CLOUDFLARE_ACCOUNT_ID`, `MISDATOS_CLOUDFLARE_API_TOKEN` (Workers AI scope only) are set; otherwise it answers `fallback`. Past the similarity gate, the model rewrites the query in the law's vocabulary and both searches are fused with RRF (`app/rag/rewrite.py`); a failed rewrite searches with the original only. A spent Workers AI daily allowance (HTTP 429, code 4006) answers `fallback` with reason `budget`. More than `MISDATOS_MAX_CONCURRENT_TRIAGE` (default 4) cases at once answer `fallback` with reason `busy` right away, so a burst never queues behind the model. The model defaults to `mistral-small-3.1-24b-instruct` (`MISDATOS_LLM_MODEL`); candidates must be Cloudflare-hosted with zero data retention. The budget uses the neurons Workers AI reports; `MISDATOS_NEURONS_PER_M_INPUT`/`_OUTPUT` (pricing table) are only the fallback.
- Architecture: `MISDATOS_ARCHITECTURE` picks how `/v1/triage` answers: `rag` (default, the RAG above), `rag-without-rewrite`, `fixed` (one call that always sees the context in `app/rag/fixed.py`), `fixed-short` (the same without the supporting articles) or `classifier` (the model returns only kind, right and options; the guide's summary and article are the answer). The last three need no database, embedding model or similarity gate. `run_e2e.py` reads the same variable.
- LLM eval (from `api/`, needs the Cloudflare variables and an indexed database): `PYTHONPATH=. uv run python ../evals/run_e2e.py --model <id>`; it spends neurons (about 3 500 for 50 cases with mistral-small) and exits non-zero if a prompt injection succeeds; `OFF-TARGET` lines list grounds outside the expected articles, guide and accepted context (`evals/README.md` defines grounds, related and every metric). Both evals take `--cases ../evals/holdout.yaml`, cases written after the query rewrite was designed, to check a change against cases it was not tuned on.
- Site ↔ API: `PUBLIC_API_URL` (default `https://api.misdatos.ec`, in `src/lib/api-url.ts`) sets where `/cuentame` posts and the CSP `connect-src`; the API allows CORS only from `MISDATOS_SITE_ORIGIN` and `MISDATOS_PREVIEW_ORIGIN_PATTERN` (Workers preview URLs `pr-<number>-misdatos.misdatosec.workers.dev`). E2E mocks the API with Playwright routes.
- Company check: `.github/workflows/verify-companies.yml` runs `node scripts/verify-companies.ts src/content/companies` every Monday (or by hand from Actions); each company whose sources fail or no longer show its email gets one open issue «Revisar contacto de …», updated on later runs. It never edits the YAML, and PDF sources are only checked for a response. Locally it needs `GITHUB_API_URL`, `GITHUB_REPOSITORY` and `GITHUB_TOKEN`; point `GITHUB_API_URL` at a fake server to try it without opening issues.
- Metrics: Prometheus at `/metrics`, answered only without `CF-Connecting-IP` (inside the Docker network, never through the tunnel); labels are closed lists, never case content. In production Grafana Alloy (Compose profile `metrics`) pushes them to Grafana Cloud, where the dashboard `ops/grafana/misdatos-triage.json` is imported (`ops/DEPLOY.md`, Metrics).
- Docker: the API image is built with the named contexts `corpus` and `rights` (`--build-context corpus=../corpus --build-context rights=../src/content/rights` from `api/`); in Compose a one-shot `index` service runs the ingest before `api`, and the embedding model lives in the `models` volume.
- Deploy: `ops/DEPLOY.md`. Production adds `ops/docker-compose.prod.yml` (GHCR image, `cloudflared`, no published ports); `.github/workflows/deploy.yml` pushes the image and restarts the VM stack after the API workflow passes on `main`.
- Local ports: 8000 belongs to another project; the API publishes `127.0.0.1:8010`, E2E serves on 4329.

## Domain rules

- Never write law. Use only official texts the user provides; anything unverified is a `TODO-LEGAL` marker.
- The API stores and logs nothing from a user's case: no database rows, logs, traces, or error messages with case content.
- No LangChain, LlamaIndex, or similar orchestration frameworks; no DeepSeek API.
- Ask before adding a dependency outside the spec's stack list (§4).
- Remote work (GitHub, Cloudflare, DNS, Oracle VM, SSH, GHCR) needs explicit authorization each time.

## Workflow

- Propose every commit (message and files) and wait for approval.
- After each task, update the tutor doc "¿Y mis datos? explicado desde cero" (https://claude.ai/artifact/PM2qcYFCyuTfae8gR63fZs) where the task changed what it describes.
