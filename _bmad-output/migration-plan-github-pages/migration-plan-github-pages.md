---
title: "Move ethangiri.com off GitHub Pages"
template: migration-plan
version: 1.0.0
status: final
created: 2026-12-13
updated: 2026-12-13
mode: freeform
sources:
  - wrangler.jsonc
  - CNAME
  - .assetsignore
  - booking.js
  - https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
  - https://developers.cloudflare.com/workers/platform/pricing/
  - https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
---

# Move ethangiri.com off GitHub Pages

## Table of Contents

- [Summary](#summary)
- [Scope and blast radius](#scope-and-blast-radius)
- [Parity and verification proof](#parity-and-verification-proof)
- [Rollback and point of no return](#rollback-and-point-of-no-return)
- [Coexistence and backfill](#coexistence-and-backfill)
- [Cutover sequence](#cutover-sequence)
- [Communication and decommission](#communication-and-decommission)
- [Open questions](#open-questions)

## Summary

Public pages move from GitHub Pages onto the existing Worker `ethangiri-tutoring`. Git stays on GitHub. Booking rows stay in D1. The strategy is one DNS cut, with GitHub Pages left published until a 48-hour soak ends.

The zone moves to Cloudflare DNS because a Worker custom domain needs an active Cloudflare zone. Namecheap stays the registrar. The five mail-forwarding MX records and the SPF TXT record are copied before the nameserver change.

Parity is a file match on `workers.dev`, then the same checks on `https://www.ethangiri.com`. Rollback, until GitHub Pages is disabled, is to put the Namecheap nameservers back. The point of no return is disabling GitHub Pages.

## Scope and blast radius

**INV-1 — Pages move.** GitHub Pages publishes `main`. [CNAME](../../CNAME) is `www.ethangiri.com`. On 2026-12-13 that host answered `server: GitHub.com`. The apex `ethangiri.com` answered 301 to `https://www.ethangiri.com/`.

**INV-2 — Same Worker.** The target is Worker `ethangiri-tutoring` on the account that already serves `ethangiri-tutoring.corelogicllc.workers.dev`. [wrangler.jsonc](../../wrangler.jsonc) serves the repo folder as assets and runs the script only for `/api/*`. A separate Pages project is out of this move.

**INV-3 — Data stays.** D1 `tutoring` (`16ea368a-1a2c-4b1c-881e-3fe5ad5e5dbf`), holds, admin sign-in, and the email binding stay as they are. No rows are copied.

**INV-4 — Git stays.** The GitHub repository remains the source. Deploys use Wrangler from `main`. The domain registration stays at Namecheap.

**INV-5 — Mail forwarding survives.** Authoritative DNS is `dns1.registrar-servers.com` and `dns2.registrar-servers.com`. These records are live and must exist on the Cloudflare zone before the nameserver change:

| Type | Priority | Value |
|---|---|---|
| MX | 10 | `eforward1.registrar-servers.com` |
| MX | 10 | `eforward2.registrar-servers.com` |
| MX | 10 | `eforward3.registrar-servers.com` |
| MX | 15 | `eforward4.registrar-servers.com` |
| MX | 20 | `eforward5.registrar-servers.com` |
| TXT | | `v=spf1 include:spf.efwd.registrar-servers.com ~all` |

**INV-6 — API host.** [booking.js](../../booking.js) calls `https://ethangiri-tutoring.corelogicllc.workers.dev` until GitHub Pages is disabled. A relative `/api` path waits until rollback to Pages is no longer required.

**INV-7 — Downtime.** A DNS gap is acceptable. No maintenance page is planned. Inbound mail is not part of that gap.

**INV-8 — Cost.** Static asset requests on the Workers free plan are unlimited. Page views do not count toward the 100,000 Worker requests a day. DNS on the free plan is enough.

**Who feels a bad cutover.** A family booking clarinet or math, and Ethan opening availability. No other notice list.

**Consumers.**

| Consumer | Today | After cutover |
|---|---|---|
| `www.ethangiri.com` | CNAME `ethangiri.github.io` | Worker custom domain |
| `ethangiri.com` | A records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, 301 to www | Proxied placeholder plus redirect to www |
| `ethangiri.github.io` | GitHub Pages | Unchanged until Pages is disabled |
| `/api/*` | Worker on `workers.dev` | Same Worker, also on www |
| Inbound mail | Namecheap forwarding | Same MX targets, on Cloudflare DNS |
| Turnstile hostnames | www, apex, `ethangiri.github.io` | Unchanged |

The GitHub A records and the www CNAME are not copied into the Cloudflare zone. [.assetsignore](../../.assetsignore) keeps `.git`, `worker`, `node_modules`, secrets, and `_bmad-output` out of the asset upload.

## Parity and verification proof

Compare the Worker to git `main`, then compare the public host to the Worker. A mismatch stops the next phase.

**On `https://ethangiri-tutoring.corelogicllc.workers.dev` after deploy:**

| Check | Pass |
|---|---|
| `GET /` | HTTP 200, `content-type` contains `text/html` |
| `GET /index.html`, `/lessons.html`, `/math.html`, `/admin.html` | HTTP 307 to `/`, `/lessons`, `/math`, `/admin`. Each target is HTTP 200 and `content-type` contains `text/html` |
| `GET /booking.js` | Body equals `git show main:booking.js` |
| `GET /booking.css`, `/look.css`, `/nav.css`, `/images/clarinet.jpg` | Byte size equals the same path in `main` |
| `GET /nav.js` | HTTP 404 |
| `GET /api/slots?from=YYYY-MM-DD&to=YYYY-MM-DD` for a 14-day Arizona window | HTTP 200 and a JSON object with a `slots` array |
| `booking.js` body | Contains `bookToggle` and `OPEN_DAYS` |

**On the public host after the custom domain exists:**

| Check | Pass |
|---|---|
| `GET https://www.ethangiri.com/` | HTTP 200 and the response is not `server: GitHub.com` |
| `GET https://www.ethangiri.com/booking.js` | Body equals the `workers.dev` body |
| `GET https://ethangiri.com/` | HTTP 301 or 302 to `https://www.ethangiri.com/` |
| `GET https://www.ethangiri.com/api/slots?from=…&to=…` | HTTP 200 JSON `slots` |
| Home page Book control | The menu opens and links to `lessons.html#book` and `math.html#book` |
| Clarinet and math pages | Open hours render when `slots` is non-empty |
| `dig +short MX ethangiri.com` | The five `eforward` hosts, with the same priorities |
| One message to an address that already forwards | The message arrives |

Log any failed row with the URL, status, and the first difference. Fix forward on the Worker, or roll DNS back. Do not start the soak on a failed row.

## Rollback and point of no return

**Rehearsal before the nameserver change.** Namecheap still shows the GitHub A records, the www CNAME, the five MX records, and the SPF TXT. The Worker parity table has already passed on `workers.dev`.

**Abort when any of these is true:**

- www still answers `server: GitHub.com` after the custom domain is in place and a cache bypass
- `/api/slots` on www is not HTTP 200 JSON
- the Book menu does not open
- MX lookup loses an `eforward` host
- the certificate for www fails

**Undo, before GitHub Pages is disabled:**

1. At Namecheap, set the nameservers back to `dns1.registrar-servers.com` and `dns2.registrar-servers.com`.
2. Leave the Namecheap DNS records in place. Those records are the Pages and mail rollback.
3. Remove the Worker custom domain for `www.ethangiri.com` if it was added.
4. Re-run the MX check and open `https://www.ethangiri.com/`. Expect `server: GitHub.com` again after resolvers pick up the old nameservers.

**INV-9 — Point of no return.** Disabling GitHub Pages, or deleting the Namecheap GitHub A records and www CNAME. After that, rollback is a new Pages publish, not a nameserver revert. Mail records at Namecheap stay even then.

## Coexistence and backfill

No backfill. Both hosts can serve the same git files. DNS chooses the host. Pages stays published through the soak. The browser keeps calling the Worker origin in `booking.js`, so a nameserver revert still loads slots.

```mermaid
sequenceDiagram
  participant Op as Site operator
  participant Pages as GitHub Pages
  participant DNS as Cloudflare DNS
  participant Worker as Worker
  Op->>Worker: Deploy main
  Op->>Worker: Pass workers.dev checks
  Op->>DNS: Add MX and SPF
  Op->>DNS: Switch nameservers
  Op->>Worker: Attach www
  Note over Pages,Worker: Pages stays up
  Op->>Pages: Disable Pages after the soak
```

## Cutover sequence

Each phase has one operator: the person running the cutover. The tool is `./node_modules/.bin/wrangler` from the repo root.

| Phase | Action | Entry gate | Parity check | Abort path |
|---|---|---|---|---|
| 1 | Deploy `main` with Wrangler | `main` contains the merged Book menu in `booking.js` | `workers.dev` table passes | Skip DNS. The public site stays on Pages |
| 2 | Add zone `ethangiri.com` on the Worker account. Keep the five MX rows and the SPF TXT. Delete any imported GitHub A records and the www CNAME | Phase 1 passed. Namecheap records are still present | Zone is pending. It lists all five `eforward` MX rows and the SPF TXT. It has no `ethangiri.github.io` CNAME and none of `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` | Delete the pending zone |
| 3 | Replace Namecheap nameservers with the two Cloudflare nameservers. Do not delete Namecheap records | Phase 2 parity passed | Zone status is Active. `dig +short MX ethangiri.com` still lists the five `eforward` hosts | Restore `dns1.registrar-servers.com` and `dns2.registrar-servers.com` |
| 4 | Add custom domain `www.ethangiri.com` on the Worker. Add a proxied A record `192.0.2.0` for the apex. Add a Redirect Rule: hostname `ethangiri.com` returns 301 to `https://www.ethangiri.com` plus the request path. The placeholder address does not redirect by itself | Zone is Active and the MX check in phase 3 still passes | Public-host table passes | Remove the custom domain and the redirect rule. Restore `dns1.registrar-servers.com` and `dns2.registrar-servers.com` |
| 5 | Leave Pages published for 48 hours | Phase 4 passed | Repeat the public-host table once during the soak | Same as phase 4 |
| 6 | Disable GitHub Pages for this repository | Soak checks passed | www still passes the public-host table | This phase is the point of no return |

After phase 4, a follow-up change may record the www route in `wrangler.jsonc` as `custom_domain: true`. Do that before the next deploy so the hostname stays attached. Do that only after the zone is Active. A deploy with that route while the zone is missing will fail.

## Communication and decommission

No family notice. The operator runs the cutover.

GitHub Pages is retired when all of these are true:

- Phase 4 checks passed.
- 48 hours have passed since phase 4.
- MX still returns the five `eforward` hosts.
- One forwarded message arrived during the soak.

Then disable Pages. `ethangiri.github.io` may keep serving until GitHub drops it. The Turnstile hostname list can keep that host.

After Pages is disabled, a later change may set the booking client to same-origin `/api`. Until then, `TUTORING_API` stays the `workers.dev` URL.

## Open questions

None. The mailbox used for the forwarding check is whichever address already uses this zone's forwarding. The operator picks it at phase 2.
