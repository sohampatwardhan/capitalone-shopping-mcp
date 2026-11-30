import { describe, expect, it } from "vitest";
import { ShoppingError } from "../src/shopping/errors.js";
import { assertCatalogPath, catalogUrl, directoryPath, letterForDomain, storePath } from "../src/shopping/paths.js";

describe("catalog paths", () => {
  it("allows directory and store documents only", () => {
    expect(directoryPath("A")).toBe("/s/all/a.data");
    expect(directoryPath("0-9")).toBe("/s/all/0-9.data");
    expect(storePath("www.ancestry.com")).toBe("/s/ancestry.com/coupon.data");
    expect(letterForDomain("fiber.t-mobile.com")).toBe("f");
    expect(letterForDomain("1stdomain.com")).toBe("0-9");
    expect(() => assertCatalogPath("/s/all/a.data")).not.toThrow();
    expect(() => assertCatalogPath("/s/ancestry.com/coupon.data")).not.toThrow();
    expect(catalogUrl("https://capitaloneshopping.com", "/s/all/x.data").href).toBe(
      "https://capitaloneshopping.com/s/all/x.data",
    );
  });

  it("refuses account, activation, and credentialed URLs", () => {
    for (const path of ["/api/v1/stores", "/api/v3/r", "/s/all/aa.data", "/s/../coupon.data", "/s/all/a.data?x=1"]) {
      expect(() => assertCatalogPath(path)).toThrow(ShoppingError);
    }
    expect(() => storePath("not a domain")).toThrow(ShoppingError);
    expect(() => catalogUrl("https://user:pass@capitaloneshopping.com", "/s/all/a.data")).toThrow(ShoppingError);
    expect(() => directoryPath("aa")).toThrow(ShoppingError);
  });
});
