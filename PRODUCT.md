# Product

## Platform

web

## Stack

Astro static site with Preact islands, TypeScript, self-hosted assets, deployed as Cloudflare Workers static assets. Strict CSP with hashed inline scripts and styles; no third-party requests from the page except `https://api.misdatos.ec`.

## Users

People in Ecuador whose personal data is being misused by a company: spam calls and WhatsApp messages, a photo published without consent, a wrong debt record, a CV kept after a rejected application. Primary: 25 to 45, mobile-first, used to banking and delivery apps. Secondary: older people, often helped by a younger relative who opens the site for them on the same phone.

## Product Purpose

Turn "¿Y mis datos?" (the question people ask when a company uses their data) into a concrete action: a request letter to the company under the LOPDP, a deadline to wait for, and a complaint to the SPDP if it goes unanswered.

## Positioning

Free, private, and on the person's side. It is not a law firm and not a government site: it is the tool a knowledgeable friend would hand you.

## Operating Context

Read on a phone, often in a hurry or annoyed, sometimes with a relative beside them. Connections can be slow; devices can be low-end.

## Capabilities and Constraints

- Letters are generated in the browser; form data never leaves the device.
- The `/cuentame` assistant sends only a redacted description and stores nothing.
- Legal text comes only from official sources; unverified content is marked as draft.
- No accounts, no tracking beyond privacy-preserving counts.

## Brand Commitments

- The name is the question: "¿Y mis datos?" is what a confused person says, and the page answers it.
- Voice in layers: combative only in the hook (headline, situations), close and plain everywhere else (tú, short sentences, no jargon), formal only in the legal evidence (articles, letters).
- Real situations in people's own words, including colloquial Ecuadorian Spanish, show the problem before any explanation.
- Ecuadorian warmth ("mijo", "tranqui") lives in the hook, the situations and short reassurances, a touch per screen, never in forms, errors, letters or legal text. "Mijo/mija" is used between friends and family, so it appears inside quotes, once per page at most. The site's own voice does not use "pana": it reads as forced.

## Evidence on Hand

- 50 synthetic eval cases plus 18 holdout cases (`evals/cases.yaml`, `evals/holdout.yaml`) written as people talk; they are the source for the situations on the home page.
- Screenshots of the current site and the approved mockup direction (1d) from the UX diagnosis.

## Product Principles

1. Show the problem, then the action, then the law.
2. One primary action per screen.
3. Warnings are necessary but never the first thing on the page.
4. Privacy is a feature to say out loud, not a footnote.

## Accessibility & Inclusion

WCAG 2.1 AA as the floor. Body text at least 18px, high contrast on every surface including glass panels, large touch targets, legible type for low vision (Atkinson Hyperlegible), reduced motion respected, everything usable with a keyboard and a screen reader. Spanish copy readable by someone of 60 without slowing down someone of 30.
