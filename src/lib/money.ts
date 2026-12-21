import type { BillingInterval } from "@/generated/prisma/enums";

/** Formats a minor-unit amount, e.g. 100000 LKR → "Rs. 1,000". */
export function formatMoney(amountMinor: number, currency: string): string {
  const major = amountMinor / 100;
  const hasCents = amountMinor % 100 !== 0;
  const number = new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(major);
  if (currency === "LKR") return `Rs. ${number}`;
  if (currency === "USD") return `US$${number}`;
  return `${currency} ${number}`;
}

const UNIT: Record<Exclude<BillingInterval, "ONE_TIME">, [string, string]> = {
  WEEK: ["week", "weeks"],
  MONTH: ["month", "months"],
  YEAR: ["year", "years"],
};

/** "per month", "every 3 months" or "one-time payment". */
export function describeInterval(
  interval: BillingInterval,
  count = 1,
  t?: (text: string, vars?: Record<string, string | number>) => string,
): string {
  if (interval === "ONE_TIME") return t ? t("one-time payment") : "one-time payment";
  const [one, many] = UNIT[interval];
  if (t) return count <= 1 ? t("per {unit}", { unit: t(one) }) : t("every {n} {unit}", { n: count, unit: t(many) });
  return count <= 1 ? `per ${one}` : `every ${count} ${many}`;
}
