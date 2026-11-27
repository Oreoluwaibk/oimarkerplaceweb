"use client";

import { cn } from "@/lib/utils";
import { signInDemoAccount, usesRemoteBackend, type UserRole } from "@oimarketplace/shared";
import { LayoutDashboard, Shield, Store } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const SURFACES = [
  { id: "public", href: "/", label: "Landing", detail: "Public page" },
  { id: "merchant", href: "/merchant/orders", label: "Merchant", detail: "PrimeMart Lekki" },
  { id: "admin", href: "/admin", label: "Super admin", detail: "Marketplace" },
] as const;

type SurfaceId = (typeof SURFACES)[number]["id"];

function activeSurface(pathname: string): SurfaceId {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/merchant")) return "merchant";
  return "public";
}

const icons = {
  public: LayoutDashboard,
  merchant: Store,
  admin: Shield,
} as const;

const SURFACE_ROLE: Partial<Record<SurfaceId, UserRole>> = {
  merchant: "store_staff",
  admin: "admin",
};

export function RoleSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const active = activeSurface(pathname);
  const [error, setError] = useState<string | null>(null);

  async function open(surfaceId: SurfaceId, href: string) {
    const role = SURFACE_ROLE[surfaceId];
    try {
      if (usesRemoteBackend() && role) {
        await signInDemoAccount(role, process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? "");
      }
      setError(null);
      router.push(href);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in failed");
    }
  }

  return (
    <div className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-300">Demo switcher</p>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-slate-900 p-1 sm:min-w-[28rem]">
          {SURFACES.map((surface) => {
            const Icon = icons[surface.id];
            const selected = surface.id === active;
            return (
              <button
                key={surface.id}
                type="button"
                onClick={() => void open(surface.id, surface.href)}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-full px-2 py-1.5 text-left text-xs sm:px-3",
                  selected ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white",
                )}
                aria-pressed={selected}
              >
                <Icon className="size-3.5 shrink-0" />
                <span>
                  <span className="block font-medium">{surface.label}</span>
                  <span className={cn("hidden sm:block", selected ? "text-emerald-50" : "text-slate-400")}>
                    {surface.detail}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {error ? <p className="mx-auto max-w-7xl px-4 pb-2 text-xs text-rose-300">{error}</p> : null}
    </div>
  );
}
