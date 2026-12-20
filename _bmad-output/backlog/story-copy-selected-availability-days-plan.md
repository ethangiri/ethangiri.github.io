---
title: 'Ethan copies selected days, closes empty weeks, and families know how he will confirm'
type: feature
ticket: '1'
created: '2026-12-20'
status: built
baseline_revision: '7b1546d17017bcf02e3dfcd36b0a776f310955ad'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 1
context:
  - _bmad-output/brief-admin-availability-week/brief-admin-availability-week.md
  - _bmad-output/ux-quick-admin-availability-week/EXPERIENCE.md
  - _bmad-output/ux-quick-admin-availability-week/mockups/key-availability.html
  - _bmad-output/design-direction-site-look/DESIGN.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** REQ-01, REQ-02, REQ-03, REQ-04, REQ-05, REQ-06, REQ-07, REQ-08, REQ-09, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15, REQ-16, REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34, REQ-35, REQ-36, REQ-37, REQ-38, REQ-39, REQ-40, REQ-41, REQ-42

**Problem:** Ethan still opens hours one stretch at a time on a next-10-days list, so a usual week has to be rebuilt by hand. Hold mail hides the customer email in Reply-To, and the family confirmation never says Ethan was notified or how he will confirm.

**Approach:** Show Availability as one Arizona Monday–Sunday week. Let Ethan select days with free time and copy those open stretches to the same weekdays next week, mark a week closed, and keep a daily 8:00 AM Arizona reminder when the next 7 days have no opened stretches. Put the customer email in the hold mail body, and tell the family Ethan was notified and how he will confirm.

## Boundaries & Constraints

**Always:** Lessons stay one hour, with 30 minutes of travel, in Arizona time. A future week stays empty until Ethan copies or adds stretches. Copy runs only when Ethan asks. Reserved hours stay on the week where the family booked them. EXPERIENCE.md State Patterns strings are the page copy. DESIGN.md and shipped CSS stay the visual identity. Password gate, Turnstile, 2-hour reserve lead, and 56-day horizon stay as they are.

**Never:** Automatic copy or a usual week that rolls forward on its own. Customer email as From. A reminder when next week is fully booked. Automatic texts from the site. Changing the password gate, lesson length, or travel gap. Changing the public Clarinet/Math 10-day calendar except the hold confirmation note and `role="status"`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| REQ-12 | Copy selected days | Thursday and Friday selected; next week empty | Next Thursday and Friday show those open hours | No error expected |
| REQ-13 | Reserved stay | Selected day has a reserved hour | Next week gets open hours only; reserved hour stays this week | No error expected |
| REQ-14 | Skip filled day | Next Monday already has a stretch | Monday skipped; other selected days still copy | Status names Monday |
| REQ-16 | No auto copy | Ethan never chooses Copy | Next week stays empty | No error expected |
| REQ-41 | Copy from closed week | Shown week closed; Thursday selected | Copy runs; shown week reopens; next Thursday shows those hours | No error expected |
| REQ-42 | Copy onto closed next week | Next week closed; copy Thursday | Next week reopens and shows Thursday's open hours | No error expected |
| REQ-19 | Add on closed week | Closed week; Ethan adds a stretch | Stretch appears; week stays closed | No error expected |
| REQ-21 | Empty-span reminder | Next 7 Arizona days have no windows; at least one day not in a closed week | One reminder naming the span, with Availability link | Missing mail config logs failure, no throw |
| REQ-22 | Closed span silent | Next 7 Arizona days empty and every day in a closed week | No reminder mail | No error expected |
| REQ-23 | Partial close still reminds | Some of the 7 days outside a closed week; span has no windows | One reminder | No error expected |
| REQ-26 | Hold mail email | Family holds an hour | Body includes `Email: {customer email}`; From is site sender; Reply-To is customer | Existing send-failure path |
| REQ-31 | Hold with phone | Hold with a phone number | Confirmation: Ethan was notified; confirm by email and by text message | No error expected |
| REQ-30 | Hold email only | Hold with email only | Confirmation: Ethan was notified; confirm by email | No error expected |
| REQ-34 | Hold fails | Hold request fails | Existing error line stays; confirmation stays hidden | Existing error text |
| REQ-10 | Empty day | Day has no free time | Day cannot be selected; Copy stays disabled until a free day is selected | No error expected |
| REQ-05 | Past day | Shown day is before today | Day stays visible and dimmed; new stretches blocked | Existing past-day errors |

</frozen-after-approval>

## Code Map

- `admin.html` -- Availability UI. Today: next-10-days list (`DAY_COUNT`, `upcomingDays`, `load`, `render`). Keep login (`#loginCard`, `#loginForm`, `sessionStorage.tutoringAdmin`), stretch add (`#windowForm`, `POST /api/admin/windows`), remove, reservation detail, cancel. Reuse `window.Tutoring` `mondayOf`, `weekDates`, `formatWeek`, `addDays`, `phoenixToday`, `dayIsOpenable`. Replace the 10-day list with one Mon–Sun week, Previous/Next, day select, Copy, Mark closed / Reopen. `load()` must ignore a stale response after a newer week request, and Previous/Next/Copy/close must wait while a load or save is in flight.
- `booking.js` -- Shared helpers and public hold. Confirmation string at success path (~514). Phone optional. Localhost still refuses live API. Do not change public 10-day calendar math.
- `clarinet.html`, `math.html` -- `#confirmedText` needs `role="status"`. Confirmation copy lives in `booking.js`.
- `booking.css` -- `.week-bar`, `.add-stretch`, `.slot` (`min-height: 42px`), phone 700px rules. Raise phone targets to 44px. Add closed banner and day-select styles. Keep outline open / filled reserved.
- `worker/src/index.ts` -- Routes in `route`. `listAdmin`, `createWindow` (tile with `lessonStarts` / `tooClose`), `requireAdmin`. No cron. Add closed-week read/write, copy, `scheduled`. Extract window insert so copy reuses tiling and travel checks. `createWindow` must not reopen a closed week. Copy must skip a destination day whose stretch is not bookable, and must write every chosen stretch or none.
- `worker/src/time.ts` -- Phoenix helpers, `rangeUtc` (1–14 days), `addDays`. Add Monday-of-date for week keys. Arizona is UTC−7 all year, so 8:00 AM Phoenix is 15:00 UTC.
- `worker/src/hold-mail.ts` -- Body has Student, Phone, Topic; no customer email. From site sender, Reply-To customer. Add `Email:` line. Reuse `EMAIL` send for the reminder.
- `migrations/0004_windows.sql` -- Stretches in `windows`; hours in `slots`. New tables: closed weeks keyed by Arizona Monday `YYYY-MM-DD`; reminder send keyed by Arizona check date.
- `wrangler.jsonc` -- Add cron `0 15 * * *`. Keep `EMAIL`, D1, assets.
- `worker/src/booking-email.test.ts` -- Assert Reply-To today; add body Email assertion. Fake D1 pattern lives here.
- Do not change: `login` / `requireAdmin`, travel triggers in `migrations/0005_gap_and_login.sql`, public `GET /api/slots` and `POST /api/bookings` claim logic.

## Tasks & Acceptance

**Execution:**
- [x] `migrations/0006_closed_weeks.sql` -- Add `closed_weeks(monday)` and `empty_reminders(check_date)` -- Persist closed weeks and one reminder per Arizona check date
- [x] `worker/src/time.ts` -- Add Monday helper for an Arizona date -- Week keys and the 7-day reminder span
- [x] `worker/src/index.ts` -- Return `closed` from admin week load; add close/reopen and copy endpoints; copy open stretches +7 days, skip a target day that already has a stretch or is not bookable, reopen source and destination weeks on copy; write the copy in one transaction; leave close unchanged when adding a stretch; add `scheduled` 8:00 AM Arizona check -- Server rules for copy, close, reminder
- [x] `worker/src/hold-mail.ts` -- Add customer email to the hold body; keep From and Reply-To -- REQ-26–28
- [x] `worker/src/reminder-mail.ts` -- Compose and send the empty-span reminder naming the span and linking `https://www.ethangiri.com/admin` -- REQ-21, REQ-24, REQ-25
- [x] `wrangler.jsonc` -- Cron `0 15 * * *` -- Daily 8:00 AM Arizona
- [x] `worker/src/booking-email.test.ts` -- Assert hold body contains the customer email -- REQ-26
- [x] `worker/src/availability-week.test.ts` -- Cover copy, skip, reserved stay, closed reopen, add-stays-closed, unbookable destination skip, reminder send/silence -- I/O matrix worker rows
- [x] `admin.html` -- One Arizona week, Previous/Next, Day list of openable days in that week, past days visible and blocked, day select, Copy, closed banner, EXPERIENCE status strings; ignore stale week loads and block overlapping week actions -- REQ-01–20, REQ-35–37, REQ-40–42
- [x] `booking.css` -- Week bar already exists; 44px phone targets; closed banner; day-select -- REQ-36, REQ-39
- [x] `booking.js` -- Confirmation copy from EXPERIENCE; keep failure path -- REQ-29–34
- [x] `clarinet.html` -- `role="status"` on `#confirmedText` -- REQ-38
- [x] `math.html` -- `role="status"` on `#confirmedText` -- REQ-38

**Acceptance Criteria:**
- REQ-01: WHEN Ethan opens Availability, the Availability page shall show one Arizona Monday–Sunday week.
- REQ-02: WHEN Ethan chooses Next, the Availability page shall show the following week.
- REQ-03: WHEN Ethan chooses Previous, the Availability page shall show the prior week.
- REQ-04: IF a shown day is before today, THEN the Availability page shall keep that day visible.
- REQ-06: The Availability page shall keep Day, From, and To for adding a stretch.
- REQ-07: The Availability page shall list only openable days from the shown week in Day.
- REQ-08: WHEN Ethan submits Day, From, and To, the Availability page shall add that stretch on that day.
- REQ-09: WHEN a day has free time, the Availability page shall let Ethan select that day.
- REQ-11: The Copy control shall stay disabled until Ethan selects at least one day.
- REQ-15: IF a target day already has a stretch, THEN the Availability page shall name that day in the status line.
- REQ-17: WHEN Ethan marks the shown week closed, the Availability page shall keep that week closed until he reopens it or copies from it.
- REQ-18: WHILE a week is closed, the Availability page shall keep that week's stretches visible.
- REQ-20: WHEN Ethan chooses a reserved hour, the Availability page shall open that reservation.
- REQ-24: WHEN the Worker sends the empty-week reminder, the mail shall name the empty span.
- REQ-25: WHEN the Worker sends the empty-week reminder, the mail shall link to Availability.
- REQ-27: The Worker shall send hold mail from the site sender.
- REQ-28: The Worker shall set hold mail Reply-To to the customer address.
- REQ-29: WHEN a family holds an hour, the confirmation shall say Ethan was notified.
- REQ-32: The site shall leave that confirmation text for Ethan to send.
- REQ-33: IF a hold fails, THEN the booking page shall keep the existing error line.
- REQ-35: IF Ethan is signed out, THEN the Availability page shall show the existing sign-in card.
- REQ-36: The Availability page shall give Day select, Copy, Previous, Next, Mark closed, and Reopen this week visible names.
- REQ-37: The Availability page shall keep status lines on role="status".
- REQ-38: The booking confirmation shall use role="status".
- REQ-39: Touch targets on a phone shall stay at least 44px.
- REQ-40: IF a past day is dimmed, THEN the Availability page shall keep that day name visible.

## Implementation Notes

## Plan Change Log

- Trigger: Quick review found Copy from a prior week can target dates that `insertWindow` rejects as past, because Design Notes allowed selecting a past free day and always copying to shown-week +7. Also recorded: week `load()` has no busy/stale guard, and copy inserts stretches one at a time. Amended Design Notes, Code Map, and Tasks so Copy skips a destination day that is not bookable and names it, week loads ignore stale responses and block overlapping week actions, and copy writes all chosen stretches or none. Avoids a Copy error that leaves the prior week unchanged, a label/hours mismatch after double Next, and a partial next week that a retry then skips. KEEP: Monday–Sunday admin week, copy/close/reopen endpoints, closed-week Monday keys, reminder cron and mail, hold-mail Email line, family confirmation strings, `insertWindow` tiling, and the existing I/O tests.

## Review Triage Log

- medium — `admin.html` `load()` / Previous / Next: week changes do not set `busy` or ignore stale responses, so a second Next or a close/copy during load can act on the new `weekMonday` while the old week is still shown, and an older response can overwrite a newer week. Route: patch, moot this loop because a bad_plan loopback re-derives the code.
- medium — `worker/src/index.ts` `copyWindows`: each stretch is inserted separately and weeks reopen only after the loop, so a later `insertWindow` failure leaves earlier destination stretches written; a retry then skips those days. Route: patch, moot this loop because a bad_plan loopback re-derives the code.
- medium — `admin.html` day select and `copyWindows`: a past free day can be selected, Copy targets shown-week +7, and `insertWindow` rejects a past target, so Copy from a prior week can fail. Route: bad_plan. Design Notes allowed past-day select and +7 copy without reconciling the existing bookable-instant rule.
- low — `nav.css` `.nav-toggle` / `.nav-cta`: phone nav targets can sit under 44px. Pre-existing sizes; this change did not edit `nav.css`. Route: defer, moot this loop because a bad_plan loopback re-derives the code.
- medium — `admin.html` `changeWeek()` / `load()`: Previous/Next writes `weekMonday` before the fetch finishes. A non-401 failure leaves old `slots`/`windows`/`weekClosed` and `finally` still `render()`s the new week, so every day shows `No free time yet.` Route: patch.
- medium — `admin.html` `mutate()` / `load()`: `Saving…` / load sets `busy` and `setWeekControls()`, but Day, From, To, Add, Remove, day-select, and Cancel stay enabled until `render()`. EXPERIENCE.md Save in flight says Controls wait. Route: patch.
- low — `nav.css` `.nav-toggle` / `.nav-cta`: carried phone nav targets can sit under 44px. Pre-existing; this change did not edit `nav.css`. Route: defer.
- medium — `admin.html` Sign out during `load()`: logout does not bump `loadSeq`, so an in-flight success can set `editor.hidden = false` after `showLogin("")`. Route: patch.

## Design Notes

Copy is a server action: selected Arizona dates in the shown week, each open stretch rewritten onto the same weekday +7 days with the same clock times, new slots all `open`. A day with any existing stretch next week is skipped whole. A destination day whose stretch start is not bookable, or whose end is past the 56-day horizon, is skipped the same way and named in the status line. A day with free time may be selected even if it is past; Copy still targets next week from the shown week, not from today. Copy writes every chosen stretch or none.

Closed week is a Monday key. Adding a stretch does not reopen. Copy reopens the shown week and the destination week. Select and Copy stay available on a closed week when a day still has free time. EXPERIENCE.md wins over the mockup, which disabled those controls.

"Opened stretches" for the reminder means any `windows` row whose Arizona date falls in today through today+6. A fully reserved stretch still counts, so a booked week does not remind. Each 8:00 AM check mails at most once for that Arizona date while the span is empty and not fully closed; the next morning may mail again if still empty.

Reminder body (implementation wording): `No stretches are open from {start} through {end}. Open Availability: https://www.ethangiri.com/admin`.

Copy status strings follow EXPERIENCE.md: success `Copied Thursday and Friday to next week.`; skip `Copied Thursday and Friday. Skipped Monday: that day already has a stretch.`; none `Nothing copied. Monday already has a stretch.`

## Verification

**Commands:**
- `npm test` -- expected: hold-mail Email line, copy/skip/closed/reminder tests pass
- `npm run check` -- expected: TypeScript clean
- `npx wrangler d1 migrations apply tutoring --local` -- expected: `0006` applies

**Manual checks (if no CLI):**
- On a phone-width Availability page after sign-in: copy Thursday and Friday, unselected Monday unchanged, closed empty span shows the banner. Localhost still blocks the live API, so use a non-localhost host.
- Clarinet or Math hold: confirmation names email, and text when a phone was entered; failed hold keeps the error line.
