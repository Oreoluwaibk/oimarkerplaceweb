import { Clock3, Smartphone, Store } from "lucide-react";
import Link from "next/link";

import { ExtensionPreview } from "@/components/landing/extension-preview";
import { PartnerForm } from "@/components/landing/partner-form";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 md:grid-cols-2 md:px-6 md:py-20">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Lagos supermarket delivery</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950 md:text-5xl">
            A full shop, at the door, in under 60 minutes.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-600">
            Oi sends a picker through PrimeMart, GreenBasket, or MetroGrocer. If a shelf is empty, you approve the swap before the rider leaves.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild>
              <a href="#get-the-app">Get the customer app</a>
            </Button>
            <Button variant="outline" asChild>
              <a href="#partner">Partner your store</a>
            </Button>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-slate-500">Promise</dt>
              <dd className="font-semibold">Sub-60 min</dd>
            </div>
            <div>
              <dt className="text-slate-500">Swaps</dt>
              <dd className="font-semibold">You approve</dd>
            </div>
            <div>
              <dt className="text-slate-500">Prices</dt>
              <dd className="font-semibold">Live naira</dd>
            </div>
          </dl>
        </div>
        <div className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-600 to-emerald-800 p-6 text-white shadow-lg">
          <Clock3 className="size-8" />
          <p className="mt-6 text-sm uppercase tracking-wide text-emerald-100">Tonight in Lekki</p>
          <p className="mt-2 text-3xl font-semibold">Rice, oil, and milk picked while you stay home.</p>
          <p className="mt-4 text-emerald-50">
            The picker scans each barcode. A missing item becomes a substitution request, not a surprise at the door.
          </p>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 md:grid-cols-3 md:px-6">
          <article>
            <Store className="size-5 text-emerald-700" />
            <h2 className="mt-3 font-semibold">Store shelves, not a dark warehouse</h2>
            <p className="mt-2 text-sm text-slate-600">Orders are picked inside the supermarket the customer chose.</p>
          </article>
          <article>
            <Clock3 className="size-5 text-emerald-700" />
            <h2 className="mt-3 font-semibold">A rider PIN when the basket is ready</h2>
            <p className="mt-2 text-sm text-slate-600">Staff mark the order ready and hand over a 4-digit pickup PIN.</p>
          </article>
          <article>
            <Smartphone className="size-5 text-emerald-700" />
            <h2 className="mt-3 font-semibold">Customers decide the swap</h2>
            <p className="mt-2 text-sm text-slate-600">Similar item or a refund. Nothing is replaced in silence.</p>
          </article>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:px-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Chrome extension</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Price and stock, synced from the POS screen.</h2>
          <p className="mt-3 text-slate-600">
            The extension watches the till page and opens a side panel when a customer still needs to approve a replacement. Merchants edit the same naira prices the picker sees.
          </p>
          <Button className="mt-6" variant="outline" asChild>
            <Link href="/merchant/catalog">Open the catalog</Link>
          </Button>
        </div>
        <ExtensionPreview />
      </section>

      <section id="partner" className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-2 md:px-6">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Bring your supermarket onto Oi.</h2>
            <p className="mt-3 text-slate-600">
              Tell us the store and the area you deliver. Approval, commission, and the zone delivery fee are set by the marketplace admin.
            </p>
          </div>
          <PartnerForm />
        </div>
      </section>

      <section id="get-the-app" className="mx-auto max-w-7xl px-4 py-16 md:px-6">
        <div className="rounded-3xl bg-slate-950 px-6 py-10 text-white md:px-10">
          <h2 className="text-3xl font-semibold">Download the customer app</h2>
          <p className="mt-2 max-w-xl text-slate-300">
            Shop, approve a substitute, and track the rider from your phone.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              className="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950"
              href="https://apps.apple.com/ng"
              target="_blank"
              rel="noreferrer"
            >
              Download on the App Store
            </a>
            <a
              className="rounded-xl border border-white/20 px-4 py-3 text-sm font-semibold"
              href="https://play.google.com/store"
              target="_blank"
              rel="noreferrer"
            >
              Get it on Google Play
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
