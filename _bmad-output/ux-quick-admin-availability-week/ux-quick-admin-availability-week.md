---
title: "Admin availability week"
template: ux-quick
version: 1.0.0
category: ux-product
status: final
created: 2026-12-20
updated: 2026-12-20
mode: fast
sources:
  - ../brief-admin-availability-week/brief-admin-availability-week.md
  - ../../admin.html
  - ../../booking.js
  - ../../booking.css
  - ../../look.css
  - ../../clarinet.html
  - ../../math.html
  - ../../worker/src/hold-mail.ts
  - ../design-direction-site-look/DESIGN.md
companions:
  - EXPERIENCE.md
---

# Admin availability week

`EXPERIENCE.md` wins on conflict with this summary or the mockup.

## Table of Contents

- [Goal and surfaces](#goal-and-surfaces)
- [Key flow](#key-flow)
- [States and microcopy](#states-and-microcopy)
- [Visual direction and mockups](#visual-direction-and-mockups)
- [Open questions](#open-questions)
- [Assumptions](#assumptions)

## Goal and surfaces

Ethan opens tutoring hours one stretch at a time. This spec lets him copy selected days to the following week, mark a week closed, and tell a family how he will confirm a hold. The brief is [Admin availability: copy selected days, empty-week reminder, complete hold mail](../brief-admin-availability-week/brief-admin-availability-week.md).

Primary surface: [admin.html](../../admin.html), often on a phone. Secondary surfaces: the hold confirmation on [clarinet.html](../../clarinet.html) and [math.html](../../math.html). Hold mail and the 8:00 AM reminder are email, not new pages.

Target form-factor: phone first, then desktop. Existing styles govern: [site look DESIGN.md](../design-direction-site-look/DESIGN.md), [booking.css](../../booking.css), and [look.css](../../look.css). No new `DESIGN.md`.

Behavior lives in [EXPERIENCE.md](EXPERIENCE.md). A week is Monday–Sunday in Arizona time. Past days stay visible and dimmed.

## Key flow

Ethan signs in on Availability, sees this Arizona week, adds a stretch if needed, selects the days that should repeat, and copies them to next week. Next week stays empty until he does that or adds a stretch there.

Climax: next week shows the copied open hours on the same weekdays, and an unselected day stays unchanged.

Failure: a target day that already has a stretch is skipped, and the status line names that day.

A family hold still happens on Clarinet or Math. The confirmation now says Ethan was notified and how he will confirm.

```mermaid
flowchart LR
  signin[Sign in] --> week[This Monday-Sunday week]
  week --> select[Select days with free time]
  select --> copy[Copy to next week]
  copy --> next[Next week]
  week --> closed[Mark week closed]
```

## States and microcopy

| State | Surface | Copy |
|---|---|---|
| Loading | Availability | `Loading your hours…` |
| Empty week | Availability | `No free time this week.` |
| Closed week | Availability | `This week is closed.` |
| Copy ready | Availability | `Copy selected days to next week` |
| Copy skipped | Availability | `Copied Thursday and Friday. Skipped Monday: that day already has a stretch.` |
| Hold, email only | Clarinet / Math | `Thursday, Dec 17, 4:00–5:00 PM is held for Maya. Ethan was notified. He will confirm by email.` |
| Hold, with phone | Clarinet / Math | `Thursday, Dec 17, 4:00–5:00 PM is held for Maya. Ethan was notified. He will confirm by email and by text message.` |

Exact strings and remaining states are in [EXPERIENCE.md](EXPERIENCE.md#state-patterns).

## Visual direction and mockups

Inherit the shipped dark field, brass accent, square corners, outline open hours, and filled reserved hours. Keep the stacked day list. Add the existing week bar from the public calendar.

Interactive mockup: [mockups/key-availability.html](mockups/key-availability.html). Flip populated, empty, closed, copy-skip, loading, error, and both family confirmations. Switch phone and desktop.

## Open questions

Settled: a week is Monday–Sunday in Arizona time. Past days stay visible and dimmed. Adding a stretch does not reopen a closed week. The 8:00 AM reminder stays silent only when every day in the next 7 Arizona days sits in a closed week.

No open UX questions remain.

## Assumptions

- Exact Availability and family confirmation strings follow [EXPERIENCE.md](EXPERIENCE.md#state-patterns) until Ethan edits them.
- Hold mail adds the line `Email: {customer email}` beside the other form fields.
- The reminder mail names the empty span and links to Availability. Exact reminder wording is left to implementation.
