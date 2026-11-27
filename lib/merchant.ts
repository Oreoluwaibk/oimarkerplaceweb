import type { OrderStatus } from "@oimarketplace/shared";

export const MERCHANT_STORE_ID = "sm_primemart";

export const PICKING_LANES: Array<{ status: OrderStatus; label: string }> = [
  { status: "placed", label: "New Orders" },
  { status: "picking", label: "Picking" },
  { status: "substitution_pending", label: "Awaiting Customer Swap" },
  { status: "ready_for_pickup", label: "Ready for Rider" },
];

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
