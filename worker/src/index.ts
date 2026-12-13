import {
  isBookableInstant,
  isReservableInstant,
  lessonStarts,
  phoenixDateTimeUtc,
  rangeUtc,
  tooClose,
  BOOKING_LEAD_MS,
  LESSON_MS,
  TRAVEL_MS,
} from "./time.ts";
import { deliverHoldMail } from "./hold-mail.ts";
import { turnstileAccepted, type TurnstileResult } from "./turnstile.ts";

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ALLOWED_ORIGINS = new Set([
  "https://www.ethangiri.com",
  "https://ethangiri.com",
  "https://ethangiri.github.io",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type SlotRow = { id: string; starts_at: string; status: string; window_id: string | null };
type AdminRow = SlotRow & {
  booking_id: string | null;
  student_name: string | null;
  email: string | null;
  phone: string | null;
  topic: string | null;
  service: string | null;
};

const SERVICES = new Set(["math", "music"]);
const MAX_UPCOMING_PER_EMAIL = 2;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const EMAIL_LIMIT_MESSAGE = "This email already has two lessons reserved. Email Ethan if you need another hour.";
const PERSON_CHECK_MESSAGE = "The person check did not pass. Refresh the page and try again.";

function corsHeaders(request: Request): Headers {
  const headers = new Headers();
  headers.set("cache-control", "no-store");
  const origin = request.headers.get("Origin");
  if (!origin) return headers;
  const selfOrigin = new URL(request.url).origin;
  if (origin === selfOrigin || ALLOWED_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
    headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
    headers.set("access-control-allow-headers", "Content-Type, Authorization");
    headers.set("access-control-max-age", "86400");
  }
  return headers;
}

function json(request: Request, body: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJson(request: Request): Promise<unknown> {
  if (request.body === null) throw new HttpError(400, "That request was empty.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > 4096) {
      await reader.cancel();
      throw new HttpError(413, "That request is too large.");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buf.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(buf);
  if (!text) throw new HttpError(400, "That request was empty.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "That request wasn't valid JSON.");
  }
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Send those details as JSON.");
  }
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) record[key] = value;
  return record;
}

function requireText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string") throw new HttpError(400, `Enter a ${label}.`);
  const text = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!text) throw new HttpError(400, `Enter a ${label}.`);
  if (text.length > max) throw new HttpError(400, `That ${label} is too long.`);
  return text;
}

function optionalText(value: unknown, label: string, max: number): string {
  if (value == null || value === "") return "";
  return requireText(value, label, max);
}

function cleanPhone(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new HttpError(400, "Enter a phone number or leave it blank.");
  const phone = value.trim();
  if (!phone) return "";
  if (phone.length > 30 || !/^[0-9+().\-\s]+$/.test(phone)) {
    throw new HttpError(400, "Enter a phone number using digits.");
  }
  return phone;
}

function requireUuid(value: string): string {
  if (!UUID_RE.test(value)) throw new HttpError(400, "That hour could not be found.");
  return value;
}

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(sig);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(new Uint8Array(left), new Uint8Array(right));
}

async function issueToken(password: string): Promise<string> {
  const exp = String(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return `${exp}.${await hmac(password, exp)}`;
}

async function tokenValid(token: string, password: string): Promise<boolean> {
  const dot = token.indexOf(".");
  if (dot <= 0 || !password) return false;
  const exp = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d{13}$/.test(exp) || Number(exp) < Date.now()) return false;
  return sameSecret(sig, await hmac(password, exp));
}

async function requireAdmin(request: Request, env: Env): Promise<void> {
  if (!env.ADMIN_PASSWORD) throw new HttpError(500, "Booking admin is not configured.");
  const header = request.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!(await tokenValid(token, env.ADMIN_PASSWORD))) {
    throw new HttpError(401, "Sign in again to edit availability.");
  }
}

function weekRange(url: URL): { start: string; end: string } {
  const range = rangeUtc(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? "");
  if (!range) throw new HttpError(400, "Choose a week to show.");
  return range;
}

async function listOpen(request: Request, env: Env, url: URL): Promise<Response> {
  const range = weekRange(url);
  const earliest = new Date(Date.now() + BOOKING_LEAD_MS).toISOString();
  const result = await env.DB.prepare(
    `SELECT id, starts_at FROM slots
     WHERE status = 'open' AND starts_at >= ?1 AND starts_at < ?2 AND starts_at >= ?3
     ORDER BY starts_at`,
  )
    .bind(range.start, range.end, earliest)
    .all<SlotRow>();
  const slots = (result.results ?? []).map((row) => ({ id: row.id, startsAt: row.starts_at }));
  return json(request, { slots });
}

async function listAdmin(request: Request, env: Env, url: URL): Promise<Response> {
  await requireAdmin(request, env);
  const range = weekRange(url);
  const result = await env.DB.prepare(
    `SELECT s.id, s.starts_at, s.status, s.window_id,
            b.id AS booking_id, b.student_name, b.email, b.phone, b.topic, b.service
     FROM slots s
     LEFT JOIN bookings b ON b.slot_id = s.id
     WHERE s.starts_at >= ?1 AND s.starts_at < ?2
     ORDER BY s.starts_at`,
  )
    .bind(range.start, range.end)
    .all<AdminRow>();
  const windows = await env.DB.prepare(
    `SELECT id, starts_at, ends_at FROM windows
     WHERE starts_at >= ?1 AND starts_at < ?2
     ORDER BY starts_at`,
  )
    .bind(range.start, range.end)
    .all<{ id: string; starts_at: string; ends_at: string }>();
  const slots = (result.results ?? []).map((row) => ({
    id: row.id,
    startsAt: row.starts_at,
    status: row.status,
    windowId: row.window_id,
    booking: row.booking_id
      ? {
          id: row.booking_id,
          studentName: row.student_name ?? "",
          email: row.email ?? "",
          phone: row.phone ?? "",
          topic: row.topic ?? "",
          service: row.service ?? "math",
        }
      : null,
  }));
  return json(request, {
    slots,
    windows: (windows.results ?? []).map((row) => ({ id: row.id, startsAt: row.starts_at, endsAt: row.ends_at })),
  });
}

function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

async function loginBlocked(env: Env, ip: string): Promise<boolean> {
  const row = await env.DB.prepare(`SELECT failures, window_start FROM login_attempts WHERE ip = ?1`)
    .bind(ip)
    .first<{ failures: number; window_start: string }>();
  if (!row) return false;
  return Date.now() - new Date(row.window_start).getTime() < LOGIN_WINDOW_MS && row.failures >= LOGIN_MAX_FAILURES;
}

async function noteLoginFailure(env: Env, ip: string): Promise<void> {
  const now = new Date().toISOString();
  const row = await env.DB.prepare(`SELECT failures, window_start FROM login_attempts WHERE ip = ?1`)
    .bind(ip)
    .first<{ failures: number; window_start: string }>();
  if (!row || Date.now() - new Date(row.window_start).getTime() >= LOGIN_WINDOW_MS) {
    await env.DB.prepare(
      `INSERT INTO login_attempts (ip, failures, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT(ip) DO UPDATE SET failures = 1, window_start = ?2`,
    )
      .bind(ip, now)
      .run();
    return;
  }
  await env.DB.prepare(`UPDATE login_attempts SET failures = failures + 1 WHERE ip = ?1`).bind(ip).run();
}

async function login(request: Request, env: Env): Promise<Response> {
  if (!env.ADMIN_PASSWORD) throw new HttpError(500, "Booking admin is not configured.");
  const ip = clientIp(request);
  if (await loginBlocked(env, ip)) {
    throw new HttpError(429, "Too many sign-in attempts. Wait a few minutes and try again.");
  }
  const body = asRecord(await readJson(request));
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length > 200 || !(await sameSecret(password, env.ADMIN_PASSWORD))) {
    await noteLoginFailure(env, ip);
    throw new HttpError(401, "That password doesn't match.");
  }
  await env.DB.prepare(`DELETE FROM login_attempts WHERE ip = ?1`).bind(ip).run();
  return json(request, { token: await issueToken(env.ADMIN_PASSWORD) });
}

async function createWindow(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env);
  const body = asRecord(await readJson(request));
  const date = requireText(body.date, "date", 10);
  if (typeof body.startMinutes !== "number" || typeof body.endMinutes !== "number") {
    throw new HttpError(400, "Choose a start and end time.");
  }
  const startsAt = phoenixDateTimeUtc(date, body.startMinutes);
  const endsAt = phoenixDateTimeUtc(date, body.endMinutes);
  if (!startsAt || !endsAt || body.endMinutes <= body.startMinutes) {
    throw new HttpError(400, "Choose a start and end on the same day, in 15-minute steps, between 8:00 AM and 9:00 PM.");
  }
  if (!isBookableInstant(startsAt) || new Date(endsAt).getTime() > Date.now() + 56 * 24 * 60 * 60 * 1000) {
    throw new HttpError(400, "Open free time only for the upcoming weeks, and only for times that have not passed.");
  }
  const starts = lessonStarts(startsAt, endsAt);
  if (starts.length === 0) throw new HttpError(400, "Leave at least one hour in that stretch.");

  const lower = new Date(new Date(starts[0]).getTime() - LESSON_MS - TRAVEL_MS).toISOString();
  const upper = new Date(new Date(starts[starts.length - 1]).getTime() + LESSON_MS + TRAVEL_MS).toISOString();
  const existing = await env.DB.prepare(
    `SELECT starts_at FROM slots WHERE starts_at >= ?1 AND starts_at <= ?2`,
  )
    .bind(lower, upper)
    .all<{ starts_at: string }>();
  for (const start of starts) {
    for (const row of existing.results ?? []) {
      if (tooClose(start, row.starts_at)) {
        throw new HttpError(409, "That stretch runs into time you already opened, including the 30 minutes for travel.");
      }
    }
  }

  const windowId = crypto.randomUUID();
  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO windows (id, starts_at, ends_at) VALUES (?1, ?2, ?3)`).bind(windowId, startsAt, endsAt),
      ...starts.map((start) =>
        env.DB.prepare(`INSERT INTO slots (id, starts_at, status, window_id) VALUES (?1, ?2, 'open', ?3)`).bind(
          crypto.randomUUID(),
          start,
          windowId,
        ),
      ),
    ]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("UNIQUE") || message.includes("constraint") || message.includes("travel gap")) {
      throw new HttpError(409, "That stretch runs into time you already opened, including the 30 minutes for travel.");
    }
    throw err;
  }
  return json(request, { window: { id: windowId, startsAt, endsAt, slots: starts } }, 201);
}

async function deleteWindow(request: Request, env: Env, rawId: string): Promise<Response> {
  await requireAdmin(request, env);
  const id = requireUuid(decodeURIComponent(rawId));
  const deleted = await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM slots WHERE window_id = ?1 AND status = 'open'
       AND NOT EXISTS (SELECT 1 FROM slots WHERE window_id = ?1 AND status = 'booked')`,
    ).bind(id),
    env.DB.prepare(
      `DELETE FROM windows WHERE id = ?1
       AND NOT EXISTS (SELECT 1 FROM slots WHERE window_id = ?1 AND status = 'booked')`,
    ).bind(id),
  ]);
  if ((deleted[1]?.meta.changes ?? 0) >= 1) return json(request, { ok: true });
  const booked = await env.DB.prepare(`SELECT id FROM slots WHERE window_id = ?1 AND status = 'booked' LIMIT 1`)
    .bind(id)
    .first<{ id: string }>();
  if (booked) throw new HttpError(409, "Cancel the reservation in this stretch before removing it.");
  throw new HttpError(404, "That free time is already gone.");
}

function hostnameAllowlist(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((hostname) => hostname.trim())
      .filter(Boolean),
  );
}

async function verifyPerson(request: Request, env: Env, token: unknown): Promise<void> {
  const hostnames = hostnameAllowlist(env.TURNSTILE_HOSTNAMES);
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    token.length > 2048 ||
    hostnames.size === 0 ||
    !env.TURNSTILE_SECRET
  ) {
    throw new HttpError(403, PERSON_CHECK_MESSAGE);
  }
  const remoteip = request.headers.get("CF-Connecting-IP");
  let result: TurnstileResult;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
    if (remoteip) body.set("remoteip", remoteip);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body,
    });
    if (!response.ok) throw new Error(`siteverify ${response.status}`);
    result = await response.json();
  } catch {
    throw new HttpError(403, PERSON_CHECK_MESSAGE);
  }
  if (!turnstileAccepted(result, hostnames)) throw new HttpError(403, PERSON_CHECK_MESSAGE);
}

async function upcomingForEmail(env: Env, email: string, nowIso: string): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM bookings b
     JOIN slots s ON s.id = b.slot_id
     WHERE b.email = ?1 AND s.status = 'booked' AND s.starts_at > ?2`,
  )
    .bind(email, nowIso)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

async function createBooking(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = asRecord(await readJson(request));
  await verifyPerson(request, env, body["cf-turnstile-response"]);
  const slotId = requireUuid(requireText(body.slotId, "hour", 36));
  const service = typeof body.service === "string" ? body.service : "";
  if (!SERVICES.has(service)) throw new HttpError(400, "Choose math or clarinet.");
  const studentName = requireText(body.studentName, "student name", 80);
  const email = requireText(body.email, "email", 120).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address.");
  const phone = cleanPhone(body.phone);
  const topic = optionalText(body.topic, "topic", 300);
  const nowIso = new Date().toISOString();
  if ((await upcomingForEmail(env, email, nowIso)) >= MAX_UPCOMING_PER_EMAIL) {
    throw new HttpError(409, EMAIL_LIMIT_MESSAGE);
  }

  const row = await env.DB.prepare(`SELECT id, starts_at, status, window_id FROM slots WHERE id = ?1`)
    .bind(slotId)
    .first<SlotRow>();
  if (!row || row.status !== "open") {
    throw new HttpError(409, "That hour was just taken. Pick another one.");
  }
  if (!isReservableInstant(row.starts_at)) {
    throw new HttpError(409, "That hour is too soon. Pick one at least two hours from now.");
  }
  const lower = new Date(new Date(row.starts_at).getTime() - LESSON_MS - TRAVEL_MS).toISOString();
  const upper = new Date(new Date(row.starts_at).getTime() + LESSON_MS + TRAVEL_MS).toISOString();
  const earliest = new Date(Date.now() + BOOKING_LEAD_MS).toISOString();
  const nearby = await env.DB.prepare(
    `SELECT starts_at, status FROM slots WHERE id != ?1 AND starts_at >= ?2 AND starts_at <= ?3`,
  )
    .bind(slotId, lower, upper)
    .all<{ starts_at: string; status: string }>();
  for (const other of nearby.results ?? []) {
    if (other.status === "booked" && tooClose(row.starts_at, other.starts_at)) {
      throw new HttpError(409, "That hour was just taken. Pick another one.");
    }
  }

  const bookingId = crypto.randomUUID();
  const claim = crypto.randomUUID();
  let claimed: D1Result<unknown>[];
  try {
    claimed = await env.DB.batch([
      env.DB.prepare(
        `UPDATE slots SET status = 'booked', claim_token = ?2
         WHERE id = ?1 AND status = 'open'
         AND starts_at >= ?6
         AND (
           SELECT COUNT(*) FROM bookings b
           JOIN slots s ON s.id = b.slot_id
           WHERE b.email = ?3 AND s.status = 'booked' AND s.starts_at > ?4
         ) < ?5
         AND NOT EXISTS (
           SELECT 1 FROM slots other
           WHERE other.id != ?1
             AND other.status = 'booked'
             AND other.starts_at > ?7
             AND other.starts_at < ?8
         )`,
      ).bind(slotId, claim, email, nowIso, MAX_UPCOMING_PER_EMAIL, earliest, lower, upper),
      env.DB.prepare(
        `INSERT INTO bookings (id, slot_id, student_name, email, phone, topic, service, created_at)
         SELECT ?1, id, ?2, ?3, ?4, ?5, ?6, ?7 FROM slots WHERE id = ?8 AND claim_token = ?9`,
      ).bind(bookingId, studentName, email, phone, topic, service, new Date().toISOString(), slotId, claim),
    ]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("UNIQUE") || message.includes("constraint") || message.includes("travel gap")) {
      throw new HttpError(409, "That hour was just taken. Pick another one.");
    }
    throw err;
  }
  if ((claimed[0]?.meta.changes ?? 0) < 1 || (claimed[1]?.meta.changes ?? 0) < 1) {
    if ((await upcomingForEmail(env, email, nowIso)) >= MAX_UPCOMING_PER_EMAIL) {
      throw new HttpError(409, EMAIL_LIMIT_MESSAGE);
    }
    throw new HttpError(409, "That hour was just taken. Pick another one.");
  }
  const upcoming = await upcomingForEmail(env, email, nowIso);
  if (upcoming > MAX_UPCOMING_PER_EMAIL) {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM bookings WHERE id = ?1`).bind(bookingId),
      env.DB.prepare(`UPDATE slots SET status = 'open', claim_token = NULL WHERE id = ?1 AND claim_token = ?2`).bind(
        slotId,
        claim,
      ),
    ]);
    throw new HttpError(409, EMAIL_LIMIT_MESSAGE);
  }
  console.log(JSON.stringify({ event: "booking_created", slotId, service }));
  // One send after the row commits. A retry would look like a second lesson.
  ctx.waitUntil(
    deliverHoldMail(env, {
      bookingId,
      startsAt: row.starts_at,
      service,
      studentName,
      email,
      phone,
      topic,
      upcoming,
      cap: MAX_UPCOMING_PER_EMAIL,
    }),
  );
  return json(
    request,
    { booking: { id: bookingId, startsAt: row.starts_at, studentName, service } },
    201,
  );
}

async function cancelBooking(request: Request, env: Env, rawId: string): Promise<Response> {
  await requireAdmin(request, env);
  const id = requireUuid(decodeURIComponent(rawId));
  const booking = await env.DB.prepare(`SELECT id, slot_id FROM bookings WHERE id = ?1`)
    .bind(id)
    .first<{ id: string; slot_id: string }>();
  if (!booking) throw new HttpError(404, "That reservation is already gone.");
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM bookings WHERE id = ?1`).bind(id),
    env.DB.prepare(`UPDATE slots SET status = 'open', claim_token = NULL WHERE id = ?1`).bind(booking.slot_id),
  ]);
  console.log(JSON.stringify({ event: "booking_cancelled", slotId: booking.slot_id }));
  return json(request, { ok: true });
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request) });
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/slots" && request.method === "GET") return listOpen(request, env, url);
  if (path === "/api/turnstile" && request.method === "GET") return json(request, { sitekey: env.TURNSTILE_SITEKEY ?? "" });
  if (path === "/api/bookings" && request.method === "POST") return createBooking(request, env, ctx);
  if (path === "/api/admin/login" && request.method === "POST") return login(request, env);
  if (path === "/api/admin/slots" && request.method === "GET") return listAdmin(request, env, url);
  if (path === "/api/admin/windows" && request.method === "POST") return createWindow(request, env);
  if (request.method === "DELETE" && path.startsWith("/api/admin/windows/")) {
    return deleteWindow(request, env, path.slice("/api/admin/windows/".length));
  }
  if (request.method === "POST" && path.startsWith("/api/admin/bookings/") && path.endsWith("/cancel")) {
    const id = path.slice("/api/admin/bookings/".length, -"/cancel".length);
    return cancelBooking(request, env, id);
  }
  throw new HttpError(404, "Not found.");
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await route(request, env, ctx);
    } catch (err) {
      if (err instanceof HttpError) return json(request, { error: err.message }, err.status);
      const message = err instanceof Error ? err.message : "unknown";
      console.log(JSON.stringify({ event: "error", message }));
      return json(request, { error: "Something went wrong. Try again." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
