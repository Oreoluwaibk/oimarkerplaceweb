"use client";

import { configureMarketplace, createSupabaseMarketplace } from "@oimarketplace/shared";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (typeof window !== "undefined" && url && key) {
  const client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  configureMarketplace(createSupabaseMarketplace(client));
}

export function BackendReady() {
  return null;
}
