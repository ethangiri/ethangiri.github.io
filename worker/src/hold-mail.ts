import { formatPhoenixWhen } from "./time.ts";

const FROM_NAME = "Ethan Giri";

export type HoldNotice = {
  bookingId: string;
  startsAt: string;
  service: string;
  studentName: string;
  email: string;
  phone: string;
  topic: string;
  upcoming: number;
  cap: number;
};

function serviceName(service: string): string {
  if (service === "music") return "Clarinet";
  if (service === "math") return "Math";
  return "Lesson";
}

export function composeHoldMail(notice: HoldNotice, notifyEmail: string, fromEmail: string): EmailMessageBuilder {
  const when = formatPhoenixWhen(notice.startsAt);
  const service = serviceName(notice.service);
  const own = notice.email.trim().toLowerCase() === notifyEmail.trim().toLowerCase();
  const subject = `${own ? "TEST " : ""}${service} ${when}`.trim();
  const topic = notice.topic.trim() ? notice.topic : "not given";
  const phone = notice.phone.trim() ? notice.phone : "not given";
  const text = [
    "Held, not yet accepted by you.",
    `When: ${when} (America/Phoenix)`,
    `Student: ${notice.studentName}`,
    `Email: ${notice.email}`,
    `Service: ${service}`,
    `Phone: ${phone}`,
    `Topic: ${topic}`,
    `Upcoming: ${notice.upcoming} of ${notice.cap}`,
    `Booking: ${notice.bookingId}`,
  ].join("\n");
  return {
    to: notifyEmail.trim(),
    from: { email: fromEmail.trim(), name: FROM_NAME },
    replyTo: notice.email,
    subject,
    text,
  };
}

function logEmailFailed(bookingId: string): void {
  console.log(JSON.stringify({ event: "email_failed", bookingId }));
}

export async function deliverHoldMail(env: Env, notice: HoldNotice): Promise<void> {
  const notifyEmail = (env.BOOKING_NOTIFY_EMAIL ?? "").trim();
  const fromEmail = (env.BOOKING_FROM_EMAIL ?? "").trim();
  if (!notifyEmail || !fromEmail || !env.EMAIL) {
    logEmailFailed(notice.bookingId);
    return;
  }
  try {
    await env.EMAIL.send(composeHoldMail(notice, notifyEmail, fromEmail));
  } catch {
    logEmailFailed(notice.bookingId);
  }
}
