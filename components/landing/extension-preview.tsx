"use client";

import {
  formatNaira,
  listOrders,
  type Order,
} from "@oimarketplace/shared";
import { Puzzle } from "lucide-react";
import { useEffect, useState } from "react";

import { errorMessage } from "@/lib/merchant";

export function ExtensionPreview() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listOrders({ status: "substitution_pending" })
      .then((rows) => {
        if (active) setOrders(rows);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught, "Could not load live alerts"));
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-xl">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-sm">
        <Puzzle className="size-4 text-emerald-300" />
        Oi side panel
      </div>
      <div className="space-y-3 p-4">
        {error ? <p className="text-sm text-rose-200">{error}</p> : null}
        {!error && !orders
          ? [0, 1].map((key) => <div key={key} className="h-16 animate-pulse rounded-xl bg-white/10" />)
          : null}
        {!error && orders && orders.length === 0 ? (
          <p className="text-sm text-slate-300">No substitution alerts right now.</p>
        ) : null}
        {orders?.map((order) => (
          <article key={order.id} className="rounded-xl bg-white/10 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{order.order_number}</p>
              <p className="text-sm text-emerald-200">{formatNaira(order.total)}</p>
            </div>
            <p className="mt-1 text-xs text-slate-300">Customer swap waiting · PIN {order.pickup_pin}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
