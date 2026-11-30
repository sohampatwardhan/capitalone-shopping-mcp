/**
 * Pure projection from a decoded catalog document to the public offer view.
 *
 * The functions in this file do not fetch. They also do not return activation
 * URLs, reward tokens, or user ids. {@link redact} runs again on the way out
 * of the client so a new field cannot skip this projection.
 */

import { ShoppingError } from "./errors.js";
import { formatRewardAmount } from "./money.js";
import { letterForDomain, normalizeDomain } from "./paths.js";
import { redact } from "./privacy.js";

/**
 * Public logo URL for a store domain.
 *
 * @param tld - Store domain.
 * @returns The image URL at a width of 300.
 */
export function logoUrl(tld: string): string {
  return `https://images.capitaloneshopping.com/api/v1/logos?domain=${encodeURIComponent(tld)}&width=300`;
}

/**
 * Public coupon page for a store. This is the page a person opens. It is not an activation link.
 *
 * @param tld - Store domain.
 * @returns The coupon page URL.
 */
export function storePageUrl(tld: string): string {
  return `https://capitaloneshopping.com/s/${tld}/coupon`;
}

/**
 * One directory row: a display name and a domain.
 */
export interface DirectoryStore {
  /**
   * Store name, trimmed.
   */
  name: string;

  /**
   * Store domain.
   */
  tld: string;
}

/**
 * A category attached to one store, or a popular category from the directory.
 */
export interface StoreCategory {
  /**
   * Category id when the page provided one.
   */
  id?: string;

  /**
   * Category name.
   */
  name: string;

  /**
   * Category slug when the page provided one.
   */
  slug?: string;
}

/**
 * One rewards-engine amount, or one row inside a tiered reward.
 */
export interface RewardAmount {
  /**
   * `percentage`, `fixed`, or another engine type.
   */
  type: string;

  /**
   * Basis points for `percentage`, US cents for `fixed`.
   */
  amount: number;

  /**
   * Display string derived from {@link amount}.
   */
  display: string;

  /**
   * Tier name when this row is a category rate.
   */
  name?: string;
}

/**
 * The rate to show for a store.
 */
export interface RewardView {
  /**
   * Where the numbers came from. `store_card` is the directory string and can lag the engine.
   */
  source: "rewards_engine" | "store_card";

  /**
   * Engine type when `source` is `rewards_engine`.
   */
  type?: string;

  /**
   * Engine amount when `source` is `rewards_engine`.
   */
  amount?: number;

  /**
   * Text to show the shopper.
   */
  display: string;

  /**
   * Offer exclusions, when the page included them.
   */
  exclusions?: string;

  /**
   * When the engine offer expires, as an ISO timestamp.
   */
  expiration?: string;

  /**
   * Tiered rates. Present for offers that pay different amounts by category.
   */
  categories?: RewardAmount[];

  /**
   * Reward id from the engine. This is an offer id, not a user id.
   */
  id?: string;
}

/**
 * A coupon or a promotional deal.
 */
export interface CouponView {
  /**
   * Offer id when the page provided one.
   */
  id?: string;

  /**
   * Offer title.
   */
  title?: string;

  /**
   * Public coupon code when the page included one.
   */
  code?: string;

  /**
   * When the offer starts.
   */
  startDate?: string;

  /**
   * When the offer ends.
   */
  expiration?: string;

  /**
   * Page rating, kept as published.
   */
  rating?: number;

  /**
   * True for coupons the page listed as expired.
   */
  expired?: boolean;
}

/**
 * A featured store with its live rate when the rewards engine has one.
 */
export interface FeaturedStore {
  /**
   * Store name.
   */
  name: string;

  /**
   * Store domain.
   */
  tld: string;

  /**
   * Public coupon page.
   */
  url: string;

  /**
   * Logo URL.
   */
  logoUrl: string;

  /**
   * Always true for this list.
   */
  featured: true;

  /**
   * Country code when the card included one.
   */
  country?: string;

  /**
   * Currency code when the card included one.
   */
  currency?: string;

  /**
   * Engine rate, or the card string when the engine has no row for this domain.
   */
  reward: RewardView | null;

  /**
   * The `cashbackReward` string printed on the directory card. It can disagree with {@link reward}.
   */
  cardReward: string | null;

  /**
   * True when both a card string and an engine display exist and they are not the same text.
   */
  cardRewardDiffers: boolean;

  /**
   * First promotion on the card, without affiliate links.
   */
  promotion: CouponView | null;

  /**
   * Coupon count from the card, when present.
   */
  couponCount: number | null;

  /**
   * Last successful public code from the card, when present.
   */
  couponCode: string | null;
}

/**
 * One decoded directory page.
 */
export interface DirectoryPage {
  /**
   * Letter this page was fetched for, when known.
   */
  letter: string;

  /**
   * Stores whose names fall on this letter.
   */
  stores: DirectoryStore[];

  /**
   * Featured cards. The same list is repeated on every letter.
   */
  featured: FeaturedStore[];

  /**
   * Popular categories published on the directory. These are not per-store categories.
   */
  categories: StoreCategory[];
}

/**
 * Offers for one store.
 */
export interface StoreOffers {
  /**
   * Store name.
   */
  name: string;

  /**
   * Store domain.
   */
  tld: string;

  /**
   * Public coupon page.
   */
  url: string;

  /**
   * Logo URL.
   */
  logoUrl: string;

  /**
   * Whether the store was marked featured.
   */
  featured: boolean;

  /**
   * Country code.
   */
  country?: string;

  /**
   * Currency code.
   */
  currency?: string;

  /**
   * Merchant categories from the store page.
   */
  categories: StoreCategory[];

  /**
   * Live rate, when the rewards engine is enabled for this store.
   */
  reward: RewardView | null;

  /**
   * Sentence the store page shows above the offers.
   */
  rewardTitle?: string;

  /**
   * Current coupons and deals.
   */
  coupons: CouponView[];

  /**
   * Coupons the page listed as expired.
   */
  expiredCoupons: CouponView[];

  /**
   * Other domains the page suggested.
   */
  similarStores: Array<{ tld: string; name: string }>;
}

/**
 * A search hit.
 */
export interface SearchHit {
  /**
   * Store name.
   */
  name: string;

  /**
   * Store domain.
   */
  tld: string;

  /**
   * Public coupon page.
   */
  url: string;

  /**
   * Logo URL.
   */
  logoUrl: string;

  /**
   * True when the domain is in the featured set.
   */
  featured: boolean;

  /**
   * Engine or card rate when this domain is featured. Directory-only stores have no rate here.
   */
  reward: RewardView | null;

  /**
   * Match score. Higher is a closer match. Ties break by name.
   */
  score: number;
}

/**
 * Reads the directory document out of a decoded turbo-stream root.
 *
 * @param decoded - Root value from {@link decodeTurboStream}.
 * @param letter - Letter that was requested, stored on the page for later searches.
 * @returns Stores, featured cards, and popular categories.
 * @throws {@link ShoppingError} with code `upstream` when the document has no store list.
 */
export function readDirectory(decoded: unknown, letter: string): DirectoryPage {
  const data = findRouteData(
    decoded,
    (record) => Array.isArray(record.stores) && Array.isArray(record.featuredStores),
  );
  if (!data) {
    throw new ShoppingError("Directory response did not include a store list.", "upstream");
  }
  const rewards = rewardMap(data.rewardsEngineData);
  const featured = asArray(data.featuredStores).map((entry) => readFeatured(entry, rewards));
  return {
    letter,
    stores: asArray(data.stores).flatMap((entry) => {
      const store = readDirectoryStore(entry);
      return store ? [store] : [];
    }),
    featured: featured.flatMap((entry) => (entry ? [entry] : [])),
    categories: asArray(data.categories).flatMap((entry) => {
      const category = readCategory(entry);
      return category ? [category] : [];
    }),
  };
}

/**
 * Reads one store document.
 *
 * @param decoded - Root value from the store `.data` body.
 * @param requestedTld - Domain that was requested. Used when the body omits a domain.
 * @returns The public offer view.
 * @throws {@link ShoppingError} with code `not_found` when the body has no store.
 * @throws {@link ShoppingError} with code `upstream` when the body is an unexpected shape.
 */
export function readStore(decoded: unknown, requestedTld: string): StoreOffers {
  const data = findRouteData(
    decoded,
    (record) => Array.isArray(record.couponsAndDeals) || asRecord(record.rewardsEngineData)?.rewards !== undefined,
  );
  if (!data) {
    throw new ShoppingError(`No public offer page was found for ${requestedTld}.`, "not_found");
  }
  const site = asRecord(asRecord(data.StorePage)?.site) ?? {};
  const tld = stringValue(site.tld) ?? stringValue(site.canonicalTld) ?? requestedTld;
  const name = stringValue(site.displayName)?.trim() || tld;
  if (!stringValue(site.tld) && !stringValue(site.displayName) && !Array.isArray(data.couponsAndDeals)) {
    throw new ShoppingError(`No public offer page was found for ${requestedTld}.`, "not_found");
  }
  const reward =
    rewardFromEngine(data.rewardsEngineData, tld) ??
    rewardFromEngine({ rewards: engineRewardObject(data.rewardsEngineData) }, tld) ??
    null;
  const coupons = uniqueCoupons([
    ...asArray(data.couponsAndDeals).flatMap((entry) => {
      const coupon = readCoupon(entry, false);
      return coupon ? [coupon] : [];
    }),
    ...asArray(site.promotions).flatMap((entry) => {
      const coupon = readCoupon(entry, false);
      return coupon ? [coupon] : [];
    }),
    ...asArray(site.offers).flatMap((entry) => {
      const coupon = readCoupon(entry, false);
      return coupon ? [coupon] : [];
    }),
  ]);
  const code = couponCode(site.couponLastSuccess) ?? couponCode(site.couponLastAttempt);
  if (code && !coupons.some((coupon) => coupon.code === code)) {
    coupons.unshift({ code });
  }
  return {
    name,
    tld,
    url: storePageUrl(tld),
    logoUrl: logoUrl(tld),
    featured: site.featured === true,
    country: stringValue(site.country),
    currency: stringValue(site.currency),
    categories: asArray(site.merchantCategories).flatMap((entry) => {
      const category = readCategory(entry);
      return category ? [category] : [];
    }),
    reward,
    rewardTitle: stringValue(data.rewardTitle),
    coupons,
    expiredCoupons: asArray(data.expiredCoupons).flatMap((entry) => {
      const coupon = readCoupon(entry, true);
      return coupon ? [coupon] : [];
    }),
    similarStores: [
      ...asArray(site.similarDomains),
      ...asArray(asRecord(data.popularStoreData)?.relatedStores),
    ].flatMap((entry) => {
      const record = asRecord(entry);
      const domain = stringValue(record?.domain) ?? stringValue(record?.tld);
      const similarName = stringValue(record?.displayName)?.trim();
      if (!domain || !similarName) return [];
      return [{ tld: domain, name: similarName }];
    }).slice(0, 8),
  };
}

/**
 * Searches an in-memory directory.
 *
 * @param pages - Directory pages already decoded. Featured data is taken from the first page that has it.
 * @param query - Name or domain text.
 * @param limit - Maximum hits to return.
 * @returns Hits ordered by score, then name.
 * @throws {@link ShoppingError} with code `invalid` when `query` is blank.
 */
export function searchStores(pages: DirectoryPage[], query: string, limit: number): SearchHit[] {
  const needle = fold(query);
  if (!needle) throw new ShoppingError("Search text is empty.", "invalid");
  const featured = new Map<string, FeaturedStore>();
  for (const page of pages) {
    for (const store of page.featured) featured.set(store.tld, store);
  }
  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const page of pages) {
    for (const store of page.stores) {
      if (seen.has(store.tld)) continue;
      seen.add(store.tld);
      const score = scoreStore(store, needle);
      if (score <= 0) continue;
      const card = featured.get(store.tld);
      hits.push({
        name: store.name,
        tld: store.tld,
        url: storePageUrl(store.tld),
        logoUrl: logoUrl(store.tld),
        featured: Boolean(card),
        reward: card?.reward ?? null,
        score,
      });
    }
  }
  hits.sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
  return hits.slice(0, limit);
}

/**
 * Resolves a store argument to a domain, using the directory when the argument is a name.
 *
 * @param pages - Directory pages. May be empty when `input` is already a domain.
 * @param input - Domain, coupon URL, or store name.
 * @returns The domain.
 * @throws {@link ShoppingError} with code `not_found` when a name matches nothing.
 * @throws {@link ShoppingError} with code `invalid` when a name matches more than one store.
 */
export function resolveStore(pages: DirectoryPage[], input: string): string {
  const candidate = input.trim();
  if (looksLikeDomain(candidate)) return normalizeDomain(candidate);
  const hits = searchStores(pages, candidate, 5);
  const exact = hits.filter((hit) => fold(hit.name) === fold(candidate) || fold(hit.tld) === fold(candidate));
  const chosen = exact[0] ?? (hits.length === 1 ? hits[0] : undefined);
  if (!chosen) {
    if (hits.length > 1) {
      const names = hits.map((hit) => `${hit.name} (${hit.tld})`).join(", ");
      throw new ShoppingError(`More than one store matches "${candidate}": ${names}. Pass the domain.`, "invalid");
    }
    throw new ShoppingError(`No store named "${candidate}" was found in the public directory.`, "not_found");
  }
  return chosen.tld;
}

/**
 * Letter to fetch first for a domain-shaped query.
 *
 * @param query - Search text.
 * @returns The directory letter, or `undefined` when the query is not a domain.
 */
export function searchLetter(query: string): string | undefined {
  if (!looksLikeDomain(query)) return undefined;
  try {
    return letterForDomain(normalizeDomain(query));
  } catch {
    return undefined;
  }
}

/**
 * JSON-ready copy of a tool payload with credentials removed.
 *
 * @param value - Tool payload.
 * @returns The redacted value.
 */
export function publicPayload<T>(value: T): T {
  return redact(value) as T;
}

/**
 * Finds the route `data` object that satisfies `predicate`.
 *
 * Single-fetch roots look like `{ "routes/__app/s.all.$letter": { data } }`.
 * The route id can change with the app, so the predicate looks at the data shape.
 *
 * @param decoded - Decoded root.
 * @param predicate - Test for a route data object.
 * @returns The matching data object, or `undefined`.
 */
function findRouteData(
  decoded: unknown,
  predicate: (record: Record<string, unknown>) => boolean,
): Record<string, unknown> | undefined {
  const root = asRecord(decoded);
  if (!root) return undefined;
  const queue: unknown[] = [root];
  const seen = new Set<unknown>();
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || seen.has(current)) continue;
    seen.add(current);
    const record = asRecord(current);
    if (!record) continue;
    const data = asRecord(record.data);
    if (data && predicate(data)) return data;
    for (const value of Object.values(record)) queue.push(value);
  }
  return undefined;
}

/**
 * Builds the featured view for one card.
 *
 * @param entry - One featured store object.
 * @param rewards - Engine rows keyed by domain.
 * @returns The view, or `undefined` when the card has no domain.
 */
function readFeatured(entry: unknown, rewards: Map<string, RewardView>): FeaturedStore | undefined {
  const record = asRecord(entry);
  const tld = stringValue(record?.tld);
  const name = stringValue(record?.displayName)?.trim() || tld;
  if (!record || !tld || !name) return undefined;
  const cardReward = stringValue(record.cashbackReward);
  const engine = rewards.get(tld) ?? null;
  const promotion = asArray(record.promotions).map((item) => readCoupon(item, false)).find((item) => item) ?? null;
  return {
    name,
    tld,
    url: storePageUrl(tld),
    logoUrl: logoUrl(tld),
    featured: true,
    country: stringValue(record.country),
    currency: stringValue(record.currency),
    reward: engine ?? (cardReward ? { source: "store_card", display: cardReward } : null),
    cardReward: cardReward ?? null,
    cardRewardDiffers: Boolean(engine && cardReward && engine.display !== cardReward),
    promotion,
    couponCount: typeof record.couponCount === "number" ? record.couponCount : null,
    couponCode: couponCode(record.couponLastSuccess) ?? couponCode(record.couponLastAttempt) ?? null,
  };
}

/**
 * Reads a directory store row.
 *
 * @param entry - One store object.
 * @returns The name and domain, or `undefined` when either is missing.
 */
function readDirectoryStore(entry: unknown): DirectoryStore | undefined {
  const record = asRecord(entry);
  const tld = stringValue(record?.tld);
  const name = stringValue(record?.displayName)?.trim() || tld;
  if (!tld || !name) return undefined;
  return { tld, name };
}

/**
 * Reads a category object.
 *
 * @param entry - One category.
 * @returns The public fields, or `undefined` when there is no name.
 */
function readCategory(entry: unknown): StoreCategory | undefined {
  const record = asRecord(entry);
  const name = stringValue(record?.displayName) ?? stringValue(record?.name);
  if (!record || !name) return undefined;
  return {
    id: stringValue(record.id),
    name,
    slug: stringValue(record.slug),
  };
}

/**
 * Reads a coupon or promotion, dropping affiliate links.
 *
 * @param entry - One coupon object.
 * @param expired - Whether this row came from the expired list.
 * @returns The public fields, or `undefined` when the row has no title, code, or id.
 */
function readCoupon(entry: unknown, expired: boolean): CouponView | undefined {
  const record = asRecord(entry);
  if (!record) return undefined;
  const coupon: CouponView = {
    id: stringValue(record.id),
    title: stringValue(record.title)?.trim(),
    code: stringValue(record.code)?.trim() || couponCode(record),
    startDate: stringValue(record.startDate),
    expiration: stringValue(record.expiration),
    rating: typeof record.rating === "number" ? record.rating : undefined,
    expired: expired || undefined,
  };
  if (!coupon.id && !coupon.title && !coupon.code) return undefined;
  return coupon;
}

/**
 * Collects engine rewards keyed by domain.
 *
 * @param engine - `rewardsEngineData` from a directory page.
 * @returns A map of domain to reward view. Empty when the engine is disabled or absent.
 */
function rewardMap(engine: unknown): Map<string, RewardView> {
  const map = new Map<string, RewardView>();
  const record = asRecord(engine);
  if (!record || record.enabled === false) return map;
  const rewards = asRecord(record.rewards);
  if (!rewards) return map;
  for (const [domain, entry] of Object.entries(rewards)) {
    const view = rewardEntry(entry, domain);
    if (view) map.set(domain, view);
  }
  return map;
}

/**
 * Reads the single reward object used on a store page.
 *
 * Store pages put `exclusions`, `token`, and `reward` directly under `rewards`
 * instead of under a domain key. Directory pages use the domain map. This
 * returns the store-page object when that is the shape, otherwise `undefined`.
 *
 * @param engine - `rewardsEngineData`.
 * @returns The reward wrapper, or `undefined` when `rewards` is a domain map.
 */
function engineRewardObject(engine: unknown): unknown {
  const rewards = asRecord(asRecord(engine)?.rewards);
  if (!rewards || !asRecord(rewards.reward)) return undefined;
  return rewards;
}

/**
 * Reads a reward for one domain from either shape of `rewardsEngineData`.
 *
 * @param engine - `rewardsEngineData`.
 * @param tld - Store domain.
 * @returns The reward, or `undefined` when the engine has nothing for this domain.
 */
function rewardFromEngine(engine: unknown, tld: string): RewardView | undefined {
  const record = asRecord(engine);
  if (!record || record.enabled === false) return undefined;
  const rewards = asRecord(record.rewards);
  if (!rewards) return undefined;
  return rewardEntry(rewards[tld], tld) ?? rewardEntry(rewards, tld);
}

/**
 * Projects one engine entry.
 *
 * @param entry - `{ exclusions, reward }` or a bare reward object.
 * @param tld - Domain used when the entry does not repeat it.
 * @returns The public reward, or `undefined` when there is no amount.
 */
function rewardEntry(entry: unknown, tld: string): RewardView | undefined {
  const record = asRecord(entry);
  if (!record) return undefined;
  const reward = asRecord(record.reward) ?? record;
  const type = stringValue(reward.type);
  const amount = typeof reward.amount === "number" ? reward.amount : undefined;
  if (!type || amount === undefined) return undefined;
  if (stringValue(reward.domain) && stringValue(reward.domain) !== tld && record === reward) return undefined;
  const categories = asArray(reward.categories).flatMap((item) => {
    const row = asRecord(item);
    const rowType = stringValue(row?.type);
    const rowAmount = typeof row?.amount === "number" ? row.amount : undefined;
    const name = stringValue(row?.name);
    if (!rowType || rowAmount === undefined) return [];
    const projected: RewardAmount = {
      type: rowType,
      amount: rowAmount,
      display: formatRewardAmount(rowType, rowAmount),
      name,
    };
    return [projected];
  });
  const expiration = typeof reward.expiration === "number" ? new Date(reward.expiration).toISOString() : stringValue(reward.expiration);
  return {
    source: "rewards_engine",
    type,
    amount,
    display: formatRewardAmount(type, amount),
    exclusions: stringValue(record.exclusions) ?? stringValue(reward.exclusions),
    expiration,
    categories: categories.length > 0 ? categories : undefined,
    id: stringValue(reward.id),
  };
}

/**
 * Reads a coupon code from a `{ code }` object.
 *
 * @param entry - `couponLastSuccess` or a similar object.
 * @returns The code, or `undefined`.
 */
function couponCode(entry: unknown): string | undefined {
  return stringValue(asRecord(entry)?.code)?.trim() || undefined;
}

/**
 * Drops duplicate coupons that share an id or the same title and code.
 *
 * @param coupons - Coupons from several lists.
 * @returns The first copy of each coupon.
 */
function uniqueCoupons(coupons: CouponView[]): CouponView[] {
  const seen = new Set<string>();
  const unique: CouponView[] = [];
  for (const coupon of coupons) {
    const key = coupon.id ?? `${coupon.title ?? ""}|${coupon.code ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(coupon);
  }
  return unique;
}

/**
 * Scores one directory row against a folded query.
 *
 * @param store - Directory row.
 * @param needle - Folded query.
 * @returns A positive score, or zero when the row does not match.
 */
function scoreStore(store: DirectoryStore, needle: string): number {
  const name = fold(store.name);
  const tld = fold(store.tld);
  if (tld === needle || name === needle) return tld === needle ? 100 : 90;
  if (tld.startsWith(needle)) return 80;
  if (name.startsWith(needle)) return 70;
  if (tld.includes(needle)) return 50;
  if (name.includes(needle)) return 40;
  return 0;
}

/**
 * Folds a string for case- and accent-insensitive matching.
 *
 * @param value - Raw text.
 * @returns Lowercase text without diacritics.
 */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/**
 * Returns whether the text is a bare domain rather than a store name.
 *
 * @param value - Search text or tool argument.
 * @returns True when the text looks like `name.tld`.
 */
function looksLikeDomain(value: string): boolean {
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(value.trim().replace(/^www\./, ""));
}

/**
 * Narrows an unknown value to a record.
 *
 * @param value - Any value.
 * @returns The record, or `undefined` for arrays and primitives.
 */
function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

/**
 * Narrows an unknown value to an array.
 *
 * @param value - Any value.
 * @returns The array, or an empty array.
 */
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Reads a non-empty string.
 *
 * @param value - Any value.
 * @returns The trimmed string, or `undefined`.
 */
function stringValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
