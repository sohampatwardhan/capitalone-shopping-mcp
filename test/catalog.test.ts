import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readDirectory, readStore } from "../src/shopping/catalog.js";
import { releasePayload } from "../src/shopping/client.js";
import { decodeTurboStream } from "../src/shopping/turbo-stream.js";
import { ancestryDocument, letterADocument } from "./helpers.js";

describe("catalog projection", () => {
  it("reads a directory page and prefers the rewards engine over the card string", () => {
    const page = readDirectory(decodeTurboStream(readFileSync(join("test/fixtures", "directory-a.data"), "utf8")), "a");
    const ancestry = page.featured.find((store) => store.tld === "ancestry.com");
    const arbor = page.featured.find((store) => store.tld === "joinarbor.com");
    const autozone = page.featured.find((store) => store.tld === "autozone.com");
    const air = page.featured.find((store) => store.tld === "cheapoair.com");
    expect(page.stores.map((store) => store.name)).toEqual([
      "Ancestry",
      "Autozone",
      "Arid Blayne",
      "americasbest.com",
    ]);
    expect(ancestry?.reward).toMatchObject({ source: "rewards_engine", type: "percentage", amount: 750, display: "7.5%" });
    expect(ancestry?.cardReward).toBe("6%");
    expect(ancestry?.cardRewardDiffers).toBe(true);
    expect(arbor?.reward?.display).toBe("$50.00");
    expect(arbor?.cardRewardDiffers).toBe(true);
    expect(autozone?.couponCode).toBe("CYBER20");
    expect(autozone?.reward).toBeNull();
    expect(air?.reward?.categories?.map((row) => row.display)).toEqual(["$2.50", "2%"]);
    expect(page.categories[0]?.name).toBe("Beauty & Health");
  });

  it("reads the store route instead of the app route and drops credentials", () => {
    const offers = releasePayload(readStore(ancestryDocument(true), "ancestry.com"));
    const text = JSON.stringify(offers);
    expect(offers.name).toBe("Ancestry");
    expect(offers.reward?.display).toBe("7.5%");
    expect(offers.rewardTitle).toContain("7.5%");
    expect(offers.categories[0]?.name).toBe("Hobbies");
    expect(offers.coupons[0]?.title).toContain("AncestryDNA");
    expect(offers.expiredCoupons).toHaveLength(1);
    expect(offers.similarStores[0]?.tld).toBe("ancestry.ca");
    expect(text).not.toContain("userId");
    expect(text).not.toContain("Wrong route");
    expect(text).not.toContain("Ada");
    expect(text).not.toContain("eyJ");
    expect(text).not.toContain("/api/v3/r");
  });

  it("keeps the committed fixtures free of credentials", () => {
    const files = readdirSync("test/fixtures").filter((name) => name.endsWith(".data"));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const text = readFileSync(join("test/fixtures", name), "utf8");
      expect(text, name).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/);
      expect(text, name).not.toContain("userId");
    }
  });

  it("decodes the committed directory fixture as turbo-stream", () => {
    const text = readFileSync(join("test/fixtures", "directory-a.data"), "utf8");
    const page = readDirectory(decodeTurboStream(text), "a");
    expect(page.stores).toHaveLength(4);
    expect(letterADocument(false)).toBeTruthy();
  });
});
