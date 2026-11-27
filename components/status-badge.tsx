import type { OrderStatus } from "@oimarketplace/shared";

import { Badge } from "@/components/ui/badge";

const labels: Record<OrderStatus, string> = {
  placed: "New",
  picking: "Picking",
  substitution_pending: "Awaiting swap",
  ready_for_pickup: "Ready for rider",
  en_route: "En route",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const tones: Record<OrderStatus, "emerald" | "amber" | "sky" | "neutral" | "rose"> = {
  placed: "sky",
  picking: "amber",
  substitution_pending: "amber",
  ready_for_pickup: "emerald",
  en_route: "emerald",
  delivered: "neutral",
  cancelled: "rose",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={tones[status]}>{labels[status]}</Badge>;
}

export function orderStatusLabel(status: OrderStatus): string {
  return labels[status];
}
