# ¿Y mis datos?

Static, installable website (PWA) that helps people in Ecuador exercise their rights under the Ley Orgánica de Protección de Datos Personales (LOPDP) with a company: understand what they can ask for, generate the request, compute the response deadline, and escalate to the SPDP.

Production: <https://misdatos.ec> · Preview: <https://misdatos.pages.dev>

> This tool is not legal advice. Pages marked `draft` are pending legal review.

## Principles

1. **No personal data leaves the device.** Everything is processed in the browser; nothing is stored.
2. **Legal content is data, not code.** It lives in `src/content/` and can be reviewed without touching components.
3. **No invented law.** Anything not verified carries a `TODO-LEGAL` marker and the page shows a draft notice.
4. **No third parties**, except the cookie-free analytics script.

## Stack

Astro (static output) · Preact islands · TypeScript (strict) · pdf-lib · @vite-pwa/astro · Vitest · Playwright · Lighthouse CI · pnpm · Cloudflare Pages.

## Getting started

Requires Node 24 (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:4321
```

| Command                            | What it does                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm build`                       | Builds to `dist/` and writes the CSP into `dist/_headers`                                               |
| `pnpm check`                       | Type-checks Astro and TypeScript files                                                                  |
| `pnpm lint`                        | ESLint                                                                                                  |
| `pnpm test` / `pnpm test:coverage` | Unit tests (coverage of `src/lib/` must stay ≥ 85 %)                                                    |
| `pnpm test:e2e`                    | Playwright on mobile and desktop, against `dist/` served with the real headers (run `pnpm build` first) |
| `pnpm exec lhci autorun`           | Lighthouse CI on mobile (run `pnpm build` first)                                                        |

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

Cross-file content rules (one guide and template per right, every assistant path ends in a result within 4 questions, deadline rules exist) are checked in `src/lib/content-checks.ts` and enforced at build time: broken content fails the build.

## Reviewing legal content

1. Search for `TODO-LEGAL` and resolve each marker with an official source.
2. When a guide is reviewed, set `status: reviewed`, `reviewed_by` and `reviewed_at` in its frontmatter; the draft notice disappears.
3. Add each new year's official holiday dates to `holidays-ec.yaml` (2026 and 2027 are loaded). When a deadline reaches a year that is not loaded, the calculator warns that business days only skip weekends.

## Analytics

Umami, cookie-free. Set the build-time variables `PUBLIC_UMAMI_SRC` (script URL) and `PUBLIC_UMAMI_WEBSITE_ID`; without them no analytics script is included. In CI they come from repository variables. The CSP allows the analytics origin automatically. Only the events listed in `src/lib/analytics.ts` are sent, and their properties only accept fixed values.

## Deployment

GitHub Actions (`.github/workflows/ci.yml`) runs lint, type-check, unit tests, build, Playwright and Lighthouse CI on every PR and on `main`, then deploys to Cloudflare Pages (preview for PRs, production for `main`). It needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and a Pages project named `misdatos`. `public/_redirects` sends `www.misdatos.ec` to `misdatos.ec`.

## Licenses

- Guide content (`src/content/`): CC BY 4.0, see `LICENSE-CONTENT`.
- Code: AGPL-3.0-only, see `LICENSE`. If you publish a modified version of this site, you must share its source under the same license.

## Contributing

See [SECURITY.md](SECURITY.md) for vulnerability reports. Lawyers reviewing the guides are especially welcome.
