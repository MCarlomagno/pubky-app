# ADR 0030: Arena Public Support Boundary

## Status

Accepted for the Arena fork — 2026-11-10, as part of the requested security fixes.

## Context

Support requests contain a public key, display name or claimant email, but no proof of ownership.
Using those fields to find Chatwoot contacts lets callers impersonate existing contacts.
The public routes also permit unlimited requests, and a process-local counter cannot enforce
a limit across serverless instances.

## Decision

Create a fresh anonymous Chatwoot contact for every feedback, report and copyright submission.
Mark messages as unverified; retain copyright claimant details in the message for manual review.
Do not use caller-supplied identity fields to select a contact.

Apply shared Postgres counters at the HTTP boundary using the existing Arena awards database
and pool. All three routes share limits of 5 requests per client and 60 total per 15-minute window.
Trust client IP headers only behind Vercel's documented ingress. Other hosts share one fallback
client bucket. Reject cross-site browser submissions, limit streamed bodies to 32 KiB and
10 seconds, and fail closed when production storage is absent or unavailable.

## Consequences

- Arbitrary callers cannot append conversations to an existing user's contact.
- Support agents must verify identity separately; anonymous contacts do not provide a verified
  reply address. Copyright contact details remain available for manual follow-up.
- Production support now depends on the existing Postgres connection. No award or client Dexie
  schema changes are required; an additive support-counter table is created automatically.
- Shared networks can reach the client limit, and the global cap can temporarily limit all
  submissions. These are application limits, not a substitute for ingress traffic protection.
- Local development retains an in-memory fallback. Production requires durable counters.

## Alternatives Considered

Signed requests would allow authenticated attribution, but require a challenge protocol and
client signing integration. They can replace anonymous attribution when implemented end to end.
Publishing support content to a public homeserver would expose private reports and was rejected.
Process-local counters were rejected because independent instances would each grant a fresh quota.

See [Arena security hardening](../arena-security.md) for deployment and validation details.
