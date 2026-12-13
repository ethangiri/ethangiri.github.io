import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  isBookableInstant,
  isReservableInstant,
  lessonStarts,
  formatPhoenixWhen,
  phoenixDateTimeUtc,
  phoenixMidnightUtc,
  phoenixSlotUtc,
  rangeUtc,
  tooClose,
} from "./time.ts";

test("4:00 PM Arizona is 23:00 UTC", () => {
  assert.equal(phoenixSlotUtc("2026-10-15", 16), "2026-10-15T23:00:00.000Z");
});

test("a lesson instant is written in Phoenix time, not UTC", () => {
  assert.equal(formatPhoenixWhen("2026-10-15T23:00:00.000Z"), "Thu, Oct 15, 4:00 PM");
});

test("8:00 PM Arizona is 03:00 UTC the next day", () => {
  assert.equal(phoenixSlotUtc("2026-10-15", 20), "2026-10-16T03:00:00.000Z");
});

test("hours outside 8 AM–8 PM are rejected", () => {
  assert.equal(phoenixSlotUtc("2026-10-15", 7), null);
  assert.equal(phoenixSlotUtc("2026-10-15", 21), null);
});

test("impossible dates are rejected", () => {
  assert.equal(phoenixSlotUtc("2026-02-31", 10), null);
  assert.equal(phoenixMidnightUtc("2026-02-31"), null);
});

test("3:15 PM Arizona is 22:15 UTC", () => {
  assert.equal(phoenixDateTimeUtc("2026-10-18", 15 * 60 + 15), "2026-10-18T22:15:00.000Z");
});

test("a stretch tiles into lessons with 30 minutes of travel", () => {
  const start = phoenixDateTimeUtc("2026-10-18", 15 * 60 + 15);
  const shortEnd = phoenixDateTimeUtc("2026-10-18", 17 * 60 + 15);
  const longEnd = phoenixDateTimeUtc("2026-10-18", 17 * 60 + 45);
  assert.ok(start && shortEnd && longEnd);
  assert.deepEqual(lessonStarts(start, shortEnd), [start]);
  assert.deepEqual(lessonStarts(start, longEnd), [start, "2026-10-18T23:45:00.000Z"]);
});

test("lessons 30 minutes apart are allowed and closer lessons are not", () => {
  const first = "2026-10-18T22:00:00.000Z";
  assert.equal(tooClose(first, "2026-10-18T23:30:00.000Z"), false);
  assert.equal(tooClose(first, "2026-10-18T23:15:00.000Z"), true);
  assert.equal(tooClose(first, "2026-10-18T23:00:00.000Z"), true);
});

test("8:00 AM and 9:00 PM are on the grid, and the minutes outside it are not", () => {
  assert.equal(phoenixDateTimeUtc("2026-10-18", 8 * 60), "2026-10-18T15:00:00.000Z");
  assert.equal(phoenixDateTimeUtc("2026-10-18", 21 * 60), "2026-10-19T04:00:00.000Z");
  assert.equal(phoenixDateTimeUtc("2026-10-18", 8 * 60 - 15), null);
  assert.equal(phoenixDateTimeUtc("2026-10-18", 21 * 60 + 15), null);
  assert.equal(phoenixDateTimeUtc("2026-10-18", 8 * 60 + 7), null);
});

test("a past instant and an instant past 56 days are not bookable", () => {
  const now = new Date("2026-10-18T15:00:00.000Z");
  assert.equal(isBookableInstant("2026-10-18T14:59:59.000Z", now), false);
  assert.equal(isBookableInstant("2026-10-18T15:00:00.000Z", now), false);
  assert.equal(isBookableInstant("2026-10-18T15:00:01.000Z", now), true);
  const horizon = new Date(now.getTime() + 56 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(isBookableInstant(horizon, now), true);
  assert.equal(isBookableInstant(new Date(now.getTime() + 56 * 24 * 60 * 60 * 1000 + 1000).toISOString(), now), false);
});

test("a reservation needs two hours of notice and still ends at 56 days", () => {
  const now = new Date("2026-10-18T15:00:00.000Z");
  assert.equal(isReservableInstant(new Date(now.getTime() + 2 * 60 * 60 * 1000 - 1000).toISOString(), now), false);
  assert.equal(isReservableInstant(new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString(), now), true);
  const horizon = new Date(now.getTime() + 56 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(isReservableInstant(horizon, now), true);
  assert.equal(isReservableInstant(new Date(now.getTime() + 56 * 24 * 60 * 60 * 1000 + 1000).toISOString(), now), false);
});

test("a week query can cover 14 days and no more", () => {
  assert.equal(rangeUtc("2026-10-12", "2026-10-12"), null);
  assert.equal(rangeUtc("2026-10-18", "2026-10-12"), null);
  assert.deepEqual(rangeUtc("2026-10-12", "2026-10-19"), {
    start: "2026-10-12T07:00:00.000Z",
    end: "2026-10-19T07:00:00.000Z",
  });
  assert.deepEqual(rangeUtc("2026-10-12", "2026-10-26"), {
    start: "2026-10-12T07:00:00.000Z",
    end: "2026-10-26T07:00:00.000Z",
  });
  assert.equal(rangeUtc("2026-10-12", "2026-10-27"), null);
});

test("Arizona midnight and week math stay on the calendar date", () => {
  assert.equal(phoenixMidnightUtc("2026-10-12"), "2026-10-12T07:00:00.000Z");
  assert.equal(addDays("2026-10-12", 6), "2026-10-18");
  assert.equal(addDays("2026-10-12", -1), "2026-10-11");
});
