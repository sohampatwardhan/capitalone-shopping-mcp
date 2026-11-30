import { describe, expect, it } from "vitest";
import { formatBasisPoints, formatCents, formatRewardAmount } from "../src/shopping/money.js";

describe("reward amounts", () => {
  it("formats basis points and cents", () => {
    expect(formatBasisPoints(750)).toBe("7.5%");
    expect(formatBasisPoints(50)).toBe("0.5%");
    expect(formatBasisPoints(100)).toBe("1%");
    expect(formatBasisPoints(5)).toBe("0.05%");
    expect(formatCents(5000)).toBe("$50.00");
    expect(formatCents(800)).toBe("$8.00");
    expect(formatCents(100000)).toBe("$1,000.00");
    expect(formatCents(250)).toBe("$2.50");
    expect(formatRewardAmount("percentage", 750)).toBe("7.5%");
    expect(formatRewardAmount("fixed", 12500)).toBe("$125.00");
    expect(formatRewardAmount("other", 3)).toBe("3");
  });
});
