import { z } from "zod";

export const userRoleSchema = z.enum(["customer", "store_staff", "rider", "admin"]);

export const userSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().min(1),
  phone: z.string().min(1),
  role: userRoleSchema,
  wallet_balance: z.number(),
  supermarket_id: z.string().min(1).nullable().optional(),
});

export const supermarketSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  address: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
  is_open: z.boolean(),
  rating: z.number().min(0).max(5),
  delivery_fee: z.number().min(0),
  min_order: z.number().min(0),
  commission_rate: z.number().min(0).max(1),
});

export const productCategorySchema = z.enum([
  "Grains & Pasta",
  "Cooking Oils",
  "Beverages",
  "Dairy & Frozen",
  "Toiletries",
  "Baby Care",
]);

export const storeProductSchema = z.object({
  id: z.string().min(1),
  supermarket_id: z.string().min(1),
  barcode: z.string().regex(/^\d{13}$/),
  name: z.string().min(1),
  brand: z.string().min(1),
  category: productCategorySchema,
  unit: z.string().min(1),
  price: z.number().min(0),
  compare_at_price: z.number().min(0).nullable(),
  stock_qty: z.number().int().min(0),
  is_available: z.boolean(),
  image_url: z.string().nullable(),
});

export const orderStatusSchema = z.enum([
  "placed",
  "picking",
  "substitution_pending",
  "ready_for_pickup",
  "en_route",
  "delivered",
  "cancelled",
]);

export const orderSchema = z.object({
  id: z.string().min(1),
  order_number: z.string().min(1),
  customer_id: z.string().min(1),
  supermarket_id: z.string().min(1),
  rider_id: z.string().min(1).nullable(),
  status: orderStatusSchema,
  subtotal: z.number().min(0),
  delivery_fee: z.number().min(0),
  service_fee: z.number().min(0),
  total: z.number().min(0),
  delivery_otp: z.string().regex(/^\d{4}$/),
  pickup_pin: z.string().regex(/^\d{4}$/),
  basket_weight_kg: z.number().min(0),
  created_at: z.string().min(1),
  delivery_address_id: z.string().min(1).nullable().optional(),
  delivery_window: z.enum(["express", "scheduled"]).optional(),
});

export const substitutionPreferenceSchema = z.enum(["allow_similar", "refund"]);

export const substitutionStatusSchema = z.enum(["none", "pending", "approved", "rejected"]);

export const orderItemSchema = z.object({
  id: z.string().min(1),
  order_id: z.string().min(1),
  product_id: z.string().min(1),
  qty_ordered: z.number().int().positive(),
  qty_picked: z.number().int().min(0),
  unit_price: z.number().min(0),
  substitution_preference: substitutionPreferenceSchema,
  substitution_status: substitutionStatusSchema,
  suggested_substitute_product_id: z.string().min(1).nullable(),
  substitution_expires_at: z.string().min(1).nullable().optional(),
});

export const deliveryAddressSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  area: z.string().min(1),
  line: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
});

export const cartLineSchema = z.object({
  product_id: z.string().min(1),
  qty: z.number().int().positive(),
  substitution_preference: substitutionPreferenceSchema,
});

export const cartSchema = z.object({
  customer_id: z.string().min(1),
  supermarket_id: z.string().min(1).nullable(),
  delivery_address_id: z.string().min(1).nullable(),
  delivery_window: z.enum(["express", "scheduled"]),
  lines: z.array(cartLineSchema),
});

export const riderSessionSchema = z.object({
  rider_id: z.string().min(1),
  is_online: z.boolean(),
  dismissed_order_ids: z.array(z.string().min(1)),
});

export const storeCredentialSchema = z.object({
  supermarket_id: z.string().min(1),
  api_key: z.string().min(1),
});

export const extensionLinkSchema = z.object({
  supermarket_id: z.string().min(1),
  connected_at: z.string().min(1),
  key_last4: z.string().min(1),
});

export const syncEventSchema = z.object({
  id: z.string().min(1),
  supermarket_id: z.string().min(1),
  product_id: z.string().min(1).nullable(),
  product_name: z.string(),
  kind: z.enum(["price", "stock_qty"]),
  previous_value: z.number(),
  next_value: z.number(),
  status: z.enum(["applied", "needs_confirmation", "rejected"]),
  created_at: z.string().min(1),
});

export const storeApplicationSchema = z.object({
  id: z.string().min(1),
  supermarket_name: z.string().min(1),
  contact_name: z.string().min(1),
  phone: z.string().min(7),
  area: z.string().min(1),
  created_at: z.string().min(1),
});

export const submitStoreApplicationSchema = z.object({
  supermarket_name: z.string().min(1),
  contact_name: z.string().min(1),
  phone: z.string().min(7),
  area: z.string().min(1),
});

export const updateSupermarketSchema = z.object({
  is_open: z.boolean().optional(),
  commission_rate: z.number().min(0).max(1).optional(),
  delivery_fee: z.number().min(0).optional(),
  min_order: z.number().min(0).optional(),
});

export const pickedQtySchema = z.object({
  qty_picked: z.number().int().min(0),
});

export const catalogUploadRowSchema = z.object({
  barcode: z.string().regex(/^\d{13}$/),
  price: z.number().min(0),
  stock_qty: z.number().int().min(0),
});

export const mockDatabaseSchema = z.object({
  users: z.array(userSchema),
  supermarkets: z.array(supermarketSchema),
  products: z.array(storeProductSchema),
  orders: z.array(orderSchema),
  order_items: z.array(orderItemSchema),
  store_applications: z.array(storeApplicationSchema),
  revision: z.number().int().optional(),
  carts: z.array(cartSchema).optional(),
  delivery_addresses: z.array(deliveryAddressSchema).optional(),
  rider_sessions: z.array(riderSessionSchema).optional(),
  store_credentials: z.array(storeCredentialSchema).optional(),
  extension_link: extensionLinkSchema.nullable().optional(),
  sync_events: z.array(syncEventSchema).optional(),
});

export const placeOrderItemSchema = z.object({
  product_id: z.string().min(1),
  qty: z.number().int().positive(),
  substitution_preference: substitutionPreferenceSchema,
});

export const placeOrderInputSchema = z.object({
  customer_id: z.string().min(1),
  supermarket_id: z.string().min(1),
  items: z.array(placeOrderItemSchema).min(1),
  delivery_address_id: z.string().min(1).optional(),
  delivery_window: z.enum(["express", "scheduled"]).optional(),
});

export const pinSchema = z.string().regex(/^\d{4}$/);

export const updatePriceSchema = z.object({
  price: z.number().min(0),
  compare_at_price: z.number().min(0).nullable().optional(),
});

export const updateStockSchema = z.object({
  stock_qty: z.number().int().min(0),
  is_available: z.boolean().optional(),
});

export const productQuerySchema = z.object({
  supermarket_id: z.string().min(1).optional(),
  category: productCategorySchema.optional(),
  query: z.string().optional(),
});

export const orderQuerySchema = z.object({
  customer_id: z.string().min(1).optional(),
  supermarket_id: z.string().min(1).optional(),
  rider_id: z.string().min(1).optional(),
  status: orderStatusSchema.optional(),
});
