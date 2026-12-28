import { sendErrorAlertEmail } from "@/lib/email";
import { logError, maskEmails } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";

/** Removes passwords in addresses, emails and long keys before anything is sent. */
export function cleanErrorText(text: string): string {
  return maskEmails(text.replace(/:\/\/[^\s/@]+@/g, "://***@"))
    .replace(/[A-Za-z0-9_-]{32,}/g, "***")
    .slice(0, 500);
}

/** Without the part after "?", which can hold tokens and names. */
const cleanPath = (path: string) => cleanErrorText(path.split("?")[0]);

/** Used when the database is down, which is when an alert matters most. */
const lastSentHere = new Map<string, number>();
const HOUR = 60 * 60 * 1000;

async function maySend(subject: string): Promise<boolean> {
  const last = lastSentHere.get(subject) ?? 0;
  if (Date.now() - last < HOUR) return false;
  lastSentHere.set(subject, Date.now());
  try {
    if (!(await checkRateLimit("errorAlert", subject)).allowed) return false;
    return (await checkRateLimit("errorAlertTotal", "all")).allowed;
  } catch {
    return true;
  }
}

/**
 * Logs an unexpected error and emails the owner. The same problem is sent at
 * most once an hour. Never throws, so it is safe inside any error handler.
 */
export async function reportError(error: unknown, where: string): Promise<void> {
  const place = cleanPath(where);
  logError(error, { where: place });
  try {
    const name = error instanceof Error ? error.name : "Error";
    const message = cleanErrorText(error instanceof Error ? error.message : String(error));
    if (await maySend(`${place}:${name}`)) {
      await sendErrorAlertEmail({ place, message: `${name}: ${message}`, time: new Date() });
    }
  } catch (alertError) {
    logError(alertError, { task: "Failed to send error alert" });
  }
}
