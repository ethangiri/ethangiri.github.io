---
title: 'Home nav and math lesson rate'
type: feature
ticket: ''
created: 2026-12-13
status: built
baseline_revision: b16b4ef682d488b90e513bfde9c3ebdc3c047055
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The top bar still says Ethan Giri and still offers Music, About, and, on the home page, Book. The math page never states an hourly rate or the same travel limit as clarinet lessons.

**Approach:** On every page's top bar, the left link reads Home, and the Music and About links are gone. Book is removed only from the home page. Clarinet, math, and availability keep Book. The home page Music and About sections stay, and the footer still says Ethan Giri. The math page shows $25 per hour and the same travel limit as clarinet: within 5 miles of Basha High School.

**Success:** The home top bar is Home, Clarinet, and Math. The math page states $25 per hour and travel within 5 miles of Basha High School.

</frozen-after-approval>

## Implementation Notes

Oneshot: well under 100 lines, four HTML files plus the shared detail-row rules the math page does not have yet. No booking, calendar, or Worker behavior changes.

The top-left brand is the word Home on the home, clarinet, math, and availability pages. The stylesheet already uppercases it, and the decorative period is gone. Footers still say Ethan Giri. Book is gone only from the home page. `booking.js` still opens the Book menu because the availability page uses it. The math travel line is the clarinet sentence about a 5-mile radius of Basha High School. The rate note is "One-on-one tutoring for algebra through calculus." The detail-row layout went into `look.css` because the math page had no rules for it; clarinet already had them inline, and `look.css` already overrode the value size. Chrome headless screenshots of home, math (wide and 390px), lessons, and availability match that. Computer Use was unavailable, so the check was headless Chrome plus the served HTML.

## Plan Change Log

## Review Triage Log

Quick review: no findings.

## Verification

**Manual checks (if no CLI):**
- Home top bar reads Home, Clarinet, and Math. No Music, About, or Book. The Music and About sections are still on the page. The large name in the hero is still Ethan Giri.
- Clarinet, math, and availability top bars read Home, then Clarinet and Math. Music and About are gone. Book remains on those three pages.
- Math shows $25 per hour and travel within 5 miles of Basha High School. Clarinet still shows $30 per hour and the same travel limit.
- Footers still say Ethan Giri.
