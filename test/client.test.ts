import { describe, expect, it } from "vitest";
import { ShoppingClient } from "../src/shopping/client.js";
import { ShoppingError } from "../src/shopping/errors.js";
import { USER_AGENT } from "../src/version.js";
import { ancestryDocument, autozoneDocument, emptyDirectory, letterADocument, letterBDocument, offlineOptions, stubFetch } from "./helpers.js";
import { encodeTurboStream } from "../src/shopping/turbo-stream.js";

/**
 * Documents served by the offline stub.
 */
function documents(): Record<string, unknown> {
  return {
    "/s/all/a.data": letterADocument(true),
    "/s/all/b.data": letterBDocument(),
    "/s/ancestry.com/coupon.data": ancestryDocument(true),
    "/s/autozone.com/coupon.data": autozoneDocument(),
  };
}

describe("shopping client", () => {
  it("searches names, stops on an exact domain, and strips credentials", async () => {
    const stub = stubFetch(documents());
    const client = new ShoppingClient(offlineOptions(stub.fetch));
    const byName = await client.search("ancestry", 5);
    expect(byName.hits[0]?.tld).toBe("ancestry.com");
    expect(byName.hits[0]?.reward?.display).toBe("7.5%");
    expect(JSON.stringify(byName)).not.toContain("userId");
    expect(JSON.stringify(byName)).not.toContain("eyJ");

    const domainStub = stubFetch(documents());
    const domainClient = new ShoppingClient(offlineOptions(domainStub.fetch));
    const byDomain = await domainClient.search("bestbuy.com", 5);
    expect(byDomain.hits.map((hit) => hit.tld)).toEqual(["bestbuy.com"]);
    expect(byDomain.letters).toEqual(["b"]);
    expect(domainStub.calls).toEqual(["GET /s/all/b.data"]);

    const featured = await client.listFeatured();
    expect(featured.map((store) => store.tld)).toContain("joinarbor.com");
    expect(stub.calls.filter((call) => call.includes("/s/all/a.data"))).toHaveLength(1);
  });

  it("loads store offers without following an activation redirect", async () => {
    const stub = stubFetch(documents());
    const client = new ShoppingClient(offlineOptions(stub.fetch));
    const offers = await client.offersFor("https://capitaloneshopping.com/s/ancestry.com/coupon");
    expect(offers.reward?.display).toBe("7.5%");
    expect(offers.name).toBe("Ancestry");
    const text = JSON.stringify(offers);
    expect(text).not.toContain("userId");
    expect(text).not.toContain("eyJ");
    expect(text).not.toContain("person-1");
    expect(stub.calls.some((call) => call.includes("/api/"))).toBe(false);

    const headerCalls: string[] = [];
    const redirecting = new ShoppingClient({
      ...offlineOptions(async (input, init) => {
        headerCalls.push(String(init?.headers && "user-agent" in (init.headers as object) ? "ua" : ""));
        const headers = new Headers(init?.headers);
        expect(headers.get("user-agent")).toBe(USER_AGENT);
        expect(headers.get("cookie")).toBeNull();
        const url = String(input);
        if (url.endsWith("/s/all/z.data")) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://capitaloneshopping.com/api/v3/r?d=1" },
          });
        }
        return new Response(encodeTurboStream(emptyDirectory()), { status: 200 });
      }),
      userAgent: USER_AGENT,
    });
    await expect(redirecting.getDirectory("z")).rejects.toBeInstanceOf(ShoppingError);
  });

  it("retries a 500 once and does not retry a 403", async () => {
    let attempts = 0;
    const client = new ShoppingClient(
      offlineOptions(async () => {
        attempts += 1;
        if (attempts === 1) return new Response("nope", { status: 500 });
        return new Response(encodeTurboStream(letterADocument(false)), { status: 200 });
      }),
    );
    const page = await client.getDirectory("a");
    expect(page.stores).toHaveLength(4);
    expect(attempts).toBe(2);

    let forbidden = 0;
    const blocked = new ShoppingClient(
      offlineOptions(async () => {
        forbidden += 1;
        return new Response("{}", { status: 403 });
      }),
    );
    await expect(blocked.getDirectory("a")).rejects.toThrow(/refused/);
    expect(forbidden).toBe(1);
  });

  it("uses the cache until the TTL passes", async () => {
    let now = 0;
    let fetches = 0;
    const client = new ShoppingClient({
      ...offlineOptions(async () => {
        fetches += 1;
        return new Response(encodeTurboStream(letterADocument(false)), { status: 200 });
      }),
      now: () => now,
      directoryTtlMs: 1000,
    });
    await client.getDirectory("a");
    await client.getDirectory("a");
    expect(fetches).toBe(1);
    now = 1000;
    await client.getDirectory("a");
    expect(fetches).toBe(2);
  });
});
