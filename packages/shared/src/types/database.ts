export type UserRole = "customer" | "store_staff" | "rider" | "admin";

export interface User {
  id: string;
  full_name: string;
  phone: string;
  role: UserRole;
  wallet_balance: number;
  supermarket_id?: string | null;
}

export interface Supermarket {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  is_open: boolean;
  rating: number;
  delivery_fee: number;
  min_order: number;
  commission_rate: number;
}

export type ProductCategory =
  | "Grains & Pasta"
  | "Cooking Oils"
  | "Beverages"
  | "Dairy & Frozen"
  | "Toiletries"
  | "Baby Care";

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  "Grains & Pasta",
  "Cooking Oils",
  "Beverages",
  "Dairy & Frozen",
  "Toiletries",
  "Baby Care",
];

export interface StoreProduct {
  id: string;
  supermarket_id: string;
  barcode: string;
  name: string;
  brand: string;
  category: ProductCategory;
  unit: string;
  price: number;
  compare_at_price: number | null;
  stock_qty: number;
  is_available: boolean;
  image_url: string | null;
}

export type OrderStatus =
  | "placed"
  | "picking"
  | "substitution_pending"
  | "ready_for_pickup"
  | "en_route"
  | "delivered"
  | "cancelled";

export type DeliveryWindow = "express" | "scheduled";

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  supermarket_id: string;
  rider_id: string | null;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  service_fee: number;
  total: number;
  delivery_otp: string;
  pickup_pin: string;
  basket_weight_kg: number;
  created_at: string;
  delivery_address_id?: string | null;
  delivery_window?: DeliveryWindow;
}

export type SubstitutionPreference = "allow_similar" | "refund";

export type SubstitutionStatus = "none" | "pending" | "approved" | "rejected";

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  qty_ordered: number;
  qty_picked: number;
  unit_price: number;
  substitution_preference: SubstitutionPreference;
  substitution_status: SubstitutionStatus;
  suggested_substitute_product_id: string | null;
  substitution_expires_at?: string | null;
}

export interface DeliveryAddress {
  id: string;
  label: string;
  area: string;
  line: string;
  lat: number;
  lng: number;
}

export interface CartLine {
  product_id: string;
  qty: number;
  substitution_preference: SubstitutionPreference;
}

export interface Cart {
  customer_id: string;
  supermarket_id: string | null;
  delivery_address_id: string | null;
  delivery_window: DeliveryWindow;
  lines: CartLine[];
}

export interface RiderSession {
  rider_id: string;
  is_online: boolean;
  dismissed_order_ids: string[];
}

export interface StoreCredential {
  supermarket_id: string;
  api_key: string;
}

export interface ExtensionLink {
  supermarket_id: string;
  connected_at: string;
  key_last4: string;
}

export type SyncEventKind = "price" | "stock_qty";

export type SyncEventStatus = "applied" | "needs_confirmation" | "rejected";

export interface SyncEvent {
  id: string;
  supermarket_id: string;
  product_id: string | null;
  product_name: string;
  kind: SyncEventKind;
  previous_value: number;
  next_value: number;
  status: SyncEventStatus;
  created_at: string;
}

export interface StoreApplication {
  id: string;
  supermarket_name: string;
  contact_name: string;
  phone: string;
  area: string;
  created_at: string;
}

export interface MockDatabase {
  users: User[];
  supermarkets: Supermarket[];
  products: StoreProduct[];
  orders: Order[];
  order_items: OrderItem[];
  store_applications: StoreApplication[];
  revision?: number;
  carts?: Cart[];
  delivery_addresses?: DeliveryAddress[];
  rider_sessions?: RiderSession[];
  store_credentials?: StoreCredential[];
  extension_link?: ExtensionLink | null;
  sync_events?: SyncEvent[];
}
