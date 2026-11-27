import type { SupabaseClient } from "@supabase/supabase-js";

import { basketTag, distanceKm, riderPayout } from "../lib/logistics";
import type {
  Cart,
  DeliveryAddress,
  ExtensionLink,
  Order,
  OrderItem,
  RiderSession,
  StoreApplication,
  StoreProduct,
  Supermarket,
  SyncEvent,
  User,
  UserRole,
} from "../types/database";
import {
  cartLineSchema,
  cartSchema,
  deliveryAddressSchema,
  extensionLinkSchema,
  orderItemSchema,
  orderSchema,
  storeApplicationSchema,
  storeProductSchema,
  supermarketSchema,
  syncEventSchema,
  userSchema,
} from "../types/schemas";
import type { Marketplace } from "./marketplace";
import type {
  CatalogUploadResult,
  CatalogUploadRow,
  DeliveryWindowOption,
  OrderQuery,
  PlaceOrderInput,
  PosReading,
  PricePatch,
  ProductQuery,
  RiderJob,
  StockPatch,
  StoreApiKey,
  StoreApplicationInput,
  SupermarketPatch,
} from "./mockApi";

const DEMO_EMAIL: Record<UserRole, string> = {
  customer: "adaeze@oimarket.test",
  store_staff: "chioma@oimarket.test",
  rider: "ebuka@oimarket.test",
  admin: "ngozi@oimarket.test",
};

const WINDOWS: DeliveryWindowOption[] = [
  { id: "express", label: "Express <45 mins", detail: "A rider leaves as soon as the basket is packed." },
  { id: "scheduled", label: "Scheduled Window", detail: "Today, 4:00 – 6:00 PM" },
];

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Unexpected database row");
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) result[key] = entry;
  return result;
}

function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => record(item));
}

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) throw new Error("Expected a number from the database");
  return parsed;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function userFrom(value: unknown): User {
  const source = record(value);
  return userSchema.parse({
    ...source,
    wallet_balance: num(source.wallet_balance),
    supermarket_id: source.supermarket_id ?? null,
  });
}

function storeFrom(value: unknown): Supermarket {
  const source = record(value);
  return supermarketSchema.parse({
    ...source,
    lat: num(source.lat),
    lng: num(source.lng),
    rating: num(source.rating),
    delivery_fee: num(source.delivery_fee),
    min_order: num(source.min_order),
    commission_rate: num(source.commission_rate),
  });
}

function productFrom(value: unknown): StoreProduct {
  const source = record(value);
  return storeProductSchema.parse({
    ...source,
    price: num(source.price),
    compare_at_price: source.compare_at_price == null ? null : num(source.compare_at_price),
    stock_qty: num(source.stock_qty),
  });
}

function orderFrom(value: unknown): Order {
  const source = record(value);
  const created = source.created_at;
  return orderSchema.parse({
    ...source,
    rider_id: source.rider_id ?? null,
    subtotal: num(source.subtotal),
    delivery_fee: num(source.delivery_fee),
    service_fee: num(source.service_fee),
    total: num(source.total),
    basket_weight_kg: num(source.basket_weight_kg),
    created_at: typeof created === "string" ? created : new Date(String(created)).toISOString(),
    delivery_address_id: source.delivery_address_id ?? null,
  });
}

function itemFrom(value: unknown): OrderItem {
  const source = record(value);
  const expires = source.substitution_expires_at;
  return orderItemSchema.parse({
    ...source,
    qty_ordered: num(source.qty_ordered),
    qty_picked: num(source.qty_picked),
    unit_price: num(source.unit_price),
    suggested_substitute_product_id: source.suggested_substitute_product_id ?? null,
    substitution_expires_at: typeof expires === "string" ? expires : null,
  });
}

function addressFrom(value: unknown): DeliveryAddress {
  const source = record(value);
  return deliveryAddressSchema.parse({
    ...source,
    lat: num(source.lat),
    lng: num(source.lng),
  });
}

export function createSupabaseMarketplace(client: SupabaseClient) {
  async function requireUserId(): Promise<string> {
    const { data, error } = await client.auth.getUser();
    fail(error);
    if (!data.user) throw new Error("Sign in required");
    return data.user.id;
  }

  async function jobFor(order: Order): Promise<RiderJob> {
    const supermarket = await getSupermarket(order.supermarket_id);
    const dropoff = await getOrderDropoff(order.id);
    if (!supermarket) throw new Error("Store not found");
    return {
      order,
      supermarket,
      dropoff,
      distance_km: distanceKm(supermarket, dropoff),
      basket_label: basketTag(order.basket_weight_kg),
      payout: riderPayout(order.basket_weight_kg),
    };
  }

  async function listSupermarkets(): Promise<Supermarket[]> {
    const { data, error } = await client.from("supermarkets").select("*");
    fail(error);
    return rows(data).map(storeFrom);
  }

  async function listNearbySupermarkets(lat: number, lng: number, radiusKm = 8): Promise<Supermarket[]> {
    const { data, error } = await client.rpc("nearby_supermarkets", {
      origin_lat: lat,
      origin_lng: lng,
      radius_km: radiusKm,
    });
    fail(error);
    return rows(data).map(storeFrom);
  }

  async function getSupermarket(id: string): Promise<Supermarket | null> {
    const { data, error } = await client.from("supermarkets").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? storeFrom(data) : null;
  }

  async function listProducts(filters: ProductQuery = {}): Promise<StoreProduct[]> {
    let query = client.from("store_products").select("*");
    if (filters.supermarket_id) query = query.eq("supermarket_id", filters.supermarket_id);
    if (filters.category) query = query.eq("category", filters.category);
    const needle = filters.query?.trim();
    if (needle) {
      query = query.or(
        `name.ilike.%${needle}%,brand.ilike.%${needle}%,barcode.ilike.%${needle}%,category.ilike.%${needle}%`,
      );
    }
    const { data, error } = await query;
    fail(error);
    return rows(data).map(productFrom);
  }

  async function searchProducts(query: string, supermarketId?: string): Promise<StoreProduct[]> {
    return listProducts({ query, ...(supermarketId ? { supermarket_id: supermarketId } : {}) });
  }

  async function getProduct(id: string): Promise<StoreProduct | null> {
    const { data, error } = await client.from("store_products").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? productFrom(data) : null;
  }

  async function updateProductPrice(productId: string, patch: PricePatch): Promise<StoreProduct> {
    const { data, error } = await client
      .from("store_products")
      .update({ price: patch.price, compare_at_price: patch.compare_at_price ?? null })
      .eq("id", productId)
      .select("*")
      .single();
    fail(error);
    return productFrom(data);
  }

  async function updateProductStock(productId: string, patch: StockPatch): Promise<StoreProduct> {
    const { data, error } = await client
      .from("store_products")
      .update({
        stock_qty: patch.stock_qty,
        is_available: patch.is_available ?? patch.stock_qty > 0,
      })
      .eq("id", productId)
      .select("*")
      .single();
    fail(error);
    return productFrom(data);
  }

  async function listUsers(): Promise<User[]> {
    const { data, error } = await client.rpc("list_demo_accounts");
    fail(error);
    return rows(data).map(userFrom);
  }

  async function signInDemoAccount(role: UserRole, password: string): Promise<User> {
    if (!password) throw new Error("Set the demo password in the app environment before signing in.");
    const { data, error } = await client.auth.signInWithPassword({
      email: DEMO_EMAIL[role],
      password,
    });
    fail(error);
    if (!data.user) throw new Error("Sign-in did not return a user");
    const user = await getUser(data.user.id);
    if (!user) throw new Error("Signed in, but the profile is missing. Run supabase/seed.mjs.");
    return user;
  }

  async function getUser(id: string): Promise<User | null> {
    const { data, error } = await client.from("profiles").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? userFrom(data) : null;
  }

  async function listOrders(filters: OrderQuery = {}): Promise<Order[]> {
    let query = client.from("orders").select("*").order("created_at", { ascending: false });
    if (filters.customer_id) query = query.eq("customer_id", filters.customer_id);
    if (filters.supermarket_id) query = query.eq("supermarket_id", filters.supermarket_id);
    if (filters.rider_id) query = query.eq("rider_id", filters.rider_id);
    if (filters.status) query = query.eq("status", filters.status);
    const { data, error } = await query;
    fail(error);
    return rows(data).map(orderFrom);
  }

  async function getOrder(id: string): Promise<Order | null> {
    const { data, error } = await client.from("orders").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? orderFrom(data) : null;
  }

  async function getOrderItems(orderId: string): Promise<OrderItem[]> {
    const { data, error } = await client.from("order_items").select("*").eq("order_id", orderId);
    fail(error);
    return rows(data).map(itemFrom);
  }

  async function placeOrder(input: PlaceOrderInput): Promise<{ order: Order; items: OrderItem[] }> {
    const { data, error } = await client.rpc("place_order", {
      payload: {
        supermarket_id: input.supermarket_id,
        delivery_address_id: input.delivery_address_id ?? null,
        delivery_window: input.delivery_window ?? "express",
        channel: "card",
        items: input.items.map((item) => ({
          product_id: item.product_id,
          qty: item.qty,
          substitution_preference: item.substitution_preference,
        })),
      },
    });
    fail(error);
    const body = record(data);
    return { order: orderFrom(body.order), items: rows(body.items).map(itemFrom) };
  }

  async function proposal(itemId: string, substituteId: string) {
    const { data, error } = await client.rpc("propose_substitution", {
      item_id: itemId,
      substitute_id: substituteId,
    });
    fail(error);
    const body = record(data);
    return { order: orderFrom(body.order), item: itemFrom(body.item) };
  }

  async function proposeSubstitution(orderItemId: string, suggestedSubstituteProductId: string) {
    return proposal(orderItemId, suggestedSubstituteProductId);
  }

  async function resolve(itemId: string, approve: boolean) {
    const { data, error } = await client.rpc("resolve_substitution", { item_id: itemId, approve });
    fail(error);
    const body = record(data);
    return { order: orderFrom(body.order), item: itemFrom(body.item) };
  }

  async function approveSubstitution(orderItemId: string) {
    return resolve(orderItemId, true);
  }

  async function rejectSubstitution(orderItemId: string) {
    return resolve(orderItemId, false);
  }

  async function advanceDelivery(orderId: string): Promise<Order> {
    const order = await getOrder(orderId);
    if (!order) throw new Error("Order not found");
    const next =
      order.status === "placed"
        ? "picking"
        : order.status === "picking"
          ? "ready_for_pickup"
          : order.status === "ready_for_pickup"
            ? "en_route"
            : null;
    if (!next) throw new Error(`Order ${order.order_number} cannot move past ${order.status}`);
    if (next === "ready_for_pickup") return markReadyForRider(orderId);
    const { data, error } = await client.from("orders").update({ status: next }).eq("id", orderId).select("*").single();
    fail(error);
    return orderFrom(data);
  }

  async function updatePickedQty(orderItemId: string, qtyPicked: number) {
    const { data, error } = await client.rpc("update_picked_qty", { item_id: orderItemId, picked: qtyPicked });
    fail(error);
    const body = record(data);
    return { order: orderFrom(body.order), item: itemFrom(body.item) };
  }

  async function markReadyForRider(orderId: string): Promise<Order> {
    const { data, error } = await client.rpc("mark_ready_for_rider", { target: orderId });
    fail(error);
    return orderFrom(data);
  }

  async function updateSupermarket(id: string, patch: SupermarketPatch): Promise<Supermarket> {
    const { data, error } = await client.from("supermarkets").update(patch).eq("id", id).select("*").single();
    fail(error);
    return storeFrom(data);
  }

  async function applyCatalogUpload(supermarketId: string, uploaded: CatalogUploadRow[]): Promise<CatalogUploadResult> {
    const updated: StoreProduct[] = [];
    const skipped_barcodes: string[] = [];
    for (const row of uploaded) {
      const { data, error } = await client
        .from("store_products")
        .update({ price: row.price, stock_qty: row.stock_qty, is_available: row.stock_qty > 0 })
        .eq("supermarket_id", supermarketId)
        .eq("barcode", row.barcode)
        .select("*");
      fail(error);
      const matched = rows(data).map(productFrom);
      if (matched.length === 0) skipped_barcodes.push(row.barcode);
      else updated.push(...matched);
    }
    return { updated, skipped_barcodes };
  }

  async function submitStoreApplication(input: StoreApplicationInput): Promise<StoreApplication> {
    const id = `app_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const created_at = new Date().toISOString();
    const { error } = await client.from("store_applications").insert({ id, ...input });
    fail(error);
    return storeApplicationSchema.parse({ id, ...input, created_at });
  }

  async function cancelOrder(orderId: string): Promise<Order> {
    const { data, error } = await client
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", orderId)
      .select("*")
      .single();
    fail(error);
    return orderFrom(data);
  }

  async function listDeliveryAddresses(): Promise<DeliveryAddress[]> {
    const { data, error } = await client.from("delivery_addresses").select("*");
    fail(error);
    return rows(data).map(addressFrom);
  }

  async function listDeliveryWindows(): Promise<DeliveryWindowOption[]> {
    return WINDOWS;
  }

  async function readCart(customerId: string): Promise<Cart> {
    const { data: cartRow, error: cartError } = await client.from("carts").select("*").eq("customer_id", customerId).maybeSingle();
    fail(cartError);
    const { data: lineRows, error: lineError } = await client.from("cart_lines").select("*").eq("customer_id", customerId);
    fail(lineError);
    const addresses = await listDeliveryAddresses();
    const source = cartRow ? record(cartRow) : null;
    return cartSchema.parse({
      customer_id: customerId,
      supermarket_id: source?.supermarket_id ?? null,
      delivery_address_id: source?.delivery_address_id ?? addresses[0]?.id ?? null,
      delivery_window: source?.delivery_window ?? "express",
      lines: rows(lineRows).map((line) =>
        cartLineSchema.parse({
          product_id: text(line.product_id),
          qty: num(line.qty),
          substitution_preference: line.substitution_preference,
        }),
      ),
    });
  }

  async function getCart(customerId: string): Promise<Cart> {
    return readCart(customerId);
  }

  async function saveCart(cart: Cart): Promise<Cart> {
    const { error } = await client.from("carts").upsert({
      customer_id: cart.customer_id,
      supermarket_id: cart.supermarket_id,
      delivery_address_id: cart.delivery_address_id,
      delivery_window: cart.delivery_window,
    });
    fail(error);
    const { error: cleared } = await client.from("cart_lines").delete().eq("customer_id", cart.customer_id);
    fail(cleared);
    if (cart.lines.length > 0) {
      const { error: inserted } = await client.from("cart_lines").insert(
        cart.lines.map((line) => ({
          customer_id: cart.customer_id,
          product_id: line.product_id,
          qty: line.qty,
          substitution_preference: line.substitution_preference,
        })),
      );
      fail(inserted);
    }
    return cart;
  }

  async function addCartItem(customerId: string, productId: string, delta: number): Promise<Cart> {
    const product = await getProduct(productId);
    if (!product) throw new Error("Product not found");
    const store = await getSupermarket(product.supermarket_id);
    if (!store) throw new Error("Store not found");
    if (!store.is_open) throw new Error(`${store.name} is closed`);
    const cart = await readCart(customerId);
    if (cart.supermarket_id && cart.supermarket_id !== product.supermarket_id) cart.lines = [];
    cart.supermarket_id = product.supermarket_id;
    const line = cart.lines.find((item) => item.product_id === product.id);
    const nextQty = (line?.qty ?? 0) + delta;
    if (nextQty <= 0) {
      cart.lines = cart.lines.filter((item) => item.product_id !== product.id);
      if (cart.lines.length === 0) cart.supermarket_id = null;
    } else if (!product.is_available || product.stock_qty < nextQty) {
      throw new Error(`${product.name} only has ${product.stock_qty} in stock`);
    } else if (line) {
      line.qty = nextQty;
    } else {
      cart.lines.push({ product_id: product.id, qty: nextQty, substitution_preference: "allow_similar" });
    }
    return saveCart(cart);
  }

  async function setCartSubstitution(customerId: string, productId: string, preference: OrderItem["substitution_preference"]) {
    const cart = await readCart(customerId);
    const line = cart.lines.find((item) => item.product_id === productId);
    if (!line) throw new Error("That item is not in the cart");
    line.substitution_preference = preference;
    return saveCart(cart);
  }

  async function setCartAddress(customerId: string, addressId: string): Promise<Cart> {
    const cart = await readCart(customerId);
    cart.delivery_address_id = addressId;
    return saveCart(cart);
  }

  async function setCartWindow(customerId: string, windowId: Cart["delivery_window"]): Promise<Cart> {
    const cart = await readCart(customerId);
    cart.delivery_window = windowId;
    return saveCart(cart);
  }

  async function clearCart(customerId: string): Promise<Cart> {
    const cart = await readCart(customerId);
    cart.lines = [];
    cart.supermarket_id = null;
    return saveCart(cart);
  }

  async function getAssignedSupermarket(userId: string): Promise<Supermarket> {
    const user = await getUser(userId);
    if (!user?.supermarket_id) throw new Error("This account is not assigned to a supermarket");
    const store = await getSupermarket(user.supermarket_id);
    if (!store) throw new Error("Assigned supermarket was not found");
    return store;
  }

  async function getRiderSession(riderId: string): Promise<RiderSession> {
    const { data, error } = await client.from("rider_sessions").select("*").eq("rider_id", riderId).maybeSingle();
    fail(error);
    const { data: dismissed, error: dismissError } = await client
      .from("rider_dismissals")
      .select("order_id")
      .eq("rider_id", riderId);
    fail(dismissError);
    return {
      rider_id: riderId,
      is_online: data ? Boolean(record(data).is_online) : false,
      dismissed_order_ids: rows(dismissed).map((row) => text(row.order_id)),
    };
  }

  async function setRiderOnline(riderId: string, isOnline: boolean): Promise<RiderSession> {
    const { error } = await client.from("rider_sessions").upsert({ rider_id: riderId, is_online: isOnline });
    fail(error);
    return getRiderSession(riderId);
  }

  async function listOpenRiderJobs(riderId: string): Promise<RiderJob[]> {
    const session = await getRiderSession(riderId);
    if (!session.is_online) return [];
    const active = await getActiveRiderTrip(riderId);
    if (active) return [];
    const orders = await listOrders({ status: "ready_for_pickup" });
    const capacity = await riderCapacity(riderId);
    const fits = orders.filter(
      (order) => order.rider_id === null && !session.dismissed_order_ids.includes(order.id) && order.basket_weight_kg <= capacity,
    );
    return Promise.all(fits.map((order) => jobFor(order)));
  }

  async function riderCapacity(riderId: string): Promise<number> {
    const { data, error } = await client.from("profiles").select("capacity_kg").eq("id", riderId).maybeSingle();
    fail(error);
    if (!data) return 25;
    return num(record(data).capacity_kg);
  }

  async function dismissRiderJob(riderId: string, orderId: string): Promise<RiderSession> {
    const { error } = await client.from("rider_dismissals").upsert({ rider_id: riderId, order_id: orderId });
    fail(error);
    return getRiderSession(riderId);
  }

  async function acceptRiderJob(riderId: string, orderId: string): Promise<RiderJob> {
    await requireUserId();
    const { data, error } = await client.rpc("accept_rider_job", { target: orderId });
    fail(error);
    return jobFor(orderFrom(data));
  }

  async function getActiveRiderTrip(riderId: string): Promise<RiderJob | null> {
    const orders = await listOrders({ rider_id: riderId });
    const active = orders.find((order) => order.status === "ready_for_pickup" || order.status === "en_route");
    return active ? jobFor(active) : null;
  }

  async function confirmPickupPin(orderId: string, _riderId: string, pin: string): Promise<RiderJob> {
    const { data, error } = await client.rpc("confirm_pickup_pin", { target: orderId, pin });
    fail(error);
    return jobFor(orderFrom(data));
  }

  async function confirmDeliveryOtp(orderId: string, _riderId: string, otp: string) {
    const { data, error } = await client.rpc("confirm_delivery_otp", { target: orderId, otp });
    fail(error);
    const body = record(data);
    return {
      job: await jobFor(orderFrom(body.order)),
      wallet_balance: num(body.wallet_balance),
      payout: num(body.payout),
    };
  }

  async function getOrderDropoff(orderId: string): Promise<DeliveryAddress> {
    const order = await getOrder(orderId);
    if (!order?.delivery_address_id) throw new Error("This order has no drop-off address");
    const { data, error } = await client.from("delivery_addresses").select("*").eq("id", order.delivery_address_id).maybeSingle();
    fail(error);
    if (!data) throw new Error("Drop-off address was not found");
    return addressFrom(data);
  }

  async function listStoreApiKeys(): Promise<StoreApiKey[]> {
    const stores = await listSupermarkets();
    return stores.map((store) => ({
      supermarket_id: store.id,
      supermarket_name: store.name,
      api_key: "",
    }));
  }

  async function getExtensionLink(): Promise<ExtensionLink | null> {
    const { data, error } = await client.from("extension_links").select("*").order("connected_at", { ascending: false }).limit(1);
    fail(error);
    const first = rows(data)[0];
    if (!first) return null;
    return extensionLinkSchema.parse({
      supermarket_id: text(first.supermarket_id),
      connected_at: text(first.connected_at),
      key_last4: text(first.key_last4),
    });
  }

  async function connectStoreApiKey(apiKey: string): Promise<ExtensionLink> {
    const { data, error } = await client.rpc("connect_store_api_key", { raw_key: apiKey });
    fail(error);
    const source = record(data);
    return extensionLinkSchema.parse({
      supermarket_id: text(source.supermarket_id),
      connected_at: text(source.connected_at),
      key_last4: text(source.key_last4),
    });
  }

  async function disconnectExtension(): Promise<void> {
    const link = await getExtensionLink();
    if (!link) return;
    const { error } = await client.from("extension_links").delete().eq("supermarket_id", link.supermarket_id);
    fail(error);
  }

  async function listSyncEvents(): Promise<SyncEvent[]> {
    const { data, error } = await client.from("sync_events").select("*").order("created_at", { ascending: false }).limit(40);
    fail(error);
    return rows(data).map((source) =>
      syncEventSchema.parse({
        ...source,
        product_id: source.product_id ?? null,
        previous_value: num(source.previous_value),
        next_value: num(source.next_value),
        created_at: text(source.created_at),
      }),
    );
  }

  async function applyPosReading(input: PosReading): Promise<SyncEvent[]> {
    const { data, error } = await client.rpc("apply_pos_reading", { payload: input });
    fail(error);
    return rows(data).map((source) =>
      syncEventSchema.parse({
        ...source,
        product_id: source.product_id ?? null,
        previous_value: num(source.previous_value),
        next_value: num(source.next_value),
        created_at: text(source.created_at),
      }),
    );
  }

  async function confirmSyncEvent(eventId: string): Promise<SyncEvent> {
    const { data, error } = await client.rpc("confirm_sync_event", { event_id: eventId });
    fail(error);
    const source = record(data);
    return syncEventSchema.parse({
      ...source,
      product_id: source.product_id ?? null,
      previous_value: num(source.previous_value),
      next_value: num(source.next_value),
      created_at: text(source.created_at),
    });
  }

  async function dismissSyncEvent(eventId: string): Promise<SyncEvent> {
    const { data, error } = await client.rpc("dismiss_sync_event", { event_id: eventId });
    fail(error);
    const source = record(data);
    return syncEventSchema.parse({
      ...source,
      product_id: source.product_id ?? null,
      previous_value: num(source.previous_value),
      next_value: num(source.next_value),
      created_at: text(source.created_at),
    });
  }

  const api: Partial<Marketplace> = {
    acceptRiderJob,
    addCartItem,
    applyPosReading,
    advanceDelivery,
    applyCatalogUpload,
    approveSubstitution,
    cancelOrder,
    clearCart,
    confirmDeliveryOtp,
    confirmPickupPin,
    confirmSyncEvent,
    connectStoreApiKey,
    disconnectExtension,
    dismissRiderJob,
    dismissSyncEvent,
    getActiveRiderTrip,
    getAssignedSupermarket,
    getExtensionLink,
    getCart,
    getOrder,
    getOrderDropoff,
    getOrderItems,
    getProduct,
    getRiderSession,
    getSupermarket,
    getUser,
    listDeliveryAddresses,
    listStoreApiKeys,
    listSyncEvents,
    listDeliveryWindows,
    listNearbySupermarkets,
    listOpenRiderJobs,
    listOrders,
    listProducts,
    listSupermarkets,
    listUsers,
    markReadyForRider,
    placeOrder,
    proposeSubstitution,
    rejectSubstitution,
    searchProducts,
    setCartAddress,
    setCartSubstitution,
    setCartWindow,
    setRiderOnline,
    signInDemoAccount,
    submitStoreApplication,
    updatePickedQty,
    updateProductPrice,
    updateProductStock,
    updateSupermarket,
  };
  return api;
}
