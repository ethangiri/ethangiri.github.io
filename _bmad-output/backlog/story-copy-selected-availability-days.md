---
id: 1
type: story
title: "Ethan copies selected days, closes empty weeks, and families know how he will confirm"
okrs: []
invariants: []
context:
  - _bmad-output/brief-admin-availability-week/brief-admin-availability-week.md
  - _bmad-output/ux-quick-admin-availability-week/EXPERIENCE.md
  - _bmad-output/ux-quick-admin-availability-week/mockups/key-availability.html
  - _bmad-output/design-direction-site-look/DESIGN.md
after: []
refined: true
hitl: true
risk: medium
---

# Ethan copies selected days, closes empty weeks, and families know how he will confirm

## Description

Ethan sees one Arizona week, copies selected open days forward, and marks a week closed so a forgotten empty span still gets one reminder. After a hold, the mail body shows the customer email, and the family sees that Ethan was notified and how he will confirm. Ethan sends the confirmation text himself when a phone number was entered.

## Requirements

- **REQ-01 — Week view:** WHEN Ethan opens Availability, the Availability page shall show one Arizona Monday–Sunday week.
- **REQ-02 — Next week:** WHEN Ethan chooses Next, the Availability page shall show the following week.
- **REQ-03 — Prior week:** WHEN Ethan chooses Previous, the Availability page shall show the prior week.
- **REQ-04 — Past day visible:** IF a shown day is before today, THEN the Availability page shall keep that day visible.
- **REQ-05 — Past day blocked:** IF a shown day is before today, THEN the Availability page shall block new stretches on that day.
- **REQ-06 — Keep stretch form:** The Availability page shall keep Day, From, and To for adding a stretch.
- **REQ-07 — Openable days:** The Availability page shall list only openable days from the shown week in Day.
- **REQ-08 — Add stretch:** WHEN Ethan submits Day, From, and To, the Availability page shall add that stretch on that day.
- **REQ-09 — Select free day:** WHEN a day has free time, the Availability page shall let Ethan select that day.
- **REQ-10 — Block empty day:** IF a day has no free time, THEN the Availability page shall keep that day unselected.
- **REQ-11 — Copy waits:** The Copy control shall stay disabled until Ethan selects at least one day.
- **REQ-12 — Copy open stretches:** WHEN Ethan copies selected days, the Availability page shall copy open stretches to the same weekdays next week.
- **REQ-13 — Reserved stay:** WHEN Ethan copies selected days, the Availability page shall leave reserved hours on their current week.
- **REQ-14 — Skip filled day:** IF a target day already has a stretch, THEN the Availability page shall skip that day.
- **REQ-15 — Name skipped day:** IF a target day already has a stretch, THEN the Availability page shall name that day in the status line.
- **REQ-16 — Copy on request:** The Availability page shall copy stretches only when Ethan asks.
- **REQ-41 — Copy reopens week:** WHEN Ethan copies selected days from a closed week, the Availability page shall reopen that week.
- **REQ-42 — Copy reopens next week:** WHEN Ethan copies selected days onto a closed next week, the Availability page shall reopen that next week.
- **REQ-17 — Close week:** WHEN Ethan marks the shown week closed, the Availability page shall keep that week closed until he reopens it or copies from it.
- **REQ-18 — Closed stretches visible:** WHILE a week is closed, the Availability page shall keep that week's stretches visible.
- **REQ-19 — Add stays closed:** IF Ethan adds a stretch on a closed week, THEN the Availability page shall keep that week closed.
- **REQ-20 — Open reservation:** WHEN Ethan chooses a reserved hour, the Availability page shall open that reservation.
- **REQ-21 — Empty-span reminder:** WHEN the 8:00 AM Arizona check finds no opened stretches in the next 7 Arizona days, the Worker shall mail Ethan once.
- **REQ-22 — Closed span silent:** IF every day in those 7 Arizona days sits in a closed week, THEN the Worker shall send no reminder.
- **REQ-23 — Partial close still reminds:** IF any of those 7 Arizona days sits outside a closed week and that span has no opened stretches, THEN the Worker shall mail Ethan.
- **REQ-24 — Reminder names span:** WHEN the Worker sends the empty-week reminder, the mail shall name the empty span.
- **REQ-25 — Reminder links Availability:** WHEN the Worker sends the empty-week reminder, the mail shall link to Availability.
- **REQ-26 — Hold mail email:** WHEN a family holds an hour, the Worker shall put the customer email in the hold mail body.
- **REQ-27 — Hold mail From:** The Worker shall send hold mail from the site sender.
- **REQ-28 — Hold mail Reply-To:** The Worker shall set hold mail Reply-To to the customer address.
- **REQ-29 — Hold says notified:** WHEN a family holds an hour, the confirmation shall say Ethan was notified.
- **REQ-30 — Hold says email:** WHEN a family holds an hour, the confirmation shall say he will confirm by email.
- **REQ-31 — Hold says text:** IF the family entered a phone number, THEN the confirmation shall say he will confirm by text message.
- **REQ-32 — Ethan texts:** The site shall leave that confirmation text for Ethan to send.
- **REQ-33 — Hold failure error:** IF a hold fails, THEN the booking page shall keep the existing error line.
- **REQ-34 — Hold failure hides note:** IF a hold fails, THEN the booking page shall hide the confirmation.
- **REQ-35 — Signed out:** IF Ethan is signed out, THEN the Availability page shall show the existing sign-in card.
- **REQ-36 — Visible control names:** The Availability page shall give Day select, Copy, Previous, Next, Mark closed, and Reopen this week visible names.
- **REQ-37 — Status role:** The Availability page shall keep status lines on role="status".
- **REQ-38 — Confirmation role:** The booking confirmation shall use role="status".
- **REQ-39 — Phone targets:** Touch targets on a phone shall stay at least 44px.
- **REQ-40 — Past day name:** IF a past day is dimmed, THEN the Availability page shall keep that day name visible.

## Invariants & Boundaries

- Lessons stay one hour, with 30 minutes of travel, in Arizona time.
- A future week stays empty until Ethan copies or adds stretches.
- Must not change: automatic copy, customer email as From, a reminder when next week is fully booked, automatic texts from the site, or the password gate.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-12 | Thursday and Friday selected; next week empty | Next week shows those open hours on Thursday and Friday | Admin page, phone width |
| REQ-14 | Next Monday already has a stretch | Monday skipped and named; other selected days still copy | Admin page |
| REQ-16 | Ethan never chooses Copy | Next week stays empty | Admin page |
| REQ-41 | Shown week closed; Thursday has free time and is selected | Copy runs; the shown week reopens; next Thursday shows those open hours | Admin page |
| REQ-42 | Next week closed; Ethan copies Thursday from this week | Next week reopens and shows Thursday's open hours | Admin page |
| REQ-22 | Next 7 Arizona days empty and every day in a closed week | No reminder mail | Worker check at 8:00 AM Arizona |
| REQ-21 | Next 7 Arizona days empty and at least one day outside a closed week | One reminder naming the span, with an Availability link | Worker check |
| REQ-26 | Family holds an hour | Hold mail body includes the customer email; From is the site sender; Reply-To is the customer | Hold mail |
| REQ-31 | Hold with a phone number | Confirmation says Ethan was notified and will confirm by email and by text message | Clarinet or Math |
| REQ-30 | Hold with email only | Confirmation says Ethan was notified and will confirm by email | Clarinet or Math |
| REQ-34 | Hold fails | Existing error line stays; confirmation does not appear | Clarinet or Math |

Verify: On a phone, Ethan copies Thursday and Friday to next week, an unselected Monday stays unchanged, a fully closed empty span sends no reminder, hold mail shows the customer email, and the family note names how Ethan will confirm.

## References

- brief — [_bmad-output/brief-admin-availability-week/brief-admin-availability-week.md](_bmad-output/brief-admin-availability-week/brief-admin-availability-week.md), Success criteria, Scope
- experience — [_bmad-output/ux-quick-admin-availability-week/EXPERIENCE.md](_bmad-output/ux-quick-admin-availability-week/EXPERIENCE.md), Component Patterns, State Patterns, Key Flows
- mockup — [_bmad-output/ux-quick-admin-availability-week/mockups/key-availability.html](_bmad-output/ux-quick-admin-availability-week/mockups/key-availability.html)
- design — [_bmad-output/design-direction-site-look/DESIGN.md](_bmad-output/design-direction-site-look/DESIGN.md)

## Notes

- Decision: 2026-12-20 — Keep this as one standalone backlog story, as requested.
- Decision: 2026-12-20 — Risk is medium: a wrong copy or a missed reminder leaves families with no bookable hours.
- Decision: 2026-12-20 — Exact Availability and family confirmation strings follow EXPERIENCE.md State Patterns until Ethan edits them.
- Decision: 2026-12-20 — Reminder mail names the empty span and links to Availability. Exact reminder wording is left to implementation.
- Decision: 2026-12-20 — A closed week stays silent only when every day in the next 7 Arizona days sits in a closed week, as EXPERIENCE.md settled.
- Decision: 2026-12-20 — Copying from a closed week reopens that week automatically. Ethan can select and copy days that still have free time.
- Decision: 2026-12-20 — Copying onto a closed next week reopens that next week automatically.
- Source conflict: EXPERIENCE.md Flow 2 says Ethan chooses Reopen this week, then adds or copies stretches. The 2026-12-20 Decisions let copy reopen the shown week and a closed next week. Adding a stretch still leaves the week closed.
