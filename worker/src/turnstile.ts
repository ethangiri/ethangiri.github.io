export const BOOK_ACTION = "book";

export type TurnstileResult = {
  success?: boolean;
  action?: string;
  hostname?: string;
  metadata?: { result_with_testing_key?: boolean };
};

/** Published test keys report hostname example.com and leave action off. */
export function turnstileAccepted(result: TurnstileResult, hostnames: ReadonlySet<string>): boolean {
  if (result.success !== true || typeof result.hostname !== "string" || !hostnames.has(result.hostname)) {
    return false;
  }
  if (result.metadata?.result_with_testing_key === true) {
    return result.hostname === "example.com";
  }
  return result.action === BOOK_ACTION;
}
