const FROM_NAME = "Ethan Giri";
const AVAILABILITY_URL = "https://www.ethangiri.com/admin";

export function reminderText(start: string, end: string): string {
  return `No stretches are open from ${start} through ${end}. Open Availability: ${AVAILABILITY_URL}`;
}

export function composeReminderMail(
  start: string,
  end: string,
  notifyEmail: string,
  fromEmail: string,
): EmailMessageBuilder {
  return {
    to: notifyEmail.trim(),
    from: { email: fromEmail.trim(), name: FROM_NAME },
    subject: "No stretches open in the next 7 days",
    text: reminderText(start, end),
  };
}

function logReminderFailed(): void {
  console.log(JSON.stringify({ event: "email_failed", kind: "empty_reminder" }));
}

export async function deliverReminderMail(env: Env, start: string, end: string): Promise<boolean> {
  const notifyEmail = (env.BOOKING_NOTIFY_EMAIL ?? "").trim();
  const fromEmail = (env.BOOKING_FROM_EMAIL ?? "").trim();
  if (!notifyEmail || !fromEmail || !env.EMAIL) {
    logReminderFailed();
    return false;
  }
  try {
    await env.EMAIL.send(composeReminderMail(start, end, notifyEmail, fromEmail));
    return true;
  } catch {
    logReminderFailed();
    return false;
  }
}
