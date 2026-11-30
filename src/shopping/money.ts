/**
 * Display helpers for rewards-engine amounts.
 *
 * Percentage amounts are basis points: 750 is 7.5%. Fixed amounts are US cents:
 * 5000 is $50.00. The directory card string is a separate field and can lag
 * these numbers.
 */

/**
 * Formats a percentage amount given in basis points.
 *
 * @param amount - Basis points. 750 becomes `7.5%`, 50 becomes `0.5%`, and 100 becomes `1%`.
 * @returns A percent string with trailing zeros removed from the fractional part.
 */
export function formatBasisPoints(amount: number): string {
  const negative = amount < 0;
  const abs = Math.abs(Math.trunc(amount));
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  const fraction = frac === 0 ? "" : `.${String(frac).padStart(2, "0").replace(/0+$/, "")}`;
  return `${negative ? "-" : ""}${whole}${fraction}%`;
}

/**
 * Formats a fixed reward given in US cents.
 *
 * @param amount - Cents. 800 becomes `$8.00` and 100000 becomes `$1,000.00`.
 * @returns A dollar string with two decimal places and thousands separators.
 */
export function formatCents(amount: number): string {
  const negative = amount < 0;
  const abs = Math.abs(Math.trunc(amount));
  const dollars = Math.trunc(abs / 100);
  const cents = abs % 100;
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}$${grouped}.${String(cents).padStart(2, "0")}`;
}

/**
 * Formats one rewards-engine amount.
 *
 * @param type - `percentage`, `fixed`, or another engine type.
 * @param amount - Basis points for `percentage`, US cents for `fixed`.
 * @returns The display string. An unknown type is returned as the raw number so it is not mislabeled.
 */
export function formatRewardAmount(type: string, amount: number): string {
  if (type === "percentage") return formatBasisPoints(amount);
  if (type === "fixed") return formatCents(amount);
  return String(amount);
}
