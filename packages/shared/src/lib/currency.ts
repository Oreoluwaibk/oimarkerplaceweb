export const SERVICE_FEE_RATE = 0.05;

export function roundNaira(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function formatNaira(amount: number): string {
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `₦${formatted}`;
}

export function priceDeltaLabel(currentUnit: number, nextUnit: number, qty: number): string {
  const delta = roundNaira((nextUnit - currentUnit) * qty);
  if (delta === 0) return "Same price";
  if (delta > 0) return `${formatNaira(delta)} more`;
  return `${formatNaira(Math.abs(delta))} less`;
}
