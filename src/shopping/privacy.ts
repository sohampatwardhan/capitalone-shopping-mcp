/**
 * Removes reward credentials from values that are about to be returned or stored.
 *
 * Directory and store payloads include a reward JWT, a user id, and activation
 * URLs. Those fields are not part of a public offer. The walk below drops them
 * even if a later projection forgets to.
 */

import { ShoppingError } from "./errors.js";

/**
 * A JWT-shaped string: three base64url segments, the first beginning with the
 * header prefix `eyJ`.
 */
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/**
 * Property names that are never returned. Comparison is case-insensitive.
 */
const DROPPED_KEYS = new Set([
  "userid",
  "token",
  "commissioninginfo",
  "redirects",
  "affiliateurl",
  "affiliatetemplate",
]);

/**
 * Rewrites a value so reward credentials are gone.
 *
 * @param value - Any decoded JSON value.
 * @returns A copy safe to serialize. `undefined` means the value should be omitted.
 * Activation URLs and strings that are only a JWT are omitted. Other strings
 * keep their non-credential text.
 */
export function redact(value: unknown): unknown {
  if (typeof value === "string") return scrubString(value);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (const item of value) {
      const next = redact(item);
      if (next !== undefined) items.push(next);
    }
    return items;
  }
  if (!value || typeof value !== "object") return undefined;
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (dropKey(key)) continue;
    const next = redact(entry);
    if (next !== undefined) output[key] = next;
  }
  return output;
}

/**
 * Throws when serialized text still contains a credential marker.
 *
 * @param text - Tool text about to be returned to the client.
 * @returns Nothing when the text is clean.
 * @throws {@link ShoppingError} with code `upstream` when a JWT-shaped string or
 * the property name `userId` is still present. The error text itself does not repeat either marker.
 */
export function assertNoSecrets(text: string): void {
  JWT_PATTERN.lastIndex = 0;
  if (JWT_PATTERN.test(text) || text.includes("userId")) {
    throw new ShoppingError("Refusing to return a payload that still contains a reward credential.", "upstream");
  }
}

/**
 * Decides whether a property name is a credential field.
 *
 * @param key - Object key from a decoded payload.
 * @returns True when the key is a known credential name or contains `token`.
 */
function dropKey(key: string): boolean {
  const folded = key.toLowerCase();
  return DROPPED_KEYS.has(folded) || folded.includes("token") || folded.includes("userid");
}

/**
 * Removes credential text from a string.
 *
 * @param value - Raw string.
 * @returns The cleaned string, or `undefined` when nothing public remains.
 * Strings that point at the activation redirect are omitted entirely.
 */
function scrubString(value: string): string | undefined {
  // Activation links live on /api/v3/r and carry a reward credential in the query.
  // Logo URLs on the image host also contain `/api/` and are not activation links.
  if (value.includes("/api/v3/r")) return undefined;
  JWT_PATTERN.lastIndex = 0;
  const withoutJwt = value.replace(JWT_PATTERN, "");
  const withoutUser = withoutJwt.replaceAll("userId", "");
  const cleaned = withoutUser.trim();
  if (!cleaned) return undefined;
  return cleaned === value ? value : cleaned;
}
