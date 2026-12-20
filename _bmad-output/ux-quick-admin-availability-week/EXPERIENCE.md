---
name: Admin availability week
status: final
sources:
  - ../brief-admin-availability-week/brief-admin-availability-week.md
  - ../../admin.html
  - ../../booking.js
  - ../../clarinet.html
  - ../../math.html
  - ../design-direction-site-look/DESIGN.md
updated: 2026-12-20
---

# Admin availability week — Experience Spine

This spine is the experience. Visual identity stays in [site look DESIGN.md](../design-direction-site-look/DESIGN.md) and the shipped CSS. This file wins on conflict with the summary or the mockup.

## Foundation

Brownfield responsive web. Ethan uses Availability, often on a phone. Families use Clarinet or Math to hold an hour. The Worker sends hold mail and the empty-week reminder. No new token system.

Keep the stretch rule: one-hour lessons, 30 minutes of travel, Arizona time. Keep Day / From / To for the first fill and for one-off days.

## Information Architecture

| Surface | Reached from | Purpose |
|---|---|---|
| Sign in | Availability URL | Password gate already on `admin.html` |
| Availability week | After sign-in | See one week, add a stretch, select days, copy, mark closed |
| Reservation detail | Reserved hour chip | Read the hold and cancel it |
| Family confirmation | Clarinet or Math after reserve | Say the hour is held and how Ethan will confirm |

→ Composition reference: [mockups/key-availability.html](mockups/key-availability.html). Spine wins on conflict.

## Voice and Tone

| Do | Don't |
|---|---|
| `No free time this week.` | `Your calendar is empty! Let's add some hours.` |
| `Copied Thursday and Friday. Skipped Monday: that day already has a stretch.` | `Copy completed with warnings.` |
| `Ethan was notified. He will confirm by email.` | `You're all set! We'll be in touch soon.` |
| Short, complete sentences. Name the day and the next action. | Cheer, exclamation marks, or a second accent color in the copy. |

## Component Patterns

| Component | Use | Behavioral rules |
|---|---|---|
| **WK-1 — Week bar** | Availability | The page shows one Arizona Monday–Sunday week. Previous and Next move one week. The label uses the existing `formatWeek` range. |
| **WK-2 — Add stretch** | Availability | Day / From / To stays. The Day list contains only openable days in the shown week. |
| **WK-3 — Day select** | Availability | A day with free time can be selected. A day with no free time cannot. Reserved hours stay on their week and are not copied. |
| **WK-4 — Copy** | Availability | Copy sends selected stretches to the same weekdays next week. Copy runs only when Ethan asks. The button stays disabled until at least one day is selected. |
| **WK-5 — Closed week** | Availability | Ethan can mark the shown week closed. A closed week keeps its stretches visible. Adding a stretch leaves the week closed until he reopens it. |
| **WK-6 — Hour chips** | Availability | An outline hour is open. A filled hour is reserved. A reserved chip opens reservation detail. |
| **WK-7 — Family note** | Clarinet / Math | After a hold, the note says Ethan was notified. Email confirmation is always named. Text confirmation is named only when the family entered a phone number. The site does not send that text. Ethan texts himself. |

WHEN Ethan opens Availability, the page shall show one Arizona Monday–Sunday week.
WHEN Ethan chooses Next, the page shall show the following week.
WHEN Ethan chooses Previous, the page shall show the prior week.
IF a shown day is before today, THEN the page shall keep that day visible and shall block new stretches on it.
WHEN Ethan submits Day / From / To, the page shall add that stretch on that day.
WHEN a day has free time, the page shall let Ethan select that day.
IF a day has no free time, THEN the page shall not let Ethan select that day.
WHEN Ethan copies selected days, the page shall copy open stretches to the same weekdays next week.
IF a target day already has a stretch, THEN the page shall skip that day and shall name it in the status line.
WHEN Ethan marks the shown week closed, the page shall keep that week closed until he reopens it.
IF Ethan adds a stretch on a closed week, THEN the page shall keep that week closed.
WHEN a family holds an hour, the confirmation shall say Ethan was notified and shall say he will confirm by email.
IF the family entered a phone number, THEN the confirmation shall also say he will confirm by text message.

## State Patterns

| State | Surface | Treatment |
|---|---|---|
| Cold load | Availability | Status: `Loading your hours…` |
| Signed out | Availability | Existing sign-in card. Error: `Sign in again to edit availability.` |
| Populated week | Availability | Status: `{open} open, {reserved} reserved this week.` |
| Empty day | Availability | Day line: `No free time yet.` |
| Empty week | Availability | Status: `No free time this week.` Copy stays disabled. |
| Closed week | Availability | Banner: `This week is closed.` Action: `Reopen this week`. |
| Copy idle | Availability | Primary action disabled: `Copy selected days to next week`. |
| Copy success | Availability | Status: `Copied Thursday and Friday to next week.` |
| Copy skip | Availability | Status: `Copied Thursday and Friday. Skipped Monday: that day already has a stretch.` |
| Copy none | Availability | Status: `Nothing copied. Monday already has a stretch.` |
| Save in flight | Availability | Status: `Saving…` Controls wait. |
| Load error | Availability | Status uses the returned error text. |
| Remove stretch | Availability | Confirm: `Remove this stretch? Open hours in it will close.` |
| Cancel hold | Reservation detail | Confirm: `Cancel {name}'s hour? The block becomes open again.` |
| Hold, email only | Clarinet / Math | `{slot} is held for {student}. Ethan was notified. He will confirm by email.` |
| Hold, with phone | Clarinet / Math | `{slot} is held for {student}. Ethan was notified. He will confirm by email and by text message.` |

Hold mail is not a page. The body adds `Email: {customer email}` with the other form fields. From stays the site sender. Reply-To stays the customer.

The 8:00 AM reminder is not a page. WHEN the next 7 Arizona days have no opened stretches, the Worker shall mail Ethan once. WHEN the Worker sends that reminder, the Worker shall link to Availability.
IF every day in those 7 Arizona days sits in a closed week, THEN the Worker shall send no reminder.
IF any day in those 7 Arizona days sits outside a closed week and the span has no opened stretches, THEN the Worker shall mail Ethan.
The reminder mail names the empty span and links to Availability. Exact reminder wording is left to implementation.

## Interaction Primitives

- Tap or click to act. Day select is a labeled control on the day heading, not a hidden gesture.
- Previous and Next match the public calendar week bar.
- Copy is one explicit action after selection.
- Mark closed and Reopen this week are explicit. The page never copies on its own.
- Keyboard: every control is reachable in reading order. Focus uses the shipped brass outline.

## Accessibility Floor

Behavioral. Visual contrast stays in the shipped CSS.

- Day select, Copy, Previous, Next, Mark closed, and Reopen this week have visible names.
- Status and confirmation lines use `role="status"`.
- Touch targets stay at least 44px on a phone.
- Past-day dimming does not remove the day name.

## Key Flows

### Flow 1 — Copy a usual week (Ethan, Sunday evening, on his phone)

1. Ethan opens Availability and signs in.
2. The page shows this Arizona week.
3. He adds a stretch on Thursday if that day is empty.
4. He selects Thursday and Friday.
5. He chooses `Copy selected days to next week`.
6. **Climax:** next week shows those open hours on Thursday and Friday. Monday stays as it was.

Failure: next Monday already has a stretch → that day is skipped and named. Other selected days still copy.

### Flow 2 — Leave a week empty on purpose (Ethan, before a trip)

1. Ethan opens next week.
2. The week has no free time.
3. He chooses `Mark this week closed`.
4. **Climax:** the closed banner is visible. The 8:00 AM reminder stays silent only when every day in the next 7 Arizona days sits in a closed week.

Failure: he later wants hours → he chooses `Reopen this week`, then adds or copies stretches.

### Flow 3 — Family hold (Maya's parent, booking clarinet)

1. The parent reserves an open hour and enters email. Phone is optional.
2. The hour is held.
3. **Climax:** the confirmation says Ethan was notified and will confirm by email. If a phone number was entered, the note also says he will confirm by text message.

Failure: the hold fails → the existing error line stays, and the confirmation does not appear.
