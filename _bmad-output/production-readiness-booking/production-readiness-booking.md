---
title: "Booking readiness"
template: production-readiness
version: 1.0.0
category: risk-and-ops
status: draft
created: 2026-12-13
updated: 2026-12-13
sources:
  - booking.js
  - worker/src/index.ts
  - worker/src/time.ts
  - wrangler.jsonc
  - migrations/0001_init.sql
  - migrations/0002_claim.sql
  - migrations/0003_service.sql
  - migrations/0004_windows.sql
---

# Booking readiness

## Table of Contents

- [Summary](#summary)
- [Service and criticality](#service-and-criticality)
- [Dependency and failure modes](#dependency-and-failure-modes)
- [Capacity and scaling limits](#capacity-and-scaling-limits)
- [Observability and alerting](#observability-and-alerting)
- [Recovery and security hygiene](#recovery-and-security-hygiene)
- [Launch blockers and verdict](#launch-blockers-and-verdict)

## Summary

**Conditional Go.** The booking API is live and answers `{"slots":[]}` with CORS for `https://www.ethangiri.com`. The pages on GitHub Pages still call their own host until `booking.js` with the Worker origin is published. No hours exist until someone opens a stretch in the availability page.

The booking design in the Worker is sound: one shared hour pool, a 30-minute travel gap, a claim so two people cannot take the same hour, a two-lesson cap per email, and a person check before a hold. That design is not reachable from the site that is live.

Top gaps:

1. **Host split.** Pages are on GitHub Pages. The API exists only when the Worker is the origin. `TUTORING_API` in `booking.js` is empty, so the browser calls the same host and gets HTML, not slots.
2. **Committed database id is a placeholder.** `wrangler.jsonc` binds D1 as `00000000-0000-0000-0000-000000000000`. A real production database is not in this repo.
3. **No notice to Ethan.** A successful hold is a `console.log` and a row in D1. The page tells the family Ethan will follow up by email. Nothing sends that mail.

No SLO, load test, backup drill, or on-call owner was in the repo. Those checks stay unverified. [ASSUMPTION: this is a family tutoring page, not a high-traffic service. The bar is one parent holding one future hour.]

## Service and criticality

The boundary is the tutoring calendar: clarinet and math share one list of hours. A family picks an open hour on `lessons.html` or `math.html`. Ethan opens stretches and cancels holds on `admin.html`. The Worker in `worker/src/index.ts` is the only writer. D1 is the only store.

Blast radius of a missed hold: one family does not get the hour, and Ethan may not know they tried. Blast radius of a bad hold: two families believe they have the same hour, or a stretch overlaps the 30-minute travel gap. There is no agreed availability number in the repo. The practical bar is: the live page shows open hours, and a completed form holds exactly one of them.

On-call is unset. No name in the repo owns deploy or a failed booking.

## Dependency and failure modes

```mermaid
flowchart LR
  parent[Parent browser] --> pages[GitHub Pages]
  pages -->|old pages, no calendar| missing[No booking script]
  preview[workers.dev pages] --> worker[Worker API]
  worker --> d1[D1 tutoring]
  worker --> turnstile[Turnstile siteverify]
```

| Mode | Status | Evidence / behavior | Action |
|---|---|---|---|
| Live page cannot reach the API | gap | GitHub Pages still has no `/api`. The Worker at `https://ethangiri-tutoring.corelogicllc.workers.dev/api/slots` returned 200 JSON and `access-control-allow-origin: https://www.ethangiri.com`. Nameservers for the domain are at the registrar, pointed at GitHub Pages, so the site was not moved onto the Worker. | Publish `booking.js` with `TUTORING_API` set to that Worker origin. |
| Worker not the origin | gap | `wrangler.jsonc` sets `assets.directory` to `.` and `run_worker_first` to `/api/*`. That rule applies only when the Worker serves the files. | Same as the row above. |
| Placeholder D1 id | pass | Remote D1 `tutoring` is bound, and migrations `0001` through `0004` applied. | None. |
| Empty admin password in config | pass | `ADMIN_PASSWORD` is a Worker secret, not a committed value. | None. |
| Turnstile secret missing | pass | `TURNSTILE_SECRET` is set on the Worker. A real hold from the live page is still unverified. | Book one test hour after the script is on the public site. |
| Two people take one hour | pass | The hold is an `UPDATE` that matches `status = 'open'` plus a `claim_token`, then an insert that requires that token. A second writer does not match. | None in the code. Not drilled on a live database. |
| Email holds a third upcoming hour | pass | The cap of 2 is inside the same update, then checked again. Extra holds are deleted and the slot reopened. | None in the code. |
| Stretch overlaps travel time | pass | New windows reject slots within one lesson plus 30 minutes of an existing slot. A booked neighbor blocks a hold the same way. | None. |
| Turnstile timeout or non-200 | pass | `AbortSignal.timeout(10_000)`. A failed check returns 403 and does not write a booking. | None. |
| API down or HTML error page | pass | `booking.js` shows the email and phone fallback when the response is not JSON or not OK. | None. The live 404 takes this path. |
| No email after a hold | pass | `createBooking` logs `booking_created` and does not send mail. The confirmation now says Ethan sees the hold on the availability page. | None. |
| Login guessing | unverified | Login compares a SHA-256 of the password. There is no rate limit. | Acceptable at this scale if the password is long. Not tested. |
| D1 restore | unverified | No backup or restore drill is in the repo. | Export or snapshot D1 before relying on it. |
| Load, retry storms, zone loss | n/a | One family at a time. No queue, cache, or multi-region write. | Do not add that machinery. |

## Capacity and scaling limits

No load test is in the repo. Expected traffic is a handful of families a week. [ASSUMPTION: peak is a few form posts in an evening, not a spike that needs shedding.]

The first limit that matters is not CPU. It is publishing the page script, then opening hours. The Worker itself has a 4 KB body cap, a 10 second Turnstile timeout, and a week query of at most 14 days.

## Observability and alerting

`observability.enabled` is true in `wrangler.jsonc`, with `head_sampling_rate` 1. The Worker logs `booking_created`, `booking_cancelled`, and `error` as JSON. There is no alert, dashboard link, or runbook in the repo. A failed booking on the live site is visible only as the fallback sentence on the page. Ethan is not paged.

## Recovery and security hygiene

Rollback of the pages is a GitHub Pages deploy. The Worker version `ae47210d-cff2-4956-b158-8e5f34d3ec6c` is the one serving `ethangiri-tutoring.corelogicllc.workers.dev`. A rollback of that Worker has not been drilled.

The admin token is an HMAC of an expiry, keyed by the admin password, valid for 7 days, kept in `sessionStorage`. Cancelling a hold deletes the booking and sets the slot back to `open`. Deleting a stretch is refused while any slot in it is booked.

`ADMIN_PASSWORD` and `TURNSTILE_SECRET` are Worker secrets, not committed values. The Turnstile site key is public in `wrangler.jsonc`, which is normal for a site key. The D1 id in git is the remote database `tutoring`.

A restore of bookings has not been run. Treat recovery as unverified until someone exports D1 and reads a booking back.

## Launch blockers and verdict

| Finding | Severity | Launch blocker? | Owner | Mitigation / acceptance |
|---|---|---|---|---|
| GitHub Pages still serves the old page script | High | Yes | Unset | Publish `booking.js` so the live site calls the Worker. |
| No open hours yet | Medium | Yes, for a real booking | Unset | Open a stretch on the availability page. |
| A real hold through Turnstile is untested | Medium | No | Unset | Book one test hour after the script is published. |
| No backup drill | Medium | No | Unset | Acceptable until the first real hold, then export D1. |

**Verdict: Conditional Go.** The API, database, secrets, and hour-claim design are in place. Reservations on `www.ethangiri.com` start after the page script is published and a stretch of free time is opened. The domain stays on GitHub Pages.
