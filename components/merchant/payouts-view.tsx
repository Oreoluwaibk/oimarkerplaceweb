"use client";

import {
  formatNaira,
  getSupermarket,
  listOrders,
  listUsers,
  roundNaira,
  type Order,
  type User,
} from "@oimarketplace/shared";
import { useEffect, useState } from "react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { errorMessage, MERCHANT_STORE_ID } from "@/lib/merchant";

interface PayoutState {
  storeName: string;
  commissionRate: number;
  orders: Order[];
  users: User[];
}

export function PayoutsView() {
  const [data, setData] = useState<PayoutState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSupermarket(MERCHANT_STORE_ID),
      listOrders({ supermarket_id: MERCHANT_STORE_ID }),
      listUsers(),
    ])
      .then(([store, orders, users]) => {
        if (!active) return;
        if (!store) throw new Error("PrimeMart Lekki is not available");
        setData({
          storeName: store.name,
          commissionRate: store.commission_rate,
          orders: orders.filter((order) => order.status !== "cancelled"),
          users,
        });
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught, "Could not load payouts"));
      });
    return () => {
      active = false;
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

  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  const gross = roundNaira(data.orders.reduce((sum, order) => sum + order.subtotal, 0));
  const commission = roundNaira(data.orders.reduce((sum, order) => sum + order.subtotal * data.commissionRate, 0));
  const net = roundNaira(gross - commission);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Gross sales</p>
          <p className="mt-2 text-2xl font-semibold">{formatNaira(gross)}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Platform commission ({Math.round(data.commissionRate * 100)}%)</p>
          <p className="mt-2 text-2xl font-semibold">{formatNaira(commission)}</p>
        </article>
        <article className="rounded-2xl bg-emerald-600 p-4 text-white">
          <p className="text-sm text-emerald-100">Net payout · {data.storeName}</p>
          <p className="mt-2 text-2xl font-semibold">{formatNaira(net)}</p>
        </article>
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">Transaction history</h2>
        {data.orders.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No sales yet for this store.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[720px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Gross</th>
                  <th className="px-4 py-3 font-medium">Commission</th>
                  <th className="px-4 py-3 font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => {
                  const rowCommission = roundNaira(order.subtotal * data.commissionRate);
                  const customer = data.users.find((user) => user.id === order.customer_id)?.full_name ?? "Customer";
                  return (
                    <tr key={order.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium">{order.order_number}</td>
                      <td className="px-4 py-3">{customer}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3">{formatNaira(order.subtotal)}</td>
                      <td className="px-4 py-3">{formatNaira(rowCommission)}</td>
                      <td className="px-4 py-3">{formatNaira(roundNaira(order.subtotal - rowCommission))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
