/**
 * Fixture documents and a stub fetch for catalog tests.
 */

import { encodeTurboStream } from "../src/shopping/turbo-stream.js";
import type { ShoppingClientOptions } from "../src/shopping/client.js";

/**
 * Builds a JWT-shaped string at runtime so the test source does not contain a real token.
 *
 * @returns Three base64url segments whose header starts with the usual JWT prefix.
 */
export function fakeJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ sub: "example" })).toString("base64url");
  return `${header}.${body}.signaturevalue`;
}

/**
 * Directory page for the letter A, including a reward credential that projection must drop.
 *
 * @param includeCredential - When true, the Ancestry reward carries a token and a user id.
 * @returns A decoded-shaped document ready for {@link encodeTurboStream}.
 */
export function letterADocument(includeCredential = false): unknown {
  return {
    "routes/__app/s.all.$letter": {
      data: {
        pageName: "allStores",
        activeLetter: "a",
        categories: [{ id: "bgp", displayName: "Beauty & Health", slug: "beauty-health" }],
        stores: [
          { tld: "ancestry.com", displayName: " Ancestry" },
          { tld: "autozone.com", displayName: "Autozone" },
          { tld: "aridblayne.com", displayName: "Arid Blayne" },
          { tld: "americasbest.com", displayName: "" },
        ],
        featuredStores: [
          {
            tld: "ancestry.com",
            displayName: "Ancestry",
            featured: true,
            country: "US",
            currency: "USD",
            cashbackReward: "6%",
            promotions: [
              {
                id: "promo-ancestry",
                title: "Save over 70% on AncestryDNA.",
                startDate: "2026-11-26T00:00:00.000Z",
                expiration: "2027-01-01T00:00:00.000Z",
              },
            ],
          },
          {
            tld: "autozone.com",
            displayName: "Autozone",
            featured: true,
            couponCount: 4,
            couponLastSuccess: { code: "CYBER20" },
            promotions: [{ id: "promo-az", title: "First-rate Fluids.", expiration: "2050-12-31T23:59:59.000Z" }],
          },
          {
            tld: "joinarbor.com",
            displayName: "Arbor",
            featured: true,
            cashbackReward: "$25",
          },
          {
            tld: "cheapoair.com",
            displayName: "CheapOair",
            featured: true,
            cashbackReward: "$5",
          },
        ],
        rewardsEngineData: {
          enabled: true,
          rewards: {
            "ancestry.com": {
              exclusions: "Gift cards are excluded.",
              ...(includeCredential ? { token: fakeJwt() } : {}),
              reward: {
                id: "reward-ancestry",
                ...(includeCredential ? { userId: "person-1" } : {}),
                domain: "ancestry.com",
                type: "percentage",
                amount: 750,
                expiration: 1_796_092_637_830,
              },
            },
            "joinarbor.com": {
              exclusions: "Link a utility account.",
              reward: { id: "reward-arbor", domain: "joinarbor.com", type: "fixed", amount: 5000 },
            },
            "cheapoair.com": {
              exclusions: "Completed reservations only.",
              reward: {
                id: "reward-air",
                domain: "cheapoair.com",
                type: "fixed",
                amount: 250,
                categories: [
                  { name: "Completed Car Rental or Flight", type: "fixed", amount: 250 },
                  { name: "Completed Hotel Stay", type: "percentage", amount: 200 },
                ],
              },
            },
          },
        },
      },
    },
  };
}

/**
 * Directory page for the letter B.
 *
 * @returns A decoded-shaped document with Best Buy and no featured cards.
 */
export function letterBDocument(): unknown {
  return {
    "routes/__app/s.all.$letter": {
      data: {
        pageName: "allStores",
        activeLetter: "b",
        categories: [],
        stores: [{ tld: "bestbuy.com", displayName: "Best Buy" }],
        featuredStores: [],
        rewardsEngineData: { enabled: true, rewards: {} },
      },
    },
  };
}

/**
 * Empty directory page used for letters a test does not care about.
 *
 * @returns A decoded-shaped document with no stores.
 */
export function emptyDirectory(): unknown {
  return {
    "routes/__app/s.all.$letter": {
      data: {
        stores: [],
        featuredStores: [],
        categories: [],
        rewardsEngineData: { enabled: false, rewards: {} },
      },
    },
  };
}

/**
 * Ancestry store page. The app route carries a name that must not win, plus a credential.
 *
 * @param includeCredential - When true, the reward carries a token, a user id, and an activation URL.
 * @returns A decoded-shaped store document.
 */
export function ancestryDocument(includeCredential = false): unknown {
  const credential = includeCredential ? fakeJwt() : "";
  return {
    root: { data: { enableMSClarity: false } },
    "routes/__app": {
      data: {
        StorePage: { site: { displayName: "Wrong route" } },
        customerFirstName: "Ada",
      },
    },
    "routes/__app/s.$store.coupon": {
      data: {
        pathname: "/s/ancestry.com/coupon",
        rewardTitle: "Get 7.5% back on purchases when you shop on Ancestry.",
        StorePage: {
          site: {
            tld: "ancestry.com",
            displayName: "Ancestry",
            country: "US",
            currency: "USD",
            featured: true,
            merchantCategories: [{ id: "axk", displayName: "Hobbies", slug: "hobbies" }],
            similarDomains: [{ domain: "ancestry.ca", displayName: "Ancestry Canada" }],
          },
        },
        rewardsEngineData: {
          enabled: true,
          rewards: {
            exclusions: "Gift cards are excluded.",
            ...(includeCredential ? { token: credential } : {}),
            reward: {
              id: "reward-ancestry",
              ...(includeCredential ? { userId: "person-1", commissioningInfo: { networkParameter: "u5" } } : {}),
              domain: "ancestry.com",
              type: "percentage",
              amount: 750,
              expiration: 1_796_092_637_830,
            },
          },
        },
        couponsAndDeals: [
          {
            id: "promo-ancestry",
            title: "Save over 70% on AncestryDNA.",
            expiration: "2027-01-01T00:00:00.000Z",
          },
        ],
        expiredCoupons: [{ id: "old-promo", title: "Last year's kit.", expiration: "2025-01-01T00:00:00.000Z" }],
        ...(includeCredential
          ? { redirects: { activateCashback: `https://capitaloneshopping.com/api/v3/r?t=${credential}` } }
          : {}),
      },
    },
  };
}

/**
 * Autozone store page with a public coupon code and no rewards-engine rate.
 *
 * @returns A decoded-shaped store document.
 */
export function autozoneDocument(): unknown {
  return {
    "routes/__app/s.$store.coupon": {
      data: {
        rewardTitle: "Coupons at Autozone.",
        StorePage: {
          site: {
            tld: "autozone.com",
            displayName: "Autozone",
            country: "US",
            currency: "USD",
            couponLastSuccess: { code: "CYBER20" },
          },
        },
        rewardsEngineData: { enabled: false, rewards: {} },
        couponsAndDeals: [
          { id: "az-1", title: "First-rate Fluids.", code: "CYBER20", expiration: "2050-12-31T23:59:59.000Z" },
        ],
        expiredCoupons: [],
      },
    },
  };
}

/**
 * Stub fetch that serves encoded catalog documents and records the paths it saw.
 *
 * @param documents - Map of pathname to a value that will be turbo-stream encoded.
 * Unknown directory letters receive an empty page. Anything else is a 404.
 * @returns The fetch implementation and the paths requested so far.
 */
export function stubFetch(documents: Record<string, unknown>): {
  fetch: ShoppingClientOptions["fetch"];
  calls: string[];
} {
  const calls: string[] = [];
  const fetchImpl: NonNullable<ShoppingClientOptions["fetch"]> = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    if (url.pathname.startsWith("/api/")) {
      throw new Error(`Stub was asked for a non-catalog path ${url.pathname}`);
    }
    const document = documents[url.pathname] ?? (url.pathname.startsWith("/s/all/") ? emptyDirectory() : undefined);
    if (!document) {
      return new Response("missing", { status: 404, headers: { "content-type": "text/plain" } });
    }
    const body = typeof document === "string" ? document : encodeTurboStream(document);
    return new Response(body, { status: 200, headers: { "content-type": "text/x-script; charset=utf-8" } });
  };
  return { fetch: fetchImpl, calls };
}

/**
 * Client options that do not sleep and do not touch the network.
 *
 * @param fetchImpl - Stub fetch.
 * @returns Options for {@link ShoppingClient}.
 */
export function offlineOptions(fetchImpl: ShoppingClientOptions["fetch"]): ShoppingClientOptions {
  return {
    baseUrl: "https://capitaloneshopping.com",
    fetch: fetchImpl,
    minIntervalMs: 0,
    cache: true,
    maxRetries: 2,
    sleep: async () => undefined,
  };
}
