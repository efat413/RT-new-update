import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  sanitizeSizePrices,
  resolveProductSizePrice,
  getProductPriceSummary,
} from '../src/utils/productVariants';
import { handleApiRequest } from '../src/server/router';
import { createAuthToken } from '../src/server/auth';
import { insertProduct, updateProductInD1, rowToProduct, insertOrder } from '../src/server/db';
import type { UserRow } from '../src/server/types';

const TEST_SECRET = 'test-jwt-secret-key-for-size-price-and-db-config-0123456';

class MockD1ForSizeAndConfig {
  public users: Map<string, UserRow> = new Map();
  public products: Map<string, any> = new Map();
  public orders: Map<string, any> = new Map();
  public auditLogs: any[] = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.users.clear();
    this.products.clear();
    this.orders.clear();
    this.auditLogs = [];

    this.users.set('superadmin@test.local', {
      id: 'usr-superadmin',
      name: 'Super Admin',
      email: 'superadmin@test.local',
      role: 'super_admin',
      permissions_json: JSON.stringify({}),
      password: null,
      phone: '01700000000',
      address: 'Dhaka',
      district: 'Dhaka',
      delivery_zone: 'inside_dhaka',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    this.users.set('subadmin@test.local', {
      id: 'usr-subadmin',
      name: 'Regular Admin',
      email: 'subadmin@test.local',
      role: 'admin',
      permissions_json: JSON.stringify({
        'settings.manage': true,
        'product.create': true,
        'product.update': true,
      }),
      password: null,
      phone: '01711111111',
      address: 'Dhaka',
      district: 'Dhaka',
      delivery_zone: 'inside_dhaka',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  prepare(query: string) {
    const self = this;
    const q = query.trim();
    let boundArgs: any[] = [];

    const stmt = {
      bind: (...args: any[]) => {
        boundArgs = args;
        return stmt;
      },
      first: async <T = any>() => {
        if (q.includes('FROM users WHERE') && q.includes('LOWER(TRIM(email)) = ? OR id = ?')) {
          const emailOrId = String(boundArgs[0] || '').toLowerCase();
          const user = Array.from(self.users.values()).find(
            (u) => u.email.toLowerCase() === emailOrId || u.id === boundArgs[1]
          );
          return user ? ({ ...user } as T) : null;
        }
        if (q.includes('FROM products WHERE id = ?')) {
          const prod = self.products.get(boundArgs[0]);
          return prod ? ({ ...prod } as T) : null;
        }
        if (q.includes('FROM orders WHERE id = ?') || q.includes('FROM orders WHERE id = ? OR order_number = ?')) {
          const ord = self.orders.get(boundArgs[0]);
          return ord ? ({ ...ord } as T) : null;
        }
        if (q.includes('FROM coupons WHERE')) {
          return null as T;
        }
        return null as T;
      },
      all: async <T = any>() => {
        if (q.includes("SELECT name FROM sqlite_master WHERE type='table'")) {
          return {
            results: [
              'products',
              'categories',
              'sliders',
              'store_settings',
              'coupons',
              'reviews',
              'users',
              'orders',
              'expenses',
            ].map((name) => ({ name })),
          } as any;
        }
        if (q.includes("pragma_table_info('products')")) {
          return {
            results: [
              { name: 'id' },
              { name: 'slug' },
              { name: 'title' },
              { name: 'description' },
              { name: 'price' },
              { name: 'original_price' },
              { name: 'buying_price' },
              { name: 'category_id' },
              { name: 'image_url' },
              { name: 'images_json' },
              { name: 'stock' },
              { name: 'featured' },
              { name: 'featured_order' },
              { name: 'display_order' },
              { name: 'rating' },
              { name: 'reviews_count' },
              { name: 'specs_json' },
              { name: 'sizes_json' },
              { name: 'size_prices_json' },
              { name: 'colors_json' },
              { name: 'video_url' },
              { name: 'status' },
              { name: 'is_deleted' },
              { name: 'created_at' },
              { name: 'updated_at' },
            ],
          } as any;
        }
        if (q.includes("pragma_table_info('orders')")) {
          return {
            results: [
              { name: 'id' },
              { name: 'order_number' },
              { name: 'idempotency_key' },
              { name: 'user_id' },
              { name: 'user_email' },
              { name: 'customer_name' },
              { name: 'customer_phone' },
              { name: 'customer_address' },
              { name: 'customer_district' },
              { name: 'customer_zone' },
              { name: 'customer_notes' },
              { name: 'customer_ip' },
              { name: 'items_json' },
              { name: 'subtotal' },
              { name: 'delivery_fee' },
              { name: 'total_amount' },
              { name: 'coupon_code' },
              { name: 'discount_amount' },
              { name: 'payment_method' },
              { name: 'payment_status' },
              { name: 'shipping_status' },
              { name: 'total_cost' },
              { name: 'total_profit' },
              { name: 'created_at' },
              { name: 'updated_at' },
            ],
          } as any;
        }
        if (q.includes('FROM products WHERE id IN')) {
          return {
            results: boundArgs
              .map((id) => self.products.get(id))
              .filter(Boolean)
              .map((p) => ({ ...p })),
          } as any;
        }
        return { results: [] } as any;
      },
      run: async () => {
        const upper = q.toUpperCase();
        if (upper.startsWith('INSERT INTO PRODUCTS')) {
          const colsMatch = q.match(/INSERT INTO products\s*\(([^)]+)\)/i);
          const colList = colsMatch
            ? colsMatch[1].split(',').map((c) => c.trim())
            : [];
          const row: Record<string, any> = {};
          colList.forEach((colName, idx) => {
            if (colName !== 'updated_at') {
              row[colName] = boundArgs[idx];
            }
          });
          self.products.set(row.id, row);
          return { success: true, meta: { changes: 1 } };
        }
        if (upper.startsWith('UPDATE PRODUCTS SET')) {
          const id = boundArgs[boundArgs.length - 1];
          const existing = self.products.get(id);
          if (existing) {
            if (q.includes('stock = stock - ?')) {
              const decrement = boundArgs[0];
              if (existing.stock < decrement) return { success: true, meta: { changes: 0 } };
              existing.stock -= decrement;
              return { success: true, meta: { changes: 1 } };
            }
            // Extract set columns dynamically
            const setPart = q.slice(q.indexOf('SET') + 3, q.lastIndexOf('WHERE')).trim();
            const cols = setPart.split(',').map((s) => s.trim().split('=')[0].trim());
            cols.forEach((col, i) => {
              existing[col] = boundArgs[i];
            });
          }
          return { success: true, meta: { changes: 1 } };
        }
        if (upper.startsWith('INSERT INTO ORDERS')) {
          const insertMatch = q.match(/INSERT INTO orders\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
          const colList = insertMatch ? insertMatch[1].split(',').map((c) => c.trim()) : [];
          const valTokens = insertMatch ? insertMatch[2].split(',').map((v) => v.trim()) : [];
          const row: Record<string, any> = {};
          let argIdx = 0;
          colList.forEach((colName, i) => {
            const tok = valTokens[i];
            if (tok === '?') {
              row[colName] = boundArgs[argIdx++];
            } else {
              row[colName] = new Date().toISOString();
            }
          });
          self.orders.set(row.id, row);
          return { success: true, meta: { changes: 1 } };
        }
        if (upper.startsWith('INSERT INTO AUDIT_LOGS')) {
          self.auditLogs.push({ query: q, bindings: boundArgs });
          return { success: true, meta: { changes: 1 } };
        }
        return { success: true, meta: { changes: 1 } };
      },
    };
    return stmt;
  }

  async batch(stmts: any[]) {
    const results = [];
    for (const s of stmts) {
      results.push(await s.run());
    }
    return results;
  }
}

describe('Per-Size Product Pricing & Authoritative Checkout Resolution', () => {
  it('sanitizes sizePrices and ignores invalid or non-existent size entries', () => {
    const cleaned = sanitizeSizePrices(
      { M: 1200, L: '1450', XL: -10, XXL: 0, Ghost: 999 },
      ['M', 'L', 'XL']
    );
    expect(cleaned).toEqual({ M: 1200, L: 1450 });
  });

  it('resolves exact size price and falls back to base price when size has no override', () => {
    const prod = {
      price: 1000,
      sizes: ['S', 'M', 'L'],
      sizePrices: { M: 1150, L: 1350 },
    };
    expect(resolveProductSizePrice(prod, 'S')).toBe(1000);
    expect(resolveProductSizePrice(prod, 'M')).toBe(1150);
    expect(resolveProductSizePrice(prod, 'L')).toBe(1350);
    expect(resolveProductSizePrice(prod, undefined)).toBe(1000);

    const summary = getProductPriceSummary(prod);
    expect(summary).toEqual({
      basePrice: 1000,
      minPrice: 1000,
      maxPrice: 1350,
      hasVaryingPrices: true,
    });
  });

  it('persists size_prices_json through D1 insert/update and applies per-size price during insertOrder', async () => {
    const mockDb = new MockD1ForSizeAndConfig() as any;

    const created = await insertProduct(mockDb, {
      id: 'prod-sized-shirt',
      title: 'Premium Panjabi',
      description: 'Fine cotton panjabi',
      price: 1200,
      originalPrice: 1500,
      buyingPrice: 700,
      categoryId: 'cat-apparel',
      imageUrl: 'https://example.com/panjabi.jpg',
      stock: 20,
      featured: false,
      rating: 5,
      reviewsCount: 0,
      specs: [],
      sizes: ['M', 'L', 'XL'],
      sizePrices: { M: 1200, L: 1400, XL: 1650 },
    });

    expect(created.sizePrices).toEqual({ M: 1200, L: 1400, XL: 1650 });

    const storedRow = mockDb.products.get('prod-sized-shirt');
    expect(JSON.parse(storedRow.size_prices_json)).toEqual({ M: 1200, L: 1400, XL: 1650 });
    expect(rowToProduct(storedRow).sizePrices).toEqual({ M: 1200, L: 1400, XL: 1650 });

    await updateProductInD1(mockDb, 'prod-sized-shirt', {
      sizePrices: { M: 1250, XL: 1700 },
    });
    const updatedRow = mockDb.products.get('prod-sized-shirt');
    expect(rowToProduct(updatedRow).sizePrices).toEqual({ M: 1250, XL: 1700 });

    // Server ignores tampered client price (10) and bills XL price (1700 * 2 = 3400) + delivery 80 = 3480
    const order = await insertOrder(
      mockDb,
      {
        customer: {
          fullName: 'Test Buyer',
          phone: '01712345678',
          district: 'Dhaka',
          fullAddress: 'House 10, Road 5, Dhanmondi, Dhaka',
          deliveryZone: 'inside_dhaka',
        },
        items: [
          {
            product: {
              id: 'prod-sized-shirt',
              title: 'Premium Panjabi',
              price: 10,
              description: '',
              categoryId: 'cat-apparel',
              imageUrl: '',
              stock: 20,
              featured: false,
              rating: 5,
              reviewsCount: 0,
              specs: [],
              createdAt: new Date().toISOString(),
            },
            quantity: 2,
            selectedSize: 'XL',
          },
        ],
        paymentMethod: 'cod',
      } as any
    );

    expect(order.subtotal).toBe(3400);
    expect(order.totalAmount).toBe(3480);
    expect(order.items[0].sellingPriceSnapshot).toBe(1700);
    expect(order.items[0].product.price).toBe(1700);
  });
});

describe('Cloudflare D1 Variables & Secrets Configuration Hardening', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('contains zero hardcoded database UUID literals in wrangler config or migration SQL files', () => {
    const repoRoot = process.cwd();
    const wranglerJson = fs.readFileSync(path.join(repoRoot, 'wrangler.json'), 'utf8');
    const wranglerJsonc = fs.readFileSync(path.join(repoRoot, 'wrangler.jsonc'), 'utf8');
    const wranglerToml = fs.readFileSync(path.join(repoRoot, 'wrangler.toml'), 'utf8');
    const schemaSql = fs.readFileSync(path.join(repoRoot, 'schema.sql'), 'utf8');

    expect(wranglerJson).not.toContain('3276795d-5593-42c0-8e14-947f3ab1172b');
    expect(wranglerJsonc).not.toContain('3276795d-5593-42c0-8e14-947f3ab1172b');
    expect(wranglerToml).not.toContain('3276795d-5593-42c0-8e14-947f3ab1172b');
    expect(schemaSql).not.toContain('3276795d-5593-42c0-8e14-947f3ab1172b');

    const parsedWrangler = JSON.parse(wranglerJson);
    const parsedWranglerJsonc = JSON.parse(wranglerJsonc);
    expect(parsedWrangler.d1_databases).toBeUndefined();
    expect(parsedWranglerJsonc.d1_databases).toBeUndefined();
    expect(parsedWrangler.vars.D1_DATABASE_NAME).toBe('rondhonutrade');
    expect(parsedWranglerJsonc.vars.D1_DATABASE_NAME).toBe('rondhonutrade');
    expect(wranglerToml).toContain('D1_DATABASE_NAME = "rondhonutrade"');
  });

  it('restricts /api/admin/database/config/* strictly to Super Admin and masks secret D1_DATABASE_ID', async () => {
    const db = new MockD1ForSizeAndConfig();
    const env: any = {
      DB: db,
      ADMIN_SECRET: TEST_SECRET,
      D1_DATABASE_ID: '11111111-2222-3333-4444-55555555abcd',
      D1_DATABASE_NAME: 'rondhonutrade',
      D1_BINDING_NAME: 'DB',
    };

    // 1. Unauthenticated -> 401
    const unauthRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config/status', { method: 'GET' }),
      env
    );
    expect(unauthRes.status).toBe(401);

    // 2. Non-super-admin -> 403
    const regularToken = await createAuthToken(
      { userId: 'usr-subadmin', email: 'subadmin@test.local', role: 'admin' },
      TEST_SECRET,
      3600
    );
    const forbiddenRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config/status', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regularToken}` },
      }),
      env
    );
    expect(forbiddenRes.status).toBe(403);

    // 3. Super Admin -> 200 with masked secret
    const superToken = await createAuthToken(
      { userId: 'usr-superadmin', email: 'superadmin@test.local', role: 'super_admin' },
      TEST_SECRET,
      3600
    );
    const statusRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config/status', {
        method: 'GET',
        headers: { Authorization: `Bearer ${superToken}` },
      }),
      env
    );
    expect(statusRes.status).toBe(200);
    const statusJson: any = await statusRes.json();
    expect(statusJson.success).toBe(true);
    expect(statusJson.databaseIdConfigured).toBe(true);
    expect(statusJson.maskedDatabaseId).toBe('••••••••-••••-••••-••••-••••••••abcd');
    expect(JSON.stringify(statusJson)).not.toContain('11111111-2222-3333-4444-55555555abcd');

    // 4. Reject invalid UUID format
    const badUuidRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          databaseId: 'not-a-valid-uuid',
          syncToCloudflare: true,
          cloudflareAccountId: '0123456789abcdef0123456789abcdef',
          cloudflareApiToken: 'cf-token-sample',
        }),
      }),
      env
    );
    expect(badUuidRes.status).toBe(400);

    // 5. Sync valid secret & variable to official Cloudflare API endpoint
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, result: { name: 'D1_DATABASE_ID' } }), { status: 200 })
    );
    globalThis.fetch = fetchMock as any;

    const syncRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          databaseId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeee9999',
          databaseName: 'rondhonutrade',
          cloudflareAccountId: '0123456789abcdef0123456789abcdef',
          cloudflareApiToken: 'cf-token-valid',
          workerName: 'rongdhonutrade',
          syncToCloudflare: true,
        }),
      }),
      env
    );
    expect(syncRes.status).toBe(200);
    const syncJson: any = await syncRes.json();
    expect(syncJson.cloudflareSynced).toBe(true);
    expect(syncJson.status.maskedDatabaseId).toBe('••••••••-••••-••••-••••-••••••••9999');
    expect(JSON.stringify(syncJson)).not.toContain('aaaaaaaa-bbbb-cccc-dddd-eeeeeeee9999');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/workers/scripts/rongdhonutrade/secrets'
    );

    // 6. Verify connection endpoint
    const verifyRes = await handleApiRequest(
      new Request('https://rongdhonutrade.com/api/admin/database/config/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${superToken}` },
      }),
      env
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson: any = await verifyRes.json();
    expect(verifyJson.healthy).toBe(true);
    expect(verifyJson.tableCount).toBe(9);
  });
});
