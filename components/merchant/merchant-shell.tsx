"use client";

import { getSupermarket, type Supermarket } from "@oimarketplace/shared";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { MERCHANT_STORE_ID } from "@/lib/merchant";

const LINKS = [
  { href: "/merchant/orders", label: "Orders" },
  { href: "/merchant/catalog", label: "Catalog" },
  { href: "/merchant/payouts", label: "Payouts" },
];

export function MerchantShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [store, setStore] = useState<Supermarket | null>(null);

  useEffect(() => {
    let active = true;
    getSupermarket(MERCHANT_STORE_ID).then((row) => {
      if (active) setStore(row);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Merchant portal</p>
          <h1 className="text-2xl font-semibold tracking-tight">{store?.name ?? "Loading store…"}</h1>
          {store ? <p className="text-sm text-slate-500">{store.address}</p> : <div className="mt-2 h-4 w-64 animate-pulse rounded bg-slate-200" />}
        </div>
        <nav className="flex gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {LINKS.map((link) => {
            const selected = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-medium",
                  selected ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
