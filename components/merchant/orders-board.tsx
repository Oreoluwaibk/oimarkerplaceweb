"use client";

import {
  formatNaira,
  getOrderItems,
  getSupermarket,
  listOrders,
  listProducts,
  listUsers,
  type Order,
  type OrderItem,
  type StoreProduct,
  type User,
} from "@oimarketplace/shared";
import { useEffect, useRef, useState } from "react";

import { OrderDrawer } from "@/components/merchant/order-drawer";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { errorMessage, MERCHANT_STORE_ID, PICKING_LANES } from "@/lib/merchant";
import { cn } from "@/lib/utils";

interface BoardState {
  orders: Order[];
  items: Record<string, OrderItem[]>;
  products: StoreProduct[];
  users: User[];
}

export function OrdersBoard() {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lane, setLane] = useState<(typeof PICKING_LANES)[number]["status"]>("placed");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loaded = useRef(false);

  useEffect(() => {
    let active = true;
    if (!loaded.current) {
      setBoard(null);
      setError(null);
    }

    const load = () => {
      Promise.all([
        getSupermarket(MERCHANT_STORE_ID),
        listOrders({ supermarket_id: MERCHANT_STORE_ID }),
        listProducts({ supermarket_id: MERCHANT_STORE_ID }),
        listUsers(),
      ])
        .then(async ([store, orders, products, users]) => {
          if (!store) throw new Error("PrimeMart Lekki is not available");
          const groups = await Promise.all(orders.map((order) => getOrderItems(order.id)));
          if (!active) return;
          const items: Record<string, OrderItem[]> = {};
          orders.forEach((order, index) => {
            items[order.id] = groups[index] ?? [];
          });
          loaded.current = true;
          setBoard({ orders, items, products, users });
        })
        .catch((caught: unknown) => {
          if (!active || loaded.current) return;
          setError(errorMessage(caught, "Could not load orders"));
        });
    };

    load();
    const timer = setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [reloadKey]);

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-rose-700">{error}</p>
        <Button type="button" className="mt-4" variant="outline" onClick={() => setReloadKey((value) => value + 1)}>
          Try again
        </Button>
      </section>
    );
  }

  if (!board) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PICKING_LANES.map((column) => (
          <div key={column.status} className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        ))}
      </div>
    );
  }

  const selected = board.orders.find((order) => order.id === selectedId) ?? null;
  const onRoad = board.orders.filter((order) => order.status === "en_route" || order.status === "delivered").length;

  function customerName(customerId: string): string {
    return board?.users.find((user) => user.id === customerId)?.full_name ?? "Customer";
  }

  function renderCard(order: Order) {
    const count = board?.items[order.id]?.length ?? 0;
    return (
      <button
        key={order.id}
        type="button"
        onClick={() => setSelectedId(order.id)}
        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-emerald-600"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-semibold">{order.order_number}</span>
          <StatusBadge status={order.status} />
        </span>
        <span className="mt-2 block text-sm text-slate-600">{customerName(order.customer_id)}</span>
        <span className="mt-2 flex items-center justify-between text-sm">
          <span>{count} items</span>
          <span className="font-medium">{formatNaira(order.total)}</span>
        </span>
        {order.status === "ready_for_pickup" ? (
          <span className="mt-2 block font-mono text-sm text-emerald-800">PIN {order.pickup_pin}</span>
        ) : null}
      </button>
    );
  }

  function renderLane(status: (typeof PICKING_LANES)[number]["status"], label: string) {
    const rows = board?.orders.filter((order) => order.status === status) ?? [];
    return (
      <section key={status} className="rounded-2xl bg-slate-100/80 p-3">
        <header className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">{label}</h2>
          <span className="text-xs text-slate-500">{rows.length}</span>
        </header>
        <div className="space-y-2">
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-8 text-center text-sm text-slate-500">
              No orders in this lane.
            </p>
          ) : (
            rows.map((order) => renderCard(order))
          )}
        </div>
      </section>
    );
  }

  return (
    <div>
      <div className="mb-4 flex gap-2 overflow-x-auto lg:hidden">
        {PICKING_LANES.map((column) => (
          <button
            key={column.status}
            type="button"
            onClick={() => setLane(column.status)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm",
              lane === column.status ? "bg-emerald-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200",
            )}
          >
            {column.label}
          </button>
        ))}
      </div>
      <div className="lg:hidden">
        {renderLane(lane, PICKING_LANES.find((column) => column.status === lane)?.label ?? "Orders")}
      </div>
      <div className="hidden gap-4 lg:grid lg:grid-cols-4">
        {PICKING_LANES.map((column) => renderLane(column.status, column.label))}
      </div>
      {onRoad > 0 ? (
        <p className="mt-4 text-sm text-slate-500">{onRoad} PrimeMart orders are already with a rider or delivered.</p>
      ) : null}
      {selected ? (
        <OrderDrawer
          key={selected.id}
          order={selected}
          items={board.items[selected.id] ?? []}
          products={board.products}
          customer={board.users.find((user) => user.id === selected.customer_id) ?? null}
          onClose={() => setSelectedId(null)}
          onChange={(order, items) => {
            setBoard((current) => {
              if (!current) return current;
              return {
                ...current,
                orders: current.orders.map((row) => (row.id === order.id ? order : row)),
                items: { ...current.items, [order.id]: items },
              };
            });
          }}
        />
      ) : null}
    </div>
  );
}
