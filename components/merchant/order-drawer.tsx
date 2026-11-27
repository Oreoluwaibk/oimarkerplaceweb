"use client";

import {
  formatNaira,
  getOrder,
  getOrderItems,
  markReadyForRider,
  updatePickedQty,
  type Order,
  type OrderItem,
  type StoreProduct,
  type User,
} from "@oimarketplace/shared";
import { Minus, Plus, X } from "lucide-react";
import { useState } from "react";

import { SubstituteDialog } from "@/components/merchant/substitute-dialog";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { errorMessage, MERCHANT_STORE_ID } from "@/lib/merchant";

export function OrderDrawer({
  order,
  items,
  products,
  customer,
  onClose,
  onChange,
}: {
  order: Order;
  items: OrderItem[];
  products: StoreProduct[];
  customer: User | null;
  onClose: () => void;
  onChange: (order: Order, items: OrderItem[]) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(order.status === "ready_for_pickup" ? order.pickup_pin : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [swapItem, setSwapItem] = useState<OrderItem | null>(null);
  const pendingSwap = items.some((item) => item.substitution_status === "pending");
  const canMarkReady = order.status === "placed" || order.status === "picking" || order.status === "ready_for_pickup";

  function productFor(item: OrderItem): StoreProduct | undefined {
    return products.find((product) => product.id === item.product_id);
  }

  async function setQty(item: OrderItem, qty: number) {
    setBusyId(item.id);
    setError(null);
    try {
      const result = await updatePickedQty(item.id, qty);
      onChange(
        result.order,
        items.map((row) => (row.id === result.item.id ? result.item : row)),
      );
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not update the picked quantity"));
    } finally {
      setBusyId(null);
    }
  }

  async function markReady() {
    setBusyId("ready");
    setError(null);
    try {
      const next = await markReadyForRider(order.id);
      setPin(next.pickup_pin);
      onChange(next, items);
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not mark the order ready"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" className="absolute inset-0 bg-slate-900/40" aria-label="Close order" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl" aria-label={`Order ${order.order_number}`}>
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{order.order_number}</p>
            <h2 className="text-xl font-semibold">{customer?.full_name ?? "Customer"}</h2>
            <p className="text-sm text-slate-500">{customer?.phone}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={order.status} />
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Basket</span>
            <span className="font-medium">{formatNaira(order.total)}</span>
          </div>
          {pin ? (
            <div className="rounded-xl bg-emerald-600 px-4 py-4 text-white">
              <p className="text-xs uppercase tracking-wide text-emerald-100">Pickup PIN</p>
              <p className="mt-1 font-mono text-4xl font-semibold tracking-[0.3em]">{pin}</p>
            </div>
          ) : null}
          {items.map((item) => {
            const product = productFor(item);
            const suggestion = products.find((row) => row.id === item.suggested_substitute_product_id);
            const checked = item.qty_picked === item.qty_ordered;
            return (
              <article key={item.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-emerald-600"
                    checked={checked}
                    disabled={busyId === item.id}
                    aria-label={`Picked ${product?.name ?? "item"}`}
                    onChange={(event) => void setQty(item, event.target.checked ? item.qty_ordered : 0)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{product?.name ?? "Product"}</p>
                    <p className="font-mono text-xs text-slate-500">{product?.barcode ?? "No barcode"}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatNaira(item.unit_price)} · ordered {item.qty_ordered}
                      {item.substitution_preference === "refund" ? " · refund if missing" : " · similar item allowed"}
                    </p>
                    {item.substitution_status === "pending" && suggestion ? (
                      <p className="mt-2 text-xs text-amber-800">
                        Waiting on customer: {suggestion.name} ({formatNaira(suggestion.price)})
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={busyId === item.id || item.qty_picked <= 0}
                      aria-label="Decrease picked quantity"
                      onClick={() => void setQty(item, item.qty_picked - 1)}
                    >
                      <Minus className="size-3" />
                    </Button>
                    <span className="w-6 text-center text-sm font-semibold">{item.qty_picked}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      disabled={busyId === item.id || item.qty_picked >= item.qty_ordered}
                      aria-label="Increase picked quantity"
                      onClick={() => void setQty(item, item.qty_picked + 1)}
                    >
                      <Plus className="size-3" />
                    </Button>
                  </div>
                </div>
                {item.substitution_preference === "allow_similar" && item.substitution_status !== "pending" ? (
                  <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setSwapItem(item)}>
                    Item unavailable → suggest replacement
                  </Button>
                ) : null}
              </article>
            );
          })}
          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        </div>

        <div className="sticky bottom-0 mt-auto border-t border-slate-200 bg-white p-5">
          <Button type="button" className="w-full" disabled={!canMarkReady || pendingSwap || busyId === "ready"} onClick={() => void markReady()}>
            {busyId === "ready" ? "Generating PIN…" : "Mark ready for rider"}
          </Button>
          {pendingSwap ? (
            <p className="mt-2 text-center text-xs text-slate-500">A customer swap is still open on this order.</p>
          ) : null}
        </div>
      </aside>
      <SubstituteDialog
        open={swapItem !== null}
        item={swapItem}
        storeId={MERCHANT_STORE_ID}
        onClose={() => setSwapItem(null)}
        onProposed={async () => {
          const [nextOrder, nextItems] = await Promise.all([getOrder(order.id), getOrderItems(order.id)]);
          if (nextOrder) onChange(nextOrder, nextItems);
        }}
      />
    </div>
  );
}
