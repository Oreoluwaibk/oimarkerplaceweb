"use client";

import {
  applyCatalogUpload,
  formatNaira,
  listProducts,
  searchProducts,
  updateProductPrice,
  updateProductStock,
  type StoreProduct,
} from "@oimarketplace/shared";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { parseCatalogCsv, type CatalogPreviewRow } from "@/lib/csv";
import { errorMessage, MERCHANT_STORE_ID } from "@/lib/merchant";

function validRows(rows: CatalogPreviewRow[]) {
  return rows.flatMap((row) => {
    if (row.error || row.price === null || row.stock_qty === null) return [];
    return [{ barcode: row.barcode, price: row.price, stock_qty: row.stock_qty }];
  });
}

export function CatalogManager() {
  const [products, setProducts] = useState<StoreProduct[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { price: string; stock: string }>>({});
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvRows, setCsvRows] = useState<CatalogPreviewRow[]>([]);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    const request = query.trim()
      ? searchProducts(query, MERCHANT_STORE_ID)
      : listProducts({ supermarket_id: MERCHANT_STORE_ID });
    request
      .then((rows) => {
        if (!active) return;
        setProducts(rows);
        setDrafts(
          Object.fromEntries(rows.map((product) => [product.id, { price: String(product.price), stock: String(product.stock_qty) }])),
        );
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught, "Could not load the catalog"));
      });
    return () => {
      active = false;
    };
  }, [query]);

  function replaceProduct(next: StoreProduct) {
    setProducts((current) => current?.map((product) => (product.id === next.id ? next : product)) ?? null);
    setDrafts((current) => ({
      ...current,
      [next.id]: { price: String(next.price), stock: String(next.stock_qty) },
    }));
  }

  async function savePrice(product: StoreProduct) {
    const draft = drafts[product.id]?.price ?? "";
    const price = Number(draft);
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid price");
      return;
    }
    if (price === product.price) return;
    setSavingId(product.id);
    setError(null);
    try {
      replaceProduct(await updateProductPrice(product.id, { price }));
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not update the price"));
    } finally {
      setSavingId(null);
    }
  }

  async function saveStock(product: StoreProduct) {
    const draft = drafts[product.id]?.stock ?? "";
    const stock = Number(draft);
    if (!Number.isInteger(stock) || stock < 0) {
      setError("Stock must be a whole number");
      return;
    }
    if (stock === product.stock_qty) return;
    setSavingId(product.id);
    setError(null);
    try {
      replaceProduct(await updateProductStock(product.id, { stock_qty: stock, is_available: stock > 0 ? product.is_available : false }));
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not update stock"));
    } finally {
      setSavingId(null);
    }
  }

  async function toggleAvailability(product: StoreProduct, available: boolean) {
    const stock = available ? Math.max(product.stock_qty, 1) : product.stock_qty;
    setSavingId(product.id);
    setError(null);
    try {
      replaceProduct(await updateProductStock(product.id, { stock_qty: stock, is_available: available }));
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not change availability"));
    } finally {
      setSavingId(null);
    }
  }

  async function uploadCsv() {
    const rows = validRows(csvRows);
    if (rows.length === 0) {
      setCsvMessage("Add at least one valid row before uploading.");
      return;
    }
    setUploading(true);
    setCsvMessage(null);
    try {
      const result = await applyCatalogUpload(MERCHANT_STORE_ID, rows);
      setProducts((current) => {
        if (!current) return result.updated;
        return current.map((product) => result.updated.find((row) => row.id === product.id) ?? product);
      });
      const skipped = result.skipped_barcodes.length;
      setCsvMessage(
        skipped === 0
          ? `Updated ${result.updated.length} products.`
          : `Updated ${result.updated.length} products. Skipped ${skipped} unknown barcodes.`,
      );
    } catch (caught: unknown) {
      setCsvMessage(errorMessage(caught, "Upload failed"));
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
        <Input
          value={query}
          onChange={(event) => {
            setProducts(null);
            setQuery(event.target.value);
          }}
          placeholder="Search name, brand, or barcode"
          className="md:max-w-sm"
        />
        <Button type="button" variant="outline" onClick={() => setCsvOpen(true)}>
          Bulk CSV upload
        </Button>
      </div>
      {error ? <p className="px-4 pt-4 text-sm text-rose-700">{error}</p> : null}
      {!products ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : null}
      {products && products.length === 0 ? (
        <p className="p-10 text-center text-sm text-slate-500">No products match this search.</p>
      ) : null}
      {products && products.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="min-w-[760px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Price (₦)</th>
                <th className="px-4 py-3 font-medium">Stock qty</th>
                <th className="px-4 py-3 font-medium">Availability</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const draft = drafts[product.id] ?? { price: String(product.price), stock: String(product.stock_qty) };
                return (
                  <tr key={product.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <p className="font-medium">{product.name}</p>
                      <p className="font-mono text-xs text-slate-500">{product.barcode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        className="h-9 w-28"
                        inputMode="decimal"
                        aria-label={`Price for ${product.name}`}
                        value={draft.price}
                        disabled={savingId === product.id}
                        onChange={(event) =>
                          setDrafts((current) => ({ ...current, [product.id]: { ...draft, price: event.target.value } }))
                        }
                        onBlur={() => void savePrice(product)}
                      />
                      <p className="mt-1 text-xs text-slate-400">{formatNaira(product.price)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Input
                        className="h-9 w-24"
                        inputMode="numeric"
                        aria-label={`Stock for ${product.name}`}
                        value={draft.stock}
                        disabled={savingId === product.id}
                        onChange={(event) =>
                          setDrafts((current) => ({ ...current, [product.id]: { ...draft, stock: event.target.value } }))
                        }
                        onBlur={() => void saveStock(product)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={product.is_available}
                          disabled={savingId === product.id}
                          label={`${product.name} availability`}
                          onCheckedChange={(checked) => void toggleAvailability(product, checked)}
                        />
                        <span className="text-xs font-medium text-slate-600">
                          {product.is_available ? "In stock" : "Out of stock"}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <Dialog open={csvOpen} title="Bulk CSV upload" onClose={() => setCsvOpen(false)}>
        <h2 className="text-lg font-semibold">Bulk CSV upload</h2>
        <p className="mt-1 text-sm text-slate-500">Columns: barcode, price, stock_qty. This previews the file before anything is saved.</p>
        <textarea
          className="mt-4 h-32 w-full rounded-md border border-slate-200 p-3 font-mono text-xs"
          placeholder={"barcode,price,stock_qty\n6151000100024,1900,40"}
          value={csvText}
          onChange={(event) => {
            setCsvText(event.target.value);
            setCsvRows(parseCatalogCsv(event.target.value));
            setCsvMessage(null);
          }}
        />
        <div className="mt-3 max-h-48 overflow-auto rounded-lg border border-slate-200">
          {csvRows.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">Paste or review rows to see a preview.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2">Barcode</th>
                  <th className="px-3 py-2">Price</th>
                  <th className="px-3 py-2">Stock</th>
                  <th className="px-3 py-2">Check</th>
                </tr>
              </thead>
              <tbody>
                {csvRows.map((row) => (
                  <tr key={`${row.barcode}-${row.price}-${row.stock_qty}`} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono">{row.barcode}</td>
                    <td className="px-3 py-2">{row.price ?? "—"}</td>
                    <td className="px-3 py-2">{row.stock_qty ?? "—"}</td>
                    <td className="px-3 py-2">{row.error ?? "Ready"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {csvMessage ? <p className="mt-3 text-sm text-slate-700">{csvMessage}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setCsvOpen(false)}>
            Close
          </Button>
          <Button type="button" disabled={uploading || validRows(csvRows).length === 0} onClick={() => void uploadCsv()}>
            {uploading ? "Uploading…" : "Apply upload"}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
