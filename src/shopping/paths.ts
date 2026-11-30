/**
 * Allowlist for public catalog URLs.
 *
 * The only documents this server fetches are the directory pages and a store's
 * coupon page. Account routes, activation redirects, and anything under `/api/`
 * are refused before a request is built.
 */

import { ShoppingError } from "./errors.js";

/**
 * Directory letters. `0-9` is one page, not ten.
 */
export const DIRECTORY_LETTERS = [..."abcdefghijklmnopqrstuvwxyz", "0-9"] as const;

/**
 * A directory letter: `a` through `z`, or the single page `0-9`.
 */
export type DirectoryLetter = (typeof DIRECTORY_LETTERS)[number];

const LETTER_PATH = /^\/s\/all\/([a-z]|0-9)\.data$/;
const STORE_PATH = /^\/s\/([a-z0-9][a-z0-9.-]*)\/coupon\.data$/;

/**
 * Returns whether `letter` is a directory page id.
 *
 * @param letter - Candidate page id.
 * @returns True for `a` through `z` and for `0-9`.
 */
export function isDirectoryLetter(letter: string): letter is DirectoryLetter {
  return (DIRECTORY_LETTERS as readonly string[]).includes(letter);
}

/**
 * Builds the directory document path for one letter.
 *
 * @param letter - `a` through `z`, or `0-9`.
 * @returns A path such as `/s/all/a.data`.
 * @throws {@link ShoppingError} with code `invalid` when `letter` is not a directory page.
 */
export function directoryPath(letter: string): string {
  const normalized = letter.trim().toLowerCase();
  if (!isDirectoryLetter(normalized)) {
    throw new ShoppingError(`Directory letter "${letter}" must be a-z or 0-9.`, "invalid");
  }
  return `/s/all/${normalized}.data`;
}

/**
 * Returns the directory letter that holds a domain.
 *
 * @param tld - Store domain, already without a scheme.
 * @returns `0-9` when the domain starts with a digit, otherwise the first letter.
 * @throws {@link ShoppingError} when the domain does not start with a letter or digit.
 */
export function letterForDomain(tld: string): DirectoryLetter {
  const first = tld.trim().toLowerCase().charAt(0);
  if (first >= "0" && first <= "9") return "0-9";
  if (first >= "a" && first <= "z") return first;
  throw new ShoppingError(`"${tld}" is not a store domain.`, "invalid");
}

/**
 * Builds the store coupon document path.
 *
 * @param tld - Store domain such as `ancestry.com`.
 * @returns A path such as `/s/ancestry.com/coupon.data`.
 * @throws {@link ShoppingError} with code `invalid` when `tld` is not a bare domain.
 */
export function storePath(tld: string): string {
  const normalized = normalizeDomain(tld);
  return `/s/${normalized}/coupon.data`;
}

/**
 * Normalizes a store domain and rejects anything that is not a bare hostname.
 *
 * @param tld - Domain, optionally with a leading `www.`.
 * @returns The lowercased domain without `www.`.
 * @throws {@link ShoppingError} with code `invalid` when the value has a scheme, a path,
 * a space, or no dot.
 */
export function normalizeDomain(tld: string): string {
  const normalized = tld.trim().toLowerCase().replace(/^www\./, "");
  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)+$/.test(normalized) ||
    normalized.includes("..")
  ) {
    throw new ShoppingError(`"${tld}" is not a store domain.`, "invalid");
  }
  return normalized;
}

/**
 * Reads a domain out of a coupon-page URL or returns the input unchanged when it is not one.
 *
 * @param input - Raw tool argument.
 * @returns The domain when `input` contains `/s/{domain}/coupon`, otherwise `input` trimmed.
 */
export function domainFromInput(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/s\/([^/?#\s]+)\/coupon\/?(?:\.data)?$/i);
  if (!match?.[1]) return trimmed;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Confirms a path is one of the two public catalog documents.
 *
 * @param path - Absolute path beginning with `/`. Query strings are not allowed.
 * @returns Nothing. The path is unchanged.
 * @throws {@link ShoppingError} with code `invalid` for `/api/`, activation URLs, and any other path.
 */
export function assertCatalogPath(path: string): void {
  if (path.includes("?") || path.includes("#") || path.includes("\\") || path.includes("..")) {
    throw new ShoppingError("Refusing to request a URL outside the public store catalog.", "invalid");
  }
  if (LETTER_PATH.test(path)) return;
  const store = STORE_PATH.exec(path);
  if (store?.[1] && !store[1].includes("..")) {
    normalizeDomain(store[1]);
    return;
  }
  throw new ShoppingError("Refusing to request a URL outside the public store catalog.", "invalid");
}

/**
 * Resolves a catalog path against an origin and checks the result stays on that origin.
 *
 * @param baseUrl - Catalog origin, including the scheme.
 * @param path - Catalog path that already passed {@link assertCatalogPath}.
 * @returns The absolute URL.
 * @throws {@link ShoppingError} when `baseUrl` is not `http:` or `https:`, or the resolved
 * URL leaves that origin.
 */
export function catalogUrl(baseUrl: string, path: string): URL {
  assertCatalogPath(path);
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new ShoppingError(`Catalog origin "${baseUrl}" is not a URL.`, "invalid");
  }
  if (base.protocol !== "https:" && base.protocol !== "http:") {
    throw new ShoppingError("Catalog origin must be an http or https URL.", "invalid");
  }
  if (base.username || base.password) {
    throw new ShoppingError("Catalog origin must not include credentials.", "invalid");
  }
  const url = new URL(path, base);
  if (url.origin !== base.origin) {
    throw new ShoppingError("Refusing to request a URL outside the public store catalog.", "invalid");
  }
  assertCatalogPath(url.pathname);
  return url;
}
