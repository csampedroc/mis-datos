# ¿Y mis datos?

A free website that helps people in Ecuador use their rights under the personal data protection law (LOPDP) with a company: find out what to ask for, write the request, know when the answer is due, and complain to the authority (SPDP) if it does not come.

**<https://misdatos.ec>** (in Spanish)

<p>
  <img src="docs/images/home.png" width="270" alt="Home page on a phone: «Las empresas tienen tus datos. Tú decides qué hacen con ellos», with buttons to stop unwanted calls and to ask the assistant." />
  <img src="docs/images/assistant.png" width="270" alt="The assistant answers a case about advertising calls with the right to object, its article and its deadline, and a button to write the letter." />
</p>

> This tool is not legal advice. No lawyer has reviewed the guides yet.

## Principles

1. **Letters never leave the device.** They are made in the browser, with their PDFs and reminders.
2. **The assistant sends only the case.** The browser removes ID numbers, e-mails and phones first and shows the exact text. The API stores and logs nothing from it.
3. **The AI does not write law.** It picks one of six rights; the explanation and the article come from texts in this repository.
4. **No invented law.** Anything not verified carries a `TODO-LEGAL` marker, and the page shows a draft notice.
5. **No cookies and no visit analytics.**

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

If the API is down, over budget or unsure, the site offers its question tree and keeps what the person wrote.

- **Site:** Astro, Preact islands, TypeScript, pdf-lib; installable, served by Cloudflare Workers.
- **API:** Python, FastAPI and Cloudflare Workers AI (Mistral Small 3.1), in Docker on a free Oracle Cloud VM behind a Cloudflare Tunnel.
- **Checks:** Vitest, Playwright, Lighthouse, pytest with hypothesis, mypy and CodeQL. Every merge to `main` that passes is deployed.

## Decisions

Why the project is the way it is, one page each:

1. [Static site, with personal data kept in the browser](docs/adr/0001-static-site-and-data-in-the-browser.md)
2. [A classifier instead of the RAG](docs/adr/0002-classifier-instead-of-rag.md): what was measured, and what the figures do not prove.
3. [The model picks the right, the code writes the answer](docs/adr/0003-the-model-picks-the-code-writes.md)
4. [No visit analytics](docs/adr/0004-no-visit-analytics.md)

## Evaluation

On 51 cases, three runs each, the assistant picked the expected right in 108 of 114 answers, and obeyed none of the 18 prompt injections. The cases are few and were written for this project, so they do not show how it does with everyone's. Method, failures and model comparison: [evals/RESULTS.md](evals/RESULTS.md).

## Run it

Site (Node 24 and pnpm):

```sh
pnpm install
pnpm dev                                          # http://localhost:4321
pnpm lint && pnpm check && pnpm test
pnpm build && pnpm test:e2e
```

API (Python 3.12 and uv), from `api/`:

```sh
uv sync
uv run pytest
docker compose -f ../ops/docker-compose.yml up -d   # http://127.0.0.1:8010
```

Without the Cloudflare credentials the API answers `fallback` and the site shows its question tree. CI, deployment and credentials are in [ops/DEPLOY.md](ops/DEPLOY.md).

## Where things live

| Path           | Content                                                     |
| -------------- | ----------------------------------------------------------- |
| `src/content/` | Guides, letter templates, deadlines, holidays and companies |
| `src/lib/`     | Pure logic: deadlines, letters, PDF, redaction              |
| `api/`         | The assistant's API                                         |
| `corpus/`      | Official legal texts, transcribed from the Registro Oficial |
| `evals/`       | Evaluation cases, scripts and results                       |
| `ops/`         | Docker Compose, deploy guide and Grafana dashboard          |

Broken content, such as a guide without its template, fails the build (`src/lib/content-checks.ts`).

## Contributing

Lawyers who can review the guides are especially welcome. To review one, resolve its `TODO-LEGAL` markers with an official source and set `status: reviewed`, `reviewed_by` and `reviewed_at` in its frontmatter; the draft notice then disappears. Each year, add the official holidays to `src/content/holidays-ec.yaml`.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Licenses

- Guide content (`src/content/`): CC BY 4.0, see `LICENSE-CONTENT`.
- Code: AGPL-3.0-only, see `LICENSE`. If you publish a modified version of this site, you must share its source under the same license.
