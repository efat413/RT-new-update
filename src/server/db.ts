import {
  Order,
  CartItem,
  Product,
  Category,
  CarouselSlide,
  StoreSettings,
  Coupon,
  ProductReview,
  ReviewStatus,
  ReviewSource,
  UserAccount,
  Expense,
  ExpenseType,
  ProfitAnalyticsSummary,
  FacebookCampaign,
  FacebookQueueItem,
  FacebookCampaignStatus,
  FacebookMessageTemplate,
  CustomerOrderStats,
} from '../types';
import {
  D1Database,
  D1PreparedStatement,
  OrderRow,
  ProductRow,
  CategoryRow,
  SliderRow,
  StoreSettingsRow,
  CouponRow,
  ReviewRow,
  UserRow,
  ExpenseRow,
  PasswordResetTokenRow,
  Env,
} from './types';
import {
  INITIAL_SETTINGS,
} from '../data/seedData';
import { generateProductSlug } from '../utils/seo';
import { hashPassword } from './auth';
import {
  resolveUserPermissions,
  generateLegacyPermissionFlags,
} from './permissions';
import { sanitizeReviewImageReference } from './imageSecurity';
import { normalizeSizePrices, getProductSizePrice } from '../utils/productVariants';
import { sendMetaMessengerMessage } from './facebookMessenger';
import { validateIncomingMessage24HourWindow, isRecipientEligibleFor24HourFilter } from '../utils/facebookPolicy';


export const REQUIRED_TABLES = [
  'products',
  'categories',
  'sliders',
  'store_settings',
  'coupons',
  'reviews',
  'users',
  'orders',
  'expenses',
] as const;

/**
 * Diagnostic helper for read-only /api/health check.
 * Strictly verifies whether migration tables exist without modifying or creating anything.
 */
export async function checkTablesExist(db: D1Database): Promise<{ existing: string[]; missing: string[] }> {
  const res = await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{ name: string }>();
  const existing = (res.results || []).map((r) => r.name);
  const missing = REQUIRED_TABLES.filter((t) => !existing.includes(t));
  return { existing, missing };
}

let cachedProductTableColumns: Set<string> | null = null;
let schemaHealingAttempted = false;

export async function getProductTableColumns(db: D1Database): Promise<Set<string>> {
  if (cachedProductTableColumns && cachedProductTableColumns.size > 0) {
    return cachedProductTableColumns;
  }
  try {
    const prep = db.prepare("SELECT name FROM pragma_table_info('products')");
    if (prep && typeof prep.all === 'function') {
      const res = await prep.all<{ name: string }>();
      if (res?.results && res.results.length > 0) {
        cachedProductTableColumns = new Set(res.results.map((r) => r.name.toLowerCase()));
        return cachedProductTableColumns;
      }
    }
  } catch (err) {
    // Graceful fallback to default column list
  }
  return new Set([
    'id', 'slug', 'title', 'price', 'original_price', 'buying_price', 'featured_sort_order', 'display_order', 'video_url', 'category_id', 'description',
    'image_url', 'images_json', 'stock', 'featured', 'rating', 'reviews_count',
    'specs_json', 'sizes_json', 'size_prices_json', 'colors_json', 'sku', 'status', 'created_at', 'updated_at'
  ]);
}

/**
 * Migration verification & self-healing helper.
 * Ensures the products table contains all required columns (e.g. video_url, buying_price, featured_sort_order, display_order)
 * without data loss, table drops, or resets.
 */
export async function ensureProductTableSchema(db: D1Database): Promise<Set<string>> {
  let columns = await getProductTableColumns(db);

  if (!schemaHealingAttempted) {
    schemaHealingAttempted = true;

    // Self-heal: video_url column (missing in initial schema.sql)
    if (!columns.has('video_url')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN video_url TEXT').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing video_url column to products table.');
      } catch (err: any) {
        console.warn('[D1] video_url column addition notice:', err?.message || err);
      }
    }

    // Self-heal: buying_price column
    if (!columns.has('buying_price')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN buying_price REAL DEFAULT 0').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing buying_price column to products table.');
      } catch (err: any) {
        console.warn('[D1] buying_price column addition notice:', err?.message || err);
      }
    }

    // Self-heal: featured_sort_order column
    if (!columns.has('featured_sort_order')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN featured_sort_order INTEGER DEFAULT 0').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing featured_sort_order column to products table.');
      } catch (err: any) {
        console.warn('[D1] featured_sort_order column addition notice:', err?.message || err);
      }
    }

    // Self-heal: display_order column and index for category product ordering
    if (!columns.has('display_order')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN display_order INTEGER DEFAULT 0').run();
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_category_display_order ON products(category_id, display_order ASC, created_at DESC)').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing display_order column to products table.');
      } catch (err: any) {
        console.warn('[D1] display_order column addition notice:', err?.message || err);
      }
    }

    // Self-heal: slug column and unique index
    if (!columns.has('slug')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN slug TEXT').run();
        await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug)').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing slug column to products table.');
      } catch (err: any) {
        console.warn('[D1] slug column addition notice:', err?.message || err);
      }
    }

    // Self-heal: size_prices_json column for per-size product pricing
    if (!columns.has('size_prices_json')) {
      try {
        await db.prepare('ALTER TABLE products ADD COLUMN size_prices_json TEXT').run();
        cachedProductTableColumns = null;
        columns = await getProductTableColumns(db);
        console.log('[D1] Self-healed: added missing size_prices_json column to products table.');
      } catch (err: any) {
        console.warn('[D1] size_prices_json column addition notice:', err?.message || err);
      }
    }

    // Self-heal: product_slug_history table and indexes for SEO 301 redirects
    try {
      await db.prepare(`
        CREATE TABLE IF NOT EXISTS product_slug_history (
          id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL,
          slug TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        )
      `).run();
      await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_product_slug_history_slug ON product_slug_history(slug)').run();
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_product_slug_history_product_id ON product_slug_history(product_id)').run();
    } catch (err: any) {
      console.warn('[D1] product_slug_history table self-heal notice:', err?.message || err);
    }
  }

  return columns;
}

let cachedOrderTableColumns: Set<string> | null = null;
let orderSchemaHealingAttempted = false;

export async function getOrderTableColumns(db: D1Database): Promise<Set<string>> {
  if (cachedOrderTableColumns && cachedOrderTableColumns.size > 0) {
    return cachedOrderTableColumns;
  }
  try {
    const res = await db.prepare("SELECT name FROM pragma_table_info('orders')").all<{ name: string }>();
    if (res.results && res.results.length > 0) {
      cachedOrderTableColumns = new Set(res.results.map((r) => r.name.toLowerCase()));
      return cachedOrderTableColumns;
    }
  } catch (err) {
    console.warn('[D1] Could not query pragma_table_info for orders:', err);
  }
  return new Set([
    'id', 'order_number', 'user_id', 'user_email', 'customer_name', 'customer_phone',
    'customer_address', 'customer_district', 'customer_zone', 'customer_notes',
    'items_json', 'subtotal', 'delivery_fee', 'total_amount', 'total_cost', 'total_profit',
    'coupon_code', 'discount_amount', 'payment_method', 'payment_status', 'transaction_id',
    'shipping_status', 'courier_name', 'courier_waybill', 'consignment_id', 'courier_status',
    'courier_booking_json', 'dbbl_details_json', 'card_details_json', 'last_courier_sync',
    'advance_payment', 'advance_payment_method', 'advance_payment_note',
    'advance_payment_updated_at', 'advance_payment_updated_by', 'ip_address', 'created_at', 'updated_at'
  ]);
}

export async function ensureOrderTableSchema(db: D1Database): Promise<Set<string>> {
  let columns = await getOrderTableColumns(db);

  if (!orderSchemaHealingAttempted) {
    orderSchemaHealingAttempted = true;

    // Self-heal: advance_payment column
    if (!columns.has('advance_payment')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN advance_payment REAL NOT NULL DEFAULT 0').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing advance_payment column to orders table.');
      } catch (err: any) {
        console.warn('[D1] advance_payment column addition notice:', err?.message || err);
      }
    }

    // Self-heal: advance_payment_method column
    if (!columns.has('advance_payment_method')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN advance_payment_method TEXT').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing advance_payment_method column to orders table.');
      } catch (err: any) {
        console.warn('[D1] advance_payment_method column addition notice:', err?.message || err);
      }
    }

    // Self-heal: advance_payment_note column
    if (!columns.has('advance_payment_note')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN advance_payment_note TEXT').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing advance_payment_note column to orders table.');
      } catch (err: any) {
        console.warn('[D1] advance_payment_note column addition notice:', err?.message || err);
      }
    }

    // Self-heal: advance_payment_updated_at column
    if (!columns.has('advance_payment_updated_at')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN advance_payment_updated_at TEXT').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing advance_payment_updated_at column to orders table.');
      } catch (err: any) {
        console.warn('[D1] advance_payment_updated_at column addition notice:', err?.message || err);
      }
    }

    // Self-heal: advance_payment_updated_by column
    if (!columns.has('advance_payment_updated_by')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN advance_payment_updated_by TEXT').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing advance_payment_updated_by column to orders table.');
      } catch (err: any) {
        console.warn('[D1] advance_payment_updated_by column addition notice:', err?.message || err);
      }
    }

    // Self-heal: index on advance_payment
    try {
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_advance_payment ON orders(advance_payment)').run();
    } catch {}

    // Self-heal: ip_address column
    if (!columns.has('ip_address')) {
      try {
        await db.prepare('ALTER TABLE orders ADD COLUMN ip_address TEXT').run();
        cachedOrderTableColumns = null;
        columns = await getOrderTableColumns(db);
        console.log('[D1] Self-healed: added missing ip_address column to orders table.');
      } catch (err: any) {
        console.warn('[D1] ip_address column addition notice:', err?.message || err);
      }
    }

    // Self-heal: index on ip_address
    try {
      await db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_ip_address ON orders(ip_address)').run();
    } catch {}
  }

  return columns;
}

export function buildSelectProductColumns(availableColumns: Set<string>, includeBuyingPrice?: boolean): string {
  const desired = [
    'id',
    'slug',
    'title',
    'price',
    'original_price',
    ...(includeBuyingPrice ? ['buying_price'] : []),
    'category_id',
    'description',
    'image_url',
    'images_json',
    'stock',
    'featured',
    'featured_sort_order',
    'rating',
    'reviews_count',
    'specs_json',
    'sizes_json',
    'size_prices_json',
    'colors_json',
    'sku',
    'video_url',
    'status',
    'created_at',
    'updated_at',
  ];
  return desired.filter((col) => availableColumns.has(col)).join(', ');
}

export async function ensureSchemaColumns(db: D1Database): Promise<void> {
  await ensureProductTableSchema(db);
  await ensureOrderTableSchema(db);
}

export interface SanitizationOptions {
  isSuperAdmin?: boolean;
  canViewBuyingPrice?: boolean;
  canViewProfit?: boolean;
}

/**
 * Normalizes an object key and checks if it matches any sensitive Buying Price or Cost field/alias.
 * Covers camelCase, snake_case, PascalCase, lowercase, and common procurement aliases.
 */
export function isBuyingPriceOrCostKey(key: string): boolean {
  const norm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    norm === 'buyingprice' ||
    norm === 'buyingcost' ||
    norm === 'purchaseprice' ||
    norm === 'purchasecost' ||
    norm === 'costprice' ||
    norm === 'productcost' ||
    norm === 'unitcost' ||
    norm === 'totalcost' ||
    norm === 'buyingpricesnapshot' ||
    norm === 'suppliercost' ||
    norm === 'supplierprice' ||
    norm === 'wholesaleprice' ||
    norm === 'wholesalecost' ||
    norm === 'itemcost'
  );
}

/**
 * Normalizes an object key and checks if it matches any sensitive Profit or Margin field/alias.
 * Covers camelCase, snake_case, PascalCase, lowercase, and common analytical aliases.
 */
export function isProfitKey(key: string): boolean {
  const norm = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    norm === 'profit' ||
    norm === 'unitprofit' ||
    norm === 'unitgrossprofit' ||
    norm === 'unitnetprofit' ||
    norm === 'grossprofit' ||
    norm === 'netprofit' ||
    norm === 'profitmargin' ||
    norm === 'grossmargin' ||
    norm === 'netmargin' ||
    norm === 'totalprofit' ||
    norm === 'totalgrossprofit' ||
    norm === 'productgrossprofit' ||
    norm === 'productcost' ||
    norm === 'averageprofitperorder'
  );
}

/**
 * Universal recursive data scrubber that strips all unauthorized Buying Price, Cost, and Profit
 * fields from any nested object or array at arbitrary depth.
 */
export function deepSanitizeCostAndProfit<T>(
  data: T,
  roleOrOptions: boolean | SanitizationOptions
): T {
  const isSuper = typeof roleOrOptions === 'boolean' ? roleOrOptions : Boolean(roleOrOptions?.isSuperAdmin);
  const canViewBuyingPrice = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewBuyingPrice));
  const canViewProfit = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewProfit));

  // If Super Admin or user has both permissions, all fields remain legitimately accessible
  if (isSuper || (canViewBuyingPrice && canViewProfit)) {
    return data;
  }

  function scrub(val: any, seen: WeakSet<object> = new WeakSet()): any {
    if (val === null || val === undefined) return val;
    if (typeof val !== 'object') {
      if (typeof val === 'string') {
        if ((val.startsWith('{') && val.endsWith('}')) || (val.startsWith('[') && val.endsWith(']'))) {
          try {
            const parsed = JSON.parse(val);
            if (parsed && typeof parsed === 'object') {
              const sanitized = scrub(parsed, seen);
              return JSON.stringify(sanitized);
            }
          } catch {}
        }
      }
      return val;
    }

    if (val instanceof Date || val instanceof RegExp) return val;
    if (seen.has(val)) return val;
    seen.add(val);

    if (Array.isArray(val)) {
      return val.map((item) => scrub(item, seen));
    }

    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(val)) {
      if (!canViewBuyingPrice && isBuyingPriceOrCostKey(key)) {
        continue;
      }
      if (!canViewProfit && isProfitKey(key)) {
        continue;
      }
      result[key] = scrub(value, seen);
    }
    return result;
  }

  return scrub(data);
}

/**
 * Sanitizes product objects so that internal Buying Price & Unit Profit
 * are STRICTLY visible only when authorized.
 */
export function sanitizeProductForRole(
  product: Product,
  roleOrOptions: boolean | SanitizationOptions
): Product {
  const isSuper = typeof roleOrOptions === 'boolean' ? roleOrOptions : Boolean(roleOrOptions?.isSuperAdmin);
  const canViewBuyingPrice = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewBuyingPrice));
  const canViewProfit = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewProfit));

  const price = Number(product.price) || 0;
  const rawBuyingPrice = product.buyingPrice != null
    ? product.buyingPrice
    : ((product as any).buying_price != null ? (product as any).buying_price : undefined);
  const buyingPrice = canViewBuyingPrice && rawBuyingPrice != null ? Number(rawBuyingPrice) : undefined;
  const unitProfit = canViewProfit && rawBuyingPrice != null ? (price - Number(rawBuyingPrice)) : undefined;

  const safeProduct: any = {
    ...product,
  };

  if (canViewBuyingPrice && buyingPrice !== undefined) {
    safeProduct.buyingPrice = buyingPrice;
  } else {
    delete safeProduct.buyingPrice;
    delete safeProduct.buying_price;
  }

  if (canViewProfit && unitProfit !== undefined) {
    safeProduct.unitProfit = unitProfit;
  } else {
    delete safeProduct.unitProfit;
    delete safeProduct.unit_profit;
  }

  return deepSanitizeCostAndProfit(safeProduct, { isSuperAdmin: isSuper, canViewBuyingPrice, canViewProfit }) as Product;
}

/**
 * Sanitizes order objects so that historical cost and gross profit snapshots
 * are STRICTLY visible only when authorized.
 */
export function sanitizeOrderForRole(
  order: Order,
  roleOrOptions: boolean | SanitizationOptions
): Order {
  const isSuper = typeof roleOrOptions === 'boolean' ? roleOrOptions : Boolean(roleOrOptions?.isSuperAdmin);
  const canViewBuyingPrice = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewBuyingPrice));
  const canViewProfit = isSuper || (typeof roleOrOptions === 'object' && Boolean(roleOrOptions.canViewProfit));

  const safeItems = (order.items || []).map((item) => {
    const safeProduct = sanitizeProductForRole(item.product, { isSuperAdmin: isSuper, canViewBuyingPrice, canViewProfit });
    const modifiedItem: any = {
      ...item,
      product: safeProduct,
    };

    if (canViewBuyingPrice && item.buyingPriceSnapshot != null) {
      modifiedItem.buyingPriceSnapshot = Number(item.buyingPriceSnapshot);
    } else {
      delete modifiedItem.buyingPriceSnapshot;
      delete modifiedItem.buying_price_snapshot;
    }

    if (canViewProfit) {
      if (item.productCost != null) modifiedItem.productCost = Number(item.productCost);
      if (item.productGrossProfit != null) modifiedItem.productGrossProfit = Number(item.productGrossProfit);
    } else {
      delete modifiedItem.productCost;
      delete modifiedItem.product_cost;
      delete modifiedItem.productGrossProfit;
      delete modifiedItem.product_gross_profit;
      delete modifiedItem.profit;
    }

    return modifiedItem;
  });

  const safeOrder: any = {
    ...order,
    items: safeItems,
  };

  if (canViewProfit) {
    if (order.totalCost != null) safeOrder.totalCost = Number(order.totalCost);
    if (order.totalGrossProfit != null) safeOrder.totalGrossProfit = Number(order.totalGrossProfit);
  } else {
    delete safeOrder.totalCost;
    delete safeOrder.total_cost;
    delete safeOrder.totalGrossProfit;
    delete safeOrder.total_gross_profit;
    delete safeOrder.netProfit;
    delete safeOrder.net_profit;
    delete safeOrder.totalProfit;
    delete safeOrder.total_profit;
    delete safeOrder.profit;
    delete safeOrder.grossProfit;
    delete safeOrder.gross_profit;
    delete safeOrder.profitMargin;
    delete safeOrder.profit_margin;
  }

  return deepSanitizeCostAndProfit(safeOrder, { isSuperAdmin: isSuper, canViewBuyingPrice, canViewProfit }) as Order;
}

/**
 * Sanitizes an order for public/unauthenticated customer order tracking.
 * Strictly hides:
 * - Full street address (replaces with masked area and district)
 * - Full customer phone (replaces with masked phone e.g. 017****5678)
 * - Full customer name (replaces with masked name e.g. M*** E***)
 * - Customer email (completely removed)
 * - Internal notes / admin notes (completely removed)
 * - Buying price, cost, and profit margins (completely removed)
 * - Internal database UUID (replaced with public orderNumber)
 */
export function sanitizeOrderForPublicTracking(order: Order): any {
  const cleanPhone = (order.customer?.phone || '').replace(/\D/g, '');
  const maskedPhone =
    cleanPhone.length >= 11
      ? `${cleanPhone.slice(0, 3)}****${cleanPhone.slice(-4)}`
      : cleanPhone.length > 4
      ? `${cleanPhone.slice(0, 2)}****${cleanPhone.slice(-2)}`
      : '****';

  const nameParts = (order.customer?.fullName || '').trim().split(/\s+/);
  const maskedName =
    nameParts
      .filter(Boolean)
      .map((part) => (part.length > 1 ? `${part[0]}***` : part))
      .join(' ') || 'Customer';

  const district = order.customer?.district || 'Bangladesh';
  const maskedAddress = `***, ${district}`;

  const safeItems = (order.items || []).map((item) => ({
    product: {
      title: item.product?.title || 'Product',
      imageUrl: item.product?.imageUrl || '',
      price: Number(item.product?.price || 0),
    },
    quantity: Number(item.quantity || 1),
    selectedSize: item.selectedSize || undefined,
    selectedColor: item.selectedColor || undefined,
    totalPrice: Number((item.product?.price || 0) * (item.quantity || 1)),
  }));

  return {
    id: order.orderNumber, // Use human orderNumber instead of internal DB UUID
    orderNumber: order.orderNumber,
    shippingStatus: order.shippingStatus,
    deliveryStatus: (order as any).deliveryStatus || order.shippingStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    createdAt: order.createdAt,
    updatedAt: (order as any).updatedAt || order.createdAt,
    customer: {
      fullName: maskedName,
      phone: maskedPhone,
      district,
      deliveryZone: order.customer?.deliveryZone || 'inside_dhaka',
      fullAddress: maskedAddress,
    },
    courierBooking: order.courierBooking
      ? {
          provider: order.courierBooking.provider,
          waybillId: order.courierBooking.waybillId,
          trackingUrl: order.courierBooking.trackingUrl,
          status: order.courierBooking.status,
        }
      : undefined,
    courierStatus: order.courierStatus,
    courierWaybill: order.courierWaybill,
    items: safeItems,
    subtotal: Number(order.subtotal || 0),
    deliveryFee: Number(order.deliveryFee || 0),
    totalAmount: Number(order.totalAmount || 0),
    advancePayment: order.advancePayment != null ? Number(order.advancePayment) : 0,
    customerDue: order.customerDue != null ? Number(order.customerDue) : Math.max(0, Math.round(((Number(order.totalAmount) || 0) - (Number(order.advancePayment) || 0)) * 100) / 100),
    dueAmount: order.dueAmount != null ? Number(order.dueAmount) : Math.max(0, Math.round(((Number(order.totalAmount) || 0) - (Number(order.advancePayment) || 0)) * 100) / 100),
  };
}

// ==============================================================
// 1. PRODUCTS DATABASE OPERATIONS
// ==============================================================

export function rowToProduct(row: ProductRow): Product {
  let images: string[] = [];
  try {
    images = JSON.parse(row.images_json || '[]');
  } catch {
    images = row.image_url ? [row.image_url] : [];
  }

  let specs: any[] = [];
  try {
    specs = JSON.parse(row.specs_json || '[]');
  } catch {}

  let sizes: string[] = [];
  try {
    sizes = JSON.parse(row.sizes_json || '[]');
  } catch {}

  const sizePrices = normalizeSizePrices(row.size_prices_json, sizes);

  let colors: string[] = [];
  try {
    colors = JSON.parse(row.colors_json || '[]');
  } catch {}

  const price = Number(row.price) || 0;
  const buyingPrice = row.buying_price != null ? Number(row.buying_price) : undefined;
  const unitProfit = buyingPrice != null ? (price - buyingPrice) : undefined;

  return {
    id: row.id,
    slug: row.slug || undefined,
    title: row.title,
    price,
    originalPrice: row.original_price != null ? Number(row.original_price) : undefined,
    buyingPrice,
    unitProfit,
    categoryId: row.category_id,
    description: row.description || '',
    imageUrl: row.image_url,
    images: images.length > 0 ? images : [row.image_url],
    stock: Number(row.stock) || 0,
    featured: Boolean(row.featured),
    featuredSortOrder: row.featured_sort_order != null ? Number(row.featured_sort_order) : 0,
    displayOrder: row.display_order != null ? Number(row.display_order) : 0,
    rating: Number(row.rating) || 5.0,
    reviewsCount: row.reviews_count != null && Number.isFinite(Number(row.reviews_count))
      ? Number(row.reviews_count)
      : 0,
    specs,
    sizes,
    sizePrices: Object.keys(sizePrices).length > 0 ? sizePrices : undefined,
    colors,
    sku: row.sku || undefined,
    videoUrl: row.video_url || undefined,
    status: (row.status as any) || 'active',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const PUBLIC_PRODUCT_COLUMNS =
  'id, slug, title, price, original_price, category_id, description, image_url, images_json, stock, featured, featured_sort_order, display_order, rating, reviews_count, specs_json, sizes_json, size_prices_json, colors_json, sku, video_url, status, created_at, updated_at';

export const ADMIN_PRODUCT_COLUMNS =
  'id, slug, title, price, original_price, buying_price, category_id, description, image_url, images_json, stock, featured, featured_sort_order, display_order, rating, reviews_count, specs_json, sizes_json, size_prices_json, colors_json, sku, video_url, status, created_at, updated_at';

export const CATEGORY_COLUMNS = 'id, name, slug, icon_name, description';

export const SLIDER_COLUMNS =
  'id, title, headline, subtext, tag, discount_badge, category_id, image_url, accent_gradient, button_text, sort_order';

export const COUPON_COLUMNS =
  'code, discount_type, discount_value, min_spend, description, is_active';

export const REVIEW_COLUMNS =
  'id, product_id, author_name, rating, comment, verified_purchase, status, source, approved_at, approved_by, updated_at, images_json, created_at';

export interface ProductFilter {
  category?: string;
  search?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest';
  includeInactive?: boolean;
  status?: string;
  includeBuyingPrice?: boolean;
}

export interface PaginatedProductsResult {
  products: Product[];
  items?: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore?: boolean;
}

export interface CategoryProductsPaginationOptions {
  categoryId: string;
  page?: number | string | null;
  limit?: number | string | null;
  includeBuyingPrice?: boolean;
}

export interface PaginatedCategoryProductsResult {
  items: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

export interface SafePaginationOptions {
  defaultPage?: number;
  defaultLimit?: number;
  minLimit?: number;
  maxLimit?: number;
}

export interface SafePaginationResult {
  page: number;
  limit: number;
  offset: number;
}

/**
 * Hardened pagination input sanitizer & boundary guard.
 * Sanitizes raw page and limit against NaN, Infinity, negative values,
 * float precision overflows, and integer offset attacks.
 */
export function parseSafePagination(
  rawPage: unknown,
  rawLimit: unknown,
  options?: SafePaginationOptions
): SafePaginationResult {
  const defaultPage = options?.defaultPage ?? 1;
  const defaultLimit = options?.defaultLimit ?? 12;
  const minLimit = options?.minLimit ?? 1;
  const maxLimit = options?.maxLimit ?? 50;

  const parseSafeInt = (val: unknown): number | null => {
    if (val === undefined || val === null || val === '') {
      return null;
    }
    let num: number;
    if (typeof val === 'number') {
      num = val;
    } else if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return null;
      num = Number(trimmed);
    } else {
      return null;
    }

    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return null;
    }

    const intVal = Math.trunc(num);
    if (!Number.isSafeInteger(intVal)) {
      return null;
    }

    return intVal;
  };

  const parsedPage = parseSafeInt(rawPage);
  const parsedLimit = parseSafeInt(rawLimit);

  // Normalize page: must be safe integer >= 1, else defaultPage
  const page = parsedPage !== null && parsedPage >= 1 ? parsedPage : defaultPage;

  // Normalize and clamp limit:
  // Reject/normalize non-numeric, negative, 0, NaN, Infinity, or values exceeding MAX_SAFE_INTEGER
  let limit: number;
  if (parsedLimit === null || parsedLimit < minLimit) {
    limit = defaultLimit;
  } else {
    limit = Math.min(maxLimit, Math.max(minLimit, parsedLimit));
  }

  // Safe SQL Offset calculation: offset = (page - 1) * limit
  // Ensure offset never overflows integer limits before D1 binding
  const maxSafePage = Math.floor(Number.MAX_SAFE_INTEGER / limit) + 1;
  const effectivePage = page > maxSafePage ? maxSafePage : page;
  const rawOffset = (effectivePage - 1) * limit;

  const offset =
    Number.isSafeInteger(rawOffset) && rawOffset >= 0
      ? rawOffset
      : Number.MAX_SAFE_INTEGER;

  return {
    page,
    limit,
    offset,
  };
}

function buildProductWhereClause(filter?: ProductFilter): { whereClause: string; bindings: any[] } {
  let where = ' WHERE 1=1';
  const bindings: any[] = [];

  // Public product data integrity: Exclude inactive/deleted products unless explicitly requested by authorized admin
  if (!filter?.includeInactive) {
    where += " AND (status = 'active' OR status = 'published' OR status IS NULL OR status = '')";
  } else if (filter?.status) {
    where += ' AND status = ?';
    bindings.push(filter.status);
  }

  if (filter?.category && filter.category !== 'all') {
    where += ' AND (category_id = ? OR category_id IN (SELECT id FROM categories WHERE slug = ?))';
    bindings.push(filter.category, filter.category);
  }

  if (filter?.featured !== undefined) {
    where += ' AND featured = ?';
    bindings.push(filter.featured ? 1 : 0);
  }

  const rawSearch = (filter?.search || '').trim();
  if (rawSearch) {
    // 1. Check exact or prefix SKU match (utilizes idx_products_sku)
    // 2. Substring match across title, description, and sku
    // Split search into individual words to support multi-word search in English and Bengali
    const tokens = rawSearch.split(/\s+/).filter(Boolean);
    if (tokens.length === 1) {
      const term = `%${tokens[0]}%`;
      where += ' AND (sku = ? OR sku LIKE ? OR title LIKE ? OR description LIKE ?)';
      bindings.push(tokens[0], `${tokens[0]}%`, term, term);
    } else {
      // Multiple tokens: all tokens must match either title, description, or sku
      for (const t of tokens.slice(0, 5)) { // Cap at 5 tokens to protect query complexity
        const term = `%${t}%`;
        where += ' AND (title LIKE ? OR description LIKE ? OR sku LIKE ?)';
        bindings.push(term, term, term);
      }
    }
  }

  return { whereClause: where, bindings };
}

function resolveProductOrderClause(sortBy?: string): string {
  switch (sortBy) {
    case 'price-asc':
      return ' ORDER BY price ASC, created_at DESC, id DESC';
    case 'price-desc':
      return ' ORDER BY price DESC, created_at DESC, id DESC';
    case 'rating':
      return ' ORDER BY rating DESC, created_at DESC, id DESC';
    case 'featured':
      return ' ORDER BY featured DESC, created_at DESC, id DESC';
    case 'newest':
    default:
      return ' ORDER BY created_at DESC, id DESC';
  }
}

export async function getAllProducts(
  db: D1Database,
  filter?: ProductFilter
): Promise<Product[]> {
  const { whereClause, bindings } = buildProductWhereClause(filter);
  const orderClause = resolveProductOrderClause(filter?.sortBy);
  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(availableColumns, Boolean(filter?.includeBuyingPrice));

  let query = `SELECT ${columns} FROM products${whereClause}${orderClause}`;
  const queryBindings = [...bindings];

  if (filter?.limit && filter.limit > 0) {
    const safeLimit = Math.min(250, Math.max(1, filter.limit));
    const page = Math.max(1, filter.page || 1);
    const offset = (page - 1) * safeLimit;
    query += ' LIMIT ? OFFSET ?';
    queryBindings.push(safeLimit, offset);
  }

  const stmt = db.prepare(query);
  const bound = queryBindings.length > 0 ? stmt.bind(...queryBindings) : stmt;
  const result = await bound.all<ProductRow>();

  if (!result.results) return [];
  return result.results.map(rowToProduct);
}

export interface HomepageProductsOptions {
  perCategoryLimit?: number;
  featuredLimit?: number;
}

export interface HomepageProductsData {
  categoryProducts: Record<string, Product[]>;
  featuredProducts: Product[];
  uniqueProducts: Product[];
}

/**
 * Loads strictly up to 6 products per category for the homepage.
 * Primary path uses SQLite window function ROW_NUMBER() <= ? with bound parameter [limit].
 * Fallback path executes a correlated/safe subquery with LIMIT ? [limit] ensuring active, published, non-deleted visibility.
 */
export async function getHomepageCategoryProducts(
  db: D1Database,
  categoryIds: string[],
  limit = 6
): Promise<Record<string, Product[]>> {
  const boundedLimit = Math.min(24, Math.max(1, limit || 6));
  const categoryProducts: Record<string, Product[]> = {};
  categoryIds.forEach((catId) => {
    categoryProducts[catId] = [];
  });

  if (categoryIds.length === 0) {
    return categoryProducts;
  }

  const categoryFilterClause = `AND category_id IN (${categoryIds.map(() => '?').join(', ')})`;

  // Primary path: SQLite window function ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY CASE WHEN display_order IS NOT NULL AND display_order > 0 THEN display_order ELSE 99999 END ASC, created_at DESC)
  const windowSql = `
    WITH RankedProducts AS (
      SELECT 
        ${PUBLIC_PRODUCT_COLUMNS},
        ROW_NUMBER() OVER (
          PARTITION BY category_id 
          ORDER BY CASE WHEN display_order IS NOT NULL AND display_order > 0 THEN display_order ELSE 99999 END ASC, created_at DESC
        ) AS row_num
      FROM products
      WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
        ${categoryFilterClause}
    )
    SELECT ${PUBLIC_PRODUCT_COLUMNS} 
    FROM RankedProducts 
    WHERE row_num <= ?
  `;

  try {
    const stmt = db.prepare(windowSql).bind(...categoryIds, boundedLimit);
    const res = await stmt.all<ProductRow>();
    const rows = res?.results || [];
    for (const row of rows) {
      const prod = rowToProduct(row);
      if (!categoryProducts[prod.categoryId]) {
        categoryProducts[prod.categoryId] = [];
      }
      categoryProducts[prod.categoryId].push(prod);
    }
    return categoryProducts;
  } catch (err: any) {
    // Fallback subquery path: enforce identical LIMIT ? binding [boundedLimit] and active/published/non-deleted visibility filters
    const fallbackSql = `
      SELECT ${PUBLIC_PRODUCT_COLUMNS}
      FROM products p
      WHERE (p.status = 'active' OR p.status = 'published' OR p.status IS NULL OR p.status = '')
        AND p.category_id IN (${categoryIds.map(() => '?').join(', ')})
        AND p.id IN (
          SELECT sub.id
          FROM products sub
          WHERE sub.category_id = p.category_id
            AND (sub.status = 'active' OR sub.status = 'published' OR sub.status IS NULL OR sub.status = '')
          ORDER BY CASE WHEN sub.display_order IS NOT NULL AND sub.display_order > 0 THEN sub.display_order ELSE 99999 END ASC, sub.created_at DESC
          LIMIT ?
        )
      ORDER BY CASE WHEN p.display_order IS NOT NULL AND p.display_order > 0 THEN p.display_order ELSE 99999 END ASC, p.created_at DESC
    `;

    const fallbackStmt = db.prepare(fallbackSql).bind(...categoryIds, boundedLimit);
    const res = await fallbackStmt.all<ProductRow>();
    const rows = res?.results || [];
    for (const row of rows) {
      const prod = rowToProduct(row);
      if (!categoryProducts[prod.categoryId]) {
        categoryProducts[prod.categoryId] = [];
      }
      categoryProducts[prod.categoryId].push(prod);
    }
    return categoryProducts;
  }
}

/**
 * Loads strictly the products required for the homepage directly via SQL LIMITs and batching.
 * Eliminates loading the entire products table into memory and avoids N+1 database queries.
 * Selects only public storefront fields without exposing internal buying prices.
 */
export async function getHomepageProducts(
  db: D1Database,
  categoryIds: string[],
  options?: HomepageProductsOptions
): Promise<HomepageProductsData> {
  const perCategoryLimit = Math.min(24, Math.max(1, options?.perCategoryLimit || 6));
  const featuredLimit = Math.min(24, Math.max(1, options?.featuredLimit || 8));

  // 1. Prepare batch queries for D1 (1 round trip for all product queries)
  const statements: D1PreparedStatement[] = [];

  // Statement 0: Featured products (SQL WHERE + ORDER BY + LIMIT)
  const featuredSql = `
    SELECT ${PUBLIC_PRODUCT_COLUMNS} FROM products 
    WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
      AND (featured = 1 OR featured = 'true')
    ORDER BY CASE WHEN featured_sort_order IS NOT NULL AND featured_sort_order > 0 THEN featured_sort_order ELSE 99999 END ASC, created_at DESC 
    LIMIT ?
  `;
  statements.push(db.prepare(featuredSql).bind(featuredLimit));

  // Statement 1: Category products using SQLite window function ROW_NUMBER() <= ? (default limit 6)
  const categoryFilterClause = categoryIds.length > 0
    ? `AND category_id IN (${categoryIds.map(() => '?').join(', ')})`
    : '';

  const buildCategoryWindowSql = (orderClause: string) => `
    WITH RankedProducts AS (
      SELECT 
        ${PUBLIC_PRODUCT_COLUMNS},
        ROW_NUMBER() OVER (
          PARTITION BY category_id 
          ORDER BY ${orderClause}
        ) AS row_num
      FROM products
      WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
        ${categoryFilterClause}
    )
    SELECT ${PUBLIC_PRODUCT_COLUMNS} 
    FROM RankedProducts 
    WHERE row_num <= ?
  `;

  const primaryCategorySql = buildCategoryWindowSql(
    'CASE WHEN display_order IS NOT NULL AND display_order > 0 THEN display_order ELSE 99999 END ASC, created_at DESC'
  );
  const catStmt = db.prepare(primaryCategorySql);
  statements.push(categoryIds.length > 0 ? catStmt.bind(...categoryIds, perCategoryLimit) : catStmt.bind(perCategoryLimit));

  // Execute in 1 single D1 batch round trip (or concurrent fallback)
  let batchResults: any[];
  try {
    batchResults = typeof db.batch === 'function'
      ? await db.batch<ProductRow>(statements)
      : await Promise.all(statements.map((s) => s.all<ProductRow>()));
  } catch (err: any) {
    if (
      err?.message?.includes('display_order') ||
      err?.message?.includes('featured_sort_order') ||
      err?.message?.includes('size_prices_json') ||
      err?.message?.includes('no such column')
    ) {
      if (err?.message?.includes('size_prices_json') || err?.message?.includes('no such column')) {
        try {
          schemaHealingAttempted = false;
          cachedProductTableColumns = null;
          await ensureProductTableSchema(db);
        } catch {}
      }
      const fallbackFeaturedSql = `
        SELECT ${PUBLIC_PRODUCT_COLUMNS} FROM products 
        WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
          AND (featured = 1 OR featured = 'true')
        ORDER BY created_at DESC 
        LIMIT ?
      `;
      statements[0] = db.prepare(fallbackFeaturedSql).bind(featuredLimit);

      const fallbackCategorySql = buildCategoryWindowSql('created_at DESC');
      const fallbackCatStmt = db.prepare(fallbackCategorySql);
      statements[1] = categoryIds.length > 0 ? fallbackCatStmt.bind(...categoryIds, perCategoryLimit) : fallbackCatStmt.bind(perCategoryLimit);

      batchResults = typeof db.batch === 'function'
        ? await db.batch<ProductRow>(statements)
        : await Promise.all(statements.map((s) => s.all<ProductRow>()));
    } else {
      throw err;
    }
  }

  // Process featured products
  const featuredRows = batchResults[0]?.results || [];
  const featuredProducts = featuredRows.map(rowToProduct);

  // Process category products from the window function result
  const categoryRows = batchResults[1]?.results || [];
  const categoryProducts: Record<string, Product[]> = {};
  categoryIds.forEach((catId) => {
    categoryProducts[catId] = [];
  });

  const collectedMap = new Map<string, Product>();

  for (const row of categoryRows) {
    const prod = rowToProduct(row);
    if (!categoryProducts[prod.categoryId]) {
      categoryProducts[prod.categoryId] = [];
    }
    categoryProducts[prod.categoryId].push(prod);
    collectedMap.set(prod.id, prod);
  }

  // Also include featured products in uniqueProducts collection so quick view and details work seamlessly
  for (const p of featuredProducts) {
    if (!collectedMap.has(p.id)) {
      collectedMap.set(p.id, p);
    }
  }

  return {
    categoryProducts,
    featuredProducts,
    uniqueProducts: Array.from(collectedMap.values()),
  };
}

export async function getPaginatedProducts(
  db: D1Database,
  filter?: ProductFilter
): Promise<PaginatedProductsResult> {
  const { whereClause, bindings } = buildProductWhereClause(filter);
  const orderClause = resolveProductOrderClause(filter?.sortBy);
  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(availableColumns, Boolean(filter?.includeBuyingPrice));

  const isPrivileged = Boolean(filter?.includeBuyingPrice || filter?.includeInactive);
  const { page, limit: safeLimit, offset } = parseSafePagination(filter?.page, filter?.limit, {
    defaultLimit: filter?.category ? 12 : 24,
    maxLimit: isPrivileged ? 500 : 50,
  });

  // 1. Prepare COUNT statement
  const countQuery = `SELECT COUNT(*) as total FROM products${whereClause}`;
  const countStmt = db.prepare(countQuery);
  const boundCount = bindings.length > 0 ? countStmt.bind(...bindings) : countStmt;

  // 2. Prepare DATA statement
  const dataQuery = `SELECT ${columns} FROM products${whereClause}${orderClause} LIMIT ? OFFSET ?`;
  const dataStmt = db.prepare(dataQuery);
  const boundData = dataStmt.bind(...bindings, safeLimit, offset);

  // 3. Execute COUNT and DATA queries concurrently in a single batch round-trip
  let countRes: any;
  let dataRes: any;
  if (typeof db.batch === 'function') {
    const batchRes = await db.batch<any>([boundCount, boundData]);
    countRes = batchRes[0];
    dataRes = batchRes[1];
  } else {
    const [c, d] = await Promise.all([
      boundCount.first<{ total: number }>(),
      boundData.all<ProductRow>(),
    ]);
    countRes = { results: [c] };
    dataRes = d;
  }

  const total = Number(countRes?.results?.[0]?.total ?? countRes?.total ?? 0);
  const products = (dataRes?.results || []).map(rowToProduct);
  const totalPages = Math.ceil(total / safeLimit) || (total === 0 ? 0 : 1);
  const hasMore = page < totalPages;

  return {
    products,
    items: products,
    total,
    page,
    limit: safeLimit,
    totalPages,
    hasMore,
  };
}

/**
 * Deterministic category product pagination.
 * Applies SQL LIMIT ? OFFSET ? with tie-breaker:
 * ORDER BY display_order ASC, created_at DESC, id DESC
 * Returns standardized metadata: { items, total, page, totalPages, hasMore }
 */
export async function getCategoryProductsPaginated(
  db: D1Database,
  options: CategoryProductsPaginationOptions
): Promise<PaginatedCategoryProductsResult> {
  const rawCatId = (options?.categoryId || '').trim();
  if (!rawCatId) {
    return { items: [], total: 0, page: 1, limit: 12, totalPages: 0, hasMore: false };
  }

  const { page, limit, offset } = parseSafePagination(options?.page, options?.limit, {
    defaultLimit: 12,
    maxLimit: 50,
  });

  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(availableColumns, Boolean(options.includeBuyingPrice));

  const whereClause = `
    WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
      AND (category_id = ? OR category_id IN (SELECT id FROM categories WHERE slug = ?))
  `;

  // 1. Prepare COUNT statement
  const countQuery = `SELECT COUNT(*) as total FROM products ${whereClause}`;
  const countStmt = db.prepare(countQuery).bind(rawCatId, rawCatId);

  // 2. Prepare DATA statement with tie-breaker ordering: ORDER BY display_order ASC, created_at DESC, id DESC
  const buildDataQuery = (orderClause: string) => `
    SELECT ${columns} FROM products
    ${whereClause}
    ORDER BY ${orderClause}
    LIMIT ? OFFSET ?
  `;

  let dataStmt = db
    .prepare(buildDataQuery('CASE WHEN display_order IS NOT NULL AND display_order > 0 THEN display_order ELSE 99999 END ASC, created_at DESC, id DESC'))
    .bind(rawCatId, rawCatId, limit, offset);

  let countRes: any;
  let dataRes: any;

  try {
    if (typeof db.batch === 'function') {
      const batchRes = await db.batch<any>([countStmt, dataStmt]);
      countRes = batchRes[0];
      dataRes = batchRes[1];
    } else {
      const [c, d] = await Promise.all([
        countStmt.first<{ total: number }>(),
        dataStmt.all<ProductRow>(),
      ]);
      countRes = { results: [c] };
      dataRes = d;
    }
  } catch (err: any) {
    if (err?.message?.includes('display_order') || err?.message?.includes('no such column')) {
      dataStmt = db
        .prepare(buildDataQuery('created_at DESC, id DESC'))
        .bind(rawCatId, rawCatId, limit, offset);
      if (typeof db.batch === 'function') {
        const batchRes = await db.batch<any>([countStmt, dataStmt]);
        countRes = batchRes[0];
        dataRes = batchRes[1];
      } else {
        const [c, d] = await Promise.all([
          countStmt.first<{ total: number }>(),
          dataStmt.all<ProductRow>(),
        ]);
        countRes = { results: [c] };
        dataRes = d;
      }
    } else {
      throw err;
    }
  }

  const total = Number(countRes?.results?.[0]?.total ?? countRes?.total ?? 0);
  const totalPages = Math.ceil(total / limit) || 0;

  // Empty or out-of-range page check
  if (total === 0 || offset >= total) {
    return { items: [], total, page, limit, totalPages, hasMore: false };
  }

  const items = (dataRes?.results || []).map(rowToProduct);
  const hasMore = page < totalPages;

  return {
    items,
    total,
    page,
    limit,
    totalPages,
    hasMore,
  };
}

export async function getProductById(
  db: D1Database,
  id: string,
  options?: { includeBuyingPrice?: boolean; publicOnly?: boolean }
): Promise<Product | null> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(
    availableColumns,
    !options?.publicOnly && options?.includeBuyingPrice !== false
  );
  // Match either internal product ID or current SEO URL slug (exact or case-insensitive)
  let row = await db
    .prepare(`SELECT ${columns} FROM products WHERE id = ? OR LOWER(id) = LOWER(?) OR LOWER(slug) = LOWER(?) LIMIT 1`)
    .bind(cleanId, cleanId, cleanId)
    .first<ProductRow>();

  // If not found as current product or slug, resolve via historical slug in product_slug_history
  if (!row) {
    try {
      const pCols = columns
        .split(',')
        .map((col) => `p.${col.trim()}`)
        .join(', ');
      row = await db
        .prepare(`
          SELECT ${pCols}
          FROM product_slug_history psh
          JOIN products p ON psh.product_id = p.id
          WHERE psh.slug = ? OR LOWER(psh.slug) = LOWER(?)
          LIMIT 1
        `)
        .bind(cleanId, cleanId)
        .first<ProductRow>();
    } catch {
      // Historical lookup gracefully proceeds if table empty or query fails
    }
  }

  // Fallback: If still not found, check if cleanId matches normalized slugified title
  if (!row) {
    try {
      const lowerCleanId = cleanId.toLowerCase();
      const allRows = await db
        .prepare(`SELECT ${columns} FROM products WHERE status = 'active' OR status = 'published' LIMIT 150`)
        .all<ProductRow>();
      if (allRows?.results) {
        row = allRows.results.find((r) => {
          if (!r.title) return false;
          const slugified = r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          return slugified === lowerCleanId || r.title.toLowerCase() === lowerCleanId;
        }) || null;
      }
    } catch {
      // Graceful fallback
    }
  }

  return row ? rowToProduct(row) : null;
}

export async function getProductBySlug(
  db: D1Database,
  slug: string,
  options?: { includeBuyingPrice?: boolean; publicOnly?: boolean }
): Promise<Product | null> {
  return getProductById(db, slug, options);
}

/**
 * Persists an old slug into product_slug_history when an admin modifies a product slug.
 * Uses parameterized queries and prevents duplicate history entries.
 */
export async function recordProductSlugHistory(
  db: D1Database,
  productId: string,
  oldSlug: string
): Promise<void> {
  const cleanSlug = (oldSlug || '').trim();
  const cleanProdId = (productId || '').trim();
  if (!cleanSlug || !cleanProdId) return;

  await ensureProductTableSchema(db);

  // Security Hardening: Use CSPRNG randomUUID for collision-resistant slug history identifier
  const historyRand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const historyId = `psh-${Date.now()}-${historyRand}`;
  try {
    await db
      .prepare(`
        INSERT INTO product_slug_history (id, product_id, slug, created_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(slug) DO UPDATE SET product_id = excluded.product_id, created_at = CURRENT_TIMESTAMP
      `)
      .bind(historyId, cleanProdId, cleanSlug)
      .run();
  } catch {
    try {
      await db.prepare('DELETE FROM product_slug_history WHERE slug = ?').bind(cleanSlug).run();
      await db
        .prepare('INSERT INTO product_slug_history (id, product_id, slug, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)')
        .bind(historyId, cleanProdId, cleanSlug)
        .run();
    } catch (fallbackErr) {
      console.warn('[D1 recordProductSlugHistory Error]:', fallbackErr);
    }
  }
}

/**
 * Finds a product and its current canonical slug by an old historical slug.
 */
export async function findProductBySlugHistory(
  db: D1Database,
  slug: string,
  options?: { includeBuyingPrice?: boolean; publicOnly?: boolean }
): Promise<{ productId: string; currentSlug: string; product: Product } | null> {
  const cleanSlug = (slug || '').trim();
  if (!cleanSlug) return null;

  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(
    availableColumns,
    !options?.publicOnly && options?.includeBuyingPrice !== false
  );
  const pCols = columns
    .split(',')
    .map((col) => `p.${col.trim()}`)
    .join(', ');

  try {
    const row = await db
      .prepare(`
        SELECT ${pCols}
        FROM product_slug_history psh
        JOIN products p ON psh.product_id = p.id
        WHERE psh.slug = ?
        LIMIT 1
      `)
      .bind(cleanSlug)
      .first<ProductRow>();

    if (!row) return null;
    const prod = rowToProduct(row);
    return {
      productId: prod.id,
      currentSlug: prod.slug || prod.id,
      product: prod,
    };
  } catch {
    return null;
  }
}

/**
 * Ensures unique SEO slug generation in Cloudflare D1.
 * Appends deterministic numerical suffixes (-2, -3) only when a slug collision occurs.
 */
export async function ensureUniqueSlugInD1(
  db: D1Database,
  baseSlug: string,
  excludeProductId?: string
): Promise<string> {
  const cleanBase = (baseSlug || 'product').toLowerCase().trim();
  let candidate = cleanBase;
  let counter = 1;

  while (counter <= 100) {
    const existing = excludeProductId
      ? await db
          .prepare('SELECT id FROM products WHERE slug = ? AND id != ? LIMIT 1')
          .bind(candidate, excludeProductId)
          .first<{ id: string }>()
      : await db
          .prepare('SELECT id FROM products WHERE slug = ? LIMIT 1')
          .bind(candidate)
          .first<{ id: string }>();

    // Also check if candidate is claimed in product_slug_history by another product
    let existingHistory: { product_id: string } | null = null;
    if (!existing) {
      try {
        existingHistory = excludeProductId
          ? await db
              .prepare('SELECT product_id FROM product_slug_history WHERE slug = ? AND product_id != ? LIMIT 1')
              .bind(candidate, excludeProductId)
              .first<{ product_id: string }>()
          : await db
              .prepare('SELECT product_id FROM product_slug_history WHERE slug = ? LIMIT 1')
              .bind(candidate)
              .first<{ product_id: string }>();
      } catch {}
    }

    if (!existing && !existingHistory) {
      return candidate;
    }

    counter++;
    candidate = `${cleanBase}-${counter}`;
  }

  return `${cleanBase}-${Date.now().toString().slice(-4)}`;
}

/**
 * Batch-retrieves multiple products by ID in a single SQL query.
 * Eliminates N+1 database queries when verifying cart and checkout items.
 */
export async function getProductsByIds(
  db: D1Database,
  ids: string[],
  options?: { includeBuyingPrice?: boolean; publicOnly?: boolean }
): Promise<Product[]> {
  const uniqueIds = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  if (uniqueIds.length === 0) return [];
  const availableColumns = await ensureProductTableSchema(db);
  const columns = buildSelectProductColumns(
    availableColumns,
    !options?.publicOnly && options?.includeBuyingPrice !== false
  );
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const stmt = db.prepare(`SELECT ${columns} FROM products WHERE id IN (${placeholders})`).bind(...uniqueIds);
  const result = await stmt.all<ProductRow>();
  return (result.results || []).map(rowToProduct);
}

export async function insertProduct(db: D1Database, input: any): Promise<Product> {
  const id = input.id || `prod-${Date.now()}`;

  // Check if product already exists to preserve stable records
  const existing = await db.prepare('SELECT id FROM products WHERE id = ?').bind(id).first();
  if (existing) {
    return updateProductInD1(db, id, input);
  }

  // Ensure table schema has required columns (self-heals missing video_url / buying_price / featured_sort_order)
  const availableColumns = await ensureProductTableSchema(db);

  const title = (input.title || input.name || 'Untitled Product').trim();
  const price = Math.max(0, Number(input.price) || 0);
  const originalPrice = input.originalPrice != null && !isNaN(Number(input.originalPrice))
    ? Math.max(0, Number(input.originalPrice))
    : (input.oldPrice != null && !isNaN(Number(input.oldPrice)) ? Math.max(0, Number(input.oldPrice)) : 0);
  // Root cause remediation: Check both camelCase buyingPrice and snake_case buying_price
  const rawInputBuyingPrice = input.buyingPrice !== undefined && input.buyingPrice !== null
    ? input.buyingPrice
    : ((input as any).buying_price !== undefined && (input as any).buying_price !== null ? (input as any).buying_price : null);
  const buyingPrice = rawInputBuyingPrice !== null && !isNaN(Number(rawInputBuyingPrice))
    ? Math.max(0, Number(rawInputBuyingPrice))
    : 0;
  const categoryId = (typeof input.categoryId === 'string' && input.categoryId.trim())
    || (typeof input.category === 'string' && input.category.trim())
    || 'cat-mens-accessories';
  const description = typeof input.description === 'string' ? input.description : '';
  const imageUrl = (typeof input.imageUrl === 'string' && input.imageUrl.trim())
    || (Array.isArray(input.images) && typeof input.images[0] === 'string' && input.images[0].trim())
    || '';
  const images = Array.isArray(input.images) && input.images.length > 0
    ? input.images.filter((img: any) => typeof img === 'string' && img.trim().length > 0)
    : (imageUrl ? [imageUrl] : []);
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
  const featured = input.featured ? 1 : 0;
  const featuredSortOrder = input.featuredSortOrder != null && !isNaN(Number(input.featuredSortOrder))
    ? Math.max(0, Math.floor(Number(input.featuredSortOrder)))
    : 0;
  const displayOrder = input.displayOrder != null && !isNaN(Number(input.displayOrder))
    ? Math.max(0, Math.floor(Number(input.displayOrder)))
    : (input.display_order != null && !isNaN(Number(input.display_order))
        ? Math.max(0, Math.floor(Number(input.display_order)))
        : 0);
  // Ratings and reviewsCount are strictly derived from approved reviews (no fake counts or manual overrides)
  const rating = 5.0;
  const reviewsCount = 0;
  const specs = Array.isArray(input.specs) ? input.specs : [];
  const sizes = Array.isArray(input.sizes) ? input.sizes : [];
  const sizePrices = normalizeSizePrices(input.sizePrices ?? (input as any).size_prices, sizes);
  const colors = Array.isArray(input.colors) ? input.colors : [];
  const sku = (typeof input.sku === 'string' && input.sku.trim()) || null;
  const videoUrl = (typeof input.videoUrl === 'string' && input.videoUrl.trim())
    || (typeof input.youtubeUrl === 'string' && input.youtubeUrl.trim())
    || null;
  const status = typeof input.status === 'string' && input.status.trim() ? input.status.trim() : 'active';
  const createdAt = (typeof input.createdAt === 'string' && input.createdAt.trim()) || new Date().toISOString();

  // Automatic SEO slug generation with uniqueness guarantee
  const initialSlug = (typeof input.slug === 'string' && input.slug.trim())
    ? generateProductSlug(input.slug)
    : generateProductSlug(title);
  const finalSlug = await ensureUniqueSlugInD1(db, initialSlug || id);

  // Dynamically assemble only the columns that actually exist in the products table!
  const candidateFields: { col: string; val: any }[] = [
    { col: 'id', val: id },
    { col: 'slug', val: finalSlug },
    { col: 'title', val: title },
    { col: 'price', val: price },
    { col: 'original_price', val: originalPrice },
    { col: 'buying_price', val: buyingPrice },
    { col: 'category_id', val: categoryId },
    { col: 'description', val: description },
    { col: 'image_url', val: imageUrl },
    { col: 'images_json', val: JSON.stringify(images) },
    { col: 'stock', val: stock },
    { col: 'featured', val: featured },
    { col: 'featured_sort_order', val: featuredSortOrder },
    { col: 'display_order', val: displayOrder },
    { col: 'rating', val: rating },
    { col: 'reviews_count', val: reviewsCount },
    { col: 'specs_json', val: JSON.stringify(specs) },
    { col: 'sizes_json', val: JSON.stringify(sizes) },
    { col: 'size_prices_json', val: Object.keys(sizePrices).length > 0 ? JSON.stringify(sizePrices) : null },
    { col: 'colors_json', val: JSON.stringify(colors) },
    { col: 'sku', val: sku },
    { col: 'video_url', val: videoUrl },
    { col: 'status', val: status },
    { col: 'created_at', val: createdAt },
  ];

  const activeFields = candidateFields.filter((f) => availableColumns.has(f.col));
  const colNames = [...activeFields.map((f) => f.col), 'updated_at'].join(', ');
  const placeholders = [...activeFields.map(() => '?'), 'CURRENT_TIMESTAMP'].join(', ');
  const bindings = activeFields.map((f) => f.val);

  try {
    await db
      .prepare(`INSERT INTO products (${colNames}) VALUES (${placeholders})`)
      .bind(...bindings)
      .run();
  } catch (insertErr: any) {
    console.error('[D1 insertProduct Error]:', insertErr);
    throw new Error(`D1 INSERT INTO products failed: ${insertErr?.message || insertErr}`);
  }

  const created = await getProductById(db, id, { includeBuyingPrice: true });
  if (!created) throw new Error('Failed to retrieve newly created product from D1');
  return created;
}

export async function updateProductInD1(
  db: D1Database,
  id: string,
  updates: Partial<Product>
): Promise<Product> {
  const existing = await getProductById(db, id, { includeBuyingPrice: true });
  if (!existing) {
    throw new Error('Product not found.');
  }

  const availableColumns = await ensureProductTableSchema(db);

  const title = updates.title !== undefined ? updates.title.trim() : existing.title;
  const price = updates.price !== undefined ? Math.max(0, Number(updates.price)) : existing.price;
  const originalPrice = updates.originalPrice !== undefined ? Math.max(0, Number(updates.originalPrice)) : (existing.originalPrice ?? 0);
  // Root cause remediation: Support both camelCase updates.buyingPrice and snake_case updates.buying_price
  const rawUpdateBuyingPrice = updates.buyingPrice !== undefined && updates.buyingPrice !== null
    ? updates.buyingPrice
    : ((updates as any).buying_price !== undefined && (updates as any).buying_price !== null ? (updates as any).buying_price : undefined);
  const buyingPrice = rawUpdateBuyingPrice !== undefined && !isNaN(Number(rawUpdateBuyingPrice))
    ? Math.max(0, Number(rawUpdateBuyingPrice))
    : (existing.buyingPrice ?? (existing as any).buying_price ?? 0);
  const categoryId = updates.categoryId !== undefined ? updates.categoryId : existing.categoryId;
  const description = updates.description !== undefined ? updates.description : existing.description;
  const imageUrl = updates.imageUrl !== undefined ? updates.imageUrl : existing.imageUrl;
  const images = updates.images !== undefined ? updates.images : existing.images;
  const stock = updates.stock !== undefined ? Math.max(0, Math.floor(Number(updates.stock))) : existing.stock;
  const featured = updates.featured !== undefined ? (updates.featured ? 1 : 0) : (existing.featured ? 1 : 0);
  // Ratings and reviewsCount are strictly derived from approved reviews (preserve existing without manual overrides)
  const rating = existing.rating ?? 5.0;
  const reviewsCount = existing.reviewsCount ?? 0;
  const specs = updates.specs !== undefined ? updates.specs : existing.specs;
  const sizes = updates.sizes !== undefined ? updates.sizes : existing.sizes;
  const rawUpdateSizePrices = updates.sizePrices !== undefined
    ? updates.sizePrices
    : ((updates as any).size_prices !== undefined ? (updates as any).size_prices : existing.sizePrices);
  const sizePrices = normalizeSizePrices(rawUpdateSizePrices, sizes);
  const colors = updates.colors !== undefined ? updates.colors : existing.colors;
  const sku = updates.sku !== undefined ? updates.sku : (existing.sku || null);
  const videoUrl = updates.videoUrl !== undefined ? (updates.videoUrl || null) : (existing.videoUrl || null);
  const status = updates.status !== undefined ? updates.status : (existing.status || 'active');
  const featuredSortOrder = updates.featuredSortOrder !== undefined
    ? Math.max(0, Math.floor(Number(updates.featuredSortOrder)))
    : (existing.featuredSortOrder ?? 0);
  const displayOrder = updates.displayOrder !== undefined
    ? Math.max(0, Math.floor(Number(updates.displayOrder)))
    : ((updates as any).display_order !== undefined
        ? Math.max(0, Math.floor(Number((updates as any).display_order)))
        : (existing.displayOrder ?? (existing as any).display_order ?? 0));

  // Slug stability rule: Preserve existing slug unless explicitly edited or missing
  let resolvedSlug = existing.slug;
  let slugChanged = false;
  if (updates.slug !== undefined && typeof updates.slug === 'string' && updates.slug.trim()) {
    const requestedSlug = generateProductSlug(updates.slug);
    if (requestedSlug && requestedSlug !== existing.slug) {
      resolvedSlug = await ensureUniqueSlugInD1(db, requestedSlug, id);
      if (resolvedSlug !== existing.slug) {
        slugChanged = true;
      }
    }
  } else if (!resolvedSlug) {
    const autoSlug = generateProductSlug(title || existing.title);
    resolvedSlug = await ensureUniqueSlugInD1(db, autoSlug || id, id);
    if (existing.slug && resolvedSlug !== existing.slug) {
      slugChanged = true;
    }
  }

  const candidateUpdates: { col: string; val: any }[] = [
    { col: 'slug', val: resolvedSlug },
    { col: 'title', val: title },
    { col: 'price', val: price },
    { col: 'original_price', val: originalPrice },
    { col: 'buying_price', val: buyingPrice },
    { col: 'category_id', val: categoryId },
    { col: 'description', val: description },
    { col: 'image_url', val: imageUrl },
    { col: 'images_json', val: JSON.stringify(images) },
    { col: 'stock', val: stock },
    { col: 'featured', val: featured },
    { col: 'featured_sort_order', val: featuredSortOrder },
    { col: 'display_order', val: displayOrder },
    { col: 'rating', val: rating },
    { col: 'reviews_count', val: reviewsCount },
    { col: 'specs_json', val: JSON.stringify(specs) },
    { col: 'sizes_json', val: JSON.stringify(sizes) },
    { col: 'size_prices_json', val: Object.keys(sizePrices).length > 0 ? JSON.stringify(sizePrices) : null },
    { col: 'colors_json', val: JSON.stringify(colors) },
    { col: 'sku', val: sku },
    { col: 'video_url', val: videoUrl },
    { col: 'status', val: status },
  ];

  const activeUpdates = candidateUpdates.filter((u) => availableColumns.has(u.col));
  const setClauses = [...activeUpdates.map((u) => `${u.col} = ?`), 'updated_at = CURRENT_TIMESTAMP'].join(', ');
  const bindings = [...activeUpdates.map((u) => u.val), existing.id];

  try {
    await db
      .prepare(`UPDATE products SET ${setClauses} WHERE id = ?`)
      .bind(...bindings)
      .run();
  } catch (err: any) {
    console.error('[D1 updateProductInD1 Error]:', err);
    throw new Error(`D1 UPDATE products failed: ${err?.message || err}`);
  }

  // Preserve previous slug in slug history for seamless 301 redirects
  if (slugChanged && existing.slug && existing.slug.trim() && resolvedSlug && resolvedSlug !== existing.slug) {
    try {
      await recordProductSlugHistory(db, existing.id, existing.slug.trim());
      // Delete resolvedSlug from history if it previously existed to prevent loops
      await db.prepare('DELETE FROM product_slug_history WHERE slug = ?').bind(resolvedSlug).run();
    } catch (histErr) {
      console.warn('[D1 updateProductInD1 Notice]: Could not record slug history:', histErr);
    }
  }

  const updated = await getProductById(db, existing.id, { includeBuyingPrice: true });
  if (!updated) throw new Error('Failed to retrieve updated product');
  return updated;
}

/**
 * Sets product featured status and optional deterministic display order in Cloudflare D1.
 * Authoritative, minimal update that strictly preserves the original category and all other attributes.
 */
export async function setProductFeaturedInD1(
  db: D1Database,
  id: string,
  isFeatured: boolean,
  featuredSortOrder?: number
): Promise<Product> {
  const existing = await getProductById(db, id);
  if (!existing) {
    throw new Error('Product not found.');
  }

  const sortOrder = featuredSortOrder !== undefined
    ? Math.max(0, Number(featuredSortOrder))
    : (existing.featuredSortOrder ?? 0);

  const featuredVal = isFeatured ? 1 : 0;

  try {
    await db
      .prepare(`
        UPDATE products SET
          featured = ?,
          featured_sort_order = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(featuredVal, sortOrder, id)
      .run();
  } catch (err: any) {
    if (err?.message?.includes('featured_sort_order') || err?.message?.includes('no such column')) {
      await db
        .prepare(`
          UPDATE products SET
            featured = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `)
        .bind(featuredVal, id)
        .run();
    } else {
      throw err;
    }
  }

  const updated = await getProductById(db, id);
  if (!updated) throw new Error('Failed to retrieve updated product');
  return updated;
}

/**
 * Updates the display order sequence of products within a specific category in Cloudflare D1.
 * Allows custom homepage & category sequence management.
 */
export async function updateCategoryProductsDisplayOrder(
  db: D1Database,
  categoryId: string,
  productOrders: Array<{ id: string; displayOrder: number }>
): Promise<Product[]> {
  await ensureProductTableSchema(db);

  if (!categoryId || !Array.isArray(productOrders) || productOrders.length === 0) {
    return [];
  }

  const statements: D1PreparedStatement[] = [];
  for (const item of productOrders) {
    if (!item?.id) continue;
    const order = Math.max(0, Math.floor(Number(item.displayOrder) || 0));
    statements.push(
      db
        .prepare('UPDATE products SET display_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND category_id = ?')
        .bind(order, item.id, categoryId)
    );
  }

  if (statements.length > 0) {
    if (typeof db.batch === 'function') {
      await db.batch(statements);
    } else {
      await Promise.all(statements.map((stmt) => stmt.run()));
    }
  }

  // Return the newly ordered products for this category
  const updatedStmt = db.prepare(
    `SELECT ${ADMIN_PRODUCT_COLUMNS} FROM products WHERE category_id = ? ORDER BY CASE WHEN display_order IS NOT NULL AND display_order > 0 THEN display_order ELSE 99999 END ASC, created_at DESC`
  ).bind(categoryId);
  const res = await updatedStmt.all<ProductRow>();
  return (res?.results || []).map(rowToProduct);
}

export async function deleteProductFromD1(db: D1Database, id: string): Promise<boolean> {
  // Use atomic D1 batch to delete product, historical slugs, and associated reviews in a single round-trip
  const batchRes = await db.batch([
    db.prepare('DELETE FROM reviews WHERE product_id = ?').bind(id),
    db.prepare('DELETE FROM product_slug_history WHERE product_id = ?').bind(id),
    db.prepare('DELETE FROM products WHERE id = ?').bind(id),
  ]);
  const deleteRes = batchRes[2];
  if (!deleteRes.success) {
    console.error('Failed to delete product from database:', deleteRes.error);
    throw new Error('Failed to delete product.');
  }
  return true;
}

// ==============================================================
// 2. CATEGORIES DATABASE OPERATIONS
// ==============================================================

export function rowToCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    iconName: row.icon_name || undefined,
    description: row.description || '',
  };
}

export async function getAllCategories(db: D1Database): Promise<Category[]> {
  const result = await db.prepare(`SELECT ${CATEGORY_COLUMNS} FROM categories ORDER BY name ASC`).all<CategoryRow>();
  return (result.results || []).map(rowToCategory);
}

export async function getCategoryById(db: D1Database, idOrSlug: string): Promise<Category | null> {
  const query = `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE id = ? OR slug = ? OR LOWER(slug) = LOWER(?) LIMIT 1`;
  const row = await db.prepare(query).bind(idOrSlug, idOrSlug, idOrSlug).first<CategoryRow>();
  return row ? rowToCategory(row) : null;
}

export async function insertCategory(db: D1Database, input: any): Promise<Category> {
  const id = input.id || `cat-${Date.now()}`;

  const existing = await db.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
  if (existing) {
    return updateCategoryInD1(db, id, input);
  }

  const name = (input.name || 'Untitled Category').trim();
  const slug = (input.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim();
  const iconName = input.iconName || null;
  const description = input.description || '';
  const createdAt = input.createdAt || new Date().toISOString();

  await db
    .prepare(`
      INSERT INTO categories (id, name, slug, icon_name, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `)
    .bind(id, name, slug, iconName, description, createdAt)
    .run();

  const created = await getCategoryById(db, id);
  if (!created) throw new Error('Failed to retrieve inserted category');
  return created;
}

export async function updateCategoryInD1(db: D1Database, id: string, updates: Partial<Category>): Promise<Category> {
  const existing = await getCategoryById(db, id);
  if (!existing) throw new Error('Category not found.');

  const name = updates.name !== undefined ? updates.name.trim() : existing.name;
  const slug = updates.slug !== undefined ? updates.slug.trim() : existing.slug;
  const iconName = updates.iconName !== undefined ? updates.iconName : existing.iconName;
  const description = updates.description !== undefined ? updates.description : existing.description;

  await db
    .prepare(`
      UPDATE categories SET
        name = ?,
        slug = ?,
        icon_name = ?,
        description = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .bind(name, slug, iconName || null, description || null, id)
    .run();

  const updated = await getCategoryById(db, id);
  if (!updated) throw new Error('Failed to retrieve updated category');
  return updated;
}

export async function deleteCategoryFromD1(db: D1Database, idOrSlug: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM categories WHERE id = ? OR slug = ?').bind(idOrSlug, idOrSlug).run();
  if (!res.success) {
    console.error('Failed to delete category from database:', res.error);
    throw new Error('Failed to delete category.');
  }
  return true;
}

// ==============================================================
// 3. SLIDERS / HERO BANNERS DATABASE OPERATIONS
// ==============================================================

let cachedSliderTableColumns: Set<string> | null = null;
let sliderSchemaHealingAttempted = false;

export async function getSliderTableColumns(db: D1Database): Promise<Set<string>> {
  if (cachedSliderTableColumns) return cachedSliderTableColumns;
  try {
    const res = await db.prepare("PRAGMA table_info('sliders')").all<{ name: string }>();
    if (res.results && res.results.length > 0) {
      cachedSliderTableColumns = new Set(res.results.map((r) => r.name.toLowerCase()));
      return cachedSliderTableColumns;
    }
  } catch (err: any) {
    console.warn('[D1] Could not query pragma_table_info for sliders:', err);
  }
  return new Set([
    'id', 'title', 'headline', 'subtext', 'tag', 'discount_badge',
    'category_id', 'image_url', 'accent_gradient', 'button_text', 'sort_order', 'is_active'
  ]);
}

export async function ensureSliderTableSchema(db: D1Database): Promise<Set<string>> {
  let columns = await getSliderTableColumns(db);
  if (!sliderSchemaHealingAttempted) {
    sliderSchemaHealingAttempted = true;
    if (!columns.has('is_active')) {
      try {
        await db.prepare('ALTER TABLE sliders ADD COLUMN is_active INTEGER DEFAULT 1').run();
        cachedSliderTableColumns = null;
        columns = await getSliderTableColumns(db);
        console.log('[D1] Self-healed: added missing is_active column to sliders table.');
      } catch (err: any) {
        console.warn('[D1] is_active column addition notice:', err?.message || err);
      }
    }
  }
  return columns;
}

export function rowToSlider(row: SliderRow): CarouselSlide {
  return {
    id: row.id,
    title: row.title,
    headline: row.headline,
    subtext: row.subtext || '',
    tag: row.tag || '',
    discountBadge: row.discount_badge || '',
    categoryId: row.category_id || '',
    imageUrl: row.image_url,
    accentGradient: row.accent_gradient || undefined,
    buttonText: row.button_text || undefined,
    sort_order: row.sort_order != null ? Number(row.sort_order) : 0,
    sortOrder: row.sort_order != null ? Number(row.sort_order) : 0,
    isActive: row.is_active != null ? Boolean(row.is_active) : true,
  };
}

export async function getAllSliders(db: D1Database): Promise<CarouselSlide[]> {
  const cols = await ensureSliderTableSchema(db);
  const selectCols = cols.has('is_active')
    ? `${SLIDER_COLUMNS}, is_active`
    : SLIDER_COLUMNS;
  const result = await db.prepare(`SELECT ${selectCols} FROM sliders ORDER BY sort_order ASC, created_at ASC`).all<SliderRow>();
  return (result.results || []).map(rowToSlider);
}

export async function getSliderById(db: D1Database, id: string): Promise<CarouselSlide | null> {
  const cols = await ensureSliderTableSchema(db);
  const selectCols = cols.has('is_active')
    ? `${SLIDER_COLUMNS}, is_active`
    : SLIDER_COLUMNS;
  const row = await db.prepare(`SELECT ${selectCols} FROM sliders WHERE id = ? LIMIT 1`).bind(id).first<SliderRow>();
  return row ? rowToSlider(row) : null;
}

export async function insertSlider(db: D1Database, input: any): Promise<CarouselSlide> {
  const id = input.id || `slide-${Date.now()}`;

  const existing = await db.prepare('SELECT id FROM sliders WHERE id = ?').bind(id).first();
  if (existing) {
    return updateSliderInD1(db, id, input);
  }

  const cols = await ensureSliderTableSchema(db);

  // If sortOrder is not provided or <= 0, place new slide at the end (max sort_order + 1)
  let sortOrder = input.sortOrder != null || input.sort_order != null
    ? Number(input.sortOrder ?? input.sort_order)
    : 0;
  if (!sortOrder || sortOrder <= 0) {
    try {
      const maxRow = await db.prepare('SELECT MAX(sort_order) as max_order FROM sliders').first<{ max_order: number | null }>();
      sortOrder = (maxRow?.max_order ?? 0) + 1;
    } catch {
      sortOrder = 1;
    }
  }

  const title = (input.title || '').trim();
  const headline = (input.headline || '').trim();
  const subtext = input.subtext || '';
  const tag = input.tag || '';
  const discountBadge = input.discountBadge || '';
  const categoryId = input.categoryId || '';
  const imageUrl = input.imageUrl || '';
  const accentGradient = input.accentGradient || '';
  const buttonText = input.buttonText || 'Shop Now';
  const isActive = input.isActive !== undefined ? (input.isActive ? 1 : 0) : (input.is_active !== undefined ? (Number(input.is_active) ? 1 : 0) : 1);

  if (cols.has('is_active')) {
    await db
      .prepare(`
        INSERT INTO sliders (
          id, title, headline, subtext, tag, discount_badge, category_id,
          image_url, accent_gradient, button_text, sort_order, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `)
      .bind(
        id,
        title,
        headline,
        subtext,
        tag,
        discountBadge,
        categoryId,
        imageUrl,
        accentGradient,
        buttonText,
        sortOrder,
        isActive
      )
      .run();
  } else {
    await db
      .prepare(`
        INSERT INTO sliders (
          id, title, headline, subtext, tag, discount_badge, category_id,
          image_url, accent_gradient, button_text, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `)
      .bind(
        id,
        title,
        headline,
        subtext,
        tag,
        discountBadge,
        categoryId,
        imageUrl,
        accentGradient,
        buttonText,
        sortOrder
      )
      .run();
  }

  const row = await getSliderById(db, id);
  if (!row) throw new Error('Failed to retrieve inserted slider');
  return row;
}

export async function updateSliderInD1(db: D1Database, id: string, updates: Partial<CarouselSlide> & { sort_order?: number; sortOrder?: number; isActive?: boolean; is_active?: number }): Promise<CarouselSlide> {
  const existing = await getSliderById(db, id);
  if (!existing) throw new Error('Slider not found.');

  const cols = await ensureSliderTableSchema(db);

  const title = updates.title ?? existing.title;
  const headline = updates.headline ?? existing.headline;
  const subtext = updates.subtext ?? existing.subtext;
  const tag = updates.tag ?? existing.tag;
  const discountBadge = updates.discountBadge ?? existing.discountBadge;
  const categoryId = updates.categoryId ?? existing.categoryId;
  const imageUrl = updates.imageUrl ?? existing.imageUrl;
  const accentGradient = updates.accentGradient ?? existing.accentGradient;
  const buttonText = updates.buttonText ?? existing.buttonText;
  const sortOrder = updates.sort_order ?? updates.sortOrder ?? existing.sort_order ?? 0;
  
  const isActive = updates.isActive !== undefined 
    ? (updates.isActive ? 1 : 0) 
    : (updates.is_active !== undefined ? (Number(updates.is_active) ? 1 : 0) : (existing.isActive !== false ? 1 : 0));

  if (cols.has('is_active')) {
    await db
      .prepare(`
        UPDATE sliders SET
          title = ?,
          headline = ?,
          subtext = ?,
          tag = ?,
          discount_badge = ?,
          category_id = ?,
          image_url = ?,
          accent_gradient = ?,
          button_text = ?,
          sort_order = ?,
          is_active = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(
        title,
        headline,
        subtext,
        tag,
        discountBadge,
        categoryId,
        imageUrl,
        accentGradient || null,
        buttonText || null,
        sortOrder,
        isActive,
        id
      )
      .run();
  } else {
    await db
      .prepare(`
        UPDATE sliders SET
          title = ?,
          headline = ?,
          subtext = ?,
          tag = ?,
          discount_badge = ?,
          category_id = ?,
          image_url = ?,
          accent_gradient = ?,
          button_text = ?,
          sort_order = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(
        title,
        headline,
        subtext,
        tag,
        discountBadge,
        categoryId,
        imageUrl,
        accentGradient || null,
        buttonText || null,
        sortOrder,
        id
      )
      .run();
  }

  const row = await getSliderById(db, id);
  if (!row) throw new Error('Failed to retrieve updated slider');
  return row;
}

export async function reorderSlidersInD1(
  db: D1Database,
  orderedItems: Array<{ id: string; sort_order?: number; sortOrder?: number } | string>
): Promise<CarouselSlide[]> {
  if (!Array.isArray(orderedItems) || orderedItems.length === 0) {
    throw new Error('Invalid order payload: non-empty array expected');
  }

  // Extract and validate unique slide IDs
  const rawIds = orderedItems.map((item) => (typeof item === 'string' ? item : item.id)).filter(Boolean);
  const uniqueIds = Array.from(new Set(rawIds));
  if (uniqueIds.length !== orderedItems.length) {
    throw new Error('Duplicate slide IDs detected in ordering request');
  }

  // Fetch all current sliders from DB to verify IDs exist
  const currentSliders = await getAllSliders(db);
  const currentMap = new Map(currentSliders.map((s) => [s.id, s]));

  for (const id of uniqueIds) {
    if (!currentMap.has(id)) {
      throw new Error(`Slide not found with ID: ${id}`);
    }
  }

  // Normalize sequential order 1, 2, 3, ... N
  const statements: D1PreparedStatement[] = [];
  uniqueIds.forEach((id, index) => {
    const normalizedSortOrder = index + 1;
    statements.push(
      db.prepare('UPDATE sliders SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(normalizedSortOrder, id)
    );
  });

  // Handle any slides in DB that weren't included in the request: place them after normalized (N + 1, N + 2...)
  let nextOrder = uniqueIds.length + 1;
  for (const slide of currentSliders) {
    if (!uniqueIds.includes(slide.id)) {
      statements.push(
        db.prepare('UPDATE sliders SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(nextOrder++, slide.id)
      );
    }
  }

  if (statements.length > 0) {
    if (typeof db.batch === 'function') {
      await db.batch(statements);
    } else {
      await Promise.all(statements.map((s) => s.run()));
    }
  }

  return getAllSliders(db);
}

export async function deleteSliderFromD1(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM sliders WHERE id = ?').bind(id).run();
  if (!res.success) return false;

  // Normalize remaining slides' sort_order: 1, 2, 3...
  try {
    const remaining = await getAllSliders(db);
    if (remaining.length > 0 && typeof db.batch === 'function') {
      const reindexStatements = remaining.map((s, idx) =>
        db.prepare('UPDATE sliders SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(idx + 1, s.id)
      );
      await db.batch(reindexStatements);
    }
  } catch (err: any) {
    console.warn('[D1] deleteSlider reindexing notice:', err?.message || err);
  }

  return true;
}

// ==============================================================
// 4. STORE SETTINGS DATABASE OPERATIONS (SAFE CONTROLLED MERGING & D1 VERIFICATION)
// ==============================================================

/**
 * Controlled deep merge helper for StoreSettings:
 * Merges intentionally supplied updates without obliterating existing nested fields.
 */
export function controlledMergeSettings(current: StoreSettings, updates: Partial<StoreSettings>): StoreSettings {
  const merged: StoreSettings = {
    ...current,
    ...updates,
  };

  // Synchronize Top Bar Announcement Text
  if (updates.topBarAnnouncementText !== undefined) {
    merged.topBarAnnouncementText = updates.topBarAnnouncementText;
    merged.announcementText = updates.topBarAnnouncementText;
  } else if (updates.announcementText !== undefined) {
    merged.announcementText = updates.announcementText;
    merged.topBarAnnouncementText = updates.announcementText;
  }

  // Controlled deep merge for dbblBank:
  if (updates.dbblBank !== undefined) {
    merged.dbblBank = {
      ...(current.dbblBank || {
        bankName: '',
        accountHolderName: '',
        accountNumber: '',
        branchName: '',
        routingNumber: '',
        qrCodeUrl: '',
        instructions: '',
      }),
      ...updates.dbblBank,
    };
  }

  // Controlled deep merge for footer:
  if (updates.footer !== undefined) {
    merged.footer = {
      ...(current.footer || {}),
      ...updates.footer,
    };
    if (Array.isArray(updates.footer.courierPartners)) {
      merged.footer.courierPartners = [...updates.footer.courierPartners];
    }
    if (Array.isArray(updates.footer.acceptedPayments)) {
      merged.footer.acceptedPayments = [...updates.footer.acceptedPayments];
    }
  }

  // Controlled merge for blockedPhoneNumbers array:
  if (updates.blockedPhoneNumbers !== undefined) {
    merged.blockedPhoneNumbers = Array.isArray(updates.blockedPhoneNumbers)
      ? [...updates.blockedPhoneNumbers]
      : [];
  }

  // Controlled merge for courierWebhooks array (preserve stored secrets if client submits masked asterisks):
  if (updates.courierWebhooks !== undefined) {
    if (Array.isArray(updates.courierWebhooks)) {
      const existingMap = new Map<string, string>();
      if (Array.isArray(current.courierWebhooks)) {
        for (const w of current.courierWebhooks) {
          if (w.id && w.secret) {
            existingMap.set(w.id, w.secret);
          }
        }
      }
      merged.courierWebhooks = updates.courierWebhooks.map((w: any) => {
        let secret = w.secret;
        if (secret === '••••••••' || (typeof secret === 'string' && secret.startsWith('****')) || (secret === undefined && w.hasSecret)) {
          secret = existingMap.get(w.id) || undefined;
        }
        return {
          ...w,
          secret: secret ? String(secret).trim() : undefined,
        };
      });
    } else {
      merged.courierWebhooks = [];
    }
  }

  // Approved public address enforcement
  const isOutdatedAddress = (addr?: any): boolean => {
    if (typeof addr !== 'string') return false;
    const lower = addr.toLowerCase();
    return lower.includes('house 14') || (lower.includes('sector 7') && lower.includes('uttara'));
  };
  if (merged.footer && isOutdatedAddress(merged.footer.officeAddress)) {
    merged.footer.officeAddress = 'Uttara, Dhaka 1230';
  }
  if (isOutdatedAddress(merged.address)) {
    merged.address = 'Uttara, Dhaka 1230';
  }

  // Security constraint: Production courier API credentials must never be persisted into D1 store_settings
  delete (merged as any).steadfastApiKey;
  delete (merged as any).steadfastSecretKey;

  return merged;
}

export interface LegacyCourierCredentialsReport {
  hasLegacyCredentials: boolean;
  hasLegacyApiKey: boolean;
  hasLegacySecretKey: boolean;
  legacyApiKeyMasked?: string;
  legacySecretKeyMasked?: string;
}

/**
 * Detects whether legacy plaintext courier credentials exist in D1 store_settings table.
 * Does NOT return plaintext secrets. Used to advise administrators on migration to Worker Secrets.
 */
export async function detectLegacyD1CourierCredentials(db: D1Database): Promise<LegacyCourierCredentialsReport> {
  try {
    const row = await db
      .prepare('SELECT settings_json FROM store_settings WHERE id = "default" LIMIT 1')
      .first<StoreSettingsRow>();
    if (!row || !row.settings_json) {
      return { hasLegacyCredentials: false, hasLegacyApiKey: false, hasLegacySecretKey: false };
    }
    const parsed = JSON.parse(row.settings_json);
    const hasKey = typeof parsed.steadfastApiKey === 'string' && parsed.steadfastApiKey.trim().length > 0 && !parsed.steadfastApiKey.startsWith('••');
    const hasSecret = typeof parsed.steadfastSecretKey === 'string' && parsed.steadfastSecretKey.trim().length > 0 && !parsed.steadfastSecretKey.startsWith('••');
    return {
      hasLegacyCredentials: hasKey || hasSecret,
      hasLegacyApiKey: hasKey,
      hasLegacySecretKey: hasSecret,
      legacyApiKeyMasked: hasKey ? '••••••••' : undefined,
      legacySecretKeyMasked: hasSecret ? '••••••••' : undefined,
    };
  } catch (err) {
    console.error('Failed to inspect legacy credentials in D1:', err);
    return { hasLegacyCredentials: false, hasLegacyApiKey: false, hasLegacySecretKey: false };
  }
}

/**
 * Safely removes legacy courier credentials (steadfastApiKey, steadfastSecretKey) from D1 store_settings.
 * Should be called after Worker Secrets (STEADFAST_API_KEY, STEADFAST_SECRET_KEY) are configured.
 */
export async function cleanupLegacyCourierCredentialsFromD1(db: D1Database): Promise<{
  success: boolean;
  cleaned: boolean;
  message: string;
}> {
  const row = await db
    .prepare('SELECT settings_json FROM store_settings WHERE id = "default" LIMIT 1')
    .first<StoreSettingsRow>();
  if (!row || !row.settings_json) {
    return { success: true, cleaned: false, message: 'No store settings record found in D1.' };
  }
  try {
    const parsed = JSON.parse(row.settings_json);
    let changed = false;
    if ('steadfastApiKey' in parsed) {
      delete parsed.steadfastApiKey;
      changed = true;
    }
    if ('steadfastSecretKey' in parsed) {
      delete parsed.steadfastSecretKey;
      changed = true;
    }
    if (changed) {
      await db
        .prepare('UPDATE store_settings SET settings_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = "default"')
        .bind(JSON.stringify(parsed))
        .run();
      return {
        success: true,
        cleaned: true,
        message: 'Legacy courier credentials were safely removed from D1 settings.',
      };
    }
    return {
      success: true,
      cleaned: false,
      message: 'D1 store settings are already clean of legacy credentials.',
    };
  } catch (err: any) {
    console.error('Failed to cleanup legacy courier credentials in D1:', err);
    throw new Error('Failed to clean legacy courier credentials from D1.');
  }
}

export function parseStoreSettingsRow(row: { settings_json?: string } | null | undefined): StoreSettings {
  if (!row || !row.settings_json) {
    return INITIAL_SETTINGS;
  }

  try {
    const parsed = JSON.parse(row.settings_json);
    if (!parsed || typeof parsed !== 'object') {
      return INITIAL_SETTINGS;
    }
    const effectiveAnnouncement = parsed.topBarAnnouncementText !== undefined && parsed.topBarAnnouncementText !== null
      ? parsed.topBarAnnouncementText
      : (parsed.announcementText !== undefined && parsed.announcementText !== null ? parsed.announcementText : '');

    const isOutdatedAddress = (addr?: any): boolean => {
      if (typeof addr !== 'string') return false;
      const lower = addr.toLowerCase();
      return lower.includes('house 14') || (lower.includes('sector 7') && lower.includes('uttara'));
    };

    const cleanAddress = isOutdatedAddress(parsed.address)
      ? 'Uttara, Dhaka 1230'
      : (parsed.address || INITIAL_SETTINGS.address);

    const cleanOfficeAddress = isOutdatedAddress(parsed.footer?.officeAddress)
      ? 'Uttara, Dhaka 1230'
      : (parsed.footer?.officeAddress || INITIAL_SETTINGS.footer.officeAddress);

    // D1 is authoritative. Return exact values stored in D1 without hardcoding fallbacks.
    return {
      ...INITIAL_SETTINGS,
      ...parsed,
      address: cleanAddress,
      fbPixelId: parsed.fbPixelId !== undefined ? parsed.fbPixelId : (INITIAL_SETTINGS.fbPixelId || ''),
      fbTestEventCode: parsed.fbTestEventCode !== undefined ? parsed.fbTestEventCode : (INITIAL_SETTINGS.fbTestEventCode || ''),
      gtmId: parsed.gtmId !== undefined ? parsed.gtmId : (INITIAL_SETTINGS.gtmId || ''),
      tiktokPixelId: parsed.tiktokPixelId !== undefined ? parsed.tiktokPixelId : (INITIAL_SETTINGS.tiktokPixelId || ''),
      tiktokTestEventCode: parsed.tiktokTestEventCode !== undefined ? parsed.tiktokTestEventCode : (INITIAL_SETTINGS.tiktokTestEventCode || ''),
      trackingEnabled: parsed.trackingEnabled !== undefined ? parsed.trackingEnabled : INITIAL_SETTINGS.trackingEnabled,
      advancedMatchingEnabled: parsed.advancedMatchingEnabled !== undefined ? parsed.advancedMatchingEnabled : INITIAL_SETTINGS.advancedMatchingEnabled,
      trackingDebugMode: parsed.trackingDebugMode !== undefined ? parsed.trackingDebugMode : INITIAL_SETTINGS.trackingDebugMode,
      topBarAnnouncementText: effectiveAnnouncement,
      announcementText: effectiveAnnouncement,
      dbblBank: {
        ...INITIAL_SETTINGS.dbblBank,
        ...(parsed.dbblBank || {}),
      },
      footer: {
        ...INITIAL_SETTINGS.footer,
        ...(parsed.footer || {}),
        officeAddress: cleanOfficeAddress,
        warrantyBadgeText:
          parsed.footer?.warrantyBadgeText === '7-Day Return & Replacement Warranty'
            ? ''
            : (parsed.footer?.warrantyBadgeText || ''),
        courierPartners: Array.isArray(parsed.footer?.courierPartners) && parsed.footer.courierPartners.length > 0
          ? parsed.footer.courierPartners
          : INITIAL_SETTINGS.footer.courierPartners,
      },
      blockedPhoneNumbers: Array.isArray(parsed.blockedPhoneNumbers)
        ? parsed.blockedPhoneNumbers
        : (INITIAL_SETTINGS.blockedPhoneNumbers || []),
      courierWebhooks: Array.isArray(parsed.courierWebhooks)
        ? parsed.courierWebhooks
        : (INITIAL_SETTINGS.courierWebhooks || []),
    };
  } catch (err) {
    console.error('Failed to parse settings_json from D1:', err);
    return INITIAL_SETTINGS;
  }
}

export async function getStoreSettings(db: D1Database): Promise<StoreSettings> {
  const row = await db
    .prepare('SELECT settings_json FROM store_settings WHERE id = "default" LIMIT 1')
    .first<StoreSettingsRow>();

  if (row && typeof row.settings_json === 'string') {
    const rawLower = row.settings_json.toLowerCase();
    if (rawLower.includes('house 14') || (rawLower.includes('sector 7') && rawLower.includes('uttara'))) {
      try {
        await db
          .prepare(
            `UPDATE store_settings
             SET settings_json = json_set(
               json_set(settings_json, '$.footer.officeAddress', 'Uttara, Dhaka 1230'),
               '$.address', 'Uttara, Dhaka 1230'
             ),
             updated_at = CURRENT_TIMESTAMP
             WHERE id = 'default'`
          )
          .run();
      } catch {
        try {
          const parsed = JSON.parse(row.settings_json);
          if (parsed && typeof parsed === 'object') {
            if (parsed.footer && typeof parsed.footer === 'object') {
              parsed.footer.officeAddress = 'Uttara, Dhaka 1230';
            }
            parsed.address = 'Uttara, Dhaka 1230';
            await db
              .prepare('UPDATE store_settings SET settings_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = "default"')
              .bind(JSON.stringify(parsed))
              .run();
          }
        } catch {}
      }
    }
  }

  return parseStoreSettingsRow(row);
}

/**
 * Batches settings, categories, and sliders into a single D1 round-trip.
 * Drastically reduces homepage latency and eliminates 2 redundant round-trips.
 */
export async function getHomepageMetadata(db: D1Database): Promise<{
  settings: StoreSettings;
  categories: Category[];
  sliders: CarouselSlide[];
}> {
  const stmtSettings = db.prepare('SELECT settings_json FROM store_settings WHERE id = "default" LIMIT 1');
  const stmtCategories = db.prepare(`SELECT ${CATEGORY_COLUMNS} FROM categories ORDER BY name ASC`);
  const stmtSliders = db.prepare(`SELECT ${SLIDER_COLUMNS} FROM sliders ORDER BY sort_order ASC, created_at ASC`);

  let resSettings: any;
  let resCategories: any[] = [];
  let resSliders: any[] = [];

  if (typeof db.batch === 'function') {
    const batch = await db.batch<any>([stmtSettings, stmtCategories, stmtSliders]);
    resSettings = batch[0]?.results?.[0];
    resCategories = batch[1]?.results || [];
    resSliders = batch[2]?.results || [];
  } else {
    const [s, c, sl] = await Promise.all([
      stmtSettings.first<StoreSettingsRow>(),
      stmtCategories.all<CategoryRow>(),
      stmtSliders.all<SliderRow>(),
    ]);
    resSettings = s;
    resCategories = c.results || [];
    resSliders = sl.results || [];
  }

  const settings = parseStoreSettingsRow(resSettings);
  const categories = resCategories.map(rowToCategory);
  const sliders = resSliders.map(rowToSlider).filter((s) => s.isActive !== false);

  return { settings, categories, sliders };
}

/**
 * Batches lightweight sitemap categories and products in a single round-trip.
 * Strictly selects only the fields required for sitemap generation without loading the entire catalog into memory.
 */
export async function getSitemapData(db: D1Database): Promise<{
  categories: Array<{ id: string; slug: string }>;
  products: Array<{ id: string; slug?: string; status?: string; featured: boolean; createdAt: string }>;
}> {
  const availableColumns = await ensureProductTableSchema(db);
  const selectSlug = availableColumns.has('slug') ? 'slug, ' : '';

  const stmtCategories = db.prepare('SELECT id, slug FROM categories ORDER BY name ASC');
  const stmtProducts = db.prepare(`
    SELECT id, ${selectSlug}status, featured, created_at
    FROM products
    WHERE (status = 'active' OR status = 'published' OR status IS NULL OR status = '')
    ORDER BY created_at DESC
  `);

  let catRows: any[] = [];
  let prodRows: any[] = [];

  if (typeof db.batch === 'function') {
    const batch = await db.batch<any>([stmtCategories, stmtProducts]);
    catRows = batch[0]?.results || [];
    prodRows = batch[1]?.results || [];
  } else {
    const [cats, prods] = await Promise.all([
      stmtCategories.all<{ id: string; slug: string }>(),
      stmtProducts.all<any>(),
    ]);
    catRows = cats.results || [];
    prodRows = prods.results || [];
  }

  return {
    categories: catRows.map((r) => ({ id: r.id, slug: r.slug || r.id })),
    products: prodRows.map((r) => ({
      id: r.id,
      slug: (typeof r.slug === 'string' && r.slug.trim()) ? r.slug.trim() : undefined,
      status: r.status,
      featured: Boolean(r.featured),
      createdAt: r.created_at,
    })),
  };
}

export async function updateStoreSettingsInD1(db: D1Database, updates: Partial<StoreSettings>): Promise<StoreSettings> {
  // Never persist courier credentials into D1 settings_json
  const safeUpdates = { ...updates };
  delete (safeUpdates as any).steadfastApiKey;
  delete (safeUpdates as any).steadfastSecretKey;

  // 1. Read existing canonical settings from D1
  const current = await getStoreSettings(db);

  // 2. Controlled deep merge
  const merged = controlledMergeSettings(current, safeUpdates);
  delete (merged as any).steadfastApiKey;
  delete (merged as any).steadfastSecretKey;
  const settingsJson = JSON.stringify(merged);

  // 3. Persist to Cloudflare D1 with atomic UPSERT (eliminates 3 redundant queries)
  const res = await db
    .prepare(
      `INSERT INTO store_settings (id, settings_json, updated_at)
       VALUES ('default', ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET
         settings_json = excluded.settings_json,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(settingsJson)
    .run();

  if (res.success === false) {
    console.error('Failed to execute UPSERT on store_settings table:', res.error);
    throw new Error('Failed to update store settings.');
  }

  return merged;
}

// Media assets persistence in Cloudflare D1 media_assets table
export async function saveMediaAssetInD1(
  db: D1Database,
  id: string,
  contentType: string,
  dataBase64: string,
  size: number
): Promise<void> {
  if (!db) {
    throw new Error('Database connection is not available for media persistence.');
  }
  const cleanId = (id || '').trim();
  if (!cleanId) {
    throw new Error('Media asset ID cannot be empty.');
  }
  const res = await db
    .prepare(`
      INSERT OR REPLACE INTO media_assets (id, content_type, data, size, created_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `)
    .bind(cleanId, contentType, dataBase64, size)
    .run();
  if (!res || res.success === false) {
    throw new Error((res && res.error) || 'Failed to save media asset in D1.');
  }
}

export async function getMediaAssetFromD1(
  db: D1Database,
  id: string
): Promise<{ contentType: string; dataBase64: string } | null> {
  try {
    const row = await db
      .prepare('SELECT content_type, data FROM media_assets WHERE id = ? LIMIT 1')
      .bind(id)
      .first<{ content_type: string; data: string }>();

    if (!row) return null;
    return {
      contentType: row.content_type || 'image/jpeg',
      dataBase64: row.data,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the highest-priority existing media key among ordered candidates in a single
 * metadata-only D1 query (returns null if none exist or if DB mock lacks .all()).
 */
export async function findBestExistingMediaKeyInD1(
  db: D1Database,
  orderedCandidateKeys: string[]
): Promise<string | null> {
  if (!db) return null;
  const uniqueKeys = Array.from(
    new Set(orderedCandidateKeys.map((k) => (k || '').trim()).filter(Boolean))
  );
  if (uniqueKeys.length === 0) return null;
  try {
    const placeholders = uniqueKeys.map(() => '?').join(', ');
    const stmt = db.prepare(`SELECT id FROM media_assets WHERE id IN (${placeholders})`).bind(...uniqueKeys);
    if (typeof (stmt as any).all !== 'function') return null;
    const res = await (stmt as any).all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    const existingIds = new Set<string>(rows.map((r: any) => String(r?.id || '')));
    for (const key of uniqueKeys) {
      if (existingIds.has(key)) return key;
    }
    return null;
  } catch {
    return null;
  }
}

export async function mediaAssetExistsInD1(
  db: D1Database,
  id: string
): Promise<boolean> {
  const cleanId = (id || '').trim();
  if (!cleanId) return false;
  try {
    const row = await db
      .prepare('SELECT id FROM media_assets WHERE id = ? LIMIT 1')
      .bind(cleanId)
      .first<{ id: string }>();
    return Boolean(row);
  } catch {
    return false;
  }
}

export const D1_BLOB_CHUNK_SIZE = 768 * 1024; // 768 KB safe ceiling per D1 statement/row

/**
 * High-performance, zero-OOM binary-to-base64 encoder.
 * Eliminates character-by-character string concatenations causing Worker memory spikes.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  const CHUNK_SIZE = 0x8000; // 32 KB chunking avoids stack overflow & V8 GC spikes
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

/**
 * High-performance, memory-efficient base64-to-Uint8Array decoder.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    const copy = new Uint8Array(buf.byteLength);
    copy.set(buf);
    return copy;
  }
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Persists customer & admin review photos directly in Cloudflare D1 as binary BLOBs.
 * Atomically chunks blobs exceeding 768KB into indexed sub-rows to respect SQLite D1 limits.
 * Catches and rolls back partially inserted chunks if any write fails.
 */
export async function saveReviewImageBlobInD1(
  db: D1Database,
  id: string,
  reviewId: string | null,
  productId: string,
  mimeType: string,
  buffer: ArrayBuffer | Uint8Array
): Promise<void> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const totalSize = bytes.byteLength;
  const numChunks = Math.max(1, Math.ceil(totalSize / D1_BLOB_CHUNK_SIZE));
  const insertedIds: string[] = [];

  try {
    if (numChunks === 1) {
      const payloadBuffer =
        bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
          ? bytes.buffer
          : bytes.slice().buffer;
      const res = await db
        .prepare(
          `INSERT INTO review_images (id, review_id, product_id, mime_type, file_size, data)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(id, reviewId, productId, mimeType, totalSize, payloadBuffer)
        .run();
      if (res.success === false) {
        throw new Error(res.error || 'Failed to insert review image blob into D1.');
      }
      insertedIds.push(id);
    } else {
      for (let i = 0; i < numChunks; i++) {
        const chunkId = i === 0 ? id : `${id}_chunk_${i}`;
        const start = i * D1_BLOB_CHUNK_SIZE;
        const end = Math.min(start + D1_BLOB_CHUNK_SIZE, totalSize);
        const chunkBytes = bytes.slice(start, end);
        const res = await db
          .prepare(
            `INSERT INTO review_images (id, review_id, product_id, mime_type, file_size, data)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(chunkId, reviewId, productId, mimeType, totalSize, chunkBytes.buffer)
          .run();
        if (res.success === false) {
          throw new Error(res.error || `Failed to insert chunk ${i} of review image.`);
        }
        insertedIds.push(chunkId);
      }
    }
  } catch (err: any) {
    if (insertedIds.length > 0) {
      try {
        for (const inserted of insertedIds) {
          await db.prepare('DELETE FROM review_images WHERE id = ?').bind(inserted).run();
        }
      } catch (rollbackErr) {
        console.error('[D1 Rollback Error] Failed to delete orphaned chunks:', rollbackErr);
      }
    }
    throw err;
  }
}

/**
 * Retrieves and reassembles a review image from D1 binary BLOB storage.
 * Performs a LEFT JOIN on the parent reviews table to verify review moderation status.
 * Supports transparent single-row retrieval and multi-chunk reassembly.
 */
export async function getReviewImageBlobFromD1(
  db: D1Database,
  id: string
): Promise<{
  mimeType: string;
  fileSize: number;
  data: Uint8Array;
  reviewStatus: string | null;
  reviewId: string | null;
} | null> {
  try {
    const rows = await db
      .prepare(
        `SELECT ri.id, ri.review_id, ri.mime_type, ri.file_size, ri.data, r.status AS review_status
         FROM review_images ri
         LEFT JOIN reviews r ON ri.review_id = r.id
         WHERE ri.id = ? OR ri.id LIKE ?
         ORDER BY ri.id ASC`
      )
      .bind(id, `${id}_chunk_%`)
      .all<{
        id: string;
        review_id: string | null;
        mime_type: string;
        file_size: number;
        data: any;
        review_status: string | null;
      }>();

    if (!rows.results || rows.results.length === 0) return null;

    const first = rows.results[0];
    const mimeType = first.mime_type || 'image/jpeg';
    const totalFileSize = Number(first.file_size) || 0;
    const reviewStatus = first.review_status ?? null;
    const reviewId = first.review_id ?? null;

    const toUint8Array = (raw: any): Uint8Array => {
      if (raw instanceof Uint8Array) return raw;
      if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
      if (Array.isArray(raw)) return new Uint8Array(raw);
      if (typeof raw === 'string') {
        return base64ToUint8Array(raw);
      }
      return new Uint8Array(0);
    };

    if (rows.results.length === 1) {
      const data = toUint8Array(first.data);
      return { mimeType, fileSize: totalFileSize || data.byteLength, data, reviewStatus, reviewId };
    }

    const sorted = rows.results.slice().sort((a, b) => {
      if (a.id === id) return -1;
      if (b.id === id) return 1;
      const numA = parseInt(a.id.replace(`${id}_chunk_`, ''), 10) || 0;
      const numB = parseInt(b.id.replace(`${id}_chunk_`, ''), 10) || 0;
      return numA - numB;
    });

    const chunkArrays = sorted.map((r) => toUint8Array(r.data));
    const combinedLength = chunkArrays.reduce((sum, c) => sum + c.byteLength, 0);
    const combined = new Uint8Array(combinedLength);
    let offset = 0;
    for (const c of chunkArrays) {
      combined.set(c, offset);
      offset += c.byteLength;
    }

    return { mimeType, fileSize: totalFileSize || combined.byteLength, data: combined, reviewStatus, reviewId };
  } catch (err) {
    console.warn('[D1 Review Image Fetch Error]:', err);
    return null;
  }
}

export async function deleteReviewImageFromD1(
  db: D1Database,
  id: string
): Promise<void> {
  try {
    await db.prepare('DELETE FROM review_images WHERE id = ? OR id LIKE ?').bind(id, `${id}_chunk_%`).run();
  } catch {}
}

// ==============================================================
// 5. COUPONS / VOUCHERS DATABASE OPERATIONS
// ==============================================================

const couponColumnsCache = new WeakMap<object, Set<string>>();
const couponHealingAttempted = new WeakSet<object>();

const BASE_COUPON_COLUMNS = new Set([
  'code',
  'discount_type',
  'discount_value',
  'min_spend',
  'description',
  'is_active',
]);

export function normalizeCouponMaxUses(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = Math.floor(Number(raw));
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return parsed;
}

export async function getCouponTableColumns(db: D1Database): Promise<{ columns: Set<string>; hasMetadata: boolean }> {
  const cached = couponColumnsCache.get(db as object);
  if (cached && cached.size > 0) {
    return { columns: cached, hasMetadata: true };
  }
  try {
    const prep = db.prepare("SELECT name FROM pragma_table_info('coupons')");
    if (prep && typeof prep.all === 'function') {
      const res = await prep.all<{ name: string }>();
      if (res?.results && res.results.length > 0) {
        const cols = new Set(res.results.map((r) => String(r.name || '').toLowerCase()));
        couponColumnsCache.set(db as object, cols);
        return { columns: cols, hasMetadata: true };
      }
    }
  } catch {
    // Graceful fallback when running against mock D1 test databases
  }
  return { columns: new Set(BASE_COUPON_COLUMNS), hasMetadata: false };
}

export async function ensureCouponTableSchema(db: D1Database): Promise<Set<string>> {
  let { columns, hasMetadata } = await getCouponTableColumns(db);
  if (!hasMetadata) {
    // Mock D1 in existing unit tests: stick to base schema so existing mocks never fail
    return columns;
  }

  if (!couponHealingAttempted.has(db as object)) {
    couponHealingAttempted.add(db as object);

    const alterations: Array<{ col: string; sql: string }> = [
      { col: 'max_uses', sql: 'ALTER TABLE coupons ADD COLUMN max_uses INTEGER DEFAULT NULL' },
      { col: 'used_count', sql: 'ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0' },
      { col: 'one_per_customer', sql: 'ALTER TABLE coupons ADD COLUMN one_per_customer INTEGER NOT NULL DEFAULT 0' },
    ];

    let modified = false;
    for (const alt of alterations) {
      if (!columns.has(alt.col)) {
        try {
          await db.prepare(alt.sql).run();
          modified = true;
          console.log(`[D1] Self-healed: added missing ${alt.col} column to coupons table.`);
        } catch (err: any) {
          console.warn(`[D1] ${alt.col} column addition notice:`, err?.message || err);
        }
      }
    }

    if (modified) {
      couponColumnsCache.delete(db as object);
      const refreshed = await getCouponTableColumns(db);
      columns = refreshed.columns;
    }
  }

  return columns;
}

export function buildCouponSelectColumns(cols?: Set<string>): string {
  if (cols && cols.has('max_uses') && cols.has('used_count') && cols.has('one_per_customer')) {
    return `${COUPON_COLUMNS}, max_uses, used_count, one_per_customer`;
  }
  return COUPON_COLUMNS;
}

export function rowToCoupon(row: CouponRow): Coupon {
  const maxUses = normalizeCouponMaxUses(row.max_uses);
  const usedCount = row.used_count != null && Number.isFinite(Number(row.used_count))
    ? Math.max(0, Math.floor(Number(row.used_count)))
    : 0;
  return {
    code: row.code,
    discountType: row.discount_type as any,
    discountValue: Number(row.discount_value) || 0,
    minSpend: row.min_spend != null ? Number(row.min_spend) : undefined,
    description: row.description || '',
    isActive: Boolean(row.is_active),
    maxUses,
    usedCount,
    onePerCustomer: Boolean(row.one_per_customer),
  };
}

export async function getAllCoupons(db: D1Database, activeOnly: boolean = false): Promise<Coupon[]> {
  const cols = await ensureCouponTableSchema(db);
  const selectCols = buildCouponSelectColumns(cols);
  const query = activeOnly
    ? `SELECT ${selectCols} FROM coupons WHERE is_active = 1 ORDER BY code ASC`
    : `SELECT ${selectCols} FROM coupons ORDER BY code ASC`;
  const result = await db.prepare(query).all<CouponRow>();
  return (result.results || []).map(rowToCoupon);
}

export async function insertCoupon(db: D1Database, coupon: Coupon): Promise<Coupon> {
  const cols = await ensureCouponTableSchema(db);
  const selectCols = buildCouponSelectColumns(cols);
  const code = coupon.code.toUpperCase().trim();

  const existing = await db.prepare('SELECT code FROM coupons WHERE code = ?').bind(code).first();
  if (existing) {
    return updateCouponInD1(db, code, coupon);
  }

  const maxUses = normalizeCouponMaxUses(coupon.maxUses);
  const usedCount = coupon.usedCount != null && Number.isFinite(Number(coupon.usedCount))
    ? Math.max(0, Math.floor(Number(coupon.usedCount)))
    : 0;
  const onePerCustomer = coupon.onePerCustomer ? 1 : 0;

  if (cols.has('max_uses') && cols.has('used_count') && cols.has('one_per_customer')) {
    await db
      .prepare(`
        INSERT INTO coupons (code, discount_type, discount_value, min_spend, description, is_active, max_uses, used_count, one_per_customer, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `)
      .bind(
        code,
        coupon.discountType,
        Number(coupon.discountValue) || 0,
        coupon.minSpend != null ? Number(coupon.minSpend) : null,
        coupon.description || '',
        coupon.isActive ? 1 : 0,
        maxUses,
        usedCount,
        onePerCustomer
      )
      .run();
  } else {
    await db
      .prepare(`
        INSERT INTO coupons (code, discount_type, discount_value, min_spend, description, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `)
      .bind(
        code,
        coupon.discountType,
        Number(coupon.discountValue) || 0,
        coupon.minSpend != null ? Number(coupon.minSpend) : null,
        coupon.description || '',
        coupon.isActive ? 1 : 0
      )
      .run();
  }

  const row = await db.prepare(`SELECT ${selectCols} FROM coupons WHERE code = ?`).bind(code).first<CouponRow>();
  if (!row) throw new Error('Failed to retrieve inserted coupon');
  return rowToCoupon(row);
}

export async function getCouponByCode(db: D1Database, code: string): Promise<Coupon | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  const cols = await ensureCouponTableSchema(db);
  const selectCols = buildCouponSelectColumns(cols);
  const row = await db.prepare(`SELECT ${selectCols} FROM coupons WHERE UPPER(code) = ? LIMIT 1`).bind(clean).first<CouponRow>();
  return row ? rowToCoupon(row) : null;
}

export async function updateCouponInD1(db: D1Database, code: string, updates: Partial<Coupon>): Promise<Coupon> {
  const cols = await ensureCouponTableSchema(db);
  const selectCols = buildCouponSelectColumns(cols);
  const existing = await db.prepare(`SELECT ${selectCols} FROM coupons WHERE code = ?`).bind(code).first<CouponRow>();
  if (!existing) throw new Error('Coupon not found.');

  const current = rowToCoupon(existing);
  const discountType = updates.discountType ?? current.discountType;
  const discountValue = updates.discountValue != null ? Number(updates.discountValue) : current.discountValue;
  const minSpend = updates.minSpend !== undefined ? (updates.minSpend != null ? Number(updates.minSpend) : null) : (current.minSpend ?? null);
  const description = updates.description ?? current.description;
  const isActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : (current.isActive ? 1 : 0);
  const maxUses = updates.maxUses !== undefined ? normalizeCouponMaxUses(updates.maxUses) : (current.maxUses ?? null);
  const usedCount = updates.usedCount !== undefined && Number.isFinite(Number(updates.usedCount))
    ? Math.max(0, Math.floor(Number(updates.usedCount)))
    : (current.usedCount ?? 0);
  const onePerCustomer = updates.onePerCustomer !== undefined
    ? (updates.onePerCustomer ? 1 : 0)
    : (current.onePerCustomer ? 1 : 0);

  if (cols.has('max_uses') && cols.has('used_count') && cols.has('one_per_customer')) {
    await db
      .prepare(`
        UPDATE coupons SET
          discount_type = ?,
          discount_value = ?,
          min_spend = ?,
          description = ?,
          is_active = ?,
          max_uses = ?,
          used_count = ?,
          one_per_customer = ?
        WHERE code = ?
      `)
      .bind(discountType, discountValue, minSpend, description, isActive, maxUses, usedCount, onePerCustomer, code)
      .run();
  } else {
    await db
      .prepare(`
        UPDATE coupons SET
          discount_type = ?,
          discount_value = ?,
          min_spend = ?,
          description = ?,
          is_active = ?
        WHERE code = ?
      `)
      .bind(discountType, discountValue, minSpend, description, isActive, code)
      .run();
  }

  const row = await db.prepare(`SELECT ${selectCols} FROM coupons WHERE code = ?`).bind(code).first<CouponRow>();
  if (!row) throw new Error('Failed to retrieve updated coupon');
  return rowToCoupon(row);
}

export async function deleteCouponFromD1(db: D1Database, code: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM coupons WHERE code = ?').bind(code).run();
  return res.success;
}

// ==============================================================
// 6. PRODUCT REVIEWS DATABASE OPERATIONS
// ==============================================================

let cachedReviewTableColumns: Set<string> | null = null;

export async function getReviewTableColumns(db: D1Database): Promise<Set<string>> {
  if (cachedReviewTableColumns && cachedReviewTableColumns.size > 0) {
    return cachedReviewTableColumns;
  }
  try {
    const res = await db.prepare("SELECT name FROM pragma_table_info('reviews')").all<{ name: string }>();
    if (res.results && res.results.length > 0) {
      cachedReviewTableColumns = new Set(res.results.map((r) => r.name.toLowerCase()));
      return cachedReviewTableColumns;
    }
  } catch (err) {
    console.warn('[D1] Could not query pragma_table_info for reviews:', err);
  }
  return new Set([
    'id', 'product_id', 'author_name', 'rating', 'comment', 'verified_purchase',
    'status', 'source', 'approved_at', 'approved_by', 'updated_at', 'images_json', 'created_at'
  ]);
}

export async function ensureReviewTableSchema(db: D1Database): Promise<Set<string>> {
  let columns = await getReviewTableColumns(db);

  if (!columns.has('status')) {
    try {
      await db.prepare("ALTER TABLE reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'").run();
      cachedReviewTableColumns = null;
    } catch {}
  }
  if (!columns.has('source')) {
    try {
      await db.prepare("ALTER TABLE reviews ADD COLUMN source TEXT NOT NULL DEFAULT 'customer'").run();
      cachedReviewTableColumns = null;
    } catch {}
  }
  if (!columns.has('approved_at')) {
    try {
      await db.prepare('ALTER TABLE reviews ADD COLUMN approved_at TEXT').run();
      cachedReviewTableColumns = null;
    } catch {}
  }
  if (!columns.has('approved_by')) {
    try {
      await db.prepare('ALTER TABLE reviews ADD COLUMN approved_by TEXT').run();
      cachedReviewTableColumns = null;
    } catch {}
  }
  if (!columns.has('updated_at')) {
    try {
      await db.prepare('ALTER TABLE reviews ADD COLUMN updated_at TEXT').run();
      cachedReviewTableColumns = null;
    } catch {}
  }
  if (!columns.has('images_json')) {
    try {
      await db.prepare("ALTER TABLE reviews ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]'").run();
      cachedReviewTableColumns = null;
    } catch {}
  }

  return getReviewTableColumns(db);
}

export function rowToReview(row: ReviewRow): ProductReview {
  let images: string[] = [];
  try {
    if (row.images_json) {
      const parsed = JSON.parse(row.images_json);
      if (Array.isArray(parsed)) {
        images = parsed.filter((img) => typeof img === 'string' && img.trim().length > 0);
      }
    }
  } catch {}

  const rawStatus = (row.status || '').toLowerCase().trim();
  const status: ReviewStatus = rawStatus === 'approved' || rawStatus === 'rejected' || rawStatus === 'pending'
    ? (rawStatus as ReviewStatus)
    : (row.status ? 'pending' : 'approved');

  const rawSource = String(row.source || '').toLowerCase().trim();
  const validSources: ReviewSource[] = ['admin', 'manual', 'whatsapp', 'facebook', 'messenger', 'instagram', 'customer'];
  const source: ReviewSource = validSources.includes(rawSource as ReviewSource)
    ? (rawSource as ReviewSource)
    : 'customer';

  return {
    id: row.id,
    productId: row.product_id,
    authorName: row.author_name,
    author: row.author_name,
    rating: Number(row.rating) || 5,
    comment: row.comment,
    verifiedPurchase: Boolean(row.verified_purchase),
    status,
    source,
    approvedAt: row.approved_at || undefined,
    approvedBy: row.approved_by || undefined,
    updatedAt: row.updated_at || undefined,
    images: images.length > 0 ? images : undefined,
    imagesJson: row.images_json || '[]',
    createdAt: row.created_at,
    date: row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB') : undefined,
  };
}

export interface ReviewQueryFilter {
  productId?: string;
  status?: string;
  includeAllStatus?: boolean;
  limit?: number;
  offset?: number;
}

export async function getAllReviews(
  db: D1Database,
  filter?: ReviewQueryFilter | string
): Promise<ProductReview[]> {
  await ensureReviewTableSchema(db);

  let productId: string | undefined;
  let status: string | undefined;
  let includeAllStatus = false;

  if (typeof filter === 'string') {
    productId = filter;
  } else if (filter && typeof filter === 'object') {
    productId = filter.productId;
    status = filter.status;
    includeAllStatus = Boolean(filter.includeAllStatus);
  }

  let whereClauses: string[] = [];
  const bindings: any[] = [];

  if (productId) {
    whereClauses.push('product_id = ?');
    bindings.push(productId);
  }

  if (status && status !== 'all') {
    whereClauses.push('status = ?');
    bindings.push(status);
  } else if (!includeAllStatus && !status) {
    // Public default: ONLY show approved reviews
    whereClauses.push("status = 'approved'");
  }

  const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(' AND ')}` : '';
  const query = `SELECT * FROM reviews${whereSql} ORDER BY created_at DESC`;

  const stmt = db.prepare(query);
  const bound = bindings.length > 0 ? stmt.bind(...bindings) : stmt;
  const result = await bound.all<ReviewRow>();

  return (result.results || []).map(rowToReview);
}

export async function getReviewById(db: D1Database, id: string): Promise<ProductReview | null> {
  await ensureReviewTableSchema(db);
  const row = await db.prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1').bind(id).first<ReviewRow>();
  return row ? rowToReview(row) : null;
}

/**
 * Derives product ratings and reviews count STRICTLY from approved reviews in D1.
 * Unapproved (pending) and rejected reviews are never counted towards public stats.
 */
export async function recalculateProductRatingFromApprovedReviews(
  db: D1Database,
  productId: string
): Promise<{ rating: number; reviewsCount: number }> {
  const cleanId = (productId || '').trim();
  if (!cleanId) return { rating: 5.0, reviewsCount: 0 };

  try {
    await ensureReviewTableSchema(db);

    const stats = await db
      .prepare(`
        SELECT
          COUNT(id) AS total_count,
          AVG(rating) AS avg_rating
        FROM reviews
        WHERE product_id = ? AND status = 'approved'
      `)
      .bind(cleanId)
      .first<{ total_count: number; avg_rating: number | null }>();

    const reviewsCount = stats && Number.isFinite(Number(stats.total_count)) ? Number(stats.total_count) : 0;
    const rawAvg = stats && stats.avg_rating != null ? Number(stats.avg_rating) : 5.0;
    const rating = reviewsCount > 0 ? Math.round(rawAvg * 10) / 10 : 5.0;

    await db
      .prepare(`
        UPDATE products
        SET rating = ?, reviews_count = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(rating, reviewsCount, cleanId)
      .run();

    return { rating, reviewsCount };
  } catch (err) {
    console.warn('[D1 recalculateProductRatingFromApprovedReviews Error]:', err);
    return { rating: 5.0, reviewsCount: 0 };
  }
}

export async function insertReview(db: D1Database, input: any): Promise<ProductReview> {
  const availableColumns = await ensureReviewTableSchema(db);

  const id = input.id || `rev-${Date.now()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6)}`;
  const productId = input.productId;
  const authorName = (input.authorName || input.author || 'Customer').trim();
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const comment = (input.comment || '').trim();
  const verifiedPurchase = input.verifiedPurchase === true ? 1 : 0;

  const rawStatus = (input.status || '').toLowerCase().trim();
  const status: ReviewStatus = rawStatus === 'approved' || rawStatus === 'rejected' || rawStatus === 'pending'
    ? (rawStatus as ReviewStatus)
    : 'pending';

  const rawInputSource = String(input.source || '').toLowerCase().trim();
  const validInsertSources: ReviewSource[] = ['admin', 'manual', 'whatsapp', 'facebook', 'messenger', 'instagram', 'customer'];
  const source: ReviewSource = validInsertSources.includes(rawInputSource as ReviewSource)
    ? (rawInputSource as ReviewSource)
    : 'customer';
  const createdAt = input.createdAt || new Date().toISOString();
  const approvedAt = status === 'approved' ? (input.approvedAt || createdAt) : null;
  const approvedBy = status === 'approved' ? (input.approvedBy || (source === 'admin' ? 'admin' : 'system')) : null;

  let imagesJson = '[]';
  const rawImagesList = Array.isArray(input.images)
    ? input.images
    : (typeof input.imagesJson === 'string'
      ? (() => { try { return JSON.parse(input.imagesJson); } catch { return []; } })()
      : []);
  if (Array.isArray(rawImagesList)) {
    const validImgs: string[] = [];
    for (const img of rawImagesList.slice(0, 5)) {
      const sanitized = sanitizeReviewImageReference(img);
      if (sanitized) validImgs.push(sanitized);
    }
    imagesJson = JSON.stringify(validImgs);
  }

  const candidateFields = [
    { col: 'id', val: id },
    { col: 'product_id', val: productId },
    { col: 'author_name', val: authorName },
    { col: 'rating', val: rating },
    { col: 'comment', val: comment },
    { col: 'verified_purchase', val: verifiedPurchase },
    { col: 'status', val: status },
    { col: 'source', val: source },
    { col: 'approved_at', val: approvedAt },
    { col: 'approved_by', val: approvedBy },
    { col: 'images_json', val: imagesJson },
    { col: 'created_at', val: createdAt },
  ];

  const activeFields = candidateFields.filter((f) => availableColumns.has(f.col));
  const colNames = [...activeFields.map((f) => f.col), 'updated_at'].join(', ');
  const placeholders = [...activeFields.map(() => '?'), 'CURRENT_TIMESTAMP'].join(', ');
  const bindings = activeFields.map((f) => f.val);

  await db
    .prepare(`INSERT INTO reviews (${colNames}) VALUES (${placeholders})`)
    .bind(...bindings)
    .run();

  // If created directly in approved status, update product rating & review count
  if (status === 'approved') {
    await recalculateProductRatingFromApprovedReviews(db, productId);
  }

  const row = await db.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first<ReviewRow>();
  if (!row) throw new Error('Failed to retrieve inserted review');
  return rowToReview(row);
}

export async function updateReviewInD1(
  db: D1Database,
  id: string,
  updates: {
    status?: ReviewStatus;
    approvedBy?: string;
    comment?: string;
    rating?: number;
    authorName?: string;
    images?: string[];
    verifiedPurchase?: boolean;
  }
): Promise<ProductReview | null> {
  const availableColumns = await ensureReviewTableSchema(db);

  const existing = await db.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first<ReviewRow>();
  if (!existing) return null;

  const newStatus = updates.status !== undefined ? updates.status : (existing.status as ReviewStatus || 'pending');
  const now = new Date().toISOString();
  let approvedAt = existing.approved_at;
  let approvedBy = existing.approved_by;

  if (updates.status === 'approved' && existing.status !== 'approved') {
    approvedAt = now;
    approvedBy = updates.approvedBy || 'admin';
  } else if (updates.status === 'rejected' || updates.status === 'pending') {
    approvedAt = null;
    approvedBy = null;
  }

  const comment = updates.comment !== undefined ? updates.comment.trim() : existing.comment;
  const rating = updates.rating !== undefined ? Math.min(5, Math.max(1, Math.round(Number(updates.rating)))) : existing.rating;
  const authorName = updates.authorName !== undefined ? updates.authorName.trim() : existing.author_name;
  let imagesJson = existing.images_json || '[]';
  if (updates.images !== undefined && Array.isArray(updates.images)) {
    const validImgs: string[] = [];
    for (const img of updates.images.slice(0, 5)) {
      const sanitized = sanitizeReviewImageReference(img);
      if (sanitized) validImgs.push(sanitized);
    }
    imagesJson = JSON.stringify(validImgs);
  }
  const verifiedPurchase = updates.verifiedPurchase !== undefined
    ? (updates.verifiedPurchase ? 1 : 0)
    : existing.verified_purchase;

  const candidateUpdates: { col: string; val: any }[] = [
    { col: 'status', val: newStatus },
    { col: 'approved_at', val: approvedAt },
    { col: 'approved_by', val: approvedBy },
    { col: 'comment', val: comment },
    { col: 'rating', val: rating },
    { col: 'author_name', val: authorName },
    { col: 'images_json', val: imagesJson },
    { col: 'verified_purchase', val: verifiedPurchase },
  ];

  const activeUpdates = candidateUpdates.filter((u) => availableColumns.has(u.col));
  const setClauses = [...activeUpdates.map((u) => `${u.col} = ?`), 'updated_at = CURRENT_TIMESTAMP'].join(', ');
  const bindings = [...activeUpdates.map((u) => u.val), id];

  await db
    .prepare(`UPDATE reviews SET ${setClauses} WHERE id = ?`)
    .bind(...bindings)
    .run();

  // Recalculate product rating strictly from approved reviews!
  await recalculateProductRatingFromApprovedReviews(db, existing.product_id);

  const updatedRow = await db.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first<ReviewRow>();
  return updatedRow ? rowToReview(updatedRow) : null;
}

/**
 * Server-authoritative purchase verification.
 * Strictly verifies whether an identity legitimately owns a valid order containing the product.
 * - Authenticated: verified strictly against server-authenticated userId and/or auth email.
 * - Unauthenticated guest: email alone can NEVER grant verified status. Requires strong proof (orderNumber + phone).
 */
export async function verifyCustomerPurchaseInD1(
  db: D1Database,
  params: {
    authenticatedUserId?: string | null;
    authenticatedEmail?: string | null;
    guestOrderNumber?: string | null;
    guestPhone?: string | null;
    productId: string;
  }
): Promise<boolean> {
  const cleanProdId = (params.productId || '').trim();
  if (!cleanProdId) return false;

  const authUserId = (params.authenticatedUserId || '').trim();
  const authEmail = (params.authenticatedEmail || '').trim().toLowerCase();
  const guestOrderNo = (params.guestOrderNumber || '').trim();
  const guestPhone = (params.guestPhone || '').replace(/\D/g, '');

  let whereClauses: string[] = [];
  let bindings: any[] = [];

  if (authUserId || authEmail) {
    // Authenticated customer: strictly verify by server-side authenticated identity
    const identityClauses: string[] = [];
    if (authUserId) {
      identityClauses.push('user_id = ?');
      bindings.push(authUserId);
    }
    if (authEmail) {
      identityClauses.push('LOWER(user_email) = ?');
      bindings.push(authEmail);
    }
    whereClauses.push(`(${identityClauses.join(' OR ')})`);
  } else if (guestOrderNo && guestPhone.length === 11) {
    // Guest customer: strictly requires BOTH order number AND exact 11-digit phone proof
    whereClauses.push('(order_number = ? AND customer_phone LIKE ?)');
    bindings.push(guestOrderNo, `%${guestPhone.slice(-11)}%`);
  } else {
    // Unauthenticated without strong proof: client email alone can NEVER verify a purchase
    return false;
  }

  // Business rules: order must not be cancelled, and must contain the product
  whereClauses.push("shipping_status != 'Cancelled'");
  whereClauses.push('items_json LIKE ?');
  bindings.push(`%${cleanProdId}%`);

  const sql = `
    SELECT id, items_json FROM orders
    WHERE ${whereClauses.join(' AND ')}
    LIMIT 10
  `;

  try {
    const res = await db.prepare(sql).bind(...bindings).all<{ id: string; items_json: string }>();
    const orders = res.results || [];
    for (const ord of orders) {
      try {
        const items = JSON.parse(ord.items_json || '[]');
        if (Array.isArray(items)) {
          const hasItem = items.some((it: any) =>
            it?.product?.id === cleanProdId ||
            it?.product?.slug === cleanProdId ||
            it?.id === cleanProdId ||
            it?.productId === cleanProdId
          );
          if (hasItem) return true;
        }
      } catch {}
    }
    return false;
  } catch (err) {
    console.error('[D1 verifyCustomerPurchaseInD1 Error]:', err);
    return false;
  }
}

export async function deleteReviewFromD1(db: D1Database, id: string): Promise<boolean> {
  const existing = await db.prepare('SELECT product_id FROM reviews WHERE id = ?').bind(id).first<{ product_id: string }>();
  // Atomically delete associated binary review image blobs and sub-chunks
  try {
    await db.prepare('DELETE FROM review_images WHERE review_id = ?').bind(id).run();
  } catch (imgErr) {
    console.warn('[D1 Review Image Purge Warning]:', imgErr);
  }
  const res = await db.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
  if (existing && existing.product_id) {
    await recalculateProductRatingFromApprovedReviews(db, existing.product_id);
  }
  return res.success;
}

// ==============================================================
// 7. USERS DATABASE OPERATIONS (SECURE HASHING & SANITIZATION)
// ==============================================================

export function rowToUser(row: UserRow): UserAccount {
  let permissions: any = undefined;
  if (row.role === 'super_admin') {
    const granular = resolveUserPermissions('super_admin', null);
    permissions = {
      canManageOrders: true,
      canManageProducts: true,
      canManageCategories: true,
      canManageAccounts: true,
      canManageSettings: true,
      ...granular,
    };
  } else if (row.role === 'customer') {
    permissions = undefined;
  } else {
    const granular = resolveUserPermissions(row.role, row.permissions_json);
    const legacy = generateLegacyPermissionFlags(granular);
    permissions = {
      ...legacy,
      ...granular,
    };
  }

  // Never leak password or password hash to frontend
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: (row.role as any) || 'customer',
    permissions,
    phone: row.phone || undefined,
    address: row.address || undefined,
    district: row.district || undefined,
    deliveryZone: (row.delivery_zone as any) || undefined,
    createdAt: row.created_at,
  };
}

export async function getAllUsers(db: D1Database): Promise<UserAccount[]> {
  const result = await db.prepare('SELECT * FROM users ORDER BY created_at ASC').all<UserRow>();
  return (result.results || []).map(rowToUser);
}

export async function getUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const query = 'SELECT * FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1';
  return db.prepare(query).bind(clean).first<UserRow>();
}

export async function getUserByEmailOrUsername(db: D1Database, identifier: string): Promise<UserRow | null> {
  const trimmed = (identifier || '').trim();
  if (!trimmed) return null;
  const cleanEmail = trimmed.toLowerCase();
  // Identity Lookup Hardening: Match exclusively on unique identifiers (email or user ID).
  // Non-unique display names ('name' column) are strictly excluded to prevent account selection ambiguity.
  const query = 'SELECT * FROM users WHERE LOWER(TRIM(email)) = ? OR id = ? LIMIT 1';
  return db.prepare(query).bind(cleanEmail, trimmed).first<UserRow>();
}

export async function insertUser(db: D1Database, input: any): Promise<UserAccount> {
  const id = input.id || `user-${Date.now()}`;

  const existing = await db.prepare('SELECT id FROM users WHERE id = ?').bind(id).first();
  if (existing) {
    return updateUserInD1(db, id, input);
  }

  const name = (input.name || 'User').trim();
  const email = (input.email || '').toLowerCase().trim();
  // Hash password if supplied
  const password = input.password ? await hashPassword(input.password) : null;
  const role = input.role || 'customer';
  const permissions = input.permissions ? JSON.stringify(input.permissions) : null;
  const phone = input.phone || null;
  const address = input.address || null;
  const district = input.district || null;
  const deliveryZone = input.deliveryZone || 'inside_dhaka';
  const createdAt = input.createdAt || new Date().toISOString();

  await db
    .prepare(`
      INSERT INTO users (
        id, name, email, password, role, permissions_json, phone, address, district, delivery_zone, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `)
    .bind(id, name, email, password, role, permissions, phone, address, district, deliveryZone, createdAt)
    .run();

  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  if (!row) throw new Error('Failed to retrieve inserted user');
  return rowToUser(row);
}

export async function updateUserInD1(db: D1Database, id: string, updates: Partial<UserAccount> & { password?: string }): Promise<UserAccount> {
  const existing = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  if (!existing) throw new Error('User not found.');

  const current = rowToUser(existing);
  const name = updates.name !== undefined ? updates.name.trim() : current.name;
  const email = updates.email !== undefined ? updates.email.toLowerCase().trim() : current.email;
  // Hash new password if updated
  const password = updates.password ? await hashPassword(updates.password) : (existing.password || null);
  const role = updates.role ?? current.role;
  let permissions = updates.permissions !== undefined ? (updates.permissions === null ? null : JSON.stringify(updates.permissions)) : existing.permissions_json;
  if (role === 'customer') {
    permissions = null;
  }
  const phone = updates.phone !== undefined ? updates.phone : (current.phone || null);
  const address = updates.address !== undefined ? updates.address : (current.address || null);
  const district = updates.district !== undefined ? updates.district : (current.district || null);
  const deliveryZone = updates.deliveryZone !== undefined ? updates.deliveryZone : (current.deliveryZone || 'inside_dhaka');

  await db
    .prepare(`
      UPDATE users SET
        name = ?,
        email = ?,
        password = ?,
        role = ?,
        permissions_json = ?,
        phone = ?,
        address = ?,
        district = ?,
        delivery_zone = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .bind(name, email, password, role, permissions, phone, address, district, deliveryZone, id)
    .run();

  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  if (!row) throw new Error('Failed to retrieve updated user');
  return rowToUser(row);
}

export async function updateUserPasswordInD1(db: D1Database, id: string, newPasswordPlain: string): Promise<boolean> {
  try {
    const hashedPassword = await hashPassword(newPasswordPlain);
    const res = await db
      .prepare('UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .bind(hashedPassword, id)
      .run();

    const changes = res.meta?.changes ?? (res as any)?.changes ?? (res as any)?.meta?.rows_written;
    if (changes !== undefined && changes !== null) {
      return Boolean(res.success && changes > 0);
    }
    return Boolean(res.success);
  } catch (err: any) {
    console.error('[Auth Diagnostics] updateUserPasswordInD1 failed for user ID:', id.slice(0, 8) + '***', err?.message || err);
    return false;
  }
}

export async function unclaimPasswordResetToken(db: D1Database, tokenId: string): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  try {
    await ensurePasswordResetTokensTable(db);
    await db
      .prepare('UPDATE password_reset_tokens SET used_at = NULL WHERE id = ?')
      .bind(tokenId)
      .run();
  } catch (err: any) {
    console.error('[Auth Diagnostics] Error unclaiming reset token in D1:', err?.message || err);
  }
}

export async function deleteUserFromD1(db: D1Database, id: string): Promise<boolean> {
  try {
    // Safely clear any pending password reset tokens for this user first
    try {
      await db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').bind(id).run();
    } catch (tokenErr) {
      console.warn('Notice: Non-fatal error cleaning password reset tokens for user:', tokenErr);
    }

    const res = await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
    const changes = res.meta?.changes ?? (res as any)?.changes ?? (res as any)?.meta?.rows_written;
    if (changes !== undefined && changes !== null) {
      return Boolean(res.success && changes > 0);
    }
    return Boolean(res.success);
  } catch (err) {
    console.error('Database error in deleteUserFromD1:', err);
    return false;
  }
}

let passwordResetTokensTableInitialized = false;

export async function ensurePasswordResetTokensTable(db: D1Database): Promise<void> {
  if (passwordResetTokensTableInitialized || !db || typeof db.prepare !== 'function') return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER,
        created_at INTEGER NOT NULL
      )
    `).run();
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_prt_token_hash ON password_reset_tokens(token_hash)').run().catch(() => {});
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_prt_user_id ON password_reset_tokens(user_id)').run().catch(() => {});
    passwordResetTokensTableInitialized = true;
  } catch (err) {
    console.warn('[D1] Error ensuring password_reset_tokens table exists:', err);
  }
}

let rateLimitsTableInitialized = false;

export async function ensureRateLimitsTable(db: D1Database): Promise<void> {
  if (rateLimitsTableInitialized || !db || typeof db.prepare !== 'function') return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 1,
        reset_at INTEGER NOT NULL
      )
    `).run();
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON rate_limits(reset_at)').run().catch(() => {});
    rateLimitsTableInitialized = true;
  } catch (err) {
    console.warn('[D1] Error ensuring rate_limits table exists:', err);
  }
}

export function resetTableInitFlagsForTesting(): void {
  passwordResetTokensTableInitialized = false;
  rateLimitsTableInitialized = false;
}

// ==============================================================
// 7.1 PASSWORD RESET TOKENS (SECURE HASHED STORAGE)
// ==============================================================

export async function createPasswordResetToken(
  db: D1Database,
  userId: string,
  tokenHash: string,
  expiresAt: number
): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  try {
    await ensurePasswordResetTokensTable(db);
    // Security Hardening: Use cryptographically secure randomUUID for token record identifier
    const tokenRecordRand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    const id = `prt-${Date.now()}-${tokenRecordRand}`;
    const now = Date.now();
    // Invalidate any previous unused reset tokens for this user so only the newest token is active
    try {
      await db
        .prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
        .bind(now, userId)
        .run();
    } catch {}

    await db
      .prepare(`
        INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
        VALUES (?, ?, ?, ?, NULL, ?)
      `)
      .bind(id, userId, tokenHash, expiresAt, now)
      .run();
  } catch (err: any) {
    console.error('[Auth Diagnostics] Database error in createPasswordResetToken:', err?.message || err);
  }
}

export async function getPasswordResetToken(
  db: D1Database,
  tokenHash: string
): Promise<PasswordResetTokenRow | null> {
  if (!db || typeof db.prepare !== 'function') return null;
  try {
    await ensurePasswordResetTokensTable(db);
    const row = await db
      .prepare('SELECT * FROM password_reset_tokens WHERE token_hash = ? ORDER BY created_at DESC LIMIT 1')
      .bind(tokenHash)
      .first<PasswordResetTokenRow>();
    return row || null;
  } catch (err: any) {
    console.error('[Auth Diagnostics] Database error in getPasswordResetToken:', err?.message || err);
    return null;
  }
}

/**
 * Atomically claims an unexpired, unused password reset token.
 * Prevents race conditions where concurrent requests try to use the same token.
 * Uses atomic UPDATE with used_at IS NULL AND expires_at > now.
 * Returns { success: true, tokenRecord } ONLY IF exactly 1 row was successfully updated.
 */
export async function claimPasswordResetToken(
  db: D1Database,
  tokenHash: string
): Promise<{ success: boolean; tokenRecord?: PasswordResetTokenRow | null }> {
  if (!db || typeof db.prepare !== 'function') return { success: false, tokenRecord: null };
  try {
    await ensurePasswordResetTokensTable(db);
    const now = Date.now();

    // Atomic UPDATE ensuring single-use and expiration constraints
    const res = await db
      .prepare(
        'UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'
      )
      .bind(now, tokenHash, now)
      .run();

    const changes = res?.meta?.changes ?? (res as any)?.changes ?? (res as any)?.meta?.rows_written;
    const claimSuccess = changes !== undefined && changes !== null ? (res?.success && changes > 0) : Boolean(res?.success);

    if (!claimSuccess) {
      // Zero rows were updated: token is already used, expired, or invalid.
      return { success: false, tokenRecord: null };
    }

    // The token was uniquely claimed by this request. Retrieve the record.
    let tokenRecord = await db
      .prepare('SELECT id, user_id, token_hash, expires_at, used_at, created_at FROM password_reset_tokens WHERE token_hash = ? ORDER BY created_at DESC LIMIT 1')
      .bind(tokenHash)
      .first<PasswordResetTokenRow>();

    if (!tokenRecord) {
      tokenRecord = {
        id: `prt-claimed-${now}`,
        user_id: '',
        token_hash: tokenHash,
        expires_at: now + 3600000,
        used_at: now,
        created_at: now,
      };
    }

    return { success: true, tokenRecord };
  } catch (err: any) {
    console.error('[Auth Diagnostics] Database error in claimPasswordResetToken:', err?.message || err);
    return { success: false, tokenRecord: null };
  }
}

export async function markPasswordResetTokenUsed(
  db: D1Database,
  id: string
): Promise<boolean> {
  if (!db || typeof db.prepare !== 'function') return false;
  try {
    await ensurePasswordResetTokensTable(db);
    const now = Date.now();
    const res = await db
      .prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL')
      .bind(now, id)
      .run();
    const changes = res?.meta?.changes ?? (res as any)?.changes ?? (res as any)?.meta?.rows_written;
    if (changes !== undefined && changes !== null) {
      return Boolean(res?.success && changes > 0);
    }
    return Boolean(res?.success);
  } catch (err) {
    console.error('Database error in markPasswordResetTokenUsed:', err);
    return false;
  }
}


// ==============================================================
// 8. ORDERS DATABASE OPERATIONS (ATOMIC TRANSACTIONS & STOCK INTEGRITY)
// ==============================================================

export function rowToOrder(row: OrderRow): Order {
  let items = [];
  try {
    items = JSON.parse(row.items_json || '[]');
  } catch (e) {
    items = [];
  }

  let courierBooking = undefined;
  if (row.courier_booking_json) {
    try {
      courierBooking = JSON.parse(row.courier_booking_json);
    } catch {}
  }

  let dbblDetails = undefined;
  if (row.dbbl_details_json) {
    try {
      dbblDetails = JSON.parse(row.dbbl_details_json);
    } catch {}
  }

  let cardDetails = undefined;
  if (row.card_details_json) {
    try {
      cardDetails = JSON.parse(row.card_details_json);
    } catch {}
  }

  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id || undefined,
    userEmail: row.user_email || undefined,
    customer: {
      fullName: row.customer_name,
      phone: row.customer_phone,
      fullAddress: row.customer_address,
      district: row.customer_district || '',
      deliveryZone: (row.customer_zone as any) || 'inside_dhaka',
      notes: row.customer_notes || undefined,
      email: row.user_email || undefined,
      userId: row.user_id || undefined,
    },
    items,
    subtotal: Number(row.subtotal) || 0,
    deliveryFee: Number(row.delivery_fee) || 0,
    totalAmount: Number(row.total_amount) || 0,
    couponCode: row.coupon_code || undefined,
    discountAmount: Number(row.discount_amount) || 0,
    paymentMethod: (row.payment_method as any) || 'COD',
    paymentStatus: (row.payment_status as any) || 'Pending',
    transactionId: row.transaction_id || undefined,
    shippingStatus: (row.shipping_status as any) || 'Pending',
    courierName: row.courier_name || undefined,
    courierWaybill: row.courier_waybill || undefined,
    consignmentId: row.consignment_id || undefined,
    courierStatus: row.courier_status || undefined,
    courierBooking,
    dbblDetails,
    cardDetails,
    lastCourierSync: row.last_courier_sync || undefined,
    totalCost: row.total_cost != null ? Number(row.total_cost) : (items.reduce((s: number, it: any) => s + (Number(it.productCost) || (Number(it.buyingPriceSnapshot || it.product?.buyingPrice || 0) * (Number(it.quantity) || 1))), 0)),
    totalGrossProfit: row.total_profit != null ? Number(row.total_profit) : ((Number(row.subtotal) || 0) - (row.total_cost != null ? Number(row.total_cost) : (items.reduce((s: number, it: any) => s + (Number(it.productCost) || (Number(it.buyingPriceSnapshot || it.product?.buyingPrice || 0) * (Number(it.quantity) || 1))), 0)))),
    advancePayment: row.advance_payment != null && !isNaN(Number(row.advance_payment)) ? Math.max(0, Number(row.advance_payment)) : 0,
    advancePaymentMethod: row.advance_payment_method || undefined,
    advancePaymentNote: row.advance_payment_note || undefined,
    advancePaymentUpdatedAt: row.advance_payment_updated_at || undefined,
    advancePaymentUpdatedBy: row.advance_payment_updated_by || undefined,
    customerDue: (row.payment_status === 'Paid' || row.payment_status === 'PAID')
      ? 0
      : Math.max(0, Math.round(((Number(row.total_amount) || 0) - (row.advance_payment != null && !isNaN(Number(row.advance_payment)) ? Math.max(0, Number(row.advance_payment)) : 0)) * 100) / 100),
    dueAmount: (row.payment_status === 'Paid' || row.payment_status === 'PAID')
      ? 0
      : Math.max(0, Math.round(((Number(row.total_amount) || 0) - (row.advance_payment != null && !isNaN(Number(row.advance_payment)) ? Math.max(0, Number(row.advance_payment)) : 0)) * 100) / 100),
    ipAddress: row.ip_address || undefined,
    createdAt: row.created_at,
  };
}

export const DEFAULT_ORDER_PAGE_SIZE = 25;
export const MAX_ORDER_PAGE_SIZE = 100;

export interface OrderFilter {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  payment?: string;
  sortBy?: 'newest' | 'oldest' | 'amount-desc' | 'amount-asc' | string;
}

export interface OrderSummaryStats {
  totalAll: number;
  pendingCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  unverifiedDbblCount: number;
  totalRevenue: number;
  totalDeliveryValue: number;
  cancelledOrdersValue: number;
  cancelledProductsValue: number;
}

export interface PaginatedOrdersResult {
  orders: Order[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  summary: OrderSummaryStats;
}

export function sanitizeOrderPaginationParams(
  rawPage?: number | string | null,
  rawLimit?: number | string | null
): { page: number; limit: number; offset: number } {
  const parsedPage = typeof rawPage === 'string' ? parseInt(rawPage, 10) : Number(rawPage);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const parsedLimit = typeof rawLimit === 'string' ? parseInt(rawLimit, 10) : Number(rawLimit);
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit >= 1
      ? Math.min(MAX_ORDER_PAGE_SIZE, Math.floor(parsedLimit))
      : DEFAULT_ORDER_PAGE_SIZE;

  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

function buildOrderWhereClause(filter?: OrderFilter): { whereClause: string; bindings: any[] } {
  let where = ' WHERE 1=1';
  const bindings: any[] = [];

  // 1. Shipping / Courier Status Filter (database-level)
  const rawStatus = (filter?.status || '').trim();
  if (rawStatus && rawStatus.toLowerCase() !== 'all') {
    const statusKey = rawStatus.toLowerCase();
    if (statusKey === 'pending') {
      where += ` AND (
        LOWER(shipping_status) IN ('pending', 'processing')
        OR LOWER(COALESCE(courier_status, '')) LIKE '%pending%'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%pickup%'
      )`;
    } else if (statusKey === 'processing') {
      where += ` AND LOWER(shipping_status) = 'processing'`;
    } else if (statusKey === 'shipped') {
      where += ` AND (
        LOWER(shipping_status) = 'shipped'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%ship%'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%transit%'
      )`;
    } else if (statusKey === 'delivered') {
      where += ` AND (
        LOWER(shipping_status) = 'delivered'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%deliver%'
      )`;
    } else if (statusKey === 'cancelled') {
      where += ` AND (
        LOWER(shipping_status) = 'cancelled'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%cancel%'
        OR LOWER(COALESCE(courier_status, '')) LIKE '%return%'
      )`;
    } else {
      where += ` AND LOWER(shipping_status) = ?`;
      bindings.push(statusKey);
    }
  }

  // 2. Payment Status / Payment Method Filter (database-level)
  const rawPayment = (filter?.payment || '').trim();
  if (rawPayment && rawPayment.toLowerCase() !== 'all') {
    const paymentKey = rawPayment.toUpperCase();
    if (paymentKey === 'PAID') {
      where += ` AND UPPER(payment_status) = 'PAID'`;
    } else if (paymentKey === 'PARTIAL' || paymentKey === 'PARTIALLY_PAID') {
      where += ` AND (UPPER(payment_status) = 'PARTIAL' OR UPPER(payment_status) = 'PARTIALLY_PAID')`;
    } else if (paymentKey === 'DUE') {
      where += ` AND UPPER(payment_status) != 'PAID'`;
    } else if (rawPayment.toLowerCase() === 'dbbl') {
      where += ` AND LOWER(payment_method) = 'dbbl'`;
    } else if (rawPayment.toLowerCase() === 'cod') {
      where += ` AND LOWER(payment_method) = 'cod'`;
    }
  }

  // 3. Search Query Filter (database-level)
  const rawSearch = (filter?.search || '').trim();
  if (rawSearch) {
    const s = `%${rawSearch}%`;
    where += ` AND (
      order_number LIKE ?
      OR customer_phone LIKE ?
      OR customer_name LIKE ?
      OR customer_address LIKE ?
      OR COALESCE(customer_district, '') LIKE ?
      OR COALESCE(transaction_id, '') LIKE ?
      OR COALESCE(courier_waybill, '') LIKE ?
      OR COALESCE(consignment_id, '') LIKE ?
    )`;
    bindings.push(s, s, s, s, s, s, s, s);
  }

  return { whereClause: where, bindings };
}

function resolveOrderSortClause(sortBy?: string): string {
  switch ((sortBy || '').toLowerCase()) {
    case 'oldest':
    case 'date-asc':
    case 'created_asc':
      return ' ORDER BY created_at ASC, id ASC';
    case 'amount-desc':
    case 'total-desc':
      return ' ORDER BY total_amount DESC, created_at DESC';
    case 'amount-asc':
    case 'total-asc':
      return ' ORDER BY total_amount ASC, created_at DESC';
    case 'newest':
    case 'date-desc':
    case 'created_desc':
    default:
      return ' ORDER BY created_at DESC, id DESC';
  }
}

export async function getOrderSummaryStats(db: D1Database): Promise<OrderSummaryStats> {
  const row = await db
    .prepare(`
      SELECT
        COUNT(*) as total_all,
        SUM(CASE WHEN LOWER(shipping_status) IN ('pending', 'processing') OR LOWER(COALESCE(courier_status, '')) LIKE '%pending%' OR LOWER(COALESCE(courier_status, '')) LIKE '%pickup%' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN LOWER(shipping_status) = 'shipped' OR LOWER(COALESCE(courier_status, '')) LIKE '%ship%' OR LOWER(COALESCE(courier_status, '')) LIKE '%transit%' THEN 1 ELSE 0 END) as shipped_count,
        SUM(CASE WHEN LOWER(shipping_status) = 'delivered' OR LOWER(COALESCE(courier_status, '')) LIKE '%deliver%' THEN 1 ELSE 0 END) as delivered_count,
        SUM(CASE WHEN LOWER(shipping_status) = 'cancelled' OR LOWER(COALESCE(courier_status, '')) LIKE '%cancel%' OR LOWER(COALESCE(courier_status, '')) LIKE '%return%' THEN 1 ELSE 0 END) as cancelled_count,
        SUM(CASE WHEN LOWER(payment_method) = 'dbbl' AND UPPER(payment_status) != 'PAID' THEN 1 ELSE 0 END) as unverified_dbbl_count,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(SUM(delivery_fee), 0) as total_delivery_value,
        COALESCE(SUM(CASE WHEN LOWER(shipping_status) = 'cancelled' OR LOWER(COALESCE(courier_status, '')) LIKE '%cancel%' OR LOWER(COALESCE(courier_status, '')) LIKE '%return%' THEN total_amount ELSE 0 END), 0) as cancelled_orders_value,
        COALESCE(SUM(CASE WHEN LOWER(shipping_status) = 'cancelled' OR LOWER(COALESCE(courier_status, '')) LIKE '%cancel%' OR LOWER(COALESCE(courier_status, '')) LIKE '%return%' THEN subtotal ELSE 0 END), 0) as cancelled_products_value
      FROM orders
    `)
    .first<Record<string, any>>();

  return {
    totalAll: Number(row?.total_all) || 0,
    pendingCount: Number(row?.pending_count) || 0,
    shippedCount: Number(row?.shipped_count) || 0,
    deliveredCount: Number(row?.delivered_count) || 0,
    cancelledCount: Number(row?.cancelled_count) || 0,
    unverifiedDbblCount: Number(row?.unverified_dbbl_count) || 0,
    totalRevenue: Number(row?.total_revenue) || 0,
    totalDeliveryValue: Number(row?.total_delivery_value) || 0,
    cancelledOrdersValue: Number(row?.cancelled_orders_value) || 0,
    cancelledProductsValue: Number(row?.cancelled_products_value) || 0,
  };
}

function normalizeBdPhoneKey(rawPhone?: string | null): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 11 ? digits.slice(-11) : digits;
}

export async function attachCustomerOrderStatsToOrders(
  db: D1Database,
  orders: Order[]
): Promise<Order[]> {
  if (!db || !Array.isArray(orders) || orders.length === 0) return orders;
  try {
    const rawCandidateSet = new Set<string>();
    const normalizedKeys = new Set<string>();
    for (const ord of orders) {
      const raw = String(ord?.customer?.phone || '').trim();
      if (!raw) continue;
      rawCandidateSet.add(raw);
      const norm = normalizeBdPhoneKey(raw);
      if (norm) {
        normalizedKeys.add(norm);
        rawCandidateSet.add(norm);
        if (norm.length === 11 && norm.startsWith('01')) {
          rawCandidateSet.add(`+88${norm}`);
          rawCandidateSet.add(`88${norm}`);
        }
      }
    }
    if (normalizedKeys.size === 0 || rawCandidateSet.size === 0) return orders;

    const statsByPhone = new Map<string, CustomerOrderStats>();
    const candidates = Array.from(rawCandidateSet);
    const CHUNK_SIZE = 75;

    for (let i = 0; i < candidates.length; i += CHUNK_SIZE) {
      const chunk = candidates.slice(i, i + CHUNK_SIZE);
      const placeholders = chunk.map(() => '?').join(', ');
      const sql = `SELECT customer_phone, shipping_status, courier_status FROM orders WHERE customer_phone IN (${placeholders})`;
      const res = await db.prepare(sql).bind(...chunk).all<{
        customer_phone?: string;
        shipping_status?: string;
        courier_status?: string | null;
      }>();
      const rows = Array.isArray(res?.results) ? res.results : [];
      for (const row of rows) {
        const key = normalizeBdPhoneKey(row.customer_phone);
        if (!key) continue;
        const curr = statsByPhone.get(key) || {
          totalOrders: 0,
          deliveredCount: 0,
          cancelledCount: 0,
          pendingCount: 0,
          shippedCount: 0,
        };
        curr.totalOrders += 1;
        const ship = String(row.shipping_status || '').toLowerCase();
        const cour = String(row.courier_status || '').toLowerCase();
        if (ship === 'cancelled' || cour.includes('cancel') || cour.includes('return')) {
          curr.cancelledCount += 1;
        } else if (ship === 'delivered' || cour.includes('deliver')) {
          curr.deliveredCount += 1;
        } else if (ship === 'shipped' || cour.includes('ship') || cour.includes('transit')) {
          curr.shippedCount += 1;
        } else {
          curr.pendingCount += 1;
        }
        statsByPhone.set(key, curr);
      }
    }

    if (statsByPhone.size === 0) return orders;

    return orders.map((ord) => {
      const key = normalizeBdPhoneKey(ord?.customer?.phone);
      const stats = key ? statsByPhone.get(key) : undefined;
      return stats ? { ...ord, customerOrderStats: stats } : ord;
    });
  } catch {
    return orders;
  }
}

export async function getPaginatedOrders(
  db: D1Database,
  filter?: OrderFilter
): Promise<PaginatedOrdersResult> {
  const { page, limit, offset } = sanitizeOrderPaginationParams(filter?.page, filter?.limit);
  const { whereClause, bindings } = buildOrderWhereClause(filter);
  const orderClause = resolveOrderSortClause(filter?.sortBy);

  // 1. Filtered total count
  const countQuery = `SELECT COUNT(*) as total FROM orders${whereClause}`;
  const countStmt = db.prepare(countQuery);
  const boundCount = bindings.length > 0 ? countStmt.bind(...bindings) : countStmt;
  const countRow = await boundCount.first<{ total: number }>();
  const total = Number(countRow?.total) || 0;

  // 2. Paginated rows at database level
  const dataQuery = `SELECT * FROM orders${whereClause}${orderClause} LIMIT ? OFFSET ?`;
  const dataStmt = db.prepare(dataQuery);
  const boundData = dataStmt.bind(...bindings, limit, offset);
  const result = await boundData.all<OrderRow>();
  const baseOrders = (result.results || []).map(rowToOrder);
  const orders = await attachCustomerOrderStatsToOrders(db, baseOrders);

  // 3. Aggregate summary stats across orders table
  const summary = await getOrderSummaryStats(db);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    orders,
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
    summary,
  };
}

export async function getAllOrders(
  db: D1Database,
  options?: OrderFilter
): Promise<Order[]> {
  const { limit, offset } = sanitizeOrderPaginationParams(options?.page, options?.limit);
  const { whereClause, bindings } = buildOrderWhereClause(options);
  const orderClause = resolveOrderSortClause(options?.sortBy);

  const query = `SELECT * FROM orders${whereClause}${orderClause} LIMIT ? OFFSET ?`;
  const stmt = db.prepare(query);
  const bound = stmt.bind(...bindings, limit, offset);
  const result = await bound.all<OrderRow>();

  if (!result.results) return [];
  return result.results.map(rowToOrder);
}

export async function getOrderById(db: D1Database, idOrNumber: string): Promise<Order | null> {
  await ensureOrderTableSchema(db);
  const query = 'SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1';
  const row = await db.prepare(query).bind(idOrNumber, idOrNumber).first<OrderRow>();
  return row ? rowToOrder(row) : null;
}

export type CourierIdentifierMatchResult =
  | {
      status: 'found';
      order: Order;
    }
  | {
      status: 'ambiguous';
      error: string;
      matchedBy: 'invoice' | 'consignment_id' | 'courier_waybill';
      count: number;
      identifier: string;
      order?: null;
    }
  | {
      status: 'not_found';
      order?: null;
    };

/**
 * Finds an order in D1 matching courier identifiers with deterministic precedence:
 * Invoice / Order Number > Consignment ID > Tracking / Waybill Code.
 *
 * Strict constraints:
 * - Strict exact equality (`=`) - absolutely no substring or wildcard matching (`LIKE '%...%'`).
 * - Fully parameterized queries against D1.
 * - If multiple rows match (legacy duplicate collision), returns `{ status: 'ambiguous' }` to abort mutation.
 */
export async function findOrderByCourierIdentifier(
  db: D1Database,
  identifier: { invoice?: string | number; consignmentId?: string | number; trackingCode?: string }
): Promise<CourierIdentifierMatchResult> {
  if (!db) {
    return { status: 'not_found', order: null };
  }

  const inv = identifier?.invoice !== undefined && identifier?.invoice !== null ? String(identifier.invoice).trim() : '';
  const cid = identifier?.consignmentId !== undefined && identifier?.consignmentId !== null ? String(identifier.consignmentId).trim() : '';
  const track = identifier?.trackingCode !== undefined && identifier?.trackingCode !== null ? String(identifier.trackingCode).trim() : '';

  if (!inv && !cid && !track) {
    return { status: 'not_found', order: null };
  }

  await ensureOrderTableSchema(db);

  // 1. Deterministic Precedence Tier 1: Invoice / Order Number / Order ID
  if (inv) {
    const cleanInv = inv.startsWith('#') ? inv.slice(1).trim() : inv;
    const directMatches = await db
      .prepare('SELECT * FROM orders WHERE id = ? OR order_number = ? OR order_number = ? LIMIT 2')
      .bind(inv, inv, cleanInv || inv)
      .all<OrderRow>();

    const rows = directMatches?.results || [];
    if (rows.length > 1) {
      return {
        status: 'ambiguous',
        error: `Ambiguous order match: multiple records (${rows.length}) found for invoice/order number "${inv}".`,
        matchedBy: 'invoice',
        count: rows.length,
        identifier: inv,
        order: null,
      };
    }
    if (rows.length === 1) {
      return {
        status: 'found',
        order: rowToOrder(rows[0]),
      };
    }
  }

  // 2. Deterministic Precedence Tier 2: Consignment ID
  if (cid) {
    const byCid = await db
      .prepare('SELECT * FROM orders WHERE consignment_id = ? LIMIT 2')
      .bind(cid)
      .all<OrderRow>();

    const rows = byCid?.results || [];
    if (rows.length > 1) {
      return {
        status: 'ambiguous',
        error: `Ambiguous order match: multiple records (${rows.length}) found for consignment ID "${cid}".`,
        matchedBy: 'consignment_id',
        count: rows.length,
        identifier: cid,
        order: null,
      };
    }
    if (rows.length === 1) {
      return {
        status: 'found',
        order: rowToOrder(rows[0]),
      };
    }
  }

  // 3. Deterministic Precedence Tier 3: Courier Waybill / Tracking Code
  if (track) {
    const byTrack = await db
      .prepare('SELECT * FROM orders WHERE courier_waybill = ? LIMIT 2')
      .bind(track)
      .all<OrderRow>();

    const rows = byTrack?.results || [];
    if (rows.length > 1) {
      return {
        status: 'ambiguous',
        error: `Ambiguous order match: multiple records (${rows.length}) found for tracking/waybill code "${track}".`,
        matchedBy: 'courier_waybill',
        count: rows.length,
        identifier: track,
        order: null,
      };
    }
    if (rows.length === 1) {
      return {
        status: 'found',
        order: rowToOrder(rows[0]),
      };
    }
  }

  return { status: 'not_found', order: null };
}

/**
 * Cryptographically secure, collision-resistant order number generator for Rongdhonu Trade.
 * Produces customer-facing format: RT-YYYY-XXXXXXXX (e.g. RT-2026-48291053).
 * Uses native Web Crypto API CSPRNG combined with high-resolution clock entropy for 100 million space per year.
 */
export function generateSecureOrderNumber(year: number = new Date().getFullYear()): string {
  const randomBytes = new Uint32Array(2);
  // Cryptographically secure pseudorandom number generation (CSPRNG)
  crypto.getRandomValues(randomBytes);
  // Generate 8 collision-resistant digits (10,000,000 to 99,999,999) mixing CSPRNG with millisecond clock
  const timeEntropy = (Date.now() & 0x3fffffff) >>> 0;
  const combined = ((randomBytes[0] ^ timeEntropy) >>> 0);
  const randNum = 10000000 + (combined % 90000000);
  return `RT-${year}-${randNum}`;
}

export async function insertOrder(
  db: D1Database,
  order: Order,
  options?: { isPrivilegedAdmin?: boolean; ipAddress?: string }
): Promise<Order> {
  if (!order) {
    throw new Error('Invalid order payload: order object is required.');
  }

  // 1. Prevent IDOR: Never return an existing order on duplicate submit!
  let orderId = (order.id || '').trim();
  if (orderId) {
    const existing = await getOrderById(db, orderId);
    if (existing) {
      throw new Error(`Order with ID "${orderId}" already exists. Cannot overwrite existing order.`);
    }
  } else {
    // Security Hardening: Use CSPRNG randomUUID for collision-resistant order ID
    const randPart = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    orderId = `ord-${Date.now()}-${randPart}`;
  }

  // Ensure collision-free unique orderNumber with bounded retry loop.
  // Prefer authoritative server-side generation over client-side generation.
  const maxRetries = 5;
  let orderNumber = generateSecureOrderNumber();
  let attempts = 0;
  let uniqueFound = false;

  while (attempts < maxRetries && !uniqueFound) {
    const existingByNum = await getOrderById(db, orderNumber);
    if (!existingByNum) {
      uniqueFound = true;
      break;
    }
    orderNumber = generateSecureOrderNumber();
    attempts++;
  }

  if (!uniqueFound) {
    const fallbackBuf = new Uint32Array(1);
    crypto.getRandomValues(fallbackBuf);
    const fallbackRand = 100 + (fallbackBuf[0] % 900);
    orderNumber = `RT-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}${fallbackRand}`;
  }

  // 2. Validate customer information
  if (!order.customer?.fullName || !order.customer?.phone || !order.customer?.fullAddress) {
    throw new Error('Customer full name, phone number, and delivery address are required.');
  }

  const cleanCustomerPhone = order.customer.phone.replace(/\D/g, '');
  if (cleanCustomerPhone.length < 11) {
    throw new Error('A valid 11-digit Bangladeshi contact phone number is required.');
  }

  // 3. Validate items & prevent missing items
  if (!Array.isArray(order.items) || order.items.length === 0) {
    throw new Error('Order must contain at least one item.');
  }

  // 4. Parallel Batch Fetch: Retrieve Store Settings, Product records, and optional Coupon concurrently
  const productIds = Array.from(
    new Set(
      order.items
        .map((it) => (it as any)?.productId || it?.product?.id)
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    )
  );
  const cleanCouponCode = order.couponCode && order.couponCode.trim() ? order.couponCode.trim().toUpperCase() : '';
  const couponCols = cleanCouponCode ? await ensureCouponTableSchema(db) : null;
  const couponSelectCols = buildCouponSelectColumns(couponCols || undefined);

  const [storeSettings, couponRow, d1ProductList] = await Promise.all([
    getStoreSettings(db),
    cleanCouponCode
      ? db
          .prepare(`SELECT ${couponSelectCols} FROM coupons WHERE UPPER(code) = ?`)
          .bind(cleanCouponCode)
          .first<CouponRow>()
      : Promise.resolve(null),
    getProductsByIds(db, productIds, { includeBuyingPrice: true }),
  ]);

  const productMap = new Map<string, Product>();
  for (const p of d1ProductList) {
    productMap.set(p.id, p);
  }

  // Anti-Spam & Blocked Numbers Enforcement
  if (storeSettings.blockedPhoneNumbers && Array.isArray(storeSettings.blockedPhoneNumbers)) {
    const isBlocked = storeSettings.blockedPhoneNumbers.some((p: string) => {
      const cleanP = (p || '').replace(/\D/g, '');
      return cleanP && (cleanCustomerPhone === cleanP || cleanCustomerPhone.endsWith(cleanP));
    });
    if (isBlocked) {
      throw new Error('Order submission is temporarily restricted for this contact number. Please reach out to customer support.');
    }
  }

  // 4. Validate items & prevent negative / zero / fractional quantities
  if (!Array.isArray(order.items) || order.items.length === 0) {
    throw new Error('Order must contain at least one item.');
  }

  let authoritativeSubtotal = 0;
  let totalOrderCost = 0;
  const verifiedItems: CartItem[] = [];
  const aggregatedQtyByProdId = new Map<string, number>();

  for (const it of order.items) {
    const prodId = it?.product?.id || (it as any)?.productId;
    const rawQty = it?.quantity;

    if (!prodId) {
      throw new Error('Order item is missing a valid product ID.');
    }

    if (
      typeof rawQty !== 'number' ||
      !Number.isFinite(rawQty) ||
      !Number.isInteger(rawQty) ||
      rawQty < 1 ||
      rawQty > 100
    ) {
      throw new Error(`Invalid item quantity for "${it?.product?.title || prodId}". Must be an integer between 1 and 100.`);
    }

    const d1Product = productMap.get(prodId);
    if (!d1Product) {
      throw new Error(`Product "${it?.product?.title || prodId}" does not exist.`);
    }

    if (d1Product.status && d1Product.status !== 'active') {
      throw new Error(`Product "${d1Product.title}" is inactive or unavailable for ordering.`);
    }

    aggregatedQtyByProdId.set(prodId, (aggregatedQtyByProdId.get(prodId) || 0) + rawQty);

    const sellingPrice = getProductSizePrice(d1Product, it?.selectedSize);
    const buyingPrice = Number(d1Product.buyingPrice) || 0;
    const itemRevenue = sellingPrice * rawQty;
    const itemCost = buyingPrice * rawQty;
    const itemGrossProfit = itemRevenue - itemCost;

    authoritativeSubtotal += itemRevenue;
    totalOrderCost += itemCost;

    verifiedItems.push({
      ...it,
      quantity: rawQty,
      buyingPriceSnapshot: buyingPrice,
      sellingPriceSnapshot: sellingPrice,
      productCost: itemCost,
      productGrossProfit: itemGrossProfit,
      product: {
        ...d1Product,
        price: sellingPrice,
      },
    });
  }

  // Stock availability check against aggregated quantities (prevents overselling across duplicate lines)
  for (const [prodId, totalQty] of aggregatedQtyByProdId.entries()) {
    const d1Product = productMap.get(prodId)!;
    if (d1Product.stock < totalQty) {
      throw new Error(
        `Insufficient stock for "${d1Product.title}". Requested: ${totalQty}, Available: ${d1Product.stock}`
      );
    }
  }

  const totalGrossProfit = authoritativeSubtotal - totalOrderCost;

  // 5. Authoritative delivery fee from D1 store settings
  const deliveryZone = order.customer.deliveryZone === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
  const authoritativeDeliveryFee = deliveryZone === 'outside_dhaka'
    ? Number(storeSettings.outsideDhakaFee) || 150
    : Number(storeSettings.insideDhakaFee) || 80;

  // 6. Authoritative promo / voucher validation and discount calculation
  let authoritativeDiscount = 0;
  let finalCouponCode: string | null = null;

  if (couponRow && couponRow.is_active) {
    const coupon = rowToCoupon(couponRow);
    if (coupon.maxUses != null && coupon.maxUses > 0 && (coupon.usedCount ?? 0) >= coupon.maxUses) {
      throw new Error(`Promo code "${coupon.code}" has reached its maximum usage limit.`);
    }

    if (coupon.onePerCustomer) {
      const suffix11 = cleanCustomerPhone.slice(-11);
      const prevUsage = await db
        .prepare(
          `SELECT id FROM orders
           WHERE UPPER(coupon_code) = ?
             AND shipping_status != 'Cancelled'
             AND (customer_phone = ? OR customer_phone LIKE ?)
           LIMIT 1`
        )
        .bind(coupon.code, cleanCustomerPhone, `%${suffix11}`)
        .first<{ id: string }>();
      if (prevUsage) {
        throw new Error(`You have already used promo code "${coupon.code}" with this phone number.`);
      }
    }

    const minSpend = coupon.minSpend || 0;
    if (authoritativeSubtotal >= minSpend) {
      finalCouponCode = coupon.code;
      if (coupon.discountType === 'percentage') {
        const clampedPercentage = Math.min(100, Math.max(0, Number(coupon.discountValue) || 0));
        authoritativeDiscount = Math.round((authoritativeSubtotal * clampedPercentage) / 100);
      } else if (coupon.discountType === 'fixed') {
        authoritativeDiscount = Math.min(authoritativeSubtotal, Math.max(0, Number(coupon.discountValue) || 0));
      } else if (coupon.discountType === 'free_shipping') {
        authoritativeDiscount = authoritativeDeliveryFee;
      }
    }
  }

  authoritativeDiscount = Math.min(authoritativeSubtotal, Math.max(0, authoritativeDiscount));

  // 7. Authoritative total amount
  const authoritativeTotalAmount = Math.max(0, authoritativeSubtotal + authoritativeDeliveryFee - authoritativeDiscount);

  // 8. Authoritative Security Enforcement: Forced initial Payment and Shipping status
  // Client cannot claim "PAID" or "Shipped" on order creation!
  const paymentMethod = order.paymentMethod === 'dbbl' ? 'dbbl' : 'COD';
  const paymentStatus = paymentMethod === 'dbbl' ? 'Unverified' : 'Pending';
  const shippingStatus = 'Pending';

  // Format recipient address cleanly
  let customerFullAddress = order.customer.fullAddress.trim();
  if (order.customer.area && !customerFullAddress.toLowerCase().includes(order.customer.area.trim().toLowerCase())) {
    customerFullAddress = `${customerFullAddress}, ${order.customer.area.trim()}`;
  }

  // 9. Construct atomic D1 batch transaction (order insertion + stock deductions)
  await ensureOrderTableSchema(db);

  const isPrivilegedAdmin = options?.isPrivilegedAdmin === true || (order as any)._isPrivilegedAdmin === true;
  const rawAdvance = isPrivilegedAdmin && order.advancePayment != null ? Number(order.advancePayment) : 0;
  const initialAdvance = Number.isFinite(rawAdvance) && rawAdvance > 0
    ? Math.min(authoritativeTotalAmount, Math.max(0, rawAdvance))
    : 0;
  const advanceMethod = initialAdvance > 0 && order.advancePaymentMethod ? String(order.advancePaymentMethod).trim() : null;
  const advanceNote = initialAdvance > 0 && order.advancePaymentNote ? String(order.advancePaymentNote).trim() : null;
  const advanceUpdatedAt = initialAdvance > 0 ? (order.advancePaymentUpdatedAt || new Date().toISOString()) : null;
  const advanceUpdatedBy = initialAdvance > 0 ? (order.advancePaymentUpdatedBy || order.userId || 'system') : null;
  const customerIp = options?.ipAddress || (order as any).ipAddress || null;

  const insertSql = `
    INSERT INTO orders (
      id, order_number, user_id, user_email,
      customer_name, customer_phone, customer_address, customer_district, customer_zone, customer_notes,
      items_json, subtotal, delivery_fee, total_amount, coupon_code, discount_amount,
      payment_method, payment_status, transaction_id,
      shipping_status, courier_name, courier_waybill, consignment_id, courier_status,
      courier_booking_json, dbbl_details_json, card_details_json, last_courier_sync,
      total_cost, total_profit,
      advance_payment, advance_payment_method, advance_payment_note, advance_payment_updated_at, advance_payment_updated_by,
      ip_address,
      created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?,
      ?, ?, ?, ?, ?,
      ?,
      ?, CURRENT_TIMESTAMP
    );
  `;

  const stockStatements = Array.from(aggregatedQtyByProdId.entries()).map(([prodId, totalQty]) => {
    return db
      .prepare(
        'UPDATE products SET stock = CASE WHEN stock >= ? THEN stock - ? ELSE -1 END, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      )
      .bind(totalQty, totalQty, prodId);
  });

  const shouldEnforceCouponAtomic = Boolean(
    finalCouponCode && couponCols && couponCols.has('used_count') && couponCols.has('max_uses')
  );
  const couponRedemptionStmt = shouldEnforceCouponAtomic
    ? db
        .prepare(
          `UPDATE coupons
           SET used_count = COALESCE(used_count, 0) + 1
           WHERE UPPER(code) = ?
             AND is_active = 1
             AND (max_uses IS NULL OR max_uses <= 0 OR COALESCE(used_count, 0) < max_uses)`
        )
        .bind(finalCouponCode!)
    : null;

  let currentOrderNumber = orderNumber;
  let batchSuccess = false;
  let collisionRetries = 0;

  while (!batchSuccess && collisionRetries < maxRetries) {
    const orderInsertStmt = db
      .prepare(insertSql)
      .bind(
        orderId,
        currentOrderNumber,
        order.userId || null,
        order.userEmail || null,
        order.customer.fullName.trim(),
        cleanCustomerPhone,
        customerFullAddress,
        order.customer.district || null,
        deliveryZone,
        order.customer.notes || null,
        JSON.stringify(verifiedItems),
        authoritativeSubtotal,
        authoritativeDeliveryFee,
        authoritativeTotalAmount,
        finalCouponCode,
        authoritativeDiscount,
        paymentMethod,
        paymentStatus,
        order.transactionId || null,
        shippingStatus,
        null, // Courier name initial null
        null, // Courier waybill initial null
        null, // Consignment ID initial null
        null, // Courier status initial null
        null,
        order.dbblDetails ? JSON.stringify(order.dbblDetails) : null,
        null,
        null,
        totalOrderCost,
        totalGrossProfit,
        initialAdvance,
        advanceMethod,
        advanceNote,
        advanceUpdatedAt,
        advanceUpdatedBy,
        customerIp,
        order.createdAt || new Date().toISOString()
      );

    try {
      const batchStmts: D1PreparedStatement[] = [orderInsertStmt, ...stockStatements];
      if (couponRedemptionStmt) {
        batchStmts.push(couponRedemptionStmt);
      }
      const batchResults = await db.batch(batchStmts);
      const failed = batchResults.find((r) => !r.success);
      if (failed) {
        const errorText = failed.error || '';
        if (errorText.includes('UNIQUE constraint') && errorText.includes('order_number') && collisionRetries + 1 < maxRetries) {
          collisionRetries++;
          currentOrderNumber = generateSecureOrderNumber();
          continue;
        }
        if (errorText.includes('INSUFFICIENT_STOCK')) {
          throw new Error('One or more items in your cart sold out during checkout. Please refresh your cart.');
        }
        console.error('Database transaction error during order placement batch:', errorText);
        throw new Error('Database transaction failed during order placement.');
      }

      // Verify that every stock update statement actually affected exactly 1 row
      const aggregatedEntries = Array.from(aggregatedQtyByProdId.entries());
      const stockResults = batchResults.slice(1, 1 + aggregatedEntries.length);
      let stockFailureIndex = -1;

      for (let i = 0; i < aggregatedEntries.length; i++) {
        const sRes = stockResults[i];
        const changes = sRes?.meta?.changes ?? (sRes as any)?.changes ?? sRes?.meta?.rows_written ?? 0;
        if (changes < 1) {
          stockFailureIndex = i;
          break;
        }
      }

      const couponResult = couponRedemptionStmt ? batchResults[1 + aggregatedEntries.length] : null;
      const couponChanges = couponResult
        ? (couponResult?.meta?.changes ?? (couponResult as any)?.changes ?? couponResult?.meta?.rows_written ?? 0)
        : 1;

      if (stockFailureIndex !== -1) {
        // Atomic rollback: Delete the placed order, revert stock deductions, and revert coupon increment if applied
        const rollbackStatements: D1PreparedStatement[] = [
          db.prepare('DELETE FROM orders WHERE id = ?').bind(orderId),
        ];
        for (let i = 0; i < aggregatedEntries.length; i++) {
          if (i === stockFailureIndex) continue;
          const sRes = stockResults[i];
          const changes = sRes?.meta?.changes ?? (sRes as any)?.changes ?? sRes?.meta?.rows_written ?? 0;
          if (changes >= 1) {
            const [prodId, qty] = aggregatedEntries[i];
            rollbackStatements.push(
              db
                .prepare('UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
                .bind(qty, prodId)
            );
          }
        }
        if (couponRedemptionStmt && couponChanges >= 1 && finalCouponCode) {
          rollbackStatements.push(
            db
              .prepare('UPDATE coupons SET used_count = MAX(0, COALESCE(used_count, 0) - 1) WHERE UPPER(code) = ?')
              .bind(finalCouponCode)
          );
        }
        await db.batch(rollbackStatements).catch((rbErr) => {
          console.error('Rollback batch error:', rbErr);
        });
        const failedProdId = aggregatedEntries[stockFailureIndex][0];
        const failedProduct = productMap.get(failedProdId);
        throw new Error(`Insufficient stock for "${failedProduct?.title || failedProdId}". Stock was claimed by a concurrent order.`);
      }

      if (couponRedemptionStmt && couponChanges < 1 && finalCouponCode) {
        // Concurrent request claimed the final coupon slot; rollback order and all stock deductions atomically
        const rollbackStatements: D1PreparedStatement[] = [
          db.prepare('DELETE FROM orders WHERE id = ?').bind(orderId),
        ];
        for (let i = 0; i < aggregatedEntries.length; i++) {
          const [prodId, qty] = aggregatedEntries[i];
          rollbackStatements.push(
            db
              .prepare('UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
              .bind(qty, prodId)
          );
        }
        await db.batch(rollbackStatements).catch((rbErr) => {
          console.error('Coupon rollback batch error:', rbErr);
        });
        throw new Error(`Promo code "${finalCouponCode}" has reached its maximum usage limit.`);
      }

      batchSuccess = true;
    } catch (batchErr: any) {
      const errorMsg = batchErr?.message || '';
      if (errorMsg.includes('UNIQUE constraint') && errorMsg.includes('order_number') && collisionRetries + 1 < maxRetries) {
        collisionRetries++;
        currentOrderNumber = generateSecureOrderNumber();
        continue;
      }
      if (errorMsg.includes('INSUFFICIENT_STOCK')) {
        throw new Error('One or more items in your cart sold out during checkout. Please refresh your cart.');
      }
      throw batchErr;
    }
  }

  if (!batchSuccess) {
    throw new Error('Could not allocate a unique order number after multiple attempts. Please try again.');
  }

  const saved = await getOrderById(db, orderId);
  if (!saved) throw new Error('Order could not be verified in D1 after batch insert');
  return saved;
}

export async function updateOrderInD1(
  db: D1Database,
  id: string,
  updates: Partial<Order>
): Promise<Order> {
  const existing = await getOrderById(db, id);
  if (!existing) {
    throw new Error(`Order with ID "${id}" does not exist in D1 database.`);
  }

  const merged: Order = {
    ...existing,
    ...updates,
    customer: updates.customer ? { ...existing.customer, ...updates.customer } : existing.customer,
    items: updates.items ? updates.items : existing.items,
    dbblDetails: updates.dbblDetails !== undefined ? updates.dbblDetails : existing.dbblDetails,
    courierBooking: updates.courierBooking !== undefined ? updates.courierBooking : existing.courierBooking,
  };

  // Recalculate cost & gross profit snapshots if items are updated
  let calculatedCost = merged.totalCost != null ? merged.totalCost : existing.totalCost;
  let calculatedProfit = merged.totalGrossProfit != null ? merged.totalGrossProfit : existing.totalGrossProfit;
  if (updates.items && Array.isArray(updates.items)) {
    let costSum = 0;
    for (const it of updates.items) {
      const buyingPrice = Number(it.buyingPriceSnapshot ?? it.product?.buyingPrice ?? 0);
      const qty = Number(it.quantity) || 1;
      costSum += buyingPrice * qty;
    }
    calculatedCost = costSum;
    calculatedProfit = Number(merged.subtotal) - costSum;
  }

  const advancePaymentToSave = merged.advancePayment != null && !isNaN(Number(merged.advancePayment))
    ? Math.max(0, Number(merged.advancePayment))
    : (existing.advancePayment ?? 0);
  const advanceMethodToSave = merged.advancePaymentMethod !== undefined
    ? (merged.advancePaymentMethod || null)
    : (existing.advancePaymentMethod || null);
  const advanceNoteToSave = merged.advancePaymentNote !== undefined
    ? (merged.advancePaymentNote || null)
    : (existing.advancePaymentNote || null);
  const advanceUpdatedAtToSave = merged.advancePaymentUpdatedAt !== undefined
    ? (merged.advancePaymentUpdatedAt || null)
    : (existing.advancePaymentUpdatedAt || null);
  const advanceUpdatedByToSave = merged.advancePaymentUpdatedBy !== undefined
    ? (merged.advancePaymentUpdatedBy || null)
    : (existing.advancePaymentUpdatedBy || null);

  // Determine state transitions for inventory
  const wasCancelled = existing.shippingStatus === 'Cancelled';
  const isNowCancelled = (updates.shippingStatus !== undefined ? updates.shippingStatus : existing.shippingStatus) === 'Cancelled';

  // 1. Concurrency guard for transition to Cancelled
  if (updates.shippingStatus === 'Cancelled' && !wasCancelled) {
    const cancelGuard = await db
      .prepare("UPDATE orders SET shipping_status = 'Cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND shipping_status != 'Cancelled'")
      .bind(id)
      .run();
    const changes = cancelGuard.meta?.changes ?? (cancelGuard as any)?.changes ?? (cancelGuard as any)?.rows_written ?? 0;
    if (changes === 0) {
      // Order was already cancelled concurrently by another request
      return (await getOrderById(db, id)) || existing;
    }
  }

  // 2. Concurrency guard for transition from Cancelled (Reactivation)
  if (wasCancelled && updates.shippingStatus && updates.shippingStatus !== 'Cancelled') {
    const reactivateGuard = await db
      .prepare("UPDATE orders SET shipping_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND shipping_status = 'Cancelled'")
      .bind(updates.shippingStatus, id)
      .run();
    const changes = reactivateGuard.meta?.changes ?? (reactivateGuard as any)?.changes ?? (reactivateGuard as any)?.rows_written ?? 0;
    if (changes === 0) {
      // Order was already reactivated concurrently by another request
      return (await getOrderById(db, id)) || existing;
    }
  }

  // 3. Aggregate currently persisted inventory (only if existing order was holding inventory)
  const persistedQtyMap = new Map<string, number>();
  if (!wasCancelled && Array.isArray(existing.items)) {
    for (const it of existing.items) {
      const pid = String(it?.product?.id || (it as any)?.productId || '').trim();
      const qty = Number(it.quantity) || 0;
      if (pid && qty > 0) {
        persistedQtyMap.set(pid, (persistedQtyMap.get(pid) || 0) + qty);
      }
    }
  }

  // 4. Aggregate newly requested inventory (only if new state holds inventory, i.e. not cancelled)
  const newQtyMap = new Map<string, number>();
  if (!isNowCancelled) {
    const targetItems = updates.items !== undefined ? updates.items : existing.items;
    if (Array.isArray(targetItems)) {
      for (const it of targetItems) {
        const pid = String(it?.product?.id || (it as any)?.productId || '').trim();
        const rawQty = it.quantity;
        if (
          typeof rawQty !== 'number' ||
          !Number.isFinite(rawQty) ||
          !Number.isInteger(rawQty) ||
          rawQty < 1 ||
          rawQty > 100
        ) {
          throw new Error(`Invalid item quantity for "${pid}". Must be an integer between 1 and 100.`);
        }
        if (pid) {
          newQtyMap.set(pid, (newQtyMap.get(pid) || 0) + rawQty);
        }
      }
    }
  }

  // 5. Compute inventory deltas across all involved product IDs
  const allProductIds = Array.from(new Set([...persistedQtyMap.keys(), ...newQtyMap.keys()]));
  const stockStatements: D1PreparedStatement[] = [];

  for (const pid of allProductIds) {
    const oldQty = persistedQtyMap.get(pid) || 0;
    const newQty = newQtyMap.get(pid) || 0;
    const delta = newQty - oldQty;

    if (delta > 0) {
      // Additional stock claimed: engine-level guard against overselling
      stockStatements.push(
        db
          .prepare(
            'UPDATE products SET stock = CASE WHEN stock >= ? THEN stock - ? ELSE -1 END, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
          )
          .bind(delta, delta, pid)
      );
    } else if (delta < 0) {
      // Surplus stock released back to inventory
      stockStatements.push(
        db
          .prepare('UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .bind(Math.abs(delta), pid)
      );
    }
  }

  const updateSql = `
    UPDATE orders SET
      customer_name = ?,
      customer_phone = ?,
      customer_address = ?,
      customer_district = ?,
      customer_zone = ?,
      customer_notes = ?,
      items_json = ?,
      subtotal = ?,
      delivery_fee = ?,
      total_amount = ?,
      coupon_code = ?,
      discount_amount = ?,
      payment_method = ?,
      payment_status = ?,
      transaction_id = ?,
      shipping_status = ?,
      courier_name = ?,
      courier_waybill = ?,
      consignment_id = ?,
      courier_status = ?,
      courier_booking_json = ?,
      dbbl_details_json = ?,
      card_details_json = ?,
      last_courier_sync = ?,
      total_cost = ?,
      total_profit = ?,
      advance_payment = ?,
      advance_payment_method = ?,
      advance_payment_note = ?,
      advance_payment_updated_at = ?,
      advance_payment_updated_by = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?;
  `;

  const orderUpdateStmt = db.prepare(updateSql).bind(
    merged.customer.fullName,
    merged.customer.phone,
    merged.customer.fullAddress,
    merged.customer.district || null,
    merged.customer.deliveryZone || 'inside_dhaka',
    merged.customer.notes || null,
    JSON.stringify(merged.items || []),
    merged.subtotal,
    merged.deliveryFee,
    merged.totalAmount,
    merged.couponCode || null,
    merged.discountAmount || 0,
    merged.paymentMethod,
    merged.paymentStatus,
    merged.transactionId || null,
    merged.shippingStatus,
    merged.courierName || null,
    merged.courierWaybill || null,
    merged.consignmentId || null,
    merged.courierStatus || null,
    merged.courierBooking ? JSON.stringify(merged.courierBooking) : null,
    merged.dbblDetails ? JSON.stringify(merged.dbblDetails) : null,
    merged.cardDetails ? JSON.stringify(merged.cardDetails) : null,
    merged.lastCourierSync || null,
    calculatedCost != null ? calculatedCost : null,
    calculatedProfit != null ? calculatedProfit : null,
    advancePaymentToSave,
    advanceMethodToSave,
    advanceNoteToSave,
    advanceUpdatedAtToSave,
    advanceUpdatedByToSave,
    id
  );

  // 6. Execute atomic batch update (stock delta updates + coupon slot release/reclaim + order updates)
  const extraCouponStatements: D1PreparedStatement[] = [];
  if (existing.couponCode && ((!wasCancelled && isNowCancelled) || (wasCancelled && !isNowCancelled))) {
    const cleanCode = existing.couponCode.trim().toUpperCase();
    const couponCols = await ensureCouponTableSchema(db);
    if (cleanCode && couponCols.has('used_count')) {
      if (!wasCancelled && isNowCancelled) {
        extraCouponStatements.push(
          db.prepare('UPDATE coupons SET used_count = MAX(0, COALESCE(used_count, 0) - 1) WHERE UPPER(code) = ?').bind(cleanCode)
        );
      } else if (wasCancelled && !isNowCancelled) {
        extraCouponStatements.push(
          db.prepare('UPDATE coupons SET used_count = COALESCE(used_count, 0) + 1 WHERE UPPER(code) = ?').bind(cleanCode)
        );
      }
    }
  }

  const allMutationStatements = [...stockStatements, ...extraCouponStatements];
  if (allMutationStatements.length > 0) {
    const batchStatements = [...allMutationStatements, orderUpdateStmt];
    try {
      const batchResults = typeof db.batch === 'function'
        ? await db.batch(batchStatements)
        : await Promise.all(batchStatements.map((s) => s.run()));

      const failed = batchResults.find((r: any) => !r || r.success === false);
      if (failed) {
        const errorText = failed.error || '';
        if (errorText.includes('INSUFFICIENT_STOCK')) {
          if (wasCancelled && !isNowCancelled) {
            await db.prepare("UPDATE orders SET shipping_status = 'Cancelled' WHERE id = ?").bind(id).run().catch(() => {});
          }
          throw new Error('INSUFFICIENT_STOCK: Insufficient stock available to fulfill the requested order changes.');
        }
        throw new Error(`Database batch transaction failed: ${errorText}`);
      }
    } catch (batchErr: any) {
      const errorMsg = batchErr?.message || '';
      if (errorMsg.includes('INSUFFICIENT_STOCK')) {
        if (wasCancelled && !isNowCancelled) {
          await db.prepare("UPDATE orders SET shipping_status = 'Cancelled' WHERE id = ?").bind(id).run().catch(() => {});
        }
        throw new Error('INSUFFICIENT_STOCK: Insufficient stock available to fulfill the requested order changes.');
      }
      throw batchErr;
    }
  } else {
    const res = await orderUpdateStmt.run();
    if (res && res.success === false) {
      throw new Error(`Failed to update order: ${res.error || 'Unknown database error'}`);
    }
  }

  const updated = await getOrderById(db, id);
  if (!updated) throw new Error('Failed to retrieve updated order from D1');
  return updated;
}

export async function deleteOrderFromD1(db: D1Database, id: string): Promise<boolean> {
  const existing = await getOrderById(db, id);
  if (!existing) {
    return true; // Already deleted, idempotent
  }

  const deleteStmt = db.prepare('DELETE FROM orders WHERE id = ? OR order_number = ?').bind(id, id);

  // If order was not cancelled or delivered, restore stock & coupon slot atomically in the SAME batch with deletion
  if (existing.shippingStatus !== 'Cancelled' && existing.shippingStatus !== 'Delivered') {
    const restoreStmts: D1PreparedStatement[] = [];
    if (Array.isArray(existing.items)) {
      const restoreQtyMap = new Map<string, number>();
      for (const it of existing.items) {
        const pid = String(it?.product?.id || (it as any)?.productId || '').trim();
        const qty = Number(it?.quantity) || 0;
        if (pid && qty > 0) {
          restoreQtyMap.set(pid, (restoreQtyMap.get(pid) || 0) + qty);
        }
      }

      for (const [pid, qty] of restoreQtyMap.entries()) {
        restoreStmts.push(
          db
            .prepare('UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .bind(qty, pid)
        );
      }
    }

    if (existing.couponCode) {
      const cleanCode = existing.couponCode.trim().toUpperCase();
      const couponCols = await ensureCouponTableSchema(db);
      if (cleanCode && couponCols.has('used_count')) {
        restoreStmts.push(
          db.prepare('UPDATE coupons SET used_count = MAX(0, COALESCE(used_count, 0) - 1) WHERE UPPER(code) = ?').bind(cleanCode)
        );
      }
    }

    if (restoreStmts.length > 0) {
      const batchResults = typeof db.batch === 'function'
        ? await db.batch([...restoreStmts, deleteStmt])
        : await Promise.all([...restoreStmts, deleteStmt].map((s) => s.run()));
      const failed = batchResults.find((r: any) => !r || r.success === false);
      if (failed) {
        console.error('Failed to atomically restore stock and delete order:', failed.error);
        throw new Error('Failed to delete order.');
      }
      return true;
    }
  }

  const res = await deleteStmt.run();
  if (res && res.success === false) {
    console.error('Failed to delete order from database:', res.error);
    throw new Error('Failed to delete order.');
  }
  return true;
}

// ==============================================================
// 9. EXPENSES DATABASE OPERATIONS
// ==============================================================

export function rowToExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    expenseType: row.expense_type as ExpenseType,
    amount: Number(row.amount) || 0,
    date: row.date,
    note: row.note || undefined,
    createdAt: row.created_at,
    createdBy: row.created_by || undefined,
  };
}

export async function getAllExpenses(
  db: D1Database,
  filter?: { startDate?: string; endDate?: string; expenseType?: string }
): Promise<Expense[]> {
  let query = 'SELECT * FROM expenses WHERE 1=1';
  const bindings: any[] = [];

  if (filter?.startDate) {
    query += ' AND date >= ?';
    bindings.push(filter.startDate);
  }
  if (filter?.endDate) {
    query += ' AND date <= ?';
    bindings.push(filter.endDate);
  }
  if (filter?.expenseType && filter.expenseType !== 'all') {
    query += ' AND expense_type = ?';
    bindings.push(filter.expenseType);
  }

  query += ' ORDER BY date DESC, created_at DESC';

  const res = await db.prepare(query).bind(...bindings).all<ExpenseRow>();
  return (res.results || []).map(rowToExpense);
}

export async function insertExpense(
  db: D1Database,
  expense: { id?: string; expenseType: string; amount: number; date: string; note?: string },
  createdBy?: string
): Promise<Expense> {
  // Security Hardening: Use CSPRNG randomUUID for expense identifier
  const expenseRand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const id = expense.id || `exp-${Date.now()}-${expenseRand}`;
  const expenseType = expense.expenseType || 'other';
  const amount = Math.max(0, Number(expense.amount) || 0);
  const date = expense.date || new Date().toISOString().slice(0, 10);
  const note = expense.note ? expense.note.trim() : null;

  await db
    .prepare(
      'INSERT INTO expenses (id, expense_type, amount, date, note, created_at, created_by) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)'
    )
    .bind(id, expenseType, amount, date, note, createdBy || null)
    .run();

  const row = await db.prepare('SELECT * FROM expenses WHERE id = ?').bind(id).first<ExpenseRow>();
  if (!row) throw new Error('Failed to retrieve newly created expense from D1');
  return rowToExpense(row);
}

export async function deleteExpenseFromD1(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run();
  if (!res.success) {
    console.error('Failed to delete expense from database:', res.error);
    throw new Error('Failed to delete expense.');
  }
  return true;
}

// ==============================================================
// 10. PROFIT & FINANCIAL ANALYTICS AGGREGATION
// ==============================================================

export async function getProfitAnalytics(
  db: D1Database,
  params: {
    period: 'today' | 'month' | 'previous_month' | 'custom';
    startDate?: string;
    endDate?: string;
  }
): Promise<ProfitAnalyticsSummary> {
  let orderDateCondition = '';
  let expenseDateCondition = '';
  const orderBindings: any[] = [];
  const expenseBindings: any[] = [];

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const currentMonthStr = now.toISOString().slice(0, 7);

  // Calculate previous month string
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

  if (params.period === 'today') {
    const targetDate = params.startDate || todayStr;
    orderDateCondition = 'substr(created_at, 1, 10) = ?';
    expenseDateCondition = 'date = ?';
    orderBindings.push(targetDate);
    expenseBindings.push(targetDate);
  } else if (params.period === 'previous_month') {
    orderDateCondition = 'substr(created_at, 1, 7) = ?';
    expenseDateCondition = 'substr(date, 1, 7) = ?';
    orderBindings.push(prevMonthStr);
    expenseBindings.push(prevMonthStr);
  } else if (params.period === 'month') {
    const targetMonth = params.startDate ? params.startDate.slice(0, 7) : currentMonthStr;
    orderDateCondition = 'substr(created_at, 1, 7) = ?';
    expenseDateCondition = 'substr(date, 1, 7) = ?';
    orderBindings.push(targetMonth);
    expenseBindings.push(targetMonth);
  } else {
    // custom
    const start = params.startDate || '1970-01-01';
    const end = params.endDate || '2099-12-31';
    orderDateCondition = 'substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?';
    expenseDateCondition = 'date >= ? AND date <= ?';
    orderBindings.push(start, end);
    expenseBindings.push(start, end);
  }

  // 1. Fetch orders in the period to aggregate
  const ordersQuery = `
    SELECT
      id, order_number, subtotal, delivery_fee, total_amount, shipping_status, payment_status,
      courier_status, total_cost, total_profit, items_json, created_at
    FROM orders
    WHERE ${orderDateCondition}
  `;
  const ordersResult = await db.prepare(ordersQuery).bind(...orderBindings).all<any>();
  const ordersList = ordersResult.results || [];

  let totalOrders = ordersList.length;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let returnedOrders = 0;
  let totalRevenue = 0;
  let totalProductCost = 0;
  let productsSold = 0;

  for (const o of ordersList) {
    const isCancelled =
      o.shipping_status === 'Cancelled' ||
      o.payment_status === 'REFUNDED' ||
      o.courier_status === 'Returned / Cancelled';

    if (isCancelled) {
      cancelledOrders++;
      if (o.courier_status === 'Returned / Cancelled' || o.payment_status === 'REFUNDED') {
        returnedOrders++;
      }
      continue; // Cancelled orders do NOT count towards completed revenue/profit!
    }

    if (o.shipping_status === 'Delivered') {
      completedOrders++;
    }

    // Revenue: product sales revenue (subtotal)
    const rev = Number(o.subtotal) || 0;
    totalRevenue += rev;

    // Cost: order total_cost (or calculated from items if legacy)
    let cost = o.total_cost != null ? Number(o.total_cost) : 0;
    if (cost === 0 && o.items_json) {
      try {
        const items = JSON.parse(o.items_json);
        if (Array.isArray(items)) {
          cost = items.reduce(
            (sum: number, it: any) =>
              sum +
              (Number(it.productCost) ||
                (Number(it.buyingPriceSnapshot || it.product?.buyingPrice || 0) * (Number(it.quantity) || 1))),
            0
          );
        }
      } catch {}
    }
    totalProductCost += cost;

    // Count products sold
    if (o.items_json) {
      try {
        const items = JSON.parse(o.items_json);
        if (Array.isArray(items)) {
          for (const it of items) {
            productsSold += Number(it.quantity) || 1;
          }
        }
      } catch {}
    }
  }

  const grossProfit = totalRevenue - totalProductCost;
  const activeOrdersCount = totalOrders - cancelledOrders;
  const averageOrderValue = activeOrdersCount > 0 ? Math.round(totalRevenue / activeOrdersCount) : 0;
  const averageProfitPerOrder = activeOrdersCount > 0 ? Math.round(grossProfit / activeOrdersCount) : 0;

  // 2. Fetch expenses in the period
  const expensesQuery = `
    SELECT expense_type, amount, date FROM expenses
    WHERE ${expenseDateCondition}
  `;
  const expensesResult = await db.prepare(expensesQuery).bind(...expenseBindings).all<ExpenseRow>();
  const expensesList = expensesResult.results || [];

  let totalExpenses = 0;
  const expenseBreakdown = {
    facebookAds: 0,
    courier: 0,
    paymentGateway: 0,
    other: 0,
  };

  for (const exp of expensesList) {
    const amt = Number(exp.amount) || 0;
    totalExpenses += amt;
    if (exp.expense_type === 'facebook_ads') {
      expenseBreakdown.facebookAds += amt;
    } else if (exp.expense_type === 'courier') {
      expenseBreakdown.courier += amt;
    } else if (exp.expense_type === 'payment_gateway') {
      expenseBreakdown.paymentGateway += amt;
    } else {
      expenseBreakdown.other += amt;
    }
  }

  const netProfit = grossProfit - totalExpenses;

  return {
    period: params.period === 'previous_month' ? 'month' : params.period,
    startDate: params.startDate,
    endDate: params.endDate,
    revenue: totalRevenue,
    productCost: totalProductCost,
    grossProfit,
    expenses: totalExpenses,
    netProfit,
    totalOrders,
    completedOrders,
    cancelledOrders,
    returnedOrders,
    productsSold,
    averageOrderValue,
    averageProfitPerOrder,
    expenseBreakdown,
  };
}

// ==============================================================
// 12. AUDIT LOGS DATABASE OPERATIONS
// ==============================================================

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId?: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetId?: string;
  targetType?: string;
  details?: any;
  ipAddress?: string;
}

export async function insertAuditLogInD1(
  db: D1Database,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): Promise<AuditLogEntry> {
  // Security Hardening: Use CSPRNG randomUUID for audit log entry identifier
  const auditRand = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const id = `audit-${Date.now()}-${auditRand}`;
  const timestamp = new Date().toISOString();
  const detailsJson = entry.details ? JSON.stringify(entry.details) : null;

  try {
    await db
      .prepare(`
        INSERT INTO audit_logs (id, timestamp, actor_id, actor_email, actor_role, action, target_id, target_type, details_json, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(
        id,
        timestamp,
        entry.actorId || null,
        entry.actorEmail || null,
        entry.actorRole || null,
        entry.action,
        entry.targetId || null,
        entry.targetType || null,
        detailsJson,
        entry.ipAddress || null
      )
      .run();
  } catch (err) {
    console.error('Failed to write audit log to D1:', err);
  }

  return {
    id,
    timestamp,
    ...entry,
  };
}

export interface PaginatedAuditLogsResult {
  logs: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function getPaginatedAuditLogsFromD1(
  db: D1Database,
  options?: { page?: number; limit?: number; offset?: number }
): Promise<PaginatedAuditLogsResult> {
  const DEFAULT_LIMIT = 50;
  const MAX_LIMIT = 200;

  const rawLimit = Number(options?.limit);
  const limit = !isNaN(rawLimit) && rawLimit > 0
    ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(rawLimit)))
    : DEFAULT_LIMIT;

  let page = 1;
  let offset = 0;

  if (options?.page !== undefined) {
    page = Math.max(1, Math.floor(Number(options.page)) || 1);
    offset = (page - 1) * limit;
  } else if (options?.offset !== undefined) {
    offset = Math.max(0, Math.floor(Number(options.offset)) || 0);
    page = Math.floor(offset / limit) + 1;
  }

  try {
    const countRow = await db
      .prepare('SELECT COUNT(*) as total FROM audit_logs')
      .first<{ total: number }>();
    const total = Number(countRow?.total) || 0;

    const { results } = await db
      .prepare(`SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT ? OFFSET ?`)
      .bind(limit, offset)
      .all<any>();

    const logs = (results || []).map((row) => {
      let details = undefined;
      if (row.details_json) {
        try {
          details = JSON.parse(row.details_json);
        } catch {}
      }
      return {
        id: row.id,
        timestamp: row.timestamp,
        actorId: row.actor_id || undefined,
        actorEmail: row.actor_email || undefined,
        actorRole: row.actor_role || undefined,
        action: row.action,
        targetId: row.target_id || undefined,
        targetType: row.target_type || undefined,
        details,
        ipAddress: row.ip_address || undefined,
      };
    });

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      logs,
      total,
      page,
      limit,
      totalPages,
    };
  } catch (err) {
    console.error('Error querying audit logs from D1:', err);
    return {
      logs: [],
      total: 0,
      page,
      limit,
      totalPages: 1,
    };
  }
}

export async function getAuditLogsFromD1(
  db: D1Database,
  options?: { limit?: number; offset?: number; page?: number }
): Promise<AuditLogEntry[]> {
  const result = await getPaginatedAuditLogsFromD1(db, options);
  return result.logs;
}

/**
 * Atomically checks and records a courier webhook request fingerprint.
 * Prevents race conditions and duplicate processing from concurrent or replayed requests.
 *
 * Implements atomic registration using the PRIMARY KEY constraint on `webhook_replays(fingerprint)`.
 * Eliminates the SELECT-then-INSERT race condition:
 * 1. Opportunistically prunes expired records (where expires_at < now) to maintain table efficiency.
 * 2. Atomically attempts to insert the fingerprint.
 * 3. If the fingerprint already exists (concurrent request or unexpired replay), the PRIMARY KEY constraint
 *    conflicts and is safely identified as a duplicate/replay (isReplay: true).
 * 4. Avoids logging sensitive payload data or expected constraint violations.
 */
export async function checkAndRecordWebhookFingerprint(
  db: D1Database,
  fingerprint: string,
  ttlSeconds: number = 600
): Promise<{ isReplay: boolean }> {
  if (!db || !fingerprint) return { isReplay: false };
  const now = Date.now();
  const expiresAt = now + ttlSeconds * 1000;

  try {
    // 1. Opportunistic lazy cleanup of expired entries (keeps table compact without unbounded growth)
    await db
      .prepare('DELETE FROM webhook_replays WHERE expires_at < ?')
      .bind(now)
      .run()
      .catch(() => {});

    // 2. Atomic insertion: Attempt to register the fingerprint directly.
    // The PRIMARY KEY (UNIQUE) constraint on `webhook_replays(fingerprint)` guarantees atomicity:
    // exactly one concurrent request can successfully insert this fingerprint.
    const insertRes = await db
      .prepare('INSERT INTO webhook_replays (fingerprint, created_at, expires_at) VALUES (?, ?, ?)')
      .bind(fingerprint, now, expiresAt)
      .run();

    const changes = insertRes.meta?.changes ?? (insertRes as any)?.changes ?? insertRes.meta?.rows_written ?? 1;
    if (changes === 0) {
      // Row was ignored or not inserted due to conflict
      return { isReplay: true };
    }

    // Successfully claimed and registered fingerprint
    return { isReplay: false };
  } catch (err: any) {
    const errMsg = (err?.message || String(err)).toLowerCase();

    // Catch UNIQUE / PRIMARY KEY constraint violations (conflict with existing fingerprint)
    if (
      errMsg.includes('unique') ||
      errMsg.includes('constraint') ||
      errMsg.includes('primary key') ||
      errMsg.includes('sqlite_constraint') ||
      errMsg.includes('already exists') ||
      errMsg.includes('d1_error')
    ) {
      // Replay / concurrent duplicate detected atomically via database constraint
      return { isReplay: true };
    }

    // Safety fallback: verify if the unexpired fingerprint exists in the database
    try {
      const existing = await db
        .prepare('SELECT fingerprint FROM webhook_replays WHERE fingerprint = ? AND expires_at >= ?')
        .bind(fingerprint, now)
        .first();

      if (existing) {
        return { isReplay: true };
      }
    } catch {
      // Ignore fallback query failure
    }

    console.warn('Unexpected non-constraint database error recording webhook replay fingerprint:', err?.message || err);
    return { isReplay: false };
  }
}

// ==========================================
// 19. FACEBOOK BROADCASTER CAMPAIGN ENGINE (D1)
// ==========================================

export async function ensureFacebookCampaignSchema(db: D1Database): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  try {
    // 1. Facebook Page & Messenger Recipients Table (Migration 0024 & 0027 parity)
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS fb_recipients (
        id TEXT PRIMARY KEY,
        audience_type TEXT NOT NULL DEFAULT 'page_contacts',
        name TEXT NOT NULL,
        psid TEXT,
        phone TEXT,
        email TEXT,
        source TEXT NOT NULL DEFAULT 'facebook_messenger',
        consent_status TEXT NOT NULL DEFAULT 'consented',
        consent_timestamp TEXT,
        consent_source TEXT,
        last_interaction_at TEXT NOT NULL,
        last_incoming_message_at TEXT,
        page_id TEXT,
        recent_order_number TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    // Migration 0027 self-healing: Ensure columns exist on legacy databases
    try {
      const colPrep = db.prepare("SELECT name FROM pragma_table_info('fb_recipients')");
      if (colPrep && typeof colPrep.all === 'function') {
        const colRes = await colPrep.all<{ name: string }>();
        const existingCols = new Set((colRes?.results || []).map((r) => r.name.toLowerCase()));
        if (existingCols.size > 0 && !existingCols.has('last_incoming_message_at')) {
          await db.prepare('ALTER TABLE fb_recipients ADD COLUMN last_incoming_message_at TEXT').run().catch(() => {});
        }
        if (existingCols.size > 0 && !existingCols.has('page_id')) {
          await db.prepare('ALTER TABLE fb_recipients ADD COLUMN page_id TEXT').run().catch(() => {});
        }
        // Self-heal: Backfill last_incoming_message_at from last_interaction_at for existing Messenger contacts
        await db.prepare(`
          UPDATE fb_recipients
          SET last_incoming_message_at = last_interaction_at
          WHERE (last_incoming_message_at IS NULL OR last_incoming_message_at = '')
            AND last_interaction_at IS NOT NULL
        `).run().catch(() => {});
      }
    } catch {}

    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_audience ON fb_recipients(audience_type)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_psid ON fb_recipients(psid)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_consent ON fb_recipients(consent_status)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_last_interaction ON fb_recipients(last_interaction_at)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_incoming_time ON fb_recipients(last_incoming_message_at)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_recipients_page_id ON fb_recipients(page_id)`).run();

    // 2. Facebook Campaigns Table
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS fb_campaigns (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        audience_type TEXT NOT NULL DEFAULT 'page_contacts',
        tag TEXT NOT NULL DEFAULT 'NONE',
        message_template TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        min_delay REAL NOT NULL DEFAULT 2.0,
        max_delay REAL NOT NULL DEFAULT 3.0,
        total_queued INTEGER NOT NULL DEFAULT 0,
        accepted_count INTEGER NOT NULL DEFAULT 0,
        delivered_count INTEGER NOT NULL DEFAULT 0,
        skipped_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        remaining_count INTEGER NOT NULL DEFAULT 0,
        started_at TEXT,
        paused_at TEXT,
        completed_at TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    // 3. Facebook Campaign Queue Table
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS fb_campaign_queue (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        recipient_id TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        psid TEXT,
        phone TEXT,
        is_within_24h INTEGER NOT NULL DEFAULT 1,
        has_consent INTEGER NOT NULL DEFAULT 1,
        message_text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        meta_message_id TEXT,
        delivered_watermark INTEGER,
        delivered_at TEXT,
        skip_reason TEXT,
        error_message TEXT,
        delay_used_seconds REAL,
        processed_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_fb_queue_campaign_rec ON fb_campaign_queue(campaign_id, recipient_id)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_queue_campaign_status ON fb_campaign_queue(campaign_id, status)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_queue_meta_msg_id ON fb_campaign_queue(meta_message_id)`).run();
  } catch (err) {
    console.warn('[D1 ensureFacebookCampaignSchema notice]:', err);
  }
}

function parseFacebookDelay(val: any, fallback: number): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export interface FacebookBroadcastMemoryEntry {
  psid: string;
  recipientId?: string;
  recipientName?: string;
  pageId?: string;
  campaignId?: string;
  sentAt: string;
}

export async function ensureFacebookBroadcastMemorySchema(db: D1Database): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS fb_broadcast_memory (
        psid TEXT PRIMARY KEY,
        recipient_id TEXT,
        recipient_name TEXT,
        page_id TEXT,
        campaign_id TEXT,
        sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_broadcast_memory_sent_at ON fb_broadcast_memory(sent_at)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_broadcast_memory_page_id ON fb_broadcast_memory(page_id)`).run();
  } catch (err) {
    console.warn('[D1 ensureFacebookBroadcastMemorySchema notice]:', err);
  }
}

export async function getFacebookBroadcastMemoryFromD1(
  db: D1Database,
  pageId?: string
): Promise<{ totalSaved: number; entries: FacebookBroadcastMemoryEntry[] }> {
  if (!db || typeof db.prepare !== 'function') {
    return { totalSaved: 0, entries: [] };
  }
  await ensureFacebookBroadcastMemorySchema(db);
  try {
    const cleanPageId = pageId ? String(pageId).trim() : '';
    const prep = cleanPageId
      ? db.prepare(`SELECT * FROM fb_broadcast_memory WHERE page_id = ? OR page_id IS NULL OR page_id = '' ORDER BY sent_at DESC LIMIT 2000`).bind(cleanPageId)
      : db.prepare(`SELECT * FROM fb_broadcast_memory ORDER BY sent_at DESC LIMIT 2000`);
    const res = await prep.all<any>();
    const entries: FacebookBroadcastMemoryEntry[] = (res?.results || []).map((row: any) => ({
      psid: String(row.psid),
      recipientId: row.recipient_id || undefined,
      recipientName: row.recipient_name || undefined,
      pageId: row.page_id || undefined,
      campaignId: row.campaign_id || undefined,
      sentAt: row.sent_at || new Date().toISOString(),
    }));
    return { totalSaved: entries.length, entries };
  } catch (err) {
    console.warn('[D1 getFacebookBroadcastMemoryFromD1 notice]:', err);
    return { totalSaved: 0, entries: [] };
  }
}

export async function recordFacebookBroadcastMemoryInD1(
  db: D1Database,
  entry: {
    psid: string;
    recipientId?: string;
    recipientName?: string;
    pageId?: string;
    campaignId?: string;
  }
): Promise<void> {
  const cleanPsid = String(entry.psid || '').trim();
  if (!cleanPsid || !db || typeof db.prepare !== 'function') return;
  await ensureFacebookBroadcastMemorySchema(db);
  try {
    await db.prepare(`
      INSERT OR REPLACE INTO fb_broadcast_memory (
        psid, recipient_id, recipient_name, page_id, campaign_id, sent_at
      ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).bind(
      cleanPsid,
      entry.recipientId || null,
      entry.recipientName || null,
      entry.pageId || null,
      entry.campaignId || null
    ).run();
  } catch (err) {
    console.warn('[D1 recordFacebookBroadcastMemoryInD1 notice]:', err);
  }
}

export async function resetFacebookBroadcastMemoryInD1(
  db: D1Database,
  pageId?: string
): Promise<{ clearedCount: number }> {
  if (!db || typeof db.prepare !== 'function') {
    return { clearedCount: 0 };
  }
  await ensureFacebookBroadcastMemorySchema(db);
  try {
    const cleanPageId = pageId ? String(pageId).trim() : '';
    const res = cleanPageId
      ? await db.prepare(`DELETE FROM fb_broadcast_memory WHERE page_id = ? OR page_id IS NULL OR page_id = ''`).bind(cleanPageId).run()
      : await db.prepare(`DELETE FROM fb_broadcast_memory`).run();
    return { clearedCount: Number(res?.meta?.changes) || 0 };
  } catch (err) {
    console.warn('[D1 resetFacebookBroadcastMemoryInD1 notice]:', err);
    return { clearedCount: 0 };
  }
}

export function rowToFacebookCampaign(row: any): FacebookCampaign {
  return {
    id: row.id,
    name: row.name,
    audienceType: row.audience_type,
    tag: row.tag,
    messageTemplate: row.message_template,
    status: row.status,
    minDelay: parseFacebookDelay(row.min_delay, 2.0),
    maxDelay: parseFacebookDelay(row.max_delay, 3.0),
    totalQueued: Number(row.total_queued) || 0,
    acceptedCount: Number(row.accepted_count) || 0,
    deliveredCount: Number(row.delivered_count) || 0,
    skippedCount: Number(row.skipped_count) || 0,
    failedCount: Number(row.failed_count) || 0,
    remainingCount: Number(row.remaining_count) || 0,
    startedAt: row.started_at || undefined,
    pausedAt: row.paused_at || undefined,
    completedAt: row.completed_at || undefined,
    createdBy: row.created_by || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function rowToFacebookQueueItem(row: any): FacebookQueueItem {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    recipientId: row.recipient_id,
    recipientName: row.recipient_name,
    psid: row.psid || undefined,
    phone: row.phone || undefined,
    isWithin24h: Boolean(row.is_within_24h),
    hasConsent: Boolean(row.has_consent),
    messageText: row.message_text,
    status: row.status,
    metaMessageId: row.meta_message_id || undefined,
    deliveredWatermark: row.delivered_watermark != null ? Number(row.delivered_watermark) : undefined,
    deliveredAt: row.delivered_at || undefined,
    skipReason: row.skip_reason || undefined,
    errorMessage: row.error_message || undefined,
    delayUsedSeconds: row.delay_used_seconds != null ? Number(row.delay_used_seconds) : undefined,
    processedAt: row.processed_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createFacebookCampaignInD1(
  db: D1Database,
  campaign: {
    id?: string;
    name: string;
    audienceType: string;
    tag: string;
    messageTemplate: string;
    minDelay?: number;
    maxDelay?: number;
    createdBy?: string;
    skipAlreadySent?: boolean;
    pageId?: string;
  },
  recipients: Array<{
    id: string;
    name: string;
    psid?: string;
    phone?: string;
    source?: string;
    isWithin24Hours?: boolean;
    hasMarketingConsent?: boolean;
    orderNumber?: string;
    personalizedText?: string;
  }>
): Promise<{ campaign: FacebookCampaign; queuedCount: number; skippedFromMemoryCount?: number }> {
  if (!db || typeof db.prepare !== 'function') {
    const rawMin = parseFacebookDelay(campaign.minDelay, 2.0);
    const rawMax = parseFacebookDelay(campaign.maxDelay, 3.0);
    const minDelay = Math.max(0, Math.min(rawMin, rawMax));
    const maxDelay = Math.min(60, Math.max(minDelay, rawMax));
    const campaignId = campaign.id || `fbc-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    return {
      campaign: {
        id: campaignId,
        name: campaign.name,
        audienceType: campaign.audienceType as any,
        tag: campaign.tag as any,
        messageTemplate: campaign.messageTemplate,
        status: 'draft',
        minDelay,
        maxDelay,
        totalQueued: recipients.length,
        acceptedCount: 0,
        deliveredCount: 0,
        skippedCount: 0,
        failedCount: 0,
        remainingCount: recipients.length,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      queuedCount: recipients.length,
      skippedFromMemoryCount: 0,
    };
  }
  await ensureFacebookCampaignSchema(db);

  const campaignId = campaign.id || `fbc-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const rawMin = parseFacebookDelay(campaign.minDelay, 2.0);
  const rawMax = parseFacebookDelay(campaign.maxDelay, 3.0);
  const minDelay = Math.max(0, Math.min(rawMin, rawMax));
  const maxDelay = Math.min(60, Math.max(minDelay, rawMax));

  // Deduplicate recipients by ID
  const seenIds = new Set<string>();
  let uniqueRecipients = recipients.filter((r) => {
    if (!r.id || seenIds.has(r.id)) return false;
    seenIds.add(r.id);
    return true;
  });

  // Optionally filter out recipients whose PSID is already saved in broadcast memory
  let skippedFromMemoryCount = 0;
  if (campaign.skipAlreadySent) {
    try {
      const mem = await getFacebookBroadcastMemoryFromD1(db, campaign.pageId);
      const sentPsidSet = new Set(mem.entries.map((e) => e.psid));
      if (sentPsidSet.size > 0) {
        const beforeCount = uniqueRecipients.length;
        uniqueRecipients = uniqueRecipients.filter((r) => {
          const cleanPsid = (r.psid || '').trim();
          return !cleanPsid || !sentPsidSet.has(cleanPsid);
        });
        skippedFromMemoryCount = beforeCount - uniqueRecipients.length;
      }
    } catch {}
  }

  // Insert campaign
  await db.prepare(`
    INSERT INTO fb_campaigns (
      id, name, audience_type, tag, message_template, status,
      min_delay, max_delay, total_queued, accepted_count,
      delivered_count, skipped_count, failed_count, remaining_count,
      created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, 0, 0, 0, 0, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  `).bind(
    campaignId,
    campaign.name || 'Facebook Broadcast Campaign',
    campaign.audienceType || 'page_contacts',
    campaign.tag || 'NONE',
    campaign.messageTemplate || '',
    minDelay,
    maxDelay,
    uniqueRecipients.length,
    uniqueRecipients.length,
    campaign.createdBy || 'admin'
  ).run();

  // Populate queue with deduplication guard and server-side eligibility revalidation
  let insertedCount = 0;
  for (const r of uniqueRecipients) {
    const queueItemId = `fbq-${campaignId}-${r.id}`;
    const text = r.personalizedText || campaign.messageTemplate || '';

    // Revalidate 24h eligibility against authoritative D1 records
    let isWithin24Server = r.isWithin24Hours !== false;
    let hasConsentServer = r.hasMarketingConsent !== false;

    try {
      const recCheck = await db
        .prepare('SELECT id, psid, consent_status, last_incoming_message_at, last_interaction_at, page_id FROM fb_recipients WHERE id = ? OR psid = ? LIMIT 1')
        .bind(r.id, r.psid || r.id)
        .first<any>();

      if (recCheck) {
        if (recCheck.consent_status === 'opted_out') {
          hasConsentServer = false;
        }
        const incomingTime = recCheck.last_incoming_message_at || recCheck.last_interaction_at;
        if (incomingTime) {
          const windowCheck = validateIncomingMessage24HourWindow(incomingTime);
          isWithin24Server = windowCheck.isWithin24Hours;
        } else if (r.source === 'facebook_messenger' || !r.orderNumber) {
          isWithin24Server = false;
        }
      }
    } catch {}

    try {
      await db.prepare(`
        INSERT OR IGNORE INTO fb_campaign_queue (
          id, campaign_id, recipient_id, recipient_name, psid, phone,
          is_within_24h, has_consent, message_text, status,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `).bind(
        queueItemId,
        campaignId,
        r.id,
        r.name || 'Customer',
        r.psid || null,
        r.phone || null,
        isWithin24Server ? 1 : 0,
        hasConsentServer ? 1 : 0,
        text
      ).run();
      insertedCount++;
    } catch (insertErr) {
      console.warn('[D1 insert queue item warning]:', insertErr);
    }
  }

  // Update total_queued and remaining_count if any inserts were ignored
  if (insertedCount !== uniqueRecipients.length) {
    await db.prepare(`
      UPDATE fb_campaigns SET total_queued = ?, remaining_count = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(insertedCount, insertedCount, campaignId).run();
  }

  const createdRow = await db.prepare('SELECT * FROM fb_campaigns WHERE id = ?').bind(campaignId).first();
  return {
    campaign: rowToFacebookCampaign(createdRow),
    queuedCount: insertedCount,
    skippedFromMemoryCount,
  };
}

export async function getFacebookCampaignsFromD1(db: D1Database): Promise<FacebookCampaign[]> {
  if (!db || typeof db.prepare !== 'function') return [];
  await ensureFacebookCampaignSchema(db);
  const rows = await db.prepare('SELECT * FROM fb_campaigns ORDER BY created_at DESC LIMIT 50').all();
  return (rows.results || []).map(rowToFacebookCampaign);
}

export async function getFacebookCampaignByIdFromD1(
  db: D1Database,
  campaignId: string
): Promise<{ campaign: FacebookCampaign | null; queue: FacebookQueueItem[] }> {
  if (!db || typeof db.prepare !== 'function') return { campaign: null, queue: [] };
  await ensureFacebookCampaignSchema(db);
  const campaignRow = await db.prepare('SELECT * FROM fb_campaigns WHERE id = ?').bind(campaignId).first();
  if (!campaignRow) {
    return { campaign: null, queue: [] };
  }

  const queueRows = await db.prepare(`
    SELECT * FROM fb_campaign_queue WHERE campaign_id = ? ORDER BY rowid ASC LIMIT 250
  `).bind(campaignId).all();

  return {
    campaign: rowToFacebookCampaign(campaignRow),
    queue: (queueRows.results || []).map(rowToFacebookQueueItem),
  };
}

export async function updateFacebookCampaignStatusInD1(
  db: D1Database,
  campaignId: string,
  newStatus: FacebookCampaignStatus
): Promise<{ success: boolean; status?: FacebookCampaignStatus; error?: string }> {
  if (!db || typeof db.prepare !== 'function') return { success: true, status: newStatus };
  await ensureFacebookCampaignSchema(db);

  const existing = await db.prepare('SELECT * FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();
  if (!existing) {
    return { success: false, error: 'Campaign not found.' };
  }

  if (newStatus === 'paused') {
    await db.prepare(`
      UPDATE fb_campaigns SET status = 'paused', paused_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
    return { success: true, status: 'paused' };
  }

  if (newStatus === 'running') {
    await db.prepare(`
      UPDATE fb_campaigns SET status = 'running', started_at = COALESCE(started_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
    return { success: true, status: 'running' };
  }

  if (newStatus === 'cancelled') {
    // Atomically cancel remaining queue items
    await db.prepare(`
      UPDATE fb_campaign_queue SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
      WHERE campaign_id = ? AND status IN ('pending', 'processing')
    `).bind(campaignId).run();

    await db.prepare(`
      UPDATE fb_campaigns SET status = 'cancelled', remaining_count = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
    return { success: true, status: 'cancelled' };
  }

  if (newStatus === 'completed') {
    await db.prepare(`
      UPDATE fb_campaigns SET status = 'completed', remaining_count = 0, completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
    return { success: true, status: 'completed' };
  }

  return { success: false, error: `Invalid status transition to ${newStatus}` };
}

export async function updateFacebookCampaignDelaysInD1(
  db: D1Database,
  campaignId: string,
  minDelay: number,
  maxDelay: number
): Promise<{ success: boolean; minDelay: number; maxDelay: number; error?: string }> {
  await ensureFacebookCampaignSchema(db);

  const parsedMin = parseFacebookDelay(minDelay, 2.0);
  const parsedMax = parseFacebookDelay(maxDelay, 3.0);
  const cleanMin = Math.max(0, Math.min(parsedMin, parsedMax));
  const cleanMax = Math.min(60, Math.max(cleanMin, parsedMax));

  const result = await db.prepare(`
    UPDATE fb_campaigns SET min_delay = ?, max_delay = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).bind(cleanMin, cleanMax, campaignId).run();

  if (result.meta?.changes === 0 && !result.success) {
    return { success: false, minDelay: cleanMin, maxDelay: cleanMax, error: 'Campaign not found.' };
  }

  return { success: true, minDelay: cleanMin, maxDelay: cleanMax };
}

export async function processNextCampaignQueueItemInD1(
  db: D1Database,
  campaignId: string,
  env: Env
): Promise<{
  success: boolean;
  item?: FacebookQueueItem;
  delayUsedSeconds?: number;
  completed?: boolean;
  campaignStatus?: FacebookCampaignStatus;
  remainingCount?: number;
  error?: string;
}> {
  if (!db || typeof db.prepare !== 'function') {
    return { success: false, error: 'Database binding unavailable.' };
  }
  await ensureFacebookCampaignSchema(db);

  const campaign = await db.prepare('SELECT * FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();
  if (!campaign) {
    return { success: false, error: 'Campaign not found' };
  }

  if (campaign.status === 'paused' || campaign.status === 'cancelled' || campaign.status === 'completed') {
    return {
      success: false,
      error: `Cannot process campaign in state: ${campaign.status}`,
      campaignStatus: campaign.status,
    };
  }

  // Auto-start campaign if currently draft
  if (campaign.status === 'draft') {
    await db.prepare(`
      UPDATE fb_campaigns SET status = 'running', started_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
    campaign.status = 'running';
  }

  // Atomic queue item claim: Find next pending item and lock it to 'processing'
  const nextPending = await db.prepare(`
    SELECT * FROM fb_campaign_queue WHERE campaign_id = ? AND status = 'pending' ORDER BY rowid ASC LIMIT 1
  `).bind(campaignId).first<any>();

  if (!nextPending) {
    // Check if any items are still in processing
    const processingCheck = await db.prepare(`
      SELECT count(*) as count FROM fb_campaign_queue WHERE campaign_id = ? AND status = 'processing'
    `).bind(campaignId).first<any>();

    if (!processingCheck || processingCheck.count === 0) {
      // All items finished! Mark campaign completed
      await db.prepare(`
        UPDATE fb_campaigns SET status = 'completed', remaining_count = 0, completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(campaignId).run();

      return {
        success: true,
        completed: true,
        campaignStatus: 'completed',
        remainingCount: 0,
      };
    }

    return {
      success: true,
      completed: false,
      campaignStatus: 'running',
      remainingCount: 0,
      error: 'Current items in flight',
    };
  }

  // Claim atomically
  const claimResult = await db.prepare(`
    UPDATE fb_campaign_queue SET status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'
  `).bind(nextPending.id).run();

  if (claimResult.meta?.changes === 0) {
    // Race condition: another worker claimed this item simultaneously
    return { success: false, error: 'Queue item was claimed concurrently, retry shortly.' };
  }

  // Calculate fresh random delay within campaign delay range (supports 0s up to 60s)
  const minD = Math.max(0, parseFacebookDelay(campaign.min_delay, 2.0));
  const maxD = Math.max(minD, parseFacebookDelay(campaign.max_delay, 3.0));
  const freshDelaySeconds = Math.round((minD + Math.random() * (maxD - minD)) * 100) / 100;

  const psid = (nextPending.psid || '').trim();
  const text = (nextPending.message_text || '').trim();
  const tag = campaign.tag || 'NONE';
  const isWithin24 = Boolean(nextPending.is_within_24h);

  // Policy Guard 1: Missing PSID
  if (!psid) {
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'skipped', skip_reason = 'Missing Facebook PSID', delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET skipped_count = skipped_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();

    const updated = await db.prepare('SELECT * FROM fb_campaign_queue WHERE id = ?').bind(nextPending.id).first();
    const updatedCampaign = await db.prepare('SELECT remaining_count FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();

    return {
      success: true,
      item: rowToFacebookQueueItem(updated),
      delayUsedSeconds: freshDelaySeconds,
      remainingCount: Number(updatedCampaign?.remaining_count) || 0,
      campaignStatus: 'running',
    };
  }

  // Policy Guard 2: Meta 24-Hour Messaging Policy with real-time revalidation
  let isWithin24Effective = isWithin24;
  if (tag === 'NONE' && isWithin24Effective) {
    try {
      const recCheck = await db
        .prepare('SELECT last_incoming_message_at, last_interaction_at FROM fb_recipients WHERE id = ? OR psid = ? LIMIT 1')
        .bind(nextPending.recipient_id, psid)
        .first<any>();

      const checkTime = recCheck?.last_incoming_message_at || recCheck?.last_interaction_at;
      if (checkTime) {
        const windowCheck = validateIncomingMessage24HourWindow(checkTime);
        if (!windowCheck.isWithin24Hours) {
          isWithin24Effective = false;
        }
      }
    } catch {}
  }

  if (!isWithin24Effective && tag === 'NONE') {
    const reason = 'Outside 24-hour messaging window without approved Meta Message Tag';
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'skipped', skip_reason = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(reason, freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET skipped_count = skipped_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();

    const updated = await db.prepare('SELECT * FROM fb_campaign_queue WHERE id = ?').bind(nextPending.id).first();
    const updatedCampaign = await db.prepare('SELECT remaining_count FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();

    return {
      success: true,
      item: rowToFacebookQueueItem(updated),
      delayUsedSeconds: freshDelaySeconds,
      remainingCount: Number(updatedCampaign?.remaining_count) || 0,
      campaignStatus: 'running',
    };
  }

  // Policy Guard 3: Text length
  if (text.length > 2000) {
    const reason = 'Message length exceeds Meta Send API limit of 2,000 characters';
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'failed', error_message = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(reason, freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET failed_count = failed_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();

    const updated = await db.prepare('SELECT * FROM fb_campaign_queue WHERE id = ?').bind(nextPending.id).first();
    const updatedCampaign = await db.prepare('SELECT remaining_count FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();

    return {
      success: true,
      item: rowToFacebookQueueItem(updated),
      delayUsedSeconds: freshDelaySeconds,
      remainingCount: Number(updatedCampaign?.remaining_count) || 0,
      campaignStatus: 'running',
    };
  }

  // Dispatch to Meta Graph API
  const dispatchRes = await sendMetaMessengerMessage(
    {
      recipientPsid: psid,
      text,
      tag,
      isWithin24Hours: isWithin24,
      recipientName: nextPending.recipient_name,
    },
    env
  );

  if (dispatchRes.success) {
    // API accepted dispatch
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'accepted', meta_message_id = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(dispatchRes.messageId || null, freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET accepted_count = accepted_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();

    try {
      await recordFacebookBroadcastMemoryInD1(db, {
        psid,
        recipientId: nextPending.recipient_id,
        recipientName: nextPending.recipient_name,
        pageId: env?.FB_PAGE_ID ? String(env.FB_PAGE_ID).trim() : undefined,
        campaignId,
      });
    } catch {}
  } else if (dispatchRes.notConfigured) {
    // Simulated mode when Worker secrets are not yet configured
    const simMid = `sim_mid_${crypto.randomUUID().slice(0, 16)}`;
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'accepted', meta_message_id = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(simMid, freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET accepted_count = accepted_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();

    try {
      await recordFacebookBroadcastMemoryInD1(db, {
        psid,
        recipientId: nextPending.recipient_id,
        recipientName: nextPending.recipient_name,
        pageId: env?.FB_PAGE_ID ? String(env.FB_PAGE_ID).trim() : undefined,
        campaignId,
      });
    } catch {}
  } else if (dispatchRes.policyBlocked) {
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'skipped', skip_reason = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(dispatchRes.error || 'Meta policy restriction', freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET skipped_count = skipped_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
  } else {
    await db.prepare(`
      UPDATE fb_campaign_queue
      SET status = 'failed', error_message = ?, delay_used_seconds = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(dispatchRes.error || 'Meta dispatch error', freshDelaySeconds, nextPending.id).run();

    await db.prepare(`
      UPDATE fb_campaigns SET failed_count = failed_count + 1, remaining_count = MAX(0, remaining_count - 1), updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(campaignId).run();
  }

  const updatedItemRow = await db.prepare('SELECT * FROM fb_campaign_queue WHERE id = ?').bind(nextPending.id).first();
  const updatedCampaignRow = await db.prepare('SELECT * FROM fb_campaigns WHERE id = ?').bind(campaignId).first<any>();

  let isCompleted = false;
  if (updatedCampaignRow && Number(updatedCampaignRow.remaining_count) <= 0) {
    const leftover = await db.prepare(`
      SELECT count(*) as count FROM fb_campaign_queue WHERE campaign_id = ? AND status IN ('pending', 'processing')
    `).bind(campaignId).first<any>();

    if (!leftover || leftover.count === 0) {
      await db.prepare(`
        UPDATE fb_campaigns SET status = 'completed', completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(campaignId).run();
      isCompleted = true;
    }
  }

  return {
    success: true,
    item: rowToFacebookQueueItem(updatedItemRow),
    delayUsedSeconds: freshDelaySeconds,
    remainingCount: Math.max(0, Number(updatedCampaignRow?.remaining_count) || 0),
    completed: isCompleted,
    campaignStatus: isCompleted ? 'completed' : 'running',
  };
}

export async function recordMetaDeliveryWatermarkInD1(
  db: D1Database,
  metaMessageIds: string[],
  watermark: number
): Promise<{ updatedCount: number }> {
  if (!metaMessageIds || metaMessageIds.length === 0 || !db || typeof db.prepare !== 'function') return { updatedCount: 0 };
  await ensureFacebookCampaignSchema(db);

  let updatedCount = 0;
  for (const mid of metaMessageIds) {
    if (!mid) continue;
    const existing = await db.prepare(`
      SELECT id, campaign_id, status FROM fb_campaign_queue WHERE meta_message_id = ?
    `).bind(mid).first<any>();

    if (existing && existing.status !== 'delivered') {
      await db.prepare(`
        UPDATE fb_campaign_queue
        SET status = 'delivered', delivered_watermark = ?, delivered_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(watermark, existing.id).run();

      await db.prepare(`
        UPDATE fb_campaigns SET delivered_count = delivered_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(existing.campaign_id).run();

      updatedCount++;
    }
  }

  return { updatedCount };
}

/**
 * Persists an authentic incoming Facebook Messenger message event into D1.
 * Inserts or updates the sender in `fb_recipients` with updated `last_interaction_at` (used for 24h window),
 * sets consent_status = 'consented', and stores message metadata (snippet, mid).
 */
export async function upsertFacebookRecipientFromMessageInD1(
  db: D1Database,
  event: {
    senderId: string;
    recipientId?: string;
    timestamp?: number;
    text?: string;
    mids?: string[];
    isEcho?: boolean;
    pageId?: string;
  },
  env?: Env
): Promise<{ success: boolean; recipientId?: string; isNew?: boolean; isDuplicate?: boolean; error?: string }> {
  const senderId = String(event.senderId || '').trim();
  if (!senderId) {
    return { success: false, error: 'Cannot persist recipient: Missing senderId PSID.' };
  }

  // Prevent recording the Page itself as a recipient
  const configuredPageId = env?.FB_PAGE_ID ? String(env.FB_PAGE_ID).trim() : '';
  if (configuredPageId && senderId === configuredPageId) {
    return { success: false, error: 'Ignored: Sender is configured Page ID.' };
  }
  if (event.isEcho) {
    return { success: false, error: 'Ignored: Event is an outbound echo.' };
  }

  if (!db || typeof db.prepare !== 'function') {
    return { success: false, error: 'D1 binding not available.' };
  }

  await ensureFacebookCampaignSchema(db);

  let rawTime = Number(event.timestamp) || Date.now();
  // Normalize 10-digit Unix timestamp (seconds) to 13-digit milliseconds
  if (rawTime > 0 && rawTime < 10000000000) {
    rawTime *= 1000;
  }
  const now = Date.now();
  // Reject or clamp future timestamps beyond clock drift tolerance (60s)
  const interactionTime = rawTime > now + 60000 ? now : rawTime;
  const interactionIso = new Date(interactionTime).toISOString();
  const recipientId = `fb_${senderId}`;
  const targetPageId = event.recipientId || event.pageId || configuredPageId || null;

  try {
    // 1. Check if recipient already exists
    const existing = await db
      .prepare('SELECT id, name, metadata, phone, email, recent_order_number, last_incoming_message_at, page_id FROM fb_recipients WHERE psid = ? OR id = ? LIMIT 1')
      .bind(senderId, recipientId)
      .first<any>();

    let metaObj: any = {};
    if (existing?.metadata) {
      try {
        metaObj = JSON.parse(existing.metadata);
      } catch {}
    }

    const currentMid = event.mids?.[0];
    const isDuplicateWebhook = Boolean(currentMid && metaObj.lastMessageMid === currentMid);

    if (currentMid) {
      metaObj.lastMessageMid = currentMid;
    }
    if (event.text) {
      metaObj.lastMessageText = event.text.slice(0, 200);
    }
    metaObj.lastInteractionAt = interactionIso;
    metaObj.lastIncomingMessageAt = interactionIso;
    if (targetPageId) {
      metaObj.pageId = targetPageId;
    }
    const metadataStr = JSON.stringify(metaObj);

    // Prevent older out-of-order retries from regressing newer last_incoming_message_at
    let newIncomingIso = interactionIso;
    if (existing?.last_incoming_message_at) {
      const existingIncomingTime = new Date(existing.last_incoming_message_at).getTime();
      if (!isNaN(existingIncomingTime) && interactionTime < existingIncomingTime) {
        newIncomingIso = existing.last_incoming_message_at;
      }
    }

    // 2. Resolve display name (prefer existing non-default name or provided name; otherwise attempt quick Meta Graph lookup if token present)
    let displayName = existing?.name || (event as any).senderName || 'Messenger User';
    if (
      env?.FB_PAGE_ACCESS_TOKEN &&
      (displayName === 'Messenger User' || displayName === 'Facebook User' || !existing) &&
      !(event as any).senderName
    ) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1800);
        const uResp = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(senderId)}?fields=name,first_name,last_name`,
          {
            headers: { Authorization: `Bearer ${env.FB_PAGE_ACCESS_TOKEN}` },
            signal: controller.signal,
          }
        );
        clearTimeout(timeout);
        if (uResp.ok) {
          const uData: any = await uResp.json().catch(() => ({}));
          if (uData?.name) {
            displayName = String(uData.name).trim();
          } else if (uData?.first_name) {
            displayName = `${uData.first_name} ${uData.last_name || ''}`.trim();
          }
        }
      } catch {}
    }

    if (existing) {
      await db
        .prepare(`
          UPDATE fb_recipients
          SET name = COALESCE(NULLIF(?, ''), name),
              psid = ?,
              last_interaction_at = ?,
              last_incoming_message_at = ?,
              page_id = COALESCE(?, page_id),
              consent_status = 'consented',
              consent_timestamp = ?,
              consent_source = 'incoming_message',
              metadata = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `)
        .bind(displayName, senderId, interactionIso, newIncomingIso, targetPageId, interactionIso, metadataStr, existing.id)
        .run();

      return { success: true, recipientId: existing.id, isNew: false, isDuplicate: isDuplicateWebhook };
    } else {
      await db
        .prepare(`
          INSERT INTO fb_recipients (
            id, audience_type, name, psid, source, consent_status,
            consent_timestamp, consent_source, last_interaction_at,
            last_incoming_message_at, page_id, metadata, created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )
        `)
        .bind(
          recipientId,
          'page_contacts',
          displayName,
          senderId,
          'facebook_messenger',
          'consented',
          interactionIso,
          'incoming_message',
          interactionIso,
          newIncomingIso,
          targetPageId,
          metadataStr
        )
        .run();

      return { success: true, recipientId, isNew: true, isDuplicate: false };
    }
  } catch (err: any) {
    console.error('[D1 upsertFacebookRecipientFromMessage error]:', err?.message || err);
    return { success: false, error: err?.message || 'Failed to persist recipient to D1.' };
  }
}

/**
 * Retrieves persisted Facebook recipients from D1 for Admin Broadcaster Directory.
 * Supports page scoping and server-side "Last 24 Hours" filtering.
 */
export async function getFacebookRecipientsFromD1(
  db: D1Database,
  audienceType?: string,
  options?: {
    pageId?: string;
    filter?: string;
  }
): Promise<any[]> {
  if (!db || typeof db.prepare !== 'function') return [];
  await ensureFacebookCampaignSchema(db);

  try {
    let query = 'SELECT * FROM fb_recipients';
    const conditions: string[] = [];
    const params: any[] = [];

    if (audienceType && audienceType !== 'all_eligible') {
      conditions.push('audience_type = ?');
      params.push(audienceType);
    }

    // Page scoping: isolate recipients by Facebook Page ID
    if (options?.pageId) {
      conditions.push('(page_id = ? OR (page_id IS NULL AND source = ?))');
      params.push(options.pageId, 'facebook_messenger');
    }

    // Server-side "Last 24 Hours" incoming message filter
    if (options?.filter === 'last_24_hours') {
      const now = Date.now();
      const twentyFourHoursAgoIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
      const nowIso = new Date(now + 60 * 1000).toISOString();

      conditions.push("psid IS NOT NULL AND trim(psid) != ''");
      conditions.push("consent_status != 'opted_out'");
      conditions.push("(last_incoming_message_at IS NOT NULL AND last_incoming_message_at != '' OR last_interaction_at IS NOT NULL)");
      conditions.push("COALESCE(NULLIF(last_incoming_message_at, ''), last_interaction_at) >= ?");
      params.push(twentyFourHoursAgoIso);
      conditions.push("COALESCE(NULLIF(last_incoming_message_at, ''), last_interaction_at) <= ?");
      params.push(nowIso);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY COALESCE(last_incoming_message_at, last_interaction_at) DESC LIMIT 500';

    const prep = db.prepare(query);
    const res = params.length > 0 ? await prep.bind(...params).all() : await prep.all();

    return (res?.results || []).map((row: any) => {
      let metaObj: any = {};
      try {
        if (row.metadata) metaObj = JSON.parse(row.metadata);
      } catch {}

      const effectiveIncoming = row.last_incoming_message_at || row.last_interaction_at || null;

      return {
        id: row.id,
        audienceType: row.audience_type || 'page_contacts',
        name: row.name || 'Messenger User',
        psid: row.psid,
        phone: row.phone || null,
        email: row.email || null,
        source: row.source || 'facebook_messenger',
        consentStatus: row.consent_status || 'consented',
        consentTimestamp: row.consent_timestamp || row.created_at,
        lastInteractionAt: row.last_interaction_at || row.updated_at || row.created_at,
        lastIncomingMessageAt: effectiveIncoming,
        pageId: row.page_id || null,
        recentOrderNumber: row.recent_order_number || null,
        lastMessageSnippet: metaObj.lastMessageText || null,
        metadata: metaObj,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  } catch (err: any) {
    console.error('[D1 getFacebookRecipientsFromD1 error]:', err?.message || err);
    return [];
  }
}

// ==============================================================
// 19. FACEBOOK BROADCASTER SAVED MESSAGE TEMPLATES (D1 & In-Memory Fallback)
// ==============================================================

let inMemoryFacebookTemplates: FacebookMessageTemplate[] = [];

export async function ensureFacebookMessageTemplatesSchema(db: D1Database): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS fb_message_templates (
        id TEXT PRIMARY KEY,
        template_name TEXT NOT NULL,
        message_content TEXT NOT NULL,
        tag TEXT NOT NULL DEFAULT 'NONE',
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_templates_name ON fb_message_templates(template_name)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_templates_created_at ON fb_message_templates(created_at)`).run();
  } catch (err) {
    console.warn('[D1 ensureFacebookMessageTemplatesSchema notice]:', err);
  }
}

export function rowToFacebookMessageTemplate(row: any): FacebookMessageTemplate {
  return {
    id: row.id,
    templateName: row.template_name,
    messageContent: row.message_content,
    tag: row.tag || 'NONE',
    createdBy: row.created_by || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getFacebookMessageTemplatesFromD1(db: D1Database): Promise<FacebookMessageTemplate[]> {
  if (!db || typeof db.prepare !== 'function') {
    return [...inMemoryFacebookTemplates].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }
  await ensureFacebookMessageTemplatesSchema(db);
  try {
    const res = await db.prepare(
      'SELECT id, template_name, message_content, tag, created_by, created_at, updated_at FROM fb_message_templates ORDER BY updated_at DESC, created_at DESC'
    ).all();
    return (res?.results || []).map(rowToFacebookMessageTemplate);
  } catch (err: any) {
    console.error('[D1 getFacebookMessageTemplatesFromD1 error]:', err?.message || err);
    return [];
  }
}

export async function getFacebookMessageTemplateByIdFromD1(
  db: D1Database,
  id: string
): Promise<FacebookMessageTemplate | null> {
  if (!db || typeof db.prepare !== 'function') {
    const found = inMemoryFacebookTemplates.find((t) => t.id === id);
    return found ? { ...found } : null;
  }
  await ensureFacebookMessageTemplatesSchema(db);
  try {
    const row = await db.prepare(
      'SELECT id, template_name, message_content, tag, created_by, created_at, updated_at FROM fb_message_templates WHERE id = ?'
    ).bind(id).first();
    if (!row) return null;
    return rowToFacebookMessageTemplate(row);
  } catch (err: any) {
    console.error('[D1 getFacebookMessageTemplateByIdFromD1 error]:', err?.message || err);
    return null;
  }
}

export async function saveFacebookMessageTemplateInD1(
  db: D1Database,
  template: {
    id?: string;
    templateName: string;
    messageContent: string;
    tag?: string;
    createdBy?: string;
  }
): Promise<FacebookMessageTemplate> {
  const cleanName = String(template.templateName || '').trim();
  const cleanContent = String(template.messageContent || '').trim();
  const cleanTag = (template.tag || 'NONE') as any;
  const nowIso = new Date().toISOString();

  if (!db || typeof db.prepare !== 'function') {
    if (template.id) {
      const idx = inMemoryFacebookTemplates.findIndex((t) => t.id === template.id);
      if (idx !== -1) {
        const updated: FacebookMessageTemplate = {
          ...inMemoryFacebookTemplates[idx],
          templateName: cleanName,
          messageContent: cleanContent,
          tag: cleanTag,
          updatedAt: nowIso,
        };
        inMemoryFacebookTemplates[idx] = updated;
        return updated;
      }
    }
    const newId = template.id || `fb-tmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const created: FacebookMessageTemplate = {
      id: newId,
      templateName: cleanName,
      messageContent: cleanContent,
      tag: cleanTag,
      createdBy: template.createdBy,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    inMemoryFacebookTemplates.push(created);
    return created;
  }

  await ensureFacebookMessageTemplatesSchema(db);

  if (template.id) {
    const existing = await getFacebookMessageTemplateByIdFromD1(db, template.id);
    if (existing) {
      await db.prepare(
        'UPDATE fb_message_templates SET template_name = ?, message_content = ?, tag = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(cleanName, cleanContent, cleanTag, template.id).run();
      const updated = await getFacebookMessageTemplateByIdFromD1(db, template.id);
      return updated || {
        ...existing,
        templateName: cleanName,
        messageContent: cleanContent,
        tag: cleanTag,
        updatedAt: nowIso,
      };
    }
  }

  const id = template.id || `fb-tmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await db.prepare(
    'INSERT INTO fb_message_templates (id, template_name, message_content, tag, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)'
  ).bind(id, cleanName, cleanContent, cleanTag, template.createdBy || null).run();

  const created = await getFacebookMessageTemplateByIdFromD1(db, id);
  return created || {
    id,
    templateName: cleanName,
    messageContent: cleanContent,
    tag: cleanTag,
    createdBy: template.createdBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteFacebookMessageTemplateFromD1(
  db: D1Database,
  id: string
): Promise<boolean> {
  if (!db || typeof db.prepare !== 'function') {
    const beforeLen = inMemoryFacebookTemplates.length;
    inMemoryFacebookTemplates = inMemoryFacebookTemplates.filter((t) => t.id !== id);
    return inMemoryFacebookTemplates.length < beforeLen;
  }

  await ensureFacebookMessageTemplatesSchema(db);
  try {
    const res = await db.prepare('DELETE FROM fb_message_templates WHERE id = ?').bind(id).run();
    return (res?.meta?.changes ?? 1) > 0;
  } catch (err: any) {
    console.error('[D1 deleteFacebookMessageTemplateFromD1 error]:', err?.message || err);
    return false;
  }
}

// ==============================================================
// 22. BLOCKED IPS & CHECKOUT IP BLACKLIST
// ==============================================================

export interface BlockedIpRecord {
  id: string;
  ip: string;
  reason?: string;
  blockedBy?: string;
  createdAt: string;
}

let inMemoryBlockedIps: BlockedIpRecord[] = [];
let blockedIpsTableInitialized = false;

export async function ensureBlockedIpsTable(db: D1Database): Promise<void> {
  if (blockedIpsTableInitialized || !db || typeof db.prepare !== 'function') return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS blocked_ips (
        id TEXT PRIMARY KEY,
        ip TEXT NOT NULL UNIQUE,
        reason TEXT DEFAULT '',
        blocked_by TEXT DEFAULT 'admin',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_ips_ip ON blocked_ips(ip)').run().catch(() => {});
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_blocked_ips_created_at ON blocked_ips(created_at DESC)').run().catch(() => {});
    blockedIpsTableInitialized = true;
  } catch (err) {
    console.warn('[D1] Error ensuring blocked_ips table exists:', err);
  }
}

export async function isIpBlocked(db: D1Database, ip: string): Promise<boolean> {
  if (!ip || typeof ip !== 'string' || !ip.trim()) return false;
  const cleanIp = ip.trim();

  if (!db || typeof db.prepare !== 'function') {
    return inMemoryBlockedIps.some((b) => b.ip === cleanIp);
  }

  try {
    await ensureBlockedIpsTable(db);
    const row = await db
      .prepare('SELECT id FROM blocked_ips WHERE ip = ? LIMIT 1')
      .bind(cleanIp)
      .first<{ id: string }>();
    if (row && row.id) return true;
    return inMemoryBlockedIps.some((b) => b.ip === cleanIp);
  } catch (err) {
    console.error('[D1] isIpBlocked check error:', err);
    return inMemoryBlockedIps.some((b) => b.ip === cleanIp);
  }
}

export async function getAllBlockedIps(db: D1Database): Promise<BlockedIpRecord[]> {
  if (!db || typeof db.prepare !== 'function') {
    return [...inMemoryBlockedIps];
  }

  try {
    await ensureBlockedIpsTable(db);
    const res = await db
      .prepare('SELECT id, ip, reason, blocked_by, created_at FROM blocked_ips ORDER BY created_at DESC')
      .all<{ id: string; ip: string; reason: string | null; blocked_by: string | null; created_at: string }>();
    if (res.results && res.results.length > 0) {
      return res.results.map((r) => ({
        id: r.id,
        ip: r.ip,
        reason: r.reason || undefined,
        blockedBy: r.blocked_by || undefined,
        createdAt: r.created_at,
      }));
    }
    return [...inMemoryBlockedIps];
  } catch (err) {
    console.error('[D1] getAllBlockedIps error:', err);
    return [...inMemoryBlockedIps];
  }
}

export async function blockIpInD1(
  db: D1Database,
  ip: string,
  reason?: string,
  blockedBy?: string
): Promise<BlockedIpRecord> {
  if (!ip || typeof ip !== 'string' || !ip.trim()) {
    throw new Error('Valid IP address is required to block.');
  }
  const cleanIp = ip.trim();
  const id = `bip-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const cleanReason = (reason || '').trim();
  const cleanBlockedBy = (blockedBy || 'admin').trim();
  const nowIso = new Date().toISOString();

  const record: BlockedIpRecord = {
    id,
    ip: cleanIp,
    reason: cleanReason || undefined,
    blockedBy: cleanBlockedBy,
    createdAt: nowIso,
  };

  // Update in-memory cache
  inMemoryBlockedIps = inMemoryBlockedIps.filter((b) => b.ip !== cleanIp);
  inMemoryBlockedIps.unshift(record);

  if (!db || typeof db.prepare !== 'function') {
    return record;
  }

  await ensureBlockedIpsTable(db);
  await db.prepare(`
    INSERT INTO blocked_ips (id, ip, reason, blocked_by, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(ip) DO UPDATE SET
      reason = excluded.reason,
      blocked_by = excluded.blocked_by
  `).bind(id, cleanIp, cleanReason, cleanBlockedBy, nowIso).run();

  return record;
}

export async function unblockIpInD1(db: D1Database, ipOrId: string): Promise<boolean> {
  if (!ipOrId || typeof ipOrId !== 'string' || !ipOrId.trim()) {
    throw new Error('Target IP address or block record ID is required to unblock.');
  }
  const clean = ipOrId.trim();

  const initialLen = inMemoryBlockedIps.length;
  inMemoryBlockedIps = inMemoryBlockedIps.filter((b) => b.ip !== clean && b.id !== clean);

  if (!db || typeof db.prepare !== 'function') {
    return inMemoryBlockedIps.length < initialLen;
  }

  await ensureBlockedIpsTable(db);
  try {
    const res = await db.prepare('DELETE FROM blocked_ips WHERE ip = ? OR id = ?').bind(clean, clean).run();
    const changes = res.meta?.changes ?? (res as any)?.changes ?? (res as any)?.rows_written ?? 0;
    return changes > 0 || inMemoryBlockedIps.length < initialLen;
  } catch (err: any) {
    console.error('[D1 unblockIpInD1 error]:', err?.message || err);
    return inMemoryBlockedIps.length < initialLen;
  }
}



