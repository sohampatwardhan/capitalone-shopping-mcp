import { describe, expect, it } from "vitest";
import { decodeTurboStream, encodeTurboStream } from "../src/shopping/turbo-stream.js";
import { TurboStreamError } from "../src/shopping/errors.js";

describe("turbo-stream", () => {
  it("round-trips nested objects, arrays, and shared strings", () => {
    const value = {
      pageName: "allStores",
      stores: [
        { tld: "ancestry.com", displayName: "Ancestry" },
        { tld: "bestbuy.com", displayName: "Best Buy" },
      ],
      flags: { enabled: true, missing: null, count: 0 },
    };
    expect(decodeTurboStream(encodeTurboStream(value))).toEqual(value);
  });

  it("resolves sentinels and array holes", () => {
    const text = JSON.stringify([
      { _1: -5, _2: -7, _3: -2, _4: -6, _5: -3, _6: -4, _7: 8 },
      "n",
      "u",
      "nan",
      "pinf",
      "ninf",
      "nz",
      "items",
      [9, -1, 10],
      "a",
      "b",
    ]);
    const decoded = decodeTurboStream(text) as Record<string, unknown>;
    expect(decoded.n).toBeNull();
    expect(decoded.u).toBeUndefined();
    expect(Number.isNaN(decoded.nan)).toBe(true);
    expect(decoded.pinf).toBe(Number.POSITIVE_INFINITY);
    expect(decoded.ninf).toBe(Number.NEGATIVE_INFINITY);
    expect(Object.is(decoded.nz, -0)).toBe(true);
    const items = decoded.items as unknown[];
    expect(items[0]).toBe("a");
    expect(1 in items).toBe(false);
    expect(items[2]).toBe("b");
  });

  it("hydrates typed values and shared references", () => {
    const text = JSON.stringify([
      { _1: 2, _3: 4, _5: 6, _7: 8, _9: 10, _11: 12, _13: 15, _14: 15 },
      "when",
      ["D", 1_700_000_000_000],
      "page",
      ["U", "https://example.com/offers"],
      "big",
      ["B", "42"],
      "pattern",
      ["R", "a+", "gi"],
      "label",
      ["Y", "offer"],
      "problem",
      ["E", "boom", "TypeError"],
      "left",
      "right",
      { _16: 17 },
      "n",
      1,
    ]);
    const decoded = decodeTurboStream(text) as Record<string, unknown>;
    expect(decoded.when).toEqual(new Date(1_700_000_000_000));
    expect(decoded.page).toBeInstanceOf(URL);
    expect(String(decoded.page)).toBe("https://example.com/offers");
    expect(decoded.big).toBe(42n);
    expect(decoded.pattern).toEqual(/a+/gi);
    expect(decoded.label).toBe(Symbol.for("offer"));
    expect(decoded.problem).toBeInstanceOf(TypeError);
    expect(decoded.left).toBe(decoded.right);
    expect(decoded.left).toEqual({ n: 1 });
  });

  it("hydrates sets, maps, null-prototype objects, and invalid dates", () => {
    const decoded = decodeTurboStream(
      JSON.stringify([
        { _1: 2, _3: 6, _7: 8, _9: 10 },
        "tags",
        ["S", 4, 5],
        "pairs",
        "a",
        "b",
        ["M", 4, 5],
        "bag",
        ["N", { _11: 5 }],
        "emptyDate",
        ["D", "invalid"],
        "k",
      ]),
    ) as {
      tags: Set<string>;
      pairs: Map<string, string>;
      bag: Record<string, string>;
      emptyDate: Date | null;
    };
    expect([...decoded.tags]).toEqual(["a", "b"]);
    expect(decoded.pairs.get("a")).toBe("b");
    expect(Object.getPrototypeOf(decoded.bag)).toBeNull();
    expect(decoded.bag.k).toBe("b");
    expect(decoded.emptyDate).toBeNull();
  });

  it("settles a deferred promise line", async () => {
    const body = '[["P",0]]\nP0:[{"_2":3},"ready",true]\n';
    const root = decodeTurboStream(body) as Promise<unknown>;
    await expect(root).resolves.toEqual({ ready: true });
  });

  it("rejects a deferred error line", async () => {
    const body = '[["P",0]]\nE0:[["E","nope"]]\n';
    const root = decodeTurboStream(body) as Promise<unknown>;
    await expect(root).rejects.toThrow("nope");
  });

  it("rejects an empty body and an unknown tag", () => {
    expect(() => decodeTurboStream("")).toThrow(TurboStreamError);
    expect(() => decodeTurboStream("[[\"Q\",1]]")).toThrow(TurboStreamError);
  });
});
