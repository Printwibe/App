import crypto from "node:crypto";

/** Compares two secrets without showing, through timing, how much of them matches. */
export function secretsMatch(provided: string, expected: string): boolean {
  const digest = (value: string) => crypto.createHash("sha256").update(value).digest();
  return expected.length > 0 && crypto.timingSafeEqual(digest(provided), digest(expected));
}
