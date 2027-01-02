# 1. Static site, with personal data kept in the browser

Status: accepted, December 2026 (v0.1). Written down on 2027-01-01.

## Context

To write a request, a person types their name, ID number and e-mail, and may attach a picture of their ID. A site that helps people protect their data should not become one more place that stores it.

## Decision

- The site is static HTML. Letters, PDFs, deadlines and watermarks are made in the browser, and nothing typed in a letter is sent or saved, not even in `localStorage`.
- Only the AI assistant sends something: the description of the case. The browser replaces ID numbers, e-mails, phones and long numbers, and shows the exact text before sending it. The API redacts it again and neither stores nor logs it.
- If the API fails, the site offers its question tree, so the letter never depends on a server.

## Alternatives

- **Accounts, a database and e-mail reminders.** Left out of the first version: they would mean holding sensitive data. The reminder is a calendar file the person downloads.

## Consequences

- There is no case data on the server to leak, and hosting is free.
- Closing the tab loses the letter, and we cannot know how a case ended.
- Names are not detected automatically, so the page asks people not to write them.
- End-to-end tests type marked text and fail if it leaves the browser; API tests do the same with logs, metrics and error bodies.
