import { describe, expect, it } from "vitest";
import { TtlCache } from "../src/shopping/cache.js";
import { RequestGate } from "../src/shopping/gate.js";

describe("cache and request gate", () => {
  it("expires entries and evicts the oldest", () => {
    let now = 1_000;
    const cache = new TtlCache<string>(2, () => now);
    cache.set("a", "letter-a", 50);
    cache.set("b", "letter-b", 50);
    expect(cache.get("a")).toBe("letter-a");
    cache.set("c", "letter-c", 50);
    expect(cache.get("b")).toBeUndefined();
    now = 1_060;
    expect(cache.get("c")).toBeUndefined();
  });

  it("runs acquires one at a time with a minimum gap", async () => {
    let now = 0;
    const waits: number[] = [];
    const gate = new RequestGate(
      1_000,
      async (ms) => {
        waits.push(ms);
        now += ms;
      },
      () => now,
    );
    await gate.acquire();
    await gate.acquire();
    await gate.acquire();
    expect(waits).toEqual([1000, 1000]);
  });
});
