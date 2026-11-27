import {
  createSeedDatabase,
  seedDeliveryAddresses,
  seedExtensionLink,
  seedStoreCredentials,
  seedUsers,
} from "../data/seed";
import { roundNaira, SERVICE_FEE_RATE } from "../lib/currency";
import { basketTag, distanceKm, riderPayout } from "../lib/logistics";
import type {
  Cart,
  DeliveryAddress,
  DeliveryWindow,
  MockDatabase,
  Order,
  OrderItem,
  OrderStatus,
  ExtensionLink,
  RiderSession,
  StoreApplication,
  StoreCredential,
  StoreProduct,
  Supermarket,
  SyncEvent,
  User,
  UserRole,
} from "../types/database";
import {
  mockDatabaseSchema,
  catalogUploadRowSchema,
  orderQuerySchema,
  pickedQtySchema,
  pinSchema,
  placeOrderInputSchema,
  productQuerySchema,
  submitStoreApplicationSchema,
  updatePriceSchema,
  updateStockSchema,
  updateSupermarketSchema,
} from "../types/schemas";

const STORAGE_KEY = "oimarketplace.mock.v2";
const SYNC_URL = "http://127.0.0.1:8787/state";
const LATENCY_MS = 120;

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  placed: "picking",
  picking: "ready_for_pickup",
  ready_for_pickup: "en_route",
  en_route: "delivered",
};

const CANCELLABLE: ReadonlySet<OrderStatus> = new Set([
  "placed",
  "picking",
  "substitution_pending",
  "ready_for_pickup",
]);

export interface MockStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

export interface ProductQuery {
  supermarket_id?: string;
  category?: StoreProduct["category"];
  query?: string;
}

export interface OrderQuery {
  customer_id?: string;
  supermarket_id?: string;
  rider_id?: string;
  status?: OrderStatus;
}

export interface PlaceOrderItemInput {
  product_id: string;
  qty: number;
  substitution_preference: OrderItem["substitution_preference"];
}

export interface PlaceOrderInput {
  customer_id: string;
  supermarket_id: string;
  items: PlaceOrderItemInput[];
  delivery_address_id?: string;
  delivery_window?: DeliveryWindow;
}

export interface DeliveryWindowOption {
  id: DeliveryWindow;
  label: string;
  detail: string;
}

export interface RiderJob {
  order: Order;
  supermarket: Supermarket;
  dropoff: DeliveryAddress;
  distance_km: number;
  basket_label: string;
  payout: number;
}

export interface PricePatch {
  price: number;
  compare_at_price?: number | null;
}

export interface StockPatch {
  stock_qty: number;
  is_available?: boolean;
}

export interface SupermarketPatch {
  is_open?: boolean;
  commission_rate?: number;
  delivery_fee?: number;
  min_order?: number;
}

export interface CatalogUploadRow {
  barcode: string;
  price: number;
  stock_qty: number;
}

export interface CatalogUploadResult {
  updated: StoreProduct[];
  skipped_barcodes: string[];
}

export interface StoreApplicationInput {
  supermarket_name: string;
  contact_name: string;
  phone: string;
  area: string;
}

interface LiveDatabase extends MockDatabase {
  revision: number;
  carts: Cart[];
  delivery_addresses: DeliveryAddress[];
  rider_sessions: RiderSession[];
  store_credentials: StoreCredential[];
  extension_link: ExtensionLink | null;
  sync_events: SyncEvent[];
}

let storage: MockStorage | null = null;
let state: LiveDatabase = normalize(createSeedDatabase());
let hydratePromise: Promise<void> | null = null;

function createId(prefix: string): string {
  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj?.randomUUID === "function") {
    return `${prefix}_${cryptoObj.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(input: MockDatabase): LiveDatabase {
  return {
    users: input.users.map((user) => {
      if (user.supermarket_id) return user;
      const seeded = seedUsers.find((row) => row.id === user.id);
      if (!seeded?.supermarket_id) return user;
      return { ...user, supermarket_id: seeded.supermarket_id };
    }),
    supermarkets: input.supermarkets,
    products: input.products,
    orders: input.orders,
    order_items: input.order_items,
    store_applications: input.store_applications,
    revision: input.revision === undefined ? 1 : input.revision,
    carts: input.carts ?? [],
    delivery_addresses: input.delivery_addresses?.length ? input.delivery_addresses : seedDeliveryAddresses,
    rider_sessions: input.rider_sessions ?? [],
    store_credentials: input.store_credentials?.length
      ? input.store_credentials
      : structuredClone(seedStoreCredentials),
    extension_link:
      input.extension_link === undefined ? structuredClone(seedExtensionLink) : input.extension_link,
    sync_events: input.sync_events ?? [],
  };
}

export function setMockStorage(adapter: MockStorage): void {
  storage = adapter;
  hydratePromise = null;
}

function wait(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, LATENCY_MS);
  });
}

function isStorage(value: unknown): value is MockStorage {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { getItem?: unknown; setItem?: unknown };
  return typeof candidate.getItem === "function" && typeof candidate.setItem === "function";
}

function resolveStorage(): MockStorage | null {
  if (storage) return storage;
  try {
    const candidate = (globalThis as { localStorage?: unknown }).localStorage;
    if (isStorage(candidate)) return candidate;
    return null;
  } catch {
    return null;
  }
}

function isMockDatabase(value: unknown): value is MockDatabase {
  return mockDatabaseSchema.safeParse(value).success;
}

async function persistLocal(): Promise<void> {
  const adapter = resolveStorage();
  if (!adapter) return;
  await adapter.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function pushRemote(): Promise<void> {
  if (typeof fetch !== "function") return;
  try {
    await fetch(SYNC_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
  } catch {
    return;
  }
}

async function fetchRemote(): Promise<LiveDatabase | null> {
  if (typeof fetch !== "function") return null;
  try {
    const response = await fetch(SYNC_URL);
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!isMockDatabase(body)) return null;
    return normalize(body);
  } catch {
    return null;
  }
}

async function pullIfNewer(): Promise<void> {
  const remote = await fetchRemote();
  if (!remote) return;
  if (remote.revision <= state.revision) return;
  state = remote;
  await persistLocal();
}

async function persist(): Promise<void> {
  state.revision += 1;
  await persistLocal();
  await pushRemote();
}

async function hydrate(): Promise<void> {
  const adapter = resolveStorage();
  let loadedFromDisk = false;
  if (adapter) {
    try {
      const raw = await adapter.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isMockDatabase(parsed)) {
          state = normalize(parsed);
          loadedFromDisk = true;
        }
      }
    } catch {
      state = normalize(createSeedDatabase());
    }
  }

  const remote = await fetchRemote();
  if (!loadedFromDisk && remote) {
    state = remote;
    await persistLocal();
    return;
  }
  if (loadedFromDisk && remote && remote.revision > state.revision) {
    state = remote;
    await persistLocal();
    return;
  }
  if (loadedFromDisk && (!remote || state.revision >= remote.revision)) {
    await pushRemote();
  }
}

function ensureHydrated(): Promise<void> {
  if (!hydratePromise) {
    hydratePromise = hydrate();
  }
  return hydratePromise.then(() => pullIfNewer());
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function requireUser(id: string): User {
  const user = state.users.find((row) => row.id === id);
  if (!user) throw new Error(`User not found: ${id}`);
  return user;
}

function requireSupermarket(id: string): Supermarket {
  const store = state.supermarkets.find((row) => row.id === id);
  if (!store) throw new Error(`Supermarket not found: ${id}`);
  return store;
}

function requireProduct(id: string): StoreProduct {
  const product = state.products.find((row) => row.id === id);
  if (!product) throw new Error(`Product not found: ${id}`);
  return product;
}

function requireOrder(id: string): Order {
  const order = state.orders.find((row) => row.id === id);
  if (!order) throw new Error(`Order not found: ${id}`);
  return order;
}

function requireOrderItem(id: string): OrderItem {
  const item = state.order_items.find((row) => row.id === id);
  if (!item) throw new Error(`Order item not found: ${id}`);
  return item;
}

function itemsFor(orderId: string): OrderItem[] {
  return state.order_items.filter((item) => item.order_id === orderId);
}

function recalculate(order: Order): void {
  const subtotal = roundNaira(
    itemsFor(order.id).reduce((sum, item) => sum + item.unit_price * item.qty_ordered, 0),
  );
  order.subtotal = subtotal;
  order.service_fee = roundNaira(subtotal * SERVICE_FEE_RATE);
  order.total = roundNaira(subtotal + order.delivery_fee + order.service_fee);
}

function resumePickingIfResolved(order: Order): void {
  if (order.status !== "substitution_pending") return;
  const stillPending = itemsFor(order.id).some((item) => item.substitution_status === "pending");
  if (!stillPending) order.status = "picking";
}

function fourDigits(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function orderNumber(storeName: string): string {
  const letters = storeName.replace(/[^A-Za-z]/g, "");
  const prefix = (letters.slice(0, 2) || "OI").toUpperCase();
  const serial = 24000 + Math.floor(Math.random() * 900);
  const candidate = `${prefix}-${serial}`;
  if (state.orders.some((order) => order.order_number === candidate)) {
    return `${prefix}-${serial + 1}`;
  }
  return candidate;
}

function estimateWeight(lines: Array<{ qty: number; unit: string }>): number {
  const weight = lines.reduce((sum, line) => {
    const match = /(\d+(?:\.\d+)?)\s*(kg|g|l|ml|cl)/i.exec(line.unit);
    if (!match) return sum + line.qty * 0.4;
    const amount = Number(match[1]);
    const unit = (match[2] ?? "").toLowerCase();
    if (!Number.isFinite(amount)) return sum + line.qty * 0.4;
    const kilos =
      unit === "g" || unit === "ml" ? amount / 1000 : unit === "cl" ? amount / 100 : amount;
    return sum + kilos * line.qty;
  }, 0);
  return roundNaira(weight);
}

function assertOpenOrder(order: Order): void {
  if (order.status === "delivered" || order.status === "cancelled") {
    throw new Error(`Order ${order.order_number} can no longer be changed`);
  }
}

export async function listSupermarkets(): Promise<Supermarket[]> {
  await ensureHydrated();
  await wait();
  return clone(state.supermarkets);
}

export async function listNearbySupermarkets(lat: number, lng: number, radiusKm = 8): Promise<Supermarket[]> {
  await ensureHydrated();
  await wait();
  const origin = { lat, lng };
  return clone(
    state.supermarkets.filter((store) => distanceKm(origin, store) <= radiusKm),
  );
}

export async function getSupermarket(id: string): Promise<Supermarket | null> {
  await ensureHydrated();
  await wait();
  const store = state.supermarkets.find((row) => row.id === id) ?? null;
  return store ? clone(store) : null;
}

export async function listProducts(filters: ProductQuery = {}): Promise<StoreProduct[]> {
  await ensureHydrated();
  await wait();
  const parsed = productQuerySchema.parse(filters);
  const query = parsed.query?.trim().toLowerCase() ?? "";
  const products = state.products.filter((product) => {
    if (parsed.supermarket_id && product.supermarket_id !== parsed.supermarket_id) return false;
    if (parsed.category && product.category !== parsed.category) return false;
    if (!query) return true;
    const haystack = `${product.name} ${product.brand} ${product.barcode} ${product.category}`.toLowerCase();
    return haystack.includes(query);
  });
  return clone(products);
}

export async function searchProducts(
  query: string,
  supermarketId?: string,
): Promise<StoreProduct[]> {
  return listProducts({
    query,
    ...(supermarketId ? { supermarket_id: supermarketId } : {}),
  });
}

export async function getProduct(id: string): Promise<StoreProduct | null> {
  await ensureHydrated();
  await wait();
  const product = state.products.find((row) => row.id === id) ?? null;
  return product ? clone(product) : null;
}

export async function updateProductPrice(productId: string, patch: PricePatch): Promise<StoreProduct> {
  await ensureHydrated();
  await wait();
  const parsed = updatePriceSchema.parse(patch);
  const product = requireProduct(productId);
  product.price = parsed.price;
  if (parsed.compare_at_price !== undefined) {
    product.compare_at_price = parsed.compare_at_price;
  }
  await persist();
  return clone(product);
}

export async function updateProductStock(productId: string, patch: StockPatch): Promise<StoreProduct> {
  await ensureHydrated();
  await wait();
  const parsed = updateStockSchema.parse(patch);
  const product = requireProduct(productId);
  product.stock_qty = parsed.stock_qty;
  if (parsed.stock_qty === 0) {
    product.is_available = false;
  } else if (parsed.is_available !== undefined) {
    product.is_available = parsed.is_available;
  }
  await persist();
  return clone(product);
}

const DEMO_USER_IDS: Record<UserRole, string> = {
  customer: "usr_ada",
  store_staff: "usr_staff_lekki",
  rider: "usr_rider_ebuka",
  admin: "usr_admin",
};

export async function signInDemoAccount(role: UserRole, _password: string): Promise<User> {
  await ensureHydrated();
  await wait();
  const user = state.users.find((row) => row.id === DEMO_USER_IDS[role]);
  if (!user) throw new Error("That demo account is not in the local marketplace");
  return clone(user);
}

export async function listUsers(): Promise<User[]> {
  await ensureHydrated();
  await wait();
  return clone(state.users);
}

export async function getUser(id: string): Promise<User | null> {
  await ensureHydrated();
  await wait();
  const user = state.users.find((row) => row.id === id) ?? null;
  return user ? clone(user) : null;
}

export async function listOrders(filters: OrderQuery = {}): Promise<Order[]> {
  await ensureHydrated();
  await wait();
  const parsed = orderQuerySchema.parse(filters);
  const orders = state.orders.filter((order) => {
    if (parsed.customer_id && order.customer_id !== parsed.customer_id) return false;
    if (parsed.supermarket_id && order.supermarket_id !== parsed.supermarket_id) return false;
    if (parsed.rider_id && order.rider_id !== parsed.rider_id) return false;
    if (parsed.status && order.status !== parsed.status) return false;
    return true;
  });
  return clone(orders);
}

export async function getOrder(id: string): Promise<Order | null> {
  await ensureHydrated();
  await wait();
  const order = state.orders.find((row) => row.id === id) ?? null;
  return order ? clone(order) : null;
}

export async function getOrderItems(orderId: string): Promise<OrderItem[]> {
  await ensureHydrated();
  await wait();
  requireOrder(orderId);
  return clone(itemsFor(orderId));
}

export async function placeOrder(
  input: PlaceOrderInput,
): Promise<{ order: Order; items: OrderItem[] }> {
  await ensureHydrated();
  await wait();
  const parsed = placeOrderInputSchema.parse(input);
  const customer = requireUser(parsed.customer_id);
  if (customer.role !== "customer") {
    throw new Error("Only a customer can place an order");
  }
  const store = requireSupermarket(parsed.supermarket_id);
  if (!store.is_open) {
    throw new Error(`${store.name} is closed`);
  }

  const lines = parsed.items.map((line) => {
    const product = requireProduct(line.product_id);
    if (product.supermarket_id !== store.id) {
      throw new Error(`${product.name} is not sold at ${store.name}`);
    }
    if (!product.is_available || product.stock_qty < line.qty) {
      throw new Error(`${product.name} does not have enough stock`);
    }
    return { line, product };
  });

  const subtotal = roundNaira(
    lines.reduce((sum, entry) => sum + entry.product.price * entry.line.qty, 0),
  );
  if (subtotal < store.min_order) {
    throw new Error(`${store.name} requires a minimum order of ${store.min_order}`);
  }

  const orderId = createId("ord");
  const serviceFee = roundNaira(subtotal * SERVICE_FEE_RATE);
  const addressId = parsed.delivery_address_id ?? null;
  if (addressId && !state.delivery_addresses.some((address) => address.id === addressId)) {
    throw new Error("Choose a delivery address");
  }
  const order: Order = {
    id: orderId,
    order_number: orderNumber(store.name),
    customer_id: customer.id,
    supermarket_id: store.id,
    rider_id: null,
    status: "placed",
    subtotal,
    delivery_fee: store.delivery_fee,
    service_fee: serviceFee,
    total: roundNaira(subtotal + store.delivery_fee + serviceFee),
    delivery_otp: fourDigits(),
    pickup_pin: fourDigits(),
    basket_weight_kg: estimateWeight(
      lines.map((entry) => ({ qty: entry.line.qty, unit: entry.product.unit })),
    ),
    created_at: new Date().toISOString(),
    delivery_address_id: addressId,
    delivery_window: parsed.delivery_window ?? "express",
  };

  const items: OrderItem[] = lines.map((entry) => ({
    id: createId("oi"),
    order_id: orderId,
    product_id: entry.product.id,
    qty_ordered: entry.line.qty,
    qty_picked: 0,
    unit_price: entry.product.price,
    substitution_preference: entry.line.substitution_preference,
    substitution_status: "none",
    suggested_substitute_product_id: null,
  }));

  state.orders.push(order);
  state.order_items.push(...items);
  await persist();
  return { order: clone(order), items: clone(items) };
}

export async function proposeSubstitution(
  orderItemId: string,
  suggestedSubstituteProductId: string,
): Promise<{ order: Order; item: OrderItem }> {
  await ensureHydrated();
  await wait();
  const item = requireOrderItem(orderItemId);
  const order = requireOrder(item.order_id);
  assertOpenOrder(order);
  if (item.substitution_preference !== "allow_similar") {
    throw new Error("This item must be refunded instead of substituted");
  }
  if (item.substitution_status === "pending") {
    throw new Error("A substitution is already waiting on this item");
  }
  const suggestion = requireProduct(suggestedSubstituteProductId);
  const current = requireProduct(item.product_id);
  if (suggestion.supermarket_id !== current.supermarket_id) {
    throw new Error("Substitute must come from the same supermarket");
  }
  if (suggestion.id === current.id) {
    throw new Error("Choose a different product as the substitute");
  }
  if (!suggestion.is_available || suggestion.stock_qty < item.qty_ordered) {
    throw new Error(`${suggestion.name} is not available in the quantity ordered`);
  }

  item.suggested_substitute_product_id = suggestion.id;
  item.substitution_status = "pending";
  item.substitution_expires_at = new Date(Date.now() + 3 * 60 * 1000).toISOString();
  order.status = "substitution_pending";
  await persist();
  return { order: clone(order), item: clone(item) };
}

export async function approveSubstitution(
  orderItemId: string,
): Promise<{ order: Order; item: OrderItem }> {
  await ensureHydrated();
  await wait();
  const item = requireOrderItem(orderItemId);
  const order = requireOrder(item.order_id);
  assertOpenOrder(order);
  if (item.substitution_status !== "pending" || !item.suggested_substitute_product_id) {
    throw new Error("This item has no substitution waiting for approval");
  }
  if (item.substitution_expires_at && Date.parse(item.substitution_expires_at) <= Date.now()) {
    item.substitution_status = "rejected";
    item.suggested_substitute_product_id = null;
    item.substitution_expires_at = null;
    resumePickingIfResolved(order);
    await persist();
    throw new Error("That substitution expired. The picker has to send a new one.");
  }
  const suggestion = requireProduct(item.suggested_substitute_product_id);
  if (suggestion.supermarket_id !== order.supermarket_id) {
    throw new Error("Substitute is no longer sold by this supermarket");
  }
  if (!suggestion.is_available) {
    throw new Error(`${suggestion.name} is no longer available`);
  }

  item.product_id = suggestion.id;
  item.unit_price = suggestion.price;
  item.substitution_status = "approved";
  item.suggested_substitute_product_id = null;
  recalculate(order);
  resumePickingIfResolved(order);
  await persist();
  return { order: clone(order), item: clone(item) };
}

export async function rejectSubstitution(
  orderItemId: string,
): Promise<{ order: Order; item: OrderItem }> {
  await ensureHydrated();
  await wait();
  const item = requireOrderItem(orderItemId);
  const order = requireOrder(item.order_id);
  assertOpenOrder(order);
  if (item.substitution_status !== "pending") {
    throw new Error("This item has no substitution waiting for a decision");
  }
  item.substitution_status = "rejected";
  resumePickingIfResolved(order);
  await persist();
  return { order: clone(order), item: clone(item) };
}

export async function advanceDelivery(orderId: string): Promise<Order> {
  await ensureHydrated();
  await wait();
  const order = requireOrder(orderId);
  if (order.status === "substitution_pending") {
    throw new Error("Resolve substitutions before advancing this order");
  }
  const next = NEXT_STATUS[order.status];
  if (!next) {
    throw new Error(`Order ${order.order_number} cannot move past ${order.status}`);
  }
  if (next === "ready_for_pickup") {
    for (const item of itemsFor(order.id)) {
      if (item.substitution_status !== "pending") {
        item.qty_picked = item.qty_ordered;
      }
    }
  }
  if (next === "en_route" && !order.rider_id) {
    const rider = state.users.find((user) => user.role === "rider");
    if (!rider) throw new Error("No rider is available to pick up this order");
    order.rider_id = rider.id;
  }
  order.status = next;
  await persist();
  return clone(order);
}

export async function updatePickedQty(
  orderItemId: string,
  qtyPicked: number,
): Promise<{ order: Order; item: OrderItem }> {
  await ensureHydrated();
  await wait();
  const parsed = pickedQtySchema.parse({ qty_picked: qtyPicked });
  const item = requireOrderItem(orderItemId);
  const order = requireOrder(item.order_id);
  assertOpenOrder(order);
  if (parsed.qty_picked > item.qty_ordered) {
    throw new Error(`Picked quantity cannot exceed ${item.qty_ordered}`);
  }
  item.qty_picked = parsed.qty_picked;
  if (order.status === "placed") order.status = "picking";
  await persist();
  return { order: clone(order), item: clone(item) };
}

export async function markReadyForRider(orderId: string): Promise<Order> {
  await ensureHydrated();
  await wait();
  const order = requireOrder(orderId);
  if (order.status !== "placed" && order.status !== "picking" && order.status !== "ready_for_pickup") {
    throw new Error(`Order ${order.order_number} cannot be marked ready from ${order.status}`);
  }
  const pending = itemsFor(order.id).some((item) => item.substitution_status === "pending");
  if (pending) {
    throw new Error("Resolve substitutions before marking this order ready");
  }
  order.pickup_pin = fourDigits();
  order.status = "ready_for_pickup";
  await persist();
  return clone(order);
}

export async function updateSupermarket(id: string, patch: SupermarketPatch): Promise<Supermarket> {
  await ensureHydrated();
  await wait();
  const parsed = updateSupermarketSchema.parse(patch);
  const store = requireSupermarket(id);
  if (parsed.is_open !== undefined) store.is_open = parsed.is_open;
  if (parsed.commission_rate !== undefined) store.commission_rate = parsed.commission_rate;
  if (parsed.delivery_fee !== undefined) store.delivery_fee = parsed.delivery_fee;
  if (parsed.min_order !== undefined) store.min_order = parsed.min_order;
  await persist();
  return clone(store);
}

export async function applyCatalogUpload(
  supermarketId: string,
  rows: CatalogUploadRow[],
): Promise<CatalogUploadResult> {
  await ensureHydrated();
  await wait();
  requireSupermarket(supermarketId);
  const parsedRows = rows.map((row) => catalogUploadRowSchema.parse(row));
  const updated: StoreProduct[] = [];
  const skipped_barcodes: string[] = [];

  for (const row of parsedRows) {
    const product = state.products.find(
      (item) => item.supermarket_id === supermarketId && item.barcode === row.barcode,
    );
    if (!product) {
      skipped_barcodes.push(row.barcode);
      continue;
    }
    product.price = row.price;
    product.stock_qty = row.stock_qty;
    product.is_available = row.stock_qty > 0;
    updated.push(product);
  }

  await persist();
  return { updated: clone(updated), skipped_barcodes };
}

export async function submitStoreApplication(input: StoreApplicationInput): Promise<StoreApplication> {
  await ensureHydrated();
  await wait();
  const parsed = submitStoreApplicationSchema.parse(input);
  const application: StoreApplication = {
    id: createId("app"),
    supermarket_name: parsed.supermarket_name,
    contact_name: parsed.contact_name,
    phone: parsed.phone,
    area: parsed.area,
    created_at: new Date().toISOString(),
  };
  state.store_applications.push(application);
  await persist();
  return clone(application);
}

export async function cancelOrder(orderId: string): Promise<Order> {
  await ensureHydrated();
  await wait();
  const order = requireOrder(orderId);
  if (!CANCELLABLE.has(order.status)) {
    throw new Error(`Order ${order.order_number} cannot be cancelled from ${order.status}`);
  }
  order.status = "cancelled";
  await persist();
  return clone(order);
}

const DELIVERY_WINDOWS: DeliveryWindowOption[] = [
  {
    id: "express",
    label: "Express <45 mins",
    detail: "A rider leaves as soon as the basket is packed.",
  },
  {
    id: "scheduled",
    label: "Scheduled Window",
    detail: "Today, 4:00 – 6:00 PM",
  },
];

function staffSupermarketId(userId: string): string {
  const user = requireUser(userId);
  if (user.role !== "store_staff") throw new Error("Only store staff can pick orders");
  if (user.supermarket_id) return user.supermarket_id;
  const seeded = seedUsers.find((row) => row.id === userId);
  if (seeded?.supermarket_id) return seeded.supermarket_id;
  throw new Error("This staff account is not assigned to a supermarket");
}

function ensureCart(customerId: string): Cart {
  const customer = requireUser(customerId);
  if (customer.role !== "customer") throw new Error("Only a customer has a cart");
  const existing = state.carts.find((cart) => cart.customer_id === customerId);
  if (existing) return existing;
  const cart: Cart = {
    customer_id: customerId,
    supermarket_id: null,
    delivery_address_id: state.delivery_addresses[0]?.id ?? null,
    delivery_window: "express",
    lines: [],
  };
  state.carts.push(cart);
  return cart;
}

function dropoffFor(order: Order): DeliveryAddress {
  const selected = state.delivery_addresses.find((address) => address.id === order.delivery_address_id);
  const fallback = state.delivery_addresses[0];
  if (selected) return selected;
  if (fallback) return fallback;
  throw new Error("No delivery address is available");
}

function jobView(order: Order): RiderJob {
  const supermarket = requireSupermarket(order.supermarket_id);
  const dropoff = dropoffFor(order);
  return {
    order: clone(order),
    supermarket: clone(supermarket),
    dropoff: clone(dropoff),
    distance_km: distanceKm(supermarket, dropoff),
    basket_label: basketTag(order.basket_weight_kg),
    payout: riderPayout(order.basket_weight_kg),
  };
}

function ensureRiderSession(riderId: string): RiderSession {
  const user = requireUser(riderId);
  if (user.role !== "rider") throw new Error("Only a rider can change availability");
  const existing = state.rider_sessions.find((session) => session.rider_id === riderId);
  if (existing) return existing;
  const session: RiderSession = { rider_id: riderId, is_online: false, dismissed_order_ids: [] };
  state.rider_sessions.push(session);
  return session;
}

export async function listDeliveryAddresses(): Promise<DeliveryAddress[]> {
  await ensureHydrated();
  await wait();
  return clone(state.delivery_addresses);
}

export async function listDeliveryWindows(): Promise<DeliveryWindowOption[]> {
  await ensureHydrated();
  await wait();
  return clone(DELIVERY_WINDOWS);
}

export async function getCart(customerId: string): Promise<Cart> {
  await ensureHydrated();
  await wait();
  const existing = state.carts.find((cart) => cart.customer_id === customerId);
  if (existing) return clone(existing);
  return {
    customer_id: customerId,
    supermarket_id: null,
    delivery_address_id: state.delivery_addresses[0]?.id ?? null,
    delivery_window: "express",
    lines: [],
  };
}

export async function addCartItem(customerId: string, productId: string, delta: number): Promise<Cart> {
  await ensureHydrated();
  await wait();
  const change = zNumber(delta);
  const product = requireProduct(productId);
  const store = requireSupermarket(product.supermarket_id);
  if (!store.is_open) throw new Error(`${store.name} is closed`);
  const cart = ensureCart(customerId);
  if (cart.supermarket_id && cart.supermarket_id !== product.supermarket_id) {
    cart.lines = [];
  }
  cart.supermarket_id = product.supermarket_id;
  const line = cart.lines.find((item) => item.product_id === product.id);
  const nextQty = (line?.qty ?? 0) + change;
  if (nextQty <= 0) {
    cart.lines = cart.lines.filter((item) => item.product_id !== product.id);
    if (cart.lines.length === 0) cart.supermarket_id = null;
  } else {
    if (!product.is_available || product.stock_qty < nextQty) {
      throw new Error(`${product.name} only has ${product.stock_qty} in stock`);
    }
    if (line) line.qty = nextQty;
    else {
      cart.lines.push({
        product_id: product.id,
        qty: nextQty,
        substitution_preference: "allow_similar",
      });
    }
  }
  await persist();
  return clone(cart);
}

export async function setCartSubstitution(
  customerId: string,
  productId: string,
  preference: OrderItem["substitution_preference"],
): Promise<Cart> {
  await ensureHydrated();
  await wait();
  const cart = ensureCart(customerId);
  const line = cart.lines.find((item) => item.product_id === productId);
  if (!line) throw new Error("That item is not in the cart");
  line.substitution_preference = preference;
  await persist();
  return clone(cart);
}

export async function setCartAddress(customerId: string, addressId: string): Promise<Cart> {
  await ensureHydrated();
  await wait();
  if (!state.delivery_addresses.some((address) => address.id === addressId)) {
    throw new Error("Choose a delivery address");
  }
  const cart = ensureCart(customerId);
  cart.delivery_address_id = addressId;
  await persist();
  return clone(cart);
}

export async function setCartWindow(customerId: string, windowId: DeliveryWindow): Promise<Cart> {
  await ensureHydrated();
  await wait();
  const cart = ensureCart(customerId);
  cart.delivery_window = windowId;
  await persist();
  return clone(cart);
}

export async function clearCart(customerId: string): Promise<Cart> {
  await ensureHydrated();
  await wait();
  const cart = ensureCart(customerId);
  cart.lines = [];
  cart.supermarket_id = null;
  await persist();
  return clone(cart);
}

export async function getAssignedSupermarket(userId: string): Promise<Supermarket> {
  await ensureHydrated();
  await wait();
  return clone(requireSupermarket(staffSupermarketId(userId)));
}

export async function getRiderSession(riderId: string): Promise<RiderSession> {
  await ensureHydrated();
  await wait();
  const existing = state.rider_sessions.find((session) => session.rider_id === riderId);
  if (existing) return clone(existing);
  return { rider_id: riderId, is_online: false, dismissed_order_ids: [] };
}

export async function setRiderOnline(riderId: string, isOnline: boolean): Promise<RiderSession> {
  await ensureHydrated();
  await wait();
  const session = ensureRiderSession(riderId);
  session.is_online = isOnline;
  await persist();
  return clone(session);
}

export async function listOpenRiderJobs(riderId: string): Promise<RiderJob[]> {
  await ensureHydrated();
  await wait();
  const session = state.rider_sessions.find((row) => row.rider_id === riderId);
  if (!session?.is_online) return [];
  const active = state.orders.some(
    (order) =>
      order.rider_id === riderId && (order.status === "ready_for_pickup" || order.status === "en_route"),
  );
  if (active) return [];
  const jobs = state.orders.filter(
    (order) =>
      order.status === "ready_for_pickup" &&
      order.rider_id === null &&
      !session.dismissed_order_ids.includes(order.id),
  );
  return jobs.map((order) => jobView(order));
}

export async function dismissRiderJob(riderId: string, orderId: string): Promise<RiderSession> {
  await ensureHydrated();
  await wait();
  const session = ensureRiderSession(riderId);
  if (!session.dismissed_order_ids.includes(orderId)) session.dismissed_order_ids.push(orderId);
  await persist();
  return clone(session);
}

export async function acceptRiderJob(riderId: string, orderId: string): Promise<RiderJob> {
  await ensureHydrated();
  await wait();
  const session = ensureRiderSession(riderId);
  if (!session.is_online) throw new Error("Go online before accepting a job");
  const order = requireOrder(orderId);
  if (order.status !== "ready_for_pickup") {
    throw new Error(`Order ${order.order_number} is not ready for pickup`);
  }
  if (order.rider_id && order.rider_id !== riderId) {
    throw new Error("Another rider already took this job");
  }
  order.rider_id = riderId;
  session.dismissed_order_ids = session.dismissed_order_ids.filter((id) => id !== orderId);
  await persist();
  return jobView(order);
}

export async function getActiveRiderTrip(riderId: string): Promise<RiderJob | null> {
  await ensureHydrated();
  await wait();
  requireUser(riderId);
  const order = state.orders.find(
    (row) => row.rider_id === riderId && (row.status === "ready_for_pickup" || row.status === "en_route"),
  );
  return order ? jobView(order) : null;
}

export async function confirmPickupPin(orderId: string, riderId: string, pin: string): Promise<RiderJob> {
  await ensureHydrated();
  await wait();
  const parsedPin = pinSchema.parse(pin);
  const order = requireOrder(orderId);
  if (order.rider_id !== riderId) throw new Error("This pickup is assigned to another rider");
  if (order.status !== "ready_for_pickup") {
    throw new Error(`Order ${order.order_number} is not waiting for a pickup PIN`);
  }
  if (order.pickup_pin !== parsedPin) throw new Error("Pickup PIN does not match");
  order.status = "en_route";
  await persist();
  return jobView(order);
}

export async function confirmDeliveryOtp(
  orderId: string,
  riderId: string,
  otp: string,
): Promise<{ job: RiderJob; wallet_balance: number; payout: number }> {
  await ensureHydrated();
  await wait();
  const parsedOtp = pinSchema.parse(otp);
  const order = requireOrder(orderId);
  const rider = requireUser(riderId);
  if (rider.role !== "rider") throw new Error("Only a rider can complete delivery");
  if (order.rider_id !== riderId) throw new Error("This delivery is assigned to another rider");
  if (order.status !== "en_route") throw new Error(`Order ${order.order_number} is not on a trip`);
  if (order.delivery_otp !== parsedOtp) throw new Error("Customer OTP does not match");
  const payout = riderPayout(order.basket_weight_kg);
  order.status = "delivered";
  rider.wallet_balance = roundNaira(rider.wallet_balance + payout);
  await persist();
  return { job: jobView(order), wallet_balance: rider.wallet_balance, payout };
}

export async function getOrderDropoff(orderId: string): Promise<DeliveryAddress> {
  await ensureHydrated();
  await wait();
  return clone(dropoffFor(requireOrder(orderId)));
}

function zNumber(value: number): number {
  if (!Number.isInteger(value)) throw new Error("Quantity must be a whole number");
  return value;
}

export interface StoreApiKey {
  supermarket_id: string;
  supermarket_name: string;
  api_key: string;
}

export interface PosReading {
  product_name: string;
  price?: number;
  stock_qty?: number;
  confirm_price_drop?: boolean;
}

const PRICE_DROP_GUARD = 0.5;

function rememberEvent(event: SyncEvent): SyncEvent {
  state.sync_events.unshift(event);
  state.sync_events = state.sync_events.slice(0, 40);
  return event;
}

export async function listStoreApiKeys(): Promise<StoreApiKey[]> {
  await ensureHydrated();
  await wait();
  return state.store_credentials.map((credential) => ({
    supermarket_id: credential.supermarket_id,
    supermarket_name: requireSupermarket(credential.supermarket_id).name,
    api_key: credential.api_key,
  }));
}

export async function getExtensionLink(): Promise<ExtensionLink | null> {
  await ensureHydrated();
  await wait();
  return state.extension_link ? clone(state.extension_link) : null;
}

export async function connectStoreApiKey(apiKey: string): Promise<ExtensionLink> {
  await ensureHydrated();
  await wait();
  const key = apiKey.trim();
  const credential = state.store_credentials.find((row) => row.api_key === key);
  if (!credential) throw new Error("That API key does not match a partner supermarket");
  const link: ExtensionLink = {
    supermarket_id: credential.supermarket_id,
    connected_at: new Date().toISOString(),
    key_last4: key.slice(-4),
  };
  state.extension_link = link;
  await persist();
  return clone(link);
}

export async function disconnectExtension(): Promise<void> {
  await ensureHydrated();
  await wait();
  state.extension_link = null;
  await persist();
}

export async function listSyncEvents(): Promise<SyncEvent[]> {
  await ensureHydrated();
  await wait();
  const link = state.extension_link;
  const events = link
    ? state.sync_events.filter((event) => event.supermarket_id === link.supermarket_id)
    : [];
  return clone(events);
}

export async function applyPosReading(input: PosReading): Promise<SyncEvent[]> {
  await ensureHydrated();
  await wait();
  const link = state.extension_link;
  if (!link) throw new Error("Connect a store API key before syncing the POS");
  const productName = input.product_name.trim();
  if (!productName) throw new Error("Product name is empty");
  const product = state.products.find(
    (item) =>
      item.supermarket_id === link.supermarket_id && item.name.toLowerCase() === productName.toLowerCase(),
  );
  const created: SyncEvent[] = [];
  if (!product) {
    const existing = state.sync_events.find(
      (event) =>
        event.product_id === null &&
        event.status === "rejected" &&
        event.product_name.toLowerCase() === productName.toLowerCase(),
    );
    if (existing) return clone([existing]);
    created.push(
      rememberEvent({
        id: createId("sync"),
        supermarket_id: link.supermarket_id,
        product_id: null,
        product_name: productName,
        kind: "price",
        previous_value: 0,
        next_value: input.price ?? 0,
        status: "rejected",
        created_at: new Date().toISOString(),
      }),
    );
    await persist();
    return clone(created);
  }

  let dirty = false;
  let priceBlocked = false;

  if (input.price !== undefined && Number.isFinite(input.price) && input.price >= 0) {
    const nextPrice = roundNaira(input.price);
    if (nextPrice !== product.price) {
      const drop = product.price > 0 ? (product.price - nextPrice) / product.price : 0;
      const spike = product.price > 0 ? nextPrice / product.price : 1;
      const pending = state.sync_events.find(
        (event) =>
          event.product_id === product.id &&
          event.kind === "price" &&
          event.status === "needs_confirmation" &&
          event.next_value === nextPrice,
      );
      if ((drop > PRICE_DROP_GUARD || spike > 3) && !input.confirm_price_drop) {
        priceBlocked = true;
        if (pending) {
          created.push(pending);
        } else {
          dirty = true;
          created.push(
            rememberEvent({
              id: createId("sync"),
              supermarket_id: link.supermarket_id,
              product_id: product.id,
              product_name: product.name,
              kind: "price",
              previous_value: product.price,
              next_value: nextPrice,
              status: "needs_confirmation",
              created_at: new Date().toISOString(),
            }),
          );
        }
      } else {
        const previous = product.price;
        product.price = nextPrice;
        dirty = true;
        if (pending) pending.status = "applied";
        created.push(
          pending ??
            rememberEvent({
              id: createId("sync"),
              supermarket_id: link.supermarket_id,
              product_id: product.id,
              product_name: product.name,
              kind: "price",
              previous_value: previous,
              next_value: nextPrice,
              status: "applied",
              created_at: new Date().toISOString(),
            }),
        );
      }
    }
  }

  if (
    !priceBlocked &&
    input.stock_qty !== undefined &&
    Number.isInteger(input.stock_qty) &&
    input.stock_qty >= 0 &&
    input.stock_qty !== product.stock_qty
  ) {
    const previous = product.stock_qty;
    product.stock_qty = input.stock_qty;
    product.is_available = input.stock_qty > 0;
    dirty = true;
    created.push(
      rememberEvent({
        id: createId("sync"),
        supermarket_id: link.supermarket_id,
        product_id: product.id,
        product_name: product.name,
        kind: "stock_qty",
        previous_value: previous,
        next_value: input.stock_qty,
        status: "applied",
        created_at: new Date().toISOString(),
      }),
    );
  }

  if (!dirty) return clone(created);
  await persist();
  return clone(created);
}

export async function confirmSyncEvent(eventId: string): Promise<SyncEvent> {
  await ensureHydrated();
  await wait();
  const event = state.sync_events.find((row) => row.id === eventId);
  if (!event || event.status !== "needs_confirmation" || !event.product_id) {
    throw new Error("This price change is no longer waiting for confirmation");
  }
  const product = requireProduct(event.product_id);
  event.previous_value = product.price;
  product.price = event.next_value;
  event.status = "applied";
  await persist();
  return clone(event);
}

export async function dismissSyncEvent(eventId: string): Promise<SyncEvent> {
  await ensureHydrated();
  await wait();
  const event = state.sync_events.find((row) => row.id === eventId);
  if (!event || event.status !== "needs_confirmation") {
    throw new Error("This price change is no longer waiting for confirmation");
  }
  event.status = "rejected";
  await persist();
  return clone(event);
}
