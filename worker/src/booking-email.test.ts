import assert from "node:assert/strict";
import test from "node:test";
import worker from "./index.ts";
import { composeHoldMail, type HoldNotice } from "./hold-mail.ts";
import { formatPhoenixWhen } from "./time.ts";

const SLOT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NOTIFY = "teacher@example.com";
const FROM = "holds@example.com";
const STUDENT = "Zelda Q. Nightingale";

function notice(overrides: Partial<HoldNotice> = {}): HoldNotice {
  return {
    bookingId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    startsAt: "2026-10-15T23:00:00.000Z",
    service: "music",
    studentName: STUDENT,
    email: "parent@example.com",
    phone: "480-555-0100",
    topic: "",
    upcoming: 1,
    cap: 2,
    ...overrides,
  };
}

test("the subject is the service and Phoenix time, and the child name stays in the body", () => {
  const mail = composeHoldMail(notice(), NOTIFY, FROM);
  assert.equal(mail.subject, "Clarinet Thu, Oct 15, 4:00 PM");
  assert.equal(mail.subject?.includes("Zelda"), false);
  assert.equal(mail.replyTo, "parent@example.com");
  assert.equal(mail.to, NOTIFY);
  assert.equal(mail.text?.split("\n")[0], "Held, not yet accepted by you.");
  assert.match(mail.text ?? "", /Student: Zelda Q\. Nightingale/);
  assert.match(mail.text ?? "", /Email: parent@example.com/);
  assert.match(mail.text ?? "", /Topic: not given/);
  assert.match(mail.text ?? "", /Upcoming: 1 of 2/);
  assert.match(mail.text ?? "", /America\/Phoenix/);
});

test("a hold from the notify address is marked TEST, and math is not clarinet", () => {
  const own = composeHoldMail(notice({ email: NOTIFY }), NOTIFY, FROM);
  assert.equal(own.subject, "TEST Clarinet Thu, Oct 15, 4:00 PM");
  const math = composeHoldMail(notice({ service: "math", topic: "fractions" }), NOTIFY, FROM);
  assert.equal(math.subject, "Math Thu, Oct 15, 4:00 PM");
  assert.match(math.text ?? "", /Topic: fractions/);
});

type DbStep =
  | { op: "first"; value: unknown }
  | { op: "all"; value: unknown }
  | { op: "batch"; value: { meta: { changes: number } }[] };

function fakeDb(steps: DbStep[]) {
  let index = 0;
  function take(op: DbStep["op"]): unknown {
    const step = steps[index++];
    if (!step || step.op !== op) throw new Error(`expected ${op} at step ${index}, got ${step?.op ?? "end"}`);
    return step.value;
  }
  function prepare() {
    const statement = {
      bind() {
        return statement;
      },
      first() {
        return Promise.resolve(take("first"));
      },
      all() {
        return Promise.resolve(take("all"));
      },
    };
    return statement;
  }
  return {
    prepare,
    batch() {
      return Promise.resolve(take("batch"));
    },
  };
}

function openSlot(startsAt: string) {
  return { id: SLOT_ID, starts_at: startsAt, status: "open", window_id: null };
}

function successSteps(startsAt: string, upcomingAfter = 1): DbStep[] {
  return [
    { op: "first", value: { n: 0 } },
    { op: "first", value: openSlot(startsAt) },
    { op: "all", value: { results: [] } },
    { op: "batch", value: [{ meta: { changes: 1 } }, { meta: { changes: 1 } }] },
    { op: "first", value: { n: upcomingAfter } },
  ];
}

type Sent = EmailMessageBuilder;

function testEnv(db: ReturnType<typeof fakeDb>, send: (message: Sent) => Promise<{ messageId: string }>) {
  return {
    DB: db,
    ADMIN_PASSWORD: "test-password",
    TURNSTILE_SITEKEY: "site",
    TURNSTILE_SECRET: "secret",
    TURNSTILE_HOSTNAMES: "example.com",
    BOOKING_NOTIFY_EMAIL: NOTIFY,
    BOOKING_FROM_EMAIL: FROM,
    EMAIL: { send },
  } as Env;
}

function bookRequest(body: Record<string, unknown>): Request {
  return new Request("https://tutoring.example/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://www.ethangiri.com" },
    body: JSON.stringify({
      slotId: SLOT_ID,
      service: "music",
      studentName: STUDENT,
      email: "parent@example.com",
      phone: "480-555-0100",
      topic: "",
      "cf-turnstile-response": "token",
      ...body,
    }),
  });
}

async function withTurnstile<T>(run: () => Promise<T>): Promise<T> {
  const previous = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ success: true, hostname: "example.com", metadata: { result_with_testing_key: true } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  try {
    return await run();
  } finally {
    globalThis.fetch = previous;
  }
}

function captureLogs(): { lines: string[]; restore: () => void } {
  const lines: string[] = [];
  const previous = console.log;
  console.log = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  return { lines, restore: () => { console.log = previous; } };
}

test("a committed hold schedules one plain-text mail and returns 201 before the mailer answers", async () => {
  const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sent: Sent[] = [];
  const jobs: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      jobs.push(promise);
    },
    passThroughOnException() {},
  };
  const logs = captureLogs();
  try {
    const response = await withTurnstile(() =>
      Promise.race([
        worker.fetch(
          bookRequest({}),
          testEnv(fakeDb(successSteps(startsAt)), async (message) => {
            sent.push(message);
            await gate;
            return { messageId: "m1" };
          }),
          ctx,
        ),
        new Promise<Response>((_, reject) => setTimeout(() => reject(new Error("201 waited on the mailer")), 400)),
      ]),
    );
    assert.equal(response.status, 201);
    const body = (await response.json()) as { booking: { id: string } };
    release();
    await Promise.all(jobs);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].subject, `Clarinet ${formatPhoenixWhen(startsAt)}`);
    assert.equal(sent[0].subject?.includes("Zelda"), false);
    assert.equal(sent[0].replyTo, "parent@example.com");
    assert.equal(typeof sent[0].from === "object" && sent[0].from && "email" in sent[0].from ? sent[0].from.email : sent[0].from, FROM);
    assert.match(sent[0].text ?? "", /Email: parent@example.com/);
    assert.match(sent[0].text ?? "", new RegExp(`Booking: ${body.booking.id}`));
    assert.equal(sent[0].text?.includes("text/html"), false);
    const created = logs.lines.map((line) => JSON.parse(line) as { event: string });
    assert.equal(created.some((entry) => entry.event === "booking_created"), true);
    assert.equal(created.some((entry) => entry.event === "email_failed"), false);
  } finally {
    release();
    logs.restore();
  }
});

test("a failed send still returns 201 and logs email_failed with the booking id", async () => {
  const startsAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString();
  const jobs: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      jobs.push(promise);
    },
    passThroughOnException() {},
  };
  const logs = captureLogs();
  try {
    const response = await withTurnstile(() =>
      worker.fetch(
        bookRequest({}),
        testEnv(fakeDb(successSteps(startsAt)), async () => {
          throw new Error("smtp down");
        }),
        ctx,
      ),
    );
    assert.equal(response.status, 201);
    const body = (await response.json()) as { booking: { id: string } };
    await Promise.all(jobs);
    const failed = logs.lines.map((line) => JSON.parse(line) as { event: string; bookingId?: string }).find((entry) => entry.event === "email_failed");
    assert.deepEqual(failed, { event: "email_failed", bookingId: body.booking.id });
  } finally {
    logs.restore();
  }
});

test("a hold that does not commit does not send mail", async () => {
  const startsAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
  let sends = 0;
  const jobs: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      jobs.push(promise);
    },
    passThroughOnException() {},
  };
  const steps: DbStep[] = [
    { op: "first", value: { n: 0 } },
    { op: "first", value: openSlot(startsAt) },
    { op: "all", value: { results: [] } },
    { op: "batch", value: [{ meta: { changes: 0 } }, { meta: { changes: 0 } }] },
    { op: "first", value: { n: 0 } },
  ];
  const response = await withTurnstile(() =>
    worker.fetch(
      bookRequest({}),
      testEnv(fakeDb(steps), async () => {
        sends += 1;
        return { messageId: "nope" };
      }),
      ctx,
    ),
  );
  await Promise.all(jobs);
  assert.equal(response.status, 409);
  assert.equal(sends, 0);
  assert.equal(jobs.length, 0);
});
