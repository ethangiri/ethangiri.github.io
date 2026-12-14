---
title: 'Move ethangiri.com onto the tutoring Worker'
type: feature
ticket: ''
created: 2026-12-13
status: built
baseline_revision: 065cab8db4497df9c291121e246b24bd2ff712c8
route: oneshot
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/migration-plan-github-pages/migration-plan-github-pages.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `www.ethangiri.com` is still GitHub Pages. The Worker `ethangiri-tutoring` already serves `/api/*` and is configured to serve the site files, but its last deploy (2026-12-13T21:38:36Z) predates `main` at `065cab8db4497df9c291121e246b24bd2ff712c8`.

**Approach:** Deploy that `main` revision to the existing Worker. Leave DNS, the Namecheap mail records, and `booking.js` API host unchanged. Success is `workers.dev` serving this revision’s pages and a live `/api/slots` JSON response.

</frozen-after-approval>

## Implementation Notes

Oneshot because this slice does not edit source. `wrangler.jsonc` has no `routes` yet. A `custom_domain` route before the Cloudflare zone is active makes `wrangler deploy` fail, so that edit waits. The OAuth token can deploy Workers and can read zones. Public Pages stay on GitHub until a later DNS cut.

Deployed `ethangiri-tutoring` version `e2997615-93aa-4cfd-b110-cda33807942a` from `065cab8db4497df9c291121e246b24bd2ff712c8`. Wrangler read 3124 asset files and uploaded no asset changes. DNS was not changed.

Measured on `workers.dev` after that deploy: `booking.js` hash equals git and the body contains `bookToggle` and `OPEN_DAYS`. `GET /booking.css` is 8130 bytes, `GET /look.css` is 4265, `GET /nav.css` is 3515, `GET /images/clarinet.jpg` is 296726, each matching the file in `main`. `GET /` is 200 `text/html`. `GET /index.html` is 307 to `/`. `GET /lessons.html` is 307 to `/lessons`, `GET /math.html` to `/math`, `GET /admin.html` to `/admin`, and each target is 200 `text/html`. `GET /nav.js` is 404. `GET /api/slots?from=2026-12-13&to=2026-12-27` is 200 and the JSON `slots` array has length 4. `HEAD` on that path is 404 because the route accepts GET only. `GET /.dev.vars` and `GET /node_modules/wrangler/package.json` are 404.

## Plan Change Log

## Review Triage Log

Quick review, 2026-12-13. Six findings.

- Page checks were unrecorded. Verdict: medium. Evidence: after deploy, `GET /` is 200 `text/html`, the `.html` paths 307 to extensionless URLs that return 200 `text/html`, and the CSS and JPEG byte sizes match `main`. Recorded above. The migration plan's workers.dev HTML row now matches that 307.
- The slots command dropped the body. Verdict: low. Evidence: `GET /api/slots?from=2026-12-13&to=2026-12-27` returns a `slots` array of length 4. Recorded above.
- Phase 2 did not require the MX and SPF rows before the nameserver change. Verdict: medium. Patched the phase 2 parity cell and the phase 3 entry gate.
- Phase 2 did not require the four GitHub A addresses to be absent. Verdict: medium. Patched that parity cell.
- Phase 3 abort said `dns1` without the registrar host. Verdict: high. Patched both nameservers to `dns1.registrar-servers.com` and `dns2.registrar-servers.com`.
- Phase 4 did not name a redirect that returns 301. Verdict: medium. Patched the action to a Redirect Rule on hostname `ethangiri.com`. The proxied `192.0.2.0` record does not redirect by itself.

## Verification

**Commands:**
- `curl -sI https://ethangiri-tutoring.corelogicllc.workers.dev/booking.js` -- expected: HTTP 200
- `curl -s https://ethangiri-tutoring.corelogicllc.workers.dev/booking.js | git hash-object --stdin` -- expected: same hash as `git hash-object booking.js`
- `curl -sI https://ethangiri-tutoring.corelogicllc.workers.dev/nav.js` -- expected: HTTP 404
- `curl -s -o /dev/null -w "%{http_code}" "https://ethangiri-tutoring.corelogicllc.workers.dev/api/slots?from=2026-12-13&to=2026-12-27"` -- expected: 200. `curl -sI` (HEAD) returns 404 on this route.
