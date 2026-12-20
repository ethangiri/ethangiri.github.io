import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import worker from "./index.ts";
import { reminderText } from "./reminder-mail.ts";
import { addDays, mondayOf, phoenixDateTimeUtc, phoenixParts } from "./time.ts";

if (typeof crypto.subtle.timingSafeEqual !== "function") {
  crypto.subtle.timingSafeEqual = (a, b) => {
    const left = a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const right = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    if (left.byteLength !== right.byteLength) return false;
    let diff = 0;
    for (let index = 0; index < left.byteLength; index += 1) diff |= left[index] ^ right[index];
    return diff === 0;
  };
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const PASSWORD = "test-password";
const NOTIFY = "teacher@example.com";
const FROM = "holds@example.com";

type Sent = EmailMessageBuilder;

function phoenixToday(): string {
  const parts = phoenixParts(new Date());
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function memoryDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of [
    "0001_init.sql",
    "0002_claim.sql",
    "0003_service.sql",
    "0004_windows.sql",
    "0005_gap_and_login.sql",
    "0006_closed_weeks.sql",
  ]) {
    sqlite.exec(readFileSync(new URL(`../../migrations/${file}`, import.meta.url), "utf8"));
  }

  function prepare(sql: string) {
    let params: unknown[] = [];
    const statement = {
      bind(...args: unknown[]) {
        params = args;
        return statement;
      },
      first() {
        const row = sqlite.prepare(sql).get(...params);
        return Promise.resolve(row ?? null);
      },
      all() {
        return Promise.resolve({ results: sqlite.prepare(sql).all(...params) });
      },
      run() {
        const result = sqlite.prepare(sql).run(...params);
        return Promise.resolve({ meta: { changes: Number(result.changes) } });
      },
    };
    return statement;
  }

  return {
    sqlite,
    prepare,
    async batch(statements: { run: () => Promise<{ meta: { changes: number } }> }[]) {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const statement of statements) out.push(await statement.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

function testEnv(
  db: ReturnType<typeof memoryDb>,
  send: (message: Sent) => Promise<{ messageId: string }>,
  mail = true,
) {
  return {
    DB: db,
    ADMIN_PASSWORD: PASSWORD,
    TURNSTILE_SITEKEY: "site",
    TURNSTILE_SECRET: "secret",
    TURNSTILE_HOSTNAMES: "example.com",
    BOOKING_NOTIFY_EMAIL: mail ? NOTIFY : "",
    BOOKING_FROM_EMAIL: mail ? FROM : "",
    EMAIL: mail ? { send } : undefined,
  } as Env;
}

const ctx = {
  waitUntil() {},
  passThroughOnException() {},
};

async function login(env: Env): Promise<string> {
  const response = await worker.fetch(
    new Request("https://tutoring.example/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: PASSWORD }),
    }),
    env,
    ctx,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { token: string };
  return body.token;
}

async function admin(
  env: Env,
  token: string,
  path: string,
  init: { method?: string; json?: unknown } = {},
): Promise<Response> {
  return worker.fetch(
    new Request(`https://tutoring.example${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${token}`,
        ...(init.json !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    }),
    env,
    ctx,
  );
}

function sourceMonday(): string {
  const monday = mondayOf(phoenixToday());
  assert.ok(monday);
  const next = addDays(monday, 7);
  assert.ok(next);
  return next;
}

async function addStretch(env: Env, token: string, date: string, start = 15 * 60, end = 17 * 60) {
  const response = await admin(env, token, "/api/admin/windows", {
    method: "POST",
    json: { date, startMinutes: start, endMinutes: end },
  });
  assert.equal(response.status, 201);
  return (await response.json()) as { window: { id: string; startsAt: string; slots: string[] } };
}

async function week(env: Env, token: string, monday: string) {
  const to = addDays(monday, 7);
  const response = await admin(env, token, `/api/admin/slots?from=${monday}&to=${to}`);
  assert.equal(response.status, 200);
  return (await response.json()) as {
    closed: boolean;
    windows: { startsAt: string; endsAt: string }[];
    slots: { startsAt: string; status: string }[];
  };
}

function datesOn(windows: { startsAt: string }[], date: string): number {
  return windows.filter((item) => {
    const parts = phoenixParts(new Date(item.startsAt));
    return `${parts.year}-${parts.month}-${parts.day}` === date;
  }).length;
}

test("copy writes open stretches onto the same weekdays next week and leaves reserved hours", async () => {
  const db = memoryDb();
  const env = testEnv(db, async () => ({ messageId: "m" }));
  const token = await login(env);
  const monday = sourceMonday();
  const thursday = addDays(monday, 3);
  const friday = addDays(monday, 4);
  const nextMonday = addDays(monday, 7);
  assert.ok(thursday && friday && nextMonday);
  const created = await addStretch(env, token, thursday, 15 * 60 + 15, 17 * 60 + 45);
  await addStretch(env, token, friday, 16 * 60, 17 * 60);
  db.sqlite.prepare(`UPDATE slots SET status = 'booked' WHERE starts_at = ?1`).run(created.window.slots[1]);
  db.sqlite
    .prepare(
      `INSERT INTO bookings (id, slot_id, student_name, email, phone, topic, service, created_at)
       SELECT 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', id, 'Maya', 'parent@example.com', '', '', 'music', '2026-12-20T00:00:00.000Z'
       FROM slots WHERE starts_at = ?1`,
    )
    .run(created.window.slots[1]);

  const copied = await admin(env, token, "/api/admin/windows/copy", {
    method: "POST",
    json: { dates: [thursday, friday] },
  });
  assert.equal(copied.status, 200);
  const result = (await copied.json()) as { copied: string[]; skipped: unknown[] };
  assert.deepEqual(result.copied, [thursday, friday]);
  assert.deepEqual(result.skipped, []);

  const next = await week(env, token, nextMonday);
  const nextThursday = addDays(thursday, 7);
  const nextFriday = addDays(friday, 7);
  assert.ok(nextThursday && nextFriday);
  assert.equal(datesOn(next.windows, nextThursday), 1);
  assert.equal(datesOn(next.windows, nextFriday), 1);
  assert.equal(next.slots.every((slot) => slot.status === "open"), true);
  const shown = await week(env, token, monday);
  assert.equal(shown.slots.some((slot) => slot.status === "booked"), true);
});

test("copy skips a filled destination day and still copies the others", async () => {
  const db = memoryDb();
  const env = testEnv(db, async () => ({ messageId: "m" }));
  const token = await login(env);
  const monday = sourceMonday();
  const thursday = addDays(monday, 3);
  const friday = addDays(monday, 4);
  const nextMonday = addDays(monday, 7);
  const nextThursday = thursday ? addDays(thursday, 7) : null;
  assert.ok(thursday && friday && nextMonday && nextThursday);
  await addStretch(env, token, thursday);
  await addStretch(env, token, friday);
  await addStretch(env, token, nextThursday, 10 * 60, 11 * 60);

  const copied = await admin(env, token, "/api/admin/windows/copy", {
    method: "POST",
    json: { dates: [thursday, friday] },
  });
  const result = (await copied.json()) as { copied: string[]; skipped: { date: string; reason: string }[] };
  assert.deepEqual(result.copied, [friday]);
  assert.deepEqual(result.skipped, [{ date: thursday, reason: "filled" }]);
  const next = await week(env, token, nextMonday);
  assert.equal(datesOn(next.windows, nextThursday), 1);
  const nextFriday = addDays(friday, 7);
  assert.ok(nextFriday);
  assert.equal(datesOn(next.windows, nextFriday), 1);
});

test("copy from a closed week reopens the shown week and a closed next week", async () => {
  const db = memoryDb();
  const env = testEnv(db, async () => ({ messageId: "m" }));
  const token = await login(env);
  const monday = sourceMonday();
  const thursday = addDays(monday, 3);
  const nextMonday = addDays(monday, 7);
  assert.ok(thursday && nextMonday);
  await addStretch(env, token, thursday);
  assert.equal((await admin(env, token, "/api/admin/weeks/close", { method: "POST", json: { monday } })).status, 200);
  assert.equal(
    (await admin(env, token, "/api/admin/weeks/close", { method: "POST", json: { monday: nextMonday } })).status,
    200,
  );
  assert.equal((await week(env, token, monday)).closed, true);

  const copied = await admin(env, token, "/api/admin/windows/copy", {
    method: "POST",
    json: { dates: [thursday] },
  });
  assert.equal(copied.status, 200);
  assert.equal((await week(env, token, monday)).closed, false);
  const next = await week(env, token, nextMonday);
  assert.equal(next.closed, false);
  const nextThursday = addDays(thursday, 7);
  assert.ok(nextThursday);
  assert.equal(datesOn(next.windows, nextThursday), 1);
});

test("adding a stretch leaves a closed week closed", async () => {
  const db = memoryDb();
  const env = testEnv(db, async () => ({ messageId: "m" }));
  const token = await login(env);
  const monday = sourceMonday();
  const thursday = addDays(monday, 3);
  assert.ok(thursday);
  assert.equal((await admin(env, token, "/api/admin/weeks/close", { method: "POST", json: { monday } })).status, 200);
  await addStretch(env, token, thursday);
  const shown = await week(env, token, monday);
  assert.equal(shown.closed, true);
  assert.equal(shown.windows.length, 1);
});

test("copy skips a destination day that is not bookable", async () => {
  const db = memoryDb();
  const env = testEnv(db, async () => ({ messageId: "m" }));
  const token = await login(env);
  const todayMonday = mondayOf(phoenixToday());
  assert.ok(todayMonday);
  const pastMonday = addDays(todayMonday, -14);
  assert.ok(pastMonday);
  const thursday = addDays(pastMonday, 3);
  assert.ok(thursday);
  const startsAt = phoenixDateTimeUtc(thursday, 15 * 60);
  const endsAt = phoenixDateTimeUtc(thursday, 16 * 60);
  assert.ok(startsAt && endsAt);
  const windowId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  db.sqlite.prepare(`INSERT INTO windows (id, starts_at, ends_at) VALUES (?1, ?2, ?3)`).run(windowId, startsAt, endsAt);
  db.sqlite
    .prepare(`INSERT INTO slots (id, starts_at, status, window_id) VALUES (?1, ?2, 'open', ?3)`)
    .run("dddddddd-dddd-4ddd-8ddd-dddddddddddd", startsAt, windowId);

  const copied = await admin(env, token, "/api/admin/windows/copy", {
    method: "POST",
    json: { dates: [thursday] },
  });
  assert.equal(copied.status, 200);
  const result = (await copied.json()) as { copied: string[]; skipped: { date: string; reason: string }[] };
  assert.deepEqual(result.copied, []);
  assert.deepEqual(result.skipped, [{ date: thursday, reason: "unbookable" }]);
  const destMonday = addDays(pastMonday, 7);
  assert.ok(destMonday);
  assert.equal((await week(env, token, destMonday)).windows.length, 0);
});

test("the empty-span reminder mails once, stays silent when the span is closed, and logs a missing mail config", async () => {
  const db = memoryDb();
  const sent: Sent[] = [];
  const env = testEnv(db, async (message) => {
    sent.push(message);
    return { messageId: "r1" };
  });
  await worker.scheduled({} as ScheduledController, env, ctx);
  await worker.scheduled({} as ScheduledController, env, ctx);
  assert.equal(sent.length, 1);
  const today = phoenixToday();
  const end = addDays(today, 6);
  assert.ok(end);
  assert.equal(sent[0].text, reminderText(today, end));
  assert.match(sent[0].text ?? "", /https:\/\/www\.ethangiri\.com\/admin/);
  assert.equal(typeof sent[0].from === "object" && sent[0].from && "email" in sent[0].from ? sent[0].from.email : sent[0].from, FROM);

  const closedDb = memoryDb();
  const silent: Sent[] = [];
  const closedEnv = testEnv(closedDb, async (message) => {
    silent.push(message);
    return { messageId: "r2" };
  });
  const mondays = new Set<string>();
  for (let index = 0; index < 7; index += 1) {
    const day = addDays(today, index);
    const monday = day ? mondayOf(day) : null;
    if (monday) mondays.add(monday);
  }
  for (const monday of mondays) {
    closedDb.sqlite.prepare(`INSERT INTO closed_weeks (monday) VALUES (?1)`).run(monday);
  }
  await worker.scheduled({} as ScheduledController, closedEnv, ctx);
  assert.equal(silent.length, 0);

  const partialDb = memoryDb();
  const partialSent: Sent[] = [];
  const partialEnv = testEnv(partialDb, async (message) => {
    partialSent.push(message);
    return { messageId: "r3" };
  });
  const firstMonday = mondayOf(today);
  const lastDay = addDays(today, 6);
  const lastMonday = lastDay ? mondayOf(lastDay) : null;
  assert.ok(firstMonday && lastMonday);
  if (lastMonday !== firstMonday) {
    partialDb.sqlite.prepare(`INSERT INTO closed_weeks (monday) VALUES (?1)`).run(lastMonday);
    await worker.scheduled({} as ScheduledController, partialEnv, ctx);
    assert.equal(partialSent.length, 1);
  } else {
    const nextMonday = addDays(firstMonday, 7);
    assert.ok(nextMonday);
    partialDb.sqlite.prepare(`INSERT INTO closed_weeks (monday) VALUES (?1)`).run(nextMonday);
    await worker.scheduled({} as ScheduledController, partialEnv, ctx);
    assert.equal(partialSent.length, 1);
  }

  const missingDb = memoryDb();
  const missingEnv = testEnv(missingDb, async () => ({ messageId: "nope" }), false);
  const logs: string[] = [];
  const previous = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  };
  try {
    await worker.scheduled({} as ScheduledController, missingEnv, ctx);
  } finally {
    console.log = previous;
  }
  assert.equal(logs.some((line) => line.includes("email_failed")), true);
});

test("a fully reserved stretch still counts as opened, so the reminder stays silent", async () => {
  const db = memoryDb();
  const sent: Sent[] = [];
  const env = testEnv(db, async (message) => {
    sent.push(message);
    return { messageId: "r4" };
  });
  const token = await login(env);
  const today = phoenixToday();
  const openDay = addDays(today, 1);
  assert.ok(openDay);
  const created = await addStretch(env, token, openDay, 15 * 60, 16 * 60);
  db.sqlite.prepare(`UPDATE slots SET status = 'booked' WHERE window_id = ?1`).run(created.window.id);
  await worker.scheduled({} as ScheduledController, env, ctx);
  assert.equal(sent.length, 0);
});

test("adding a stretch does not copy it to next week", async () => {
  const env = testEnv(memoryDb(), async () => ({ messageId: "m" }));
  const token = await login(env);
  const monday = sourceMonday();
  const thursday = addDays(monday, 3);
  const nextMonday = addDays(monday, 7);
  assert.ok(thursday && nextMonday);
  await addStretch(env, token, thursday);
  const next = await week(env, token, nextMonday);
  assert.equal(next.windows.length, 0);
  assert.equal(next.slots.length, 0);
});

test("a past day cannot receive a new stretch", async () => {
  const env = testEnv(memoryDb(), async () => ({ messageId: "m" }));
  const token = await login(env);
  const yesterday = addDays(phoenixToday(), -1);
  assert.ok(yesterday);
  const response = await admin(env, token, "/api/admin/windows", {
    method: "POST",
    json: { date: yesterday, startMinutes: 15 * 60, endMinutes: 16 * 60 },
  });
  assert.equal(response.status, 400);
});

test("Availability keeps past days visible, blocks empty-day select, and names skipped days", () => {
  const admin = readFileSync(join(ROOT, "admin.html"), "utf8");
  assert.match(admin, /if \(date < today\) section.className = "past"/);
  assert.match(admin, /heading\.textContent = longDay\(date\)/);
  assert.match(admin, /if \(dayHasFreeTime\(date\)\)/);
  assert.match(admin, /copyDays\.disabled/);
  assert.match(admin, /already has a stretch/);
});

test("a hold confirmation names email, and text only when a phone was entered", () => {
  const booking = readFileSync(join(ROOT, "booking.js"), "utf8");
  assert.match(booking, /Ethan was notified\. He will confirm by text message\./);
  assert.match(booking, /Ethan was notified\. He will confirm by email\./);
  assert.equal(booking.includes("confirm by email and by text message"), false);
});

test("a failed hold keeps the error line and hides the confirmation", () => {
  const booking = readFileSync(join(ROOT, "booking.js"), "utf8");
  assert.match(booking, /if \(!confirmed\.hidden\) return;/);
  assert.match(booking, /if \(confirmed\.hidden\) setStatus\(error\.message, "error"\);/);
  const clarinet = readFileSync(join(ROOT, "clarinet.html"), "utf8");
  const math = readFileSync(join(ROOT, "math.html"), "utf8");
  assert.match(clarinet, /id="confirmed" hidden/);
  assert.match(math, /id="confirmed" hidden/);
});
