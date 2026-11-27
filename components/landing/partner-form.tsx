"use client";

import { submitStoreApplication } from "@oimarketplace/shared";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/merchant";

export function PartnerForm() {
  const [supermarketName, setSupermarketName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (submittedName) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <h3 className="text-lg font-semibold text-emerald-950">Application received</h3>
        <p className="mt-2 text-sm text-emerald-900">
          {submittedName} is in the partner queue. A marketplace admin can approve the store and set commission from the dashboard.
        </p>
      </div>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const application = await submitStoreApplication({
        supermarket_name: supermarketName,
        contact_name: contactName,
        phone,
        area,
      });
      setSubmittedName(application.supermarket_name);
    } catch (caught: unknown) {
      setError(errorMessage(caught, "Could not submit the application"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-semibold">List your supermarket</h3>
      <label className="grid gap-1 text-sm">
        Store name
        <Input value={supermarketName} onChange={(event) => setSupermarketName(event.target.value)} required />
      </label>
      <label className="grid gap-1 text-sm">
        Contact name
        <Input value={contactName} onChange={(event) => setContactName(event.target.value)} required />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Phone
          <Input value={phone} onChange={(event) => setPhone(event.target.value)} required inputMode="tel" />
        </label>
        <label className="grid gap-1 text-sm">
          Area
          <Input value={area} onChange={(event) => setArea(event.target.value)} placeholder="Lekki Phase 1" required />
        </label>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Apply to sell on Oi"}
      </Button>
    </form>
  );
}
