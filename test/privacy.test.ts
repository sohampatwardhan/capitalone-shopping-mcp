import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assertNoSecrets, redact } from "../src/shopping/privacy.js";
import { ShoppingError } from "../src/shopping/errors.js";
import { fakeJwt } from "./helpers.js";

/**
 * JWT-shaped text. The same shape the privacy walk removes.
 */
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

describe("privacy", () => {
  it("strips reward credentials from a decoded payload", () => {
    const token = fakeJwt();
    expect(token).toMatch(JWT);
    const cleaned = redact({
      name: "Ancestry",
      userId: "person-1",
      token,
      commissioningInfo: { networkValue: "abc" },
      redirects: { activateCashback: `https://capitaloneshopping.com/api/v3/r?t=${token}` },
      note: `rate ${token} today`,
      nested: { UserId: "person-1", title: "Save over 70%" },
    });
    const text = JSON.stringify(cleaned);
    expect(text).not.toContain("userId");
    expect(text).not.toContain("person-1");
    expect(text).not.toMatch(JWT);
    expect(text).toContain("Save over 70%");
    expect(text).toContain("Ancestry");
    expect(() => assertNoSecrets(text)).not.toThrow();
    expect(() => assertNoSecrets(JSON.stringify({ userId: "x" }))).toThrow(ShoppingError);
    expect(() => assertNoSecrets(token)).toThrow(ShoppingError);
  });

  it("fails if a committed fixture contains a JWT or userId", () => {
    const files = walk("test/fixtures");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(JWT);
      expect(text, file).not.toContain("userId");
    }
  });
});

/**
 * Lists files under a directory.
 *
 * @param directory - Path relative to the repository root.
 * @returns File paths.
 */
function walk(directory: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) found.push(...walk(path));
    else found.push(path);
  }
  return found;
}
