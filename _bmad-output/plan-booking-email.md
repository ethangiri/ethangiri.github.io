---
title: 'Email Ethan when a slot is held'
type: feature
ticket: ''
created: '2026-12-13'
status: built
baseline_revision: 'c77929a8558f2880463a1360e11260de34496463'
route: oneshot
route_source: pinned
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A hold that saves is only a database row and a `booking_created` log. Ethan is not emailed, so the hour can pass before he opens the availability page.

**Approach:** After the booking row commits, send one plain-text mail to Ethan's mailbox. The subject is the service plus the Phoenix date and time, with no child name. The body starts with "Held, not yet accepted by you." and then the lesson details, and Reply-To is the parent. The family still receives 201 if the mailer fails, and that failure is logged with the booking id. A hold from Ethan's own address prefixes the subject with TEST.

</frozen-after-approval>

## Implementation Notes

Cloudflare's Worker email binding is the send path: the repo has no mailer, the recipient belongs in a secret rather than git, and the From address has to be a domain onboarded for Email Sending rather than a workers.dev host. The send is scheduled after the commit so the 201 does not wait on it. One booking id, one mail, no retry loop.

`wrangler email sending list` returned no domains, so nothing is delivered until a domain is onboarded and `BOOKING_FROM_EMAIL` is set. The recipient is `BOOKING_NOTIFY_EMAIL` (local `.dev.vars` only; the real mailbox is not in git). The binding is `EMAIL` with `remote: true`. Subject is the service plus Phoenix weekday, date, and time. `TEST ` is prefixed when the parent address matches the notify secret. The body is plain text and starts with "Held, not yet accepted by you." A missing secret or a thrown send logs `{ event: "email_failed", bookingId }` only. Node loads the Worker in tests, so the Worker imports use `.ts` extensions and `tsconfig.json` allows them. The already-dirty `.gitignore` and `admin.html` edits were left unstaged.

## Plan Change Log

## Review Triage Log

## Verification

**Commands:**
- `npm test` -- expected: pass, including a hold that schedules one plain-text send and a failed send that still returns 201 and logs `email_failed` with the booking id
- `npm run check` -- expected: TypeScript passes

**Manual checks (if no CLI):**
- With Email Sending enabled for the From domain and the recipient secret set, hold one clarinet hour and one math hour and read both mails on a phone. The subject has no child name. Reply goes to the parent.
