# Security policy

¿Y mis datos? is built so that no personal data leaves the user's device. A report that shows otherwise is our highest priority.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private vulnerability reporting ("Security" tab → "Report a vulnerability") with:

- what you found and where (page, file, or request),
- steps to reproduce,
- the impact you expect.

We aim to acknowledge reports within 72 hours.

## In scope

- Any personal data (name, ID number, email, signature, ID image, letter text) sent over the network, stored on the device, or exposed to third parties.
- Bypasses of the Content-Security-Policy or the other headers in `public/_headers`.
- Any request from the site to a third party.
- Any part of a case sent to the triage API appearing in its logs, metrics, database rows, error messages, or another client's response.
- The API's `/metrics` endpoint answering through the Cloudflare tunnel.

## Safeguards in this repository

- `tests/e2e/leak.spec.ts` fills every tool with sentinel values and fails if any of them appears in a URL, header, or request body, or if the page calls any server other than the site and the triage API.
- `scripts/csp.mjs` writes a hash-based CSP after each build and fails the build on inline `style` attributes.
- `api/tests/test_triage.py::test_case_content_never_reaches_logs_metrics_or_error_bodies` sends a sentinel case and fails if it appears in a log line, a metric, or an error body.
