"use client";

import {
  formatNaira,
  listOrders,
  listSupermarkets,
  listUsers,
  updateSupermarket,
  type Order,
  type Supermarket,
  type User,
} from "@oimarketplace/shared";
import { useEffect, useState } from "react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/merchant";

interface AdminState {
  orders: Order[];
  stores: Supermarket[];
  users: User[];
}

export function AdminDashboard() {
  const [data, setData] = useState<AdminState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { commission: string; fee: string; minimum: string }>>({});

  useEffect(() => {
    let active = true;
    Promise.all([listOrders(), listSupermarkets(), listUsers()])
      .then(([orders, stores, users]) => {
        if (!active) return;
        setData({ orders, stores, users });
        setDrafts(
          Object.fromEntries(
            stores.map((store) => [
              store.id,
              {
                commission: String(Math.round(store.commission_rate * 1000) / 10),
                fee: String(store.delivery_fee),
                minimum: String(store.min_order),
              },
            ]),
          ),
        );
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught, "Could not load the admin dashboard"));
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function setApproval(store: Supermarket, isOpen: boolean) {
    setSavingId(store.id);
    setError(null);
    try {
      const updated = await updateSupermarket(store.id, { is_open: isOpen });
      setData((current) =>
        current
          ? { ...current, stores: current.stores.map((row) => (row.id === updated.id ? updated : row)) }
          : current,
      );
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not update store approval"));
    } finally {
      setSavingId(null);
    }
  }

  async function saveStore(store: Supermarket) {
    const draft = drafts[store.id];
    const commissionPercent = Number(draft?.commission ?? "");
    const fee = Number(draft?.fee ?? "");
    const minimum = Number(draft?.minimum ?? "");
    if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100) {
      setError("Commission must be between 0 and 100");
      return;
    }
    if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(minimum) || minimum < 0) {
      setError("Delivery fee and minimum order must be zero or more");
      return;
    }
    setSavingId(store.id);
    setError(null);
    try {
      const updated = await updateSupermarket(store.id, {
        commission_rate: commissionPercent / 100,
        delivery_fee: fee,
        min_order: minimum,
      });
      setData((current) =>
        current
          ? { ...current, stores: current.stores.map((row) => (row.id === updated.id ? updated : row)) }
          : current,
      );
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not update the supermarket"));
    } finally {
      setSavingId(null);
    }
  }

  if (error && !data) {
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
        <div className="grid gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  const activeOrders = data.orders.filter((order) => order.status !== "delivered" && order.status !== "cancelled");
  const gmv = data.orders
    .filter((order) => order.status !== "cancelled")
    .reduce((sum, order) => sum + order.total, 0);
  const riders = data.users.filter((user) => user.role === "rider");
  const openStores = data.stores.filter((store) => store.is_open);

  function personName(userId: string | null): string {
    if (!userId) return "Unassigned";
    return data?.users.find((user) => user.id === userId)?.full_name ?? "Unknown";
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 md:px-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Super admin</p>
        <h1 className="text-2xl font-semibold tracking-tight">Marketplace overview</h1>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">GMV</p>
          <p className="mt-2 text-2xl font-semibold">{formatNaira(gmv)}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Active orders</p>
          <p className="mt-2 text-2xl font-semibold">{activeOrders.length}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Active riders</p>
          <p className="mt-2 text-2xl font-semibold">{riders.length}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Partner supermarkets</p>
          <p className="mt-2 text-2xl font-semibold">
            {openStores.length}
            <span className="text-base font-normal text-slate-500"> / {data.stores.length}</span>
          </p>
        </article>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold">Live order monitor</h2>
          <Button type="button" size="sm" variant="outline" onClick={() => setReloadKey((value) => value + 1)}>
            Refresh
          </Button>
        </div>
        {data.orders.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No orders on the marketplace yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Store</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Rider</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-medium">{order.order_number}</td>
                    <td className="px-4 py-3">{data.stores.find((store) => store.id === order.supermarket_id)?.name ?? "Store"}</td>
                    <td className="px-4 py-3">{personName(order.customer_id)}</td>
                    <td className="px-4 py-3">{personName(order.rider_id)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3">{formatNaira(order.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Supermarket approval and commission</h2>
        {data.stores.length === 0 ? <p className="text-sm text-slate-500">No partner stores yet.</p> : null}
        <div className="grid gap-3 lg:grid-cols-3">
          {data.stores.map((store) => {
            const draft = drafts[store.id] ?? {
              commission: String(store.commission_rate * 100),
              fee: String(store.delivery_fee),
              minimum: String(store.min_order),
            };
            return (
              <article key={store.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{store.name}</h3>
                    <p className="text-xs text-slate-500">{store.address}</p>
                  </div>
                  <Switch
                    checked={store.is_open}
                    disabled={savingId === store.id}
                    label={`${store.name} approval`}
                    onCheckedChange={(checked) => void setApproval(store, checked)}
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-slate-600">{store.is_open ? "Approved and open" : "Suspended"}</p>
                <label className="mt-3 grid gap-1 text-sm">
                  Commission %
                  <Input
                    inputMode="decimal"
                    value={draft.commission}
                    onChange={(event) =>
                      setDrafts((current) => ({ ...current, [store.id]: { ...draft, commission: event.target.value } }))
                    }
                  />
                </label>
                <Button
                  type="button"
                  size="sm"
                  className="mt-3"
                  disabled={savingId === store.id}
                  onClick={() => void saveStore(store)}
                >
                  Save commission
                </Button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Delivery zone fees</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-[680px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Zone</th>
                <th className="px-4 py-3 font-medium">Delivery fee (₦)</th>
                <th className="px-4 py-3 font-medium">Minimum order (₦)</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {data.stores.map((store) => {
                const draft = drafts[store.id] ?? {
                  commission: String(store.commission_rate * 100),
                  fee: String(store.delivery_fee),
                  minimum: String(store.min_order),
                };
                return (
                  <tr key={store.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <p className="font-medium">{store.name}</p>
                      <p className="text-xs text-slate-500">{store.address}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        className="h-9 w-28"
                        inputMode="decimal"
                        aria-label={`Delivery fee for ${store.name}`}
                        value={draft.fee}
                        onChange={(event) =>
                          setDrafts((current) => ({ ...current, [store.id]: { ...draft, fee: event.target.value } }))
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        className="h-9 w-32"
                        inputMode="decimal"
                        aria-label={`Minimum order for ${store.name}`}
                        value={draft.minimum}
                        onChange={(event) =>
                          setDrafts((current) => ({ ...current, [store.id]: { ...draft, minimum: event.target.value } }))
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Button type="button" size="sm" variant="outline" disabled={savingId === store.id} onClick={() => void saveStore(store)}>
                        Save zone
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
