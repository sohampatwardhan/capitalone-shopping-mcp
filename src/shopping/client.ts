/**
 * HTTP client for the public Capital One Shopping catalog.
 *
 * Requests are GET only, carry no cookies, and stay on the directory and store
 * documents. A gate keeps concurrency at one. Responses are cached in memory.
 */

import { TtlCache } from "./cache.js";
import {
  readDirectory,
  readStore,
  resolveStore,
  searchLetter,
  searchStores,
  type DirectoryPage,
  type FeaturedStore,
  type SearchHit,
  type StoreOffers,
} from "./catalog.js";
import { ShoppingError, TurboStreamError } from "./errors.js";
import { RequestGate } from "./gate.js";
import {
  assertCatalogPath,
  catalogUrl,
  directoryPath,
  DIRECTORY_LETTERS,
  domainFromInput,
  isDirectoryLetter,
  storePath,
} from "./paths.js";
import { assertNoSecrets, redact } from "./privacy.js";
import { decodeTurboStream } from "./turbo-stream.js";
import { DEFAULT_BASE_URL, USER_AGENT } from "../version.js";

/**
 * Options for {@link ShoppingClient}.
 */
export interface ShoppingClientOptions {
  /**
   * Catalog origin.
   *
   * @defaultValue `https://capitaloneshopping.com`
   */
  baseUrl?: string;

  /**
   * Fetch implementation. Tests pass a stub. The client never reads cookies from it.
   *
   * @defaultValue Global `fetch`.
   */
  fetch?: typeof fetch;

  /**
   * Minimum gap between catalog requests, in milliseconds.
   *
   * @defaultValue 1000
   */
  minIntervalMs?: number;

  /**
   * When false, responses are not cached.
   *
   * @defaultValue true
   */
  cache?: boolean;

  /**
   * Lifetime of a directory page in the memory cache.
   *
   * @defaultValue 3600000
   */
  directoryTtlMs?: number;

  /**
   * Lifetime of a store page in the memory cache.
   *
   * @defaultValue 900000
   */
  storeTtlMs?: number;

  /**
   * Extra attempts after a retryable failure.
   *
   * @defaultValue 2
   */
  maxRetries?: number;

  /**
   * User-Agent sent on every catalog request.
   *
   * @defaultValue The package User-Agent from {@link USER_AGENT}.
   */
  userAgent?: string;

  /**
   * Clock for the cache and the request gate.
   *
   * @defaultValue `Date.now`
   */
  now?: () => number;

  /**
   * Sleep used by the request gate.
   *
   * @defaultValue `setTimeout`
   */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Read-only client for directory pages and store coupon pages.
 */
export class ShoppingClient {
  /**
   * Catalog origin without a trailing path.
   */
  readonly baseUrl: string;

  /**
   * Fetch used for catalog documents.
   */
  private readonly fetchImpl: typeof fetch;

  /**
   * Serializes requests.
   */
  private readonly gate: RequestGate;

  /**
   * Decoded directory pages and store offers, keyed by catalog path.
   */
  private readonly cache: TtlCache<unknown> | undefined;

  /**
   * Directory page lifetime.
   */
  private readonly directoryTtlMs: number;

  /**
   * Store page lifetime.
   */
  private readonly storeTtlMs: number;

  /**
   * Extra attempts after the first failure.
   */
  private readonly maxRetries: number;

  /**
   * User-Agent header value.
   */
  private readonly userAgent: string;

  /**
   * Loads already in flight, keyed by catalog path, so two callers share one request.
   */
  private readonly pending = new Map<string, Promise<unknown>>();

  /**
   * @param options - Origin, fetch, cache, and pacing. See {@link ShoppingClientOptions}.
   */
  constructor(options: ShoppingClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? fetch;
    this.gate = new RequestGate(options.minIntervalMs ?? 1000, options.sleep, options.now);
    this.cache = options.cache === false ? undefined : new TtlCache<unknown>(64, options.now);
    this.directoryTtlMs = options.directoryTtlMs ?? 3_600_000;
    this.storeTtlMs = options.storeTtlMs ?? 900_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.userAgent = options.userAgent ?? USER_AGENT;
  }

  /**
   * Loads one directory page.
   *
   * @param letter - `a` through `z`, or `0-9`.
   * @returns The decoded page. Featured cards on the page include engine rates.
   * @throws {@link ShoppingError} when the letter is invalid or the document cannot be read.
   */
  async getDirectory(letter: string): Promise<DirectoryPage> {
    const path = directoryPath(letter);
    return this.cached(path, this.directoryTtlMs, async () => readDirectory(await this.decode(path), letter));
  }

  /**
   * Loads the public offers for one domain.
   *
   * @param tld - Store domain.
   * @returns Rates and coupons with credentials removed.
   * @throws {@link ShoppingError} when the domain is invalid, the store is missing, or the document cannot be read.
   */
  async getOffers(tld: string): Promise<StoreOffers> {
    const path = storePath(tld);
    const domain = path.split("/")[2] ?? tld;
    return this.cached(path, this.storeTtlMs, async () => releasePayload(readStore(await this.decode(path), domain)));
  }

  /**
   * Lists featured stores from the `a` directory page.
   *
   * The featured set is repeated on every letter, so this does not walk the alphabet.
   *
   * @param query - Optional name or domain filter.
   * @param limit - Optional maximum number of rows. Omit it to return the whole featured set.
   * @returns Featured stores, highest match first when `query` is set.
   * @throws {@link ShoppingError} when the directory page cannot be read.
   */
  async listFeatured(query?: string, limit?: number): Promise<FeaturedStore[]> {
    const page = await this.getDirectory("a");
    const needle = query?.trim();
    const rows = needle
      ? page.featured.filter((store) => {
          const haystack = `${store.name} ${store.tld}`.toLowerCase();
          return haystack.includes(needle.toLowerCase());
        })
      : page.featured;
    return releasePayload(limit === undefined ? rows : rows.slice(0, limit));
  }

  /**
   * Searches the directory by name or domain.
   *
   * A domain-shaped query reads that domain's letter first and returns an exact
   * match without fetching the other letters. Any other query reads every letter.
   *
   * @param query - Name or domain.
   * @param limit - Maximum hits. Defaults to 10.
   * @param letter - When set, only that directory page is searched.
   * @returns Matching stores. Rates are present only for featured domains.
   * @throws {@link ShoppingError} when the query is empty or a directory page cannot be read.
   */
  async search(query: string, limit = 10, letter?: string): Promise<{ scanned: number; letters: string[]; hits: SearchHit[] }> {
    const pages: DirectoryPage[] = [];
    const letters: string[] = [];
    if (letter) {
      if (!isDirectoryLetter(letter.trim().toLowerCase())) {
        throw new ShoppingError(`Directory letter "${letter}" must be a-z or 0-9.`, "invalid");
      }
      letters.push(letter.trim().toLowerCase());
      pages.push(await this.getDirectory(letters[0] ?? "a"));
    } else {
      const preferred = searchLetter(query);
      if (preferred) {
        letters.push(preferred);
        pages.push(await this.getDirectory(preferred));
        const early = searchStores(pages, query, limit);
        const exactTld = query.trim().toLowerCase().replace(/^www\./, "");
        if (early.some((hit) => hit.tld === exactTld)) {
          return {
            scanned: pages.reduce((sum, page) => sum + page.stores.length, 0),
            letters,
            hits: releasePayload(early),
          };
        }
      }
      for (const next of DIRECTORY_LETTERS) {
        if (letters.includes(next)) continue;
        letters.push(next);
        pages.push(await this.getDirectory(next));
      }
    }
    const hits = searchStores(pages, query, limit);
    return {
      scanned: pages.reduce((sum, page) => sum + page.stores.length, 0),
      letters,
      hits: releasePayload(hits),
    };
  }

  /**
   * Resolves a name, domain, or coupon URL, then loads that store's offers.
   *
   * @param store - Tool argument.
   * @returns The public offer view.
   * @throws {@link ShoppingError} when the store cannot be resolved or the page cannot be read.
   */
  async offersFor(store: string): Promise<StoreOffers> {
    const input = domainFromInput(store);
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(input.trim().replace(/^www\./, ""))) {
      return this.getOffers(input);
    }
    const pages: DirectoryPage[] = [];
    for (const letter of DIRECTORY_LETTERS) pages.push(await this.getDirectory(letter));
    return this.getOffers(resolveStore(pages, input));
  }

  /**
   * Returns a cached value or computes it and stores the result.
   *
   * @param path - Catalog path. Also the cache key.
   * @param ttlMs - Lifetime when the value is stored.
   * @param load - Computes the value on a miss.
   * @returns The cached or freshly loaded value.
   */
  private async cached<T>(path: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.cache?.get(path) as T | undefined;
    if (hit !== undefined) return hit;
    const existing = this.pending.get(path) as Promise<T> | undefined;
    if (existing) return existing;
    const promise = load()
      .then((value) => {
        this.cache?.set(path, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.pending.delete(path);
      });
    this.pending.set(path, promise);
    return promise;
  }

  /**
   * Fetches and decodes one catalog document.
   *
   * @param path - Allowlisted catalog path.
   * @returns The decoded root.
   * @throws {@link ShoppingError} when the document cannot be fetched or decoded.
   */
  private async decode(path: string): Promise<unknown> {
    const text = await this.fetchText(path);
    try {
      return decodeTurboStream(text);
    } catch (error) {
      if (error instanceof TurboStreamError) {
        throw new ShoppingError("Catalog response was not a turbo-stream document.", "upstream");
      }
      throw error;
    }
  }

  /**
   * Fetches one catalog document, retrying retryable failures.
   *
   * @param path - Allowlisted catalog path.
   * @returns The response body.
   * @throws {@link ShoppingError} when the attempts are exhausted or the path is refused.
   */
  private async fetchText(path: string): Promise<string> {
    assertCatalogPath(path);
    let last: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      await this.gate.acquire();
      try {
        return await this.once(path);
      } catch (error) {
        last = error;
        if (!(error instanceof ShoppingError) || !error.retryable || attempt === this.maxRetries) {
          throw error instanceof ShoppingError ? error : new ShoppingError("Catalog request failed.", "upstream");
        }
      }
    }
    throw last instanceof ShoppingError ? last : new ShoppingError("Catalog request failed.", "upstream");
  }

  /**
   * Performs one GET. A redirect is followed once, and only back onto the catalog allowlist.
   *
   * @param path - Allowlisted catalog path.
   * @returns The response body.
   * @throws {@link ShoppingError} for a non-catalog redirect, a not-found store, or an unexpected status.
   */
  private async once(path: string, followed = false): Promise<string> {
    const url = catalogUrl(this.baseUrl, path);
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        redirect: "manual",
        headers: {
          accept: "text/x-script, application/json;q=0.9, */*;q=0.8",
          "user-agent": this.userAgent,
        },
      });
    } catch {
      throw new ShoppingError("Catalog request could not be completed.", "upstream", undefined, true);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new ShoppingError("Catalog redirect was missing a location.", "upstream");
      }
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new ShoppingError("Refusing to follow a redirect off the public catalog.", "invalid");
      }
      if (next.origin !== url.origin) {
        throw new ShoppingError("Refusing to follow a redirect off the public catalog.", "invalid");
      }
      if (followed) {
        throw new ShoppingError("Refusing to follow another catalog redirect.", "invalid");
      }
      assertCatalogPath(next.pathname);
      await this.gate.acquire();
      return this.once(next.pathname, true);
    }
    if (response.status === 404) {
      throw new ShoppingError("That public catalog page was not found.", "not_found", 404);
    }
    if (response.status === 429) {
      throw new ShoppingError("The catalog asked us to slow down. Try again in a moment.", "rate_limited", 429, true);
    }
    if (response.status >= 500) {
      throw new ShoppingError(`Catalog request failed with status ${response.status}.`, "upstream", response.status, true);
    }
    if (response.status === 403) {
      throw new ShoppingError(
        "The catalog refused the request. Some networks are blocked before the public page is returned.",
        "upstream",
        403,
      );
    }
    if (!response.ok) {
      throw new ShoppingError(`Catalog request failed with status ${response.status}.`, "upstream", response.status);
    }
    const text = await response.text();
    if (text.length > 20_000_000) {
      throw new ShoppingError("Catalog response was too large.", "upstream");
    }
    if (!text.trim()) {
      throw new ShoppingError("Catalog response was empty.", "upstream");
    }
    return text;
  }
}

/**
 * Serializes a tool payload and refuses to return it if a credential marker remains.
 *
 * @param value - JSON-ready tool payload.
 * @returns The redacted value, after a scan of its JSON form.
 * @throws {@link ShoppingError} when redaction left a JWT-shaped string or a user id key.
 */
export function releasePayload<T>(value: T): T {
  const clean = redact(value) as T;
  assertNoSecrets(JSON.stringify(clean));
  return clean;
}
