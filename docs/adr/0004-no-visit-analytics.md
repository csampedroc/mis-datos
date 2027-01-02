# 4. No visit analytics

Status: accepted, 2027-01-01. Replaces the use of Umami Cloud.

## Context

The site used Umami Cloud, which works without cookies, to count visits and a closed list of events such as "letter created". Reviewing it, we found that it also kept region, city, screen and language, more than the privacy page said. A site about data rights should collect as little as possible, and visit numbers were not guiding any decision.

## Decision

Remove Umami and do not replace it. The privacy page now says what was collected and that the old records are still in Umami.

## Alternatives

- **Our own counters, or a self-hosted tool such as GoatCounter.** One more thing to maintain, for a site with little traffic.

## Consequences

- We do not know how many people visit the site or create a letter, so changes to it cannot be judged by usage.
- The use of the assistant is still visible: the API counts its answers by kind and right, without the case.
- The security policy lets a page connect only to the site and its API, and a test fails if it calls any other server.
