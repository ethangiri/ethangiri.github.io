---
title: "Admin availability: copy selected days, empty-week reminder, complete hold mail"
template: brief
version: 1.4.0
status: final
created: 2026-12-20
updated: 2026-12-20
sources:
  - admin.html
  - booking.js
  - math.html
  - clarinet.html
  - worker/src/index.ts
  - worker/src/hold-mail.ts
  - worker/src/time.ts
  - wrangler.jsonc
  - _bmad-output/plan-booking-email.md
---

# Admin availability: copy selected days, empty-week reminder, complete hold mail

## Executive summary

Ethan opens tutoring hours one stretch at a time. The same hours often repeat each week, so that form makes him rebuild the calendar by hand. This brief keeps him in control: he selects the days to copy, and next week stays empty until he does.

A daily check mails him when the next 7 Arizona days have no opened stretches. A week he marks closed stays silent. Hold mail already arrives; the body will also show the customer email, while From stays the site sender and Reply-To stays the customer.

v1 is the availability page, the reminder, the closed-week mark, that hold-mail line, and a booking note that tells the family Ethan was notified and will confirm by email, and by text message if they entered a phone number. Design the page next, then implement.

## Problem

Ethan opens tutoring hours on the availability page by adding one stretch on one day. The same hours often repeat each week, and the page has no way to carry chosen days forward. Future weeks stay empty until someone re-enters each stretch. The live calendar currently has no open hours.

Hold mail already reaches the admin inbox. The customer types student name, email, phone, and a topic or note. The mail body includes student, phone, and topic. The customer email is only on Reply-To, so the address can be missing from the message the admin reads.

After a hold, the family sees that the hour is held and that Ethan sees it on the availability page. The page does not say that Ethan was notified, or that he will confirm by email or text message.

## Solution

Keep the current stretch rule: one-hour lessons, 30 minutes of travel, Arizona time. Keep the Day / From / To form for the first fill and for one-off days.

Show the availability page as one week at a time, with a way to move to the previous or next week. Each day that has free time can be selected. Copy sends those stretches to the same weekdays the following week. Copying happens only when the admin asks. Nothing fills a future week on its own.

```mermaid
flowchart LR
  add[Add a stretch] --> week[This week]
  week --> select[Select days]
  select --> copy[Copy to next week]
  copy --> next[Next week]
  check[Daily 8 AM check] --> empty{Next 7 days empty?}
  empty -->|yes, and week not closed| mail[Remind admin]
  empty -->|closed or hours exist| quiet[Stay silent]
```

Once a day at 8:00 AM Arizona time, the Worker checks the next 7 Arizona days. If that span has no opened stretches, it mails the admin once, with a link to the availability page. A week marked as intentionally closed stays silent.

Hold mail keeps the site From address and Reply-To set to the customer. The body adds the customer email so every form field is visible. Reply then goes to that address.

After a family reserves an hour, the confirmation note says a notification about the hold was sent to Ethan, and that he will confirm by email. If they entered a phone number, Ethan sends a text message to confirm, and the note says so.

## What makes it different

The useful change is control. A usual week can be copied without the calendar writing itself. Day selection keeps a skipped Tuesday from riding along with Thursday. The reminder covers the cost of that control: a forgotten empty week.

Doing nothing leaves the current Day / From / To form, an inbox that hides the customer email in Reply-To, and a confirmation that never says Ethan will follow up.

## Who it serves

Primary: Ethan, opening hours and reading hold mail, often on a phone.

Secondary: families booking clarinet or math. They need next week’s hours to exist, and they need to know the hold is waiting on Ethan’s confirmation. They do not use the admin page.

## Success criteria

- The admin can copy selected days to the following week in one action, and an unselected day stays unchanged.
- A future week stays empty until the admin copies or adds stretches.
- When the next 7 Arizona days have no opened stretches, the admin receives one reminder mail. A week marked closed sends none.
- A hold mail body shows student name, email, phone, and topic or note, matching what the family typed.
- After a hold, the family sees that Ethan was notified, and that he will confirm by email, and by text message if they entered a phone number.

## Scope

**In v1**

- Keep Day / From / To for first fill and one-off days.
- Show one week at a time. Select days and copy those stretches to the same weekdays next week.
- Copy open availability only. Leave reserved hours on the week where the family booked them.
- If a target day already has a stretch, skip that day and say so.
- Daily empty-week check at 8:00 AM Arizona time, one reminder per empty span, closed-week mark.
- Hold mail body includes the customer email. From stays the site sender. Reply-To stays the customer.
- After a hold, the family confirmation says Ethan was notified and will confirm by email, and by text message if a phone number was entered.
- When a phone number was entered, Ethan sends a text message to confirm the hold.

**Outside v1**

- Automatic copy or a usual week that rolls forward on its own.
- Using the customer email as the From address.
- A reminder when next week is fully booked.
- Changing the 1-hour lesson and 30-minute travel rule.
- Automatic text messages from the site. Ethan sends the text himself when a phone number was entered.

## Vision

Later, the admin could copy selected days more than one week ahead, or keep a saved usual week and apply it only when asked.

## Assumptions

- The current Day / From / To form stays for first fill and one-off days.
- A one-week view is clearer than the current next-10-days list.
- The empty-week check runs at 8:00 AM Arizona time.
- After this brief, design the availability page, then implement.
- Email confirmation always happens, because email is required. A text message is sent only when the family entered a phone number.
- The site does not send the text. Ethan texts himself to confirm.
