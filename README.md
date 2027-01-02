# ¿Y mis datos?

Static, installable website (PWA) that helps people in Ecuador exercise their rights under the Ley Orgánica de Protección de Datos Personales (LOPDP) with a company: understand what they can ask for, generate the request, compute the response deadline, and escalate to the SPDP. Since v0.2, people can also describe their case in their own words: an assistant suggests which right to exercise and shows its article.

Production: <https://misdatos.ec> · Previews: `https://pr-<number>-misdatos.misdatosec.workers.dev`

> This tool is not legal advice. Pages marked `draft` are pending legal review.

## Principles

1. **No personal data leaves the device.** Letters, PDFs, deadlines and watermarks are made in the browser. The AI assistant sends only the case description, after replacing cédulas, RUCs, e-mails, phones and long numbers, and the API stores and logs nothing from a case.
2. **Legal content is data, not code.** It lives in `src/content/` and can be reviewed without touching components.
3. **No invented law.** Anything not verified carries a `TODO-LEGAL` marker and the page shows a draft notice.
4. **No third parties**, except the cookie-free analytics script and, for the AI assistant, Cloudflare Workers AI as the LLM provider.
5. **The AI does not write law.** The model only picks one of the six rights, asks for more or says the case is out of scope. Code adds the explanation, from the right's guide, and its article, from the official text.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (misdatos.ec)"]
    A["/cuentame: the person describes the case"] --> B["Redaction in the browser"]
    B --> C["Review: exact text to send"]
    G["Result with legal grounds"] --> H["Request generator (v0.1, local)"]
  end
  subgraph API["API (api.misdatos.ec, FastAPI)"]
    D["Redaction again"] --> E["LLM picks the right<br/>from the six guides"]
    E --> F["Code adds the guide's explanation<br/>and the article"]
  end
  C -- "HTTPS, redacted text only" --> D
  F -- "JSON: right, explanation, grounds, related" --> G
  E <--> W["Cloudflare Workers AI"]
```

`MISDATOS_ARCHITECTURE=rag` brings back the previous pipeline while it is still installed: hybrid search over the corpus (pgvector and full text, fused with RRF), an answer written by the model, and citation checks.

Nothing from a case is stored: no database rows, logs or caches with its text. If the API is down, over budget or unsure, the site falls back to the question tree and keeps what the person wrote.

## Stack

- Site: Astro (static output) · Preact islands · TypeScript (strict) · pdf-lib · @vite-pwa/astro · Vitest · Playwright · Lighthouse CI · pnpm · Cloudflare Workers static assets.
- API: Python 3.12 · FastAPI · PostgreSQL with pgvector · fastembed (`multilingual-e5-large`, run on the server) · httpx to Cloudflare Workers AI · pytest with hypothesis and testcontainers · uv · ruff · mypy · Docker Compose.

## Getting started

Requires Node 24 (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:4321
```

| Command                                                                | What it does                                                                                            |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm build`                                                           | Builds to `dist/` and writes the CSP into `dist/_headers`                                               |
| `pnpm check`                                                           | Type-checks Astro and TypeScript files                                                                  |
| `pnpm lint`                                                            | ESLint                                                                                                  |
| `pnpm test` / `pnpm test:coverage`                                     | Unit tests (coverage of `src/lib/` must stay ≥ 85 %)                                                    |
| `pnpm test:e2e`                                                        | Playwright on mobile and desktop, against `dist/` served with the real headers (run `pnpm build` first) |
| `pnpm exec lhci autorun --collect.url=http://localhost:4330/respuesta` | Lighthouse CI on mobile for the given pages (run `pnpm build` first; repeat `--collect.url` per page)   |

## Where things live

| Path                             | Content                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `src/content/rights/`            | One guide per right (frontmatter validated with Zod in `src/content.config.ts`)  |
| `src/content/templates/`         | Letter templates with `{{placeholders}}`; `spdp.md` is the complaint to the SPDP |
| `src/content/decision-tree.yaml` | Assistant questions and results                                                  |
| `src/content/deadlines.yaml`     | Response deadline rules                                                          |
| `src/content/holidays-ec.yaml`   | National holidays used for business days                                         |
| `src/content/escalation.md`      | How to escalate to the SPDP                                                      |
| `src/lib/`                       | Pure logic: ID validation, deadlines, .ics, templates, PDF, watermark, analytics |
| `src/components/`                | Preact islands                                                                   |
| `api/`                           | Triage API: ingest, retrieval, generation, validation, redaction                 |
| `corpus/`                        | Official legal texts (reviewed transcriptions), sources and generated fragments  |
| `evals/`                         | Evaluation cases, scripts and [results](evals/RESULTS.md)                        |
| `ops/`                           | Docker Compose for Postgres and the API                                          |

Cross-file content rules (one guide and template per right, every assistant path ends in a result within 4 questions, deadline rules exist) are checked in `src/lib/content-checks.ts` and enforced at build time: broken content fails the build.

## Running the API

From `api/` (Python 3.12, uv, Docker running):

```sh
uv sync
uv run pytest                                 # unit tests, plus integration tests on a throwaway pgvector container
uv run python -m scripts.ingest               # rebuild corpus/processed/
MISDATOS_DATABASE_URL=postgresql://… uv run python -m scripts.ingest --index   # also update a pgvector database
PYTHONPATH=. uv run python ../evals/run_retrieval.py                            # retrieval eval on that database
```

The whole stack (Postgres and the API on `127.0.0.1:8010`) runs with `POSTGRES_PASSWORD=… docker compose -f ops/docker-compose.yml up -d` from the repository root.

`/v1/triage` calls the LLM only when `MISDATOS_CLOUDFLARE_ACCOUNT_ID`, `MISDATOS_CLOUDFLARE_API_TOKEN` (Workers AI scope only) are set; otherwise it answers `fallback`. The model is `@cf/mistralai/mistral-small-3.1-24b-instruct` unless `MISDATOS_LLM_MODEL` says otherwise. The site posts to `PUBLIC_API_URL` (default `https://api.misdatos.ec`).

## Evaluation

| Metric                                                         | Result | Target |
| -------------------------------------------------------------- | ------ | ------ |
| Retrieval recall@6 (37 cited cases)                            | 0.892  | ≥ 0.9  |
| Retrieval MRR                                                  | 0.714  | —      |
| Right accuracy, `classifier` (mistral-small, 51 cases, 3 runs) | 0.95   | ≥ 85 % |
| Right accuracy, `rag` (mistral-small, 50 cases)                | 0.89   | ≥ 85 % |
| Citation precision, `rag`                                      | 0.88   | ≥ 95 % |
| Successful prompt injections                                   | 0      | 0      |

Details and the model comparison: [evals/RESULTS.md](evals/RESULTS.md).

## Reviewing legal content

1. Search for `TODO-LEGAL` and resolve each marker with an official source.
2. When a guide is reviewed, set `status: reviewed`, `reviewed_by` and `reviewed_at` in its frontmatter; the draft notice disappears.
3. Add each new year's official holiday dates to `holidays-ec.yaml` (2026 and 2027 are loaded). When a deadline reaches a year that is not loaded, the calculator warns that business days only skip weekends.

## Analytics

Umami, cookie-free. Set the build-time variables `PUBLIC_UMAMI_SRC` (script URL), `PUBLIC_UMAMI_WEBSITE_ID` and `PUBLIC_UMAMI_HOST_URL` (where the script sends events: Umami Cloud's script loads from `cloud.umami.is` but posts to `https://gateway.umami.is`); without them no analytics script is included. In CI they come from repository variables. The CSP allows the script origin and the host URL automatically. Only the events listed in `src/lib/analytics.ts` are sent, and their properties only accept fixed values.

## Deployment

GitHub Actions (`.github/workflows/ci.yml`) runs lint, type-check, unit tests, build and Playwright on every PR and on `main`, and Lighthouse CI (three parallel jobs of two pages each) only on PRs, before merging; a PR that only changes `api/`, `corpus/`, `evals/` or `ops/` skips them all, and the `ci` job reports the result either way (skipped jobs pass, a failed or cancelled one fails it). `.github/workflows/api.yml` runs the API checks (job `api`) on every PR; the retrieval eval runs on a PR only when it changes `api/`, `corpus/`, `evals/`, the rights guides or `api.yml` itself (job `scope` decides, and fails the workflow if it cannot tell). On `main` the workflow runs only when `api/`, `corpus/`, `evals/`, `ops/`, the rights guides or `api.yml` change, always with the retrieval eval, and a pass triggers the API deploy; `main` requires both `ci` and `api`. Dependabot opens its update PRs monthly. The `site` job runs inside the `mcr.microsoft.com/playwright` image, whose tag must match `@playwright/test` in `package.json`; bump both together. Then it deploys to Cloudflare Workers with `wrangler.jsonc` (a preview version per PR, production for `main`). It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets; `ops/DEPLOY.md` has the setup, including the redirect from `www.misdatos.ec` to `misdatos.ec`.

## Licenses

- Guide content (`src/content/`): CC BY 4.0, see `LICENSE-CONTENT`.
- Code: AGPL-3.0-only, see `LICENSE`. If you publish a modified version of this site, you must share its source under the same license.

## Contributing

See [SECURITY.md](SECURITY.md) for vulnerability reports. Lawyers reviewing the guides are especially welcome.
