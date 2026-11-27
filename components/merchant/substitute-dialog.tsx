"use client";

import {
  formatNaira,
  listProducts,
  proposeSubstitution,
  roundNaira,
  searchProducts,
  type OrderItem,
  type StoreProduct,
} from "@oimarketplace/shared";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/merchant";

function deltaCopy(current: number, next: number): string {
  const delta = roundNaira(next - current);
  if (delta === 0) return "Same price";
  if (delta > 0) return `${formatNaira(delta)} more for the customer`;
  return `${formatNaira(Math.abs(delta))} less for the customer`;
}

export function SubstituteDialog({
  open,
  item,
  storeId,
  onClose,
  onProposed,
}: {
  open: boolean;
  item: OrderItem | null;
  storeId: string;
  onClose: () => void;
  onProposed: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StoreProduct[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open || !item) return;
    let active = true;
    setResults(null);
    const request = query.trim()
      ? searchProducts(query, storeId)
      : listProducts({ supermarket_id: storeId });
    request
      .then((products) => {
        if (!active) return;
        setResults(
          products.filter(
            (product) =>
              product.is_available &&
              product.id !== item.product_id &&
              product.stock_qty >= item.qty_ordered,
          ),
        );
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(errorMessage(caught, "Could not search the catalog"));
        setResults([]);
      });
    return () => {
      active = false;
    };
  }, [open, query, storeId, item]);

  if (!item) return null;
  const selected = results?.find((product) => product.id === selectedId) ?? null;

  async function send() {
    if (!item || !selected) return;
    setPending(true);
    setError(null);
    try {
      await proposeSubstitution(item.id, selected.id);
      setQuery("");
      setSelectedId(null);
      await onProposed();
      onClose();
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not send the substitution"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Suggest a replacement"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <h2 className="text-lg font-semibold">Suggest a replacement</h2>
      <p className="mt-1 text-sm text-slate-500">In-stock items at this store. The customer approves before the swap is final.</p>
      <Input
        className="mt-4"
        placeholder="Search name, brand, or barcode"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
        {!results
          ? [0, 1, 2].map((key) => <div key={key} className="h-14 animate-pulse rounded-lg bg-slate-100" />)
          : null}
        {results && results.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            No in-stock matches for this quantity.
          </p>
        ) : null}
        {results?.map((product) => {
          const selectedRow = product.id === selectedId;
          return (
            <button
              key={product.id}
              type="button"
              onClick={() => setSelectedId(product.id)}
              className={
                selectedRow
                  ? "w-full rounded-lg border border-emerald-600 bg-emerald-50 p-3 text-left"
                  : "w-full rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50"
              }
            >
              <span className="flex items-start justify-between gap-3">
                <span>
                  <span className="block text-sm font-medium">{product.name}</span>
                  <span className="block text-xs text-slate-500">
                    {product.brand} · {product.unit} · {product.stock_qty} in stock
                  </span>
                </span>
                <span className="text-sm font-medium">{formatNaira(product.price)}</span>
              </span>
              <span className="mt-1 block text-xs text-emerald-800">{deltaCopy(item.unit_price, product.price)}</span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <p className="mt-3 text-sm text-slate-700">
          {selected.name}: {deltaCopy(item.unit_price, selected.price)} on each unit.
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button type="button" onClick={() => void send()} disabled={!selected || pending}>
          {pending ? "Sending…" : "Send substitution request"}
        </Button>
      </div>
    </Dialog>
  );
}
