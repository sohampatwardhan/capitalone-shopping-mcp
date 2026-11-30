import { describe, expect, it } from "vitest";
import { ShoppingClient } from "../src/shopping/client.js";

const live = process.env.COS_LIVE === "1";

describe.skipIf(!live)("live Capital One Shopping catalog", () => {
  it("reads a small directory page and one store without returning a credential", async () => {
    const client = new ShoppingClient({ minIntervalMs: 1000 });
    const page = await client.getDirectory("x");
    expect(page.stores.length).toBeGreaterThan(0);
    expect(page.featured.length).toBeGreaterThan(0);
    const sample = page.stores[0];
    expect(sample?.tld).toContain(".");
    const offers = await client.getOffers("ancestry.com");
    const text = JSON.stringify({ page: page.featured.slice(0, 3), offers });
    expect(offers.tld).toBe("ancestry.com");
    expect(text).not.toContain("userId");
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/);
  }, 30_000);
});
