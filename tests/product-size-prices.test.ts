import { describe, it, expect, beforeEach } from 'vitest';
import {
  normalizeSizePrices,
  getProductSizePrice,
  getProductPriceRange,
} from '../src/utils/productVariants';
import {
  insertProduct,
  updateProductInD1,
  getProductById,
} from '../src/server/db';
import { handleApiRequest } from '../src/server/router';
import { createAuthToken } from '../src/server/auth';
import type { UserRow } from '../src/server/types';

const TEST_SECRET = 'test-secret-key-for-size-prices-0123456789';

class MockD1SizePricing {
  public users: Map<string, UserRow> = new Map();
  public products: Map<string, any> = new Map();
  public orders: Map<string, any> = new Map();
  public settings: any = {
    id: 'default',
    inside_dhaka_fee: 80,
    outside_dhaka_fee: 150,
    blocked_phone_numbers_json: '[]',
  };

  constructor() {
    this.reset();
  }

  reset() {
    this.users.clear();
    this.products.clear();
    this.orders.clear();

    this.users.set('admin@test.local', {
      id: 'usr-super',
      name: 'Super Admin',
      email: 'admin@test.local',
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
        const qUpper = q.toUpperCase();
        if (qUpper.includes('FROM USERS WHERE') && qUpper.includes('LOWER(TRIM(EMAIL))')) {
          const emailOrId = String(boundArgs[0] || '').toLowerCase();
          const u = Array.from(self.users.values()).find(
            (usr) => usr.email.toLowerCase() === emailOrId || usr.id === boundArgs[1]
          );
          return u ? ({ ...u } as T) : null;
        }
        if (qUpper.includes('FROM STORE_SETTINGS')) {
          return { ...self.settings } as T;
        }
        if (qUpper.includes('FROM PRODUCTS WHERE ID = ?')) {
          const p = self.products.get(boundArgs[0]);
          return p ? ({ ...p } as T) : null;
        }
        if (qUpper.includes('FROM PRODUCTS WHERE SLUG = ?')) {
          const slug = String(boundArgs[0] || '').toLowerCase();
          const p = Array.from(self.products.values()).find(
            (prod) => String(prod.slug || '').toLowerCase() === slug
          );
          return p ? ({ ...p } as T) : null;
        }
        if (qUpper.includes('FROM ORDERS WHERE ID = ?')) {
          const ord = self.orders.get(boundArgs[0]) ||
            Array.from(self.orders.values()).find((o) => o.order_number === boundArgs[1]);
          return ord ? ({ ...ord } as T) : null;
        }
        if (qUpper.includes('FROM ORDERS WHERE IDEMPOTENCY_KEY')) {
          return null as T;
        }
        return null as T;
      },
      all: async <T = any>() => {
        const qUpper = q.toUpperCase();
        if (qUpper.includes('PRAGMA TABLE_INFO')) {
          if (qUpper.includes('PRODUCTS')) {
            return {
              results: [
                { name: 'id' },
                { name: 'slug' },
                { name: 'title' },
                { name: 'price' },
                { name: 'original_price' },
                { name: 'buying_price' },
                { name: 'category_id' },
                { name: 'description' },
                { name: 'image_url' },
                { name: 'images_json' },
                { name: 'stock' },
                { name: 'featured' },
                { name: 'featured_sort_order' },
                { name: 'display_order' },
                { name: 'rating' },
                { name: 'reviews_count' },
                { name: 'specs_json' },
                { name: 'sizes_json' },
                { name: 'size_prices_json' },
                { name: 'colors_json' },
                { name: 'sku' },
                { name: 'video_url' },
                { name: 'status' },
                { name: 'created_at' },
                { name: 'updated_at' },
              ],
            } as any;
          }
          return {
            results: [
              { name: 'id' },
              { name: 'order_number' },
              { name: 'items_json' },
              { name: 'subtotal' },
              { name: 'delivery_fee' },
              { name: 'total_amount' },
              { name: 'discount_amount' },
              { name: 'total_cost' },
              { name: 'total_profit' },
              { name: 'advance_payment' },
              { name: 'shipping_status' },
              { name: 'payment_status' },
            ],
          } as any;
        }
        if (qUpper.includes('FROM PRODUCTS WHERE ID IN')) {
          const results = boundArgs
            .map((id) => self.products.get(id))
            .filter(Boolean)
            .map((p) => ({ ...p }));
          return { results } as any;
        }
        if (qUpper.includes('FROM REVIEWS')) {
          return { results: [] } as any;
        }
        return { results: [] } as any;
      },
      run: async () => {
        const qUpper = q.toUpperCase();
        if (qUpper.startsWith('INSERT INTO PRODUCTS')) {
          const colsMatch = q.match(/INSERT INTO products \(([^)]+)\) VALUES/i);
          if (colsMatch) {
            const cols = colsMatch[1]
              .split(',')
              .map((c) => c.trim())
              .filter((c) => c !== 'updated_at');
            const row: Record<string, any> = { updated_at: new Date().toISOString() };
            cols.forEach((col, i) => {
              row[col] = boundArgs[i];
            });
            self.products.set(row.id, row);
          }
          return { success: true, meta: { changes: 1 } };
        }

        if (qUpper.startsWith('UPDATE PRODUCTS SET') && qUpper.includes('WHERE ID = ?')) {
          const id = boundArgs[boundArgs.length - 1];
          const existing = self.products.get(id);
          if (existing) {
            const setMatch = q.match(/UPDATE products SET (.+) WHERE id = \?/i);
            if (setMatch) {
              const parts = setMatch[1]
                .split(',')
                .map((p) => p.trim())
                .filter((p) => !p.toLowerCase().startsWith('updated_at'));
              parts.forEach((part, i) => {
                const col = part.split('=')[0].trim();
                existing[col] = boundArgs[i];
              });
              existing.updated_at = new Date().toISOString();
            }
          }
          return { success: true, meta: { changes: 1 } };
        }

        if (qUpper.startsWith('UPDATE PRODUCTS SET STOCK = STOCK -')) {
          const qty = Number(boundArgs[0]) || 0;
          const id = boundArgs[1];
          const existing = self.products.get(id);
          if (!existing || existing.stock < qty) {
            return { success: true, meta: { changes: 0 } };
          }
          existing.stock -= qty;
          return { success: true, meta: { changes: 1 } };
        }

        if (qUpper.startsWith('INSERT INTO ORDERS')) {
          const colsMatch = q.match(/INSERT INTO orders \(([^)]+)\)/i);
          if (colsMatch) {
            const cols = colsMatch[1]
              .split(',')
              .map((c) => c.trim())
              .filter((c) => c !== 'updated_at');
            const row: Record<string, any> = {};
            let argIdx = 0;
            cols.forEach((col) => {
              if (col === 'created_at') {
                // created_at may be bound or CURRENT_TIMESTAMP
                row[col] = boundArgs[argIdx] ?? new Date().toISOString();
                argIdx++;
              } else {
                row[col] = boundArgs[argIdx];
                argIdx++;
              }
            });
            self.orders.set(row.id, row);
          }
          return { success: true, meta: { changes: 1 } };
        }

        if (qUpper.startsWith('UPDATE ORDERS SET')) {
          const id = boundArgs[boundArgs.length - 1];
          const ord = self.orders.get(id);
          if (ord) {
            ord.customer_name = boundArgs[0];
            ord.customer_phone = boundArgs[1];
            ord.customer_address = boundArgs[2];
            ord.customer_district = boundArgs[3];
            ord.customer_zone = boundArgs[4];
            ord.customer_notes = boundArgs[5];
            ord.items_json = boundArgs[6];
            ord.subtotal = boundArgs[7];
            ord.delivery_fee = boundArgs[8];
            ord.total_amount = boundArgs[9];
            ord.coupon_code = boundArgs[10];
            ord.discount_amount = boundArgs[11];
            ord.payment_method = boundArgs[12];
            ord.payment_status = boundArgs[13];
            ord.transaction_id = boundArgs[14];
            ord.shipping_status = boundArgs[15];
            ord.total_cost = boundArgs[24];
            ord.total_profit = boundArgs[25];
            ord.advance_payment = boundArgs[26];
          }
          return { success: true, meta: { changes: 1 } };
        }

        return { success: true, meta: { changes: 1 } };
      },
    };

    return stmt;
  }

  async batch(stmts: any[]) {
    const res = [];
    for (const s of stmts) {
      res.push(await s.run());
    }
    return res;
  }
}

describe('Per-Size Product Pricing End-to-End Tests', () => {
  let db: MockD1SizePricing;
  let env: any;

  beforeEach(() => {
    db = new MockD1SizePricing();
    env = {
      DB: db as any,
      ADMIN_SECRET: TEST_SECRET,
      JWT_SECRET: TEST_SECRET,
      DEV: true,
    };
  });

  describe('1. Utility Helpers (normalizeSizePrices, getProductSizePrice, getProductPriceRange)', () => {
    it('normalizes objects and JSON strings, filters invalid entries, and aligns with allowedSizes', () => {
      const normalized = normalizeSizePrices(
        JSON.stringify({
          ' s ': 750,
          M: '950.5',
          L: -100,
          XL: 'not-a-number',
          XXL: 1200,
        }),
        ['S', 'M', 'L']
      );

      expect(normalized).toEqual({
        S: 750,
        M: 950.5,
      });
    });

    it('resolves exact or case-insensitive trimmed size price and falls back to base price', () => {
      const product = {
        price: 1000,
        sizes: ['S', 'M', 'XL'],
        sizePrices: { S: 850, XL: 1350 },
      };

      expect(getProductSizePrice(product, 'S')).toBe(850);
      expect(getProductSizePrice(product, ' xl ')).toBe(1350);
      // M has no override -> falls back to base price 1000
      expect(getProductSizePrice(product, 'M')).toBe(1000);
      // No size selected -> base price
      expect(getProductSizePrice(product, undefined)).toBe(1000);
    });

    it('computes accurate price range across all configured sizes', () => {
      const varying = {
        price: 1000,
        sizes: ['S', 'M', 'XL'],
        sizePrices: { S: 800, XL: 1400 },
      };
      expect(getProductPriceRange(varying)).toEqual({
        min: 800,
        max: 1400,
        hasVaryingPrices: true,
      });

      const uniform = {
        price: 1000,
        sizes: ['S', 'M'],
      };
      expect(getProductPriceRange(uniform)).toEqual({
        min: 1000,
        max: 1000,
        hasVaryingPrices: false,
      });
    });
  });

  describe('2. D1 Persistence (insertProduct, updateProductInD1, getProductById)', () => {
    it('persists and retrieves sizePrices in size_prices_json and supports updates/clearing', async () => {
      const created = await insertProduct(db as any, {
        id: 'prod-tshirt',
        title: 'Premium Cotton Polo',
        price: 1000,
        buyingPrice: 550,
        stock: 30,
        sizes: ['M', 'L', 'XL'],
        sizePrices: { M: 950, L: 1050, XL: 1200 },
      });

      expect(created.sizePrices).toEqual({ M: 950, L: 1050, XL: 1200 });
      const rawRow = db.products.get('prod-tshirt');
      expect(JSON.parse(rawRow.size_prices_json)).toEqual({ M: 950, L: 1050, XL: 1200 });

      const fetched = await getProductById(db as any, 'prod-tshirt');
      expect(fetched?.sizePrices).toEqual({ M: 950, L: 1050, XL: 1200 });

      // Update sizes & sizePrices (drop XL, change M price)
      const updated = await updateProductInD1(db as any, 'prod-tshirt', {
        sizes: ['M', 'L'],
        sizePrices: { M: 900, L: 1100 },
      });
      expect(updated.sizePrices).toEqual({ M: 900, L: 1100 });

      // Clear sizePrices
      const cleared = await updateProductInD1(db as any, 'prod-tshirt', {
        sizePrices: {},
      });
      expect(cleared.sizePrices).toBeUndefined();
    });
  });

  describe('3. Authoritative Order Creation & Order Edit with Per-Size Pricing', () => {
    it('calculates order subtotal, totalAmount, and profit using each selected size price via POST /api/orders', async () => {
      await insertProduct(db as any, {
        id: 'prod-shirt',
        title: 'Designer Panjabi',
        price: 1500,
        buyingPrice: 800,
        stock: 20,
        sizes: ['S', 'M', 'XL'],
        sizePrices: { S: 1200, M: 1500, XL: 1850 },
      });

      const req = new Request('http://localhost:3000/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: {
            fullName: 'Arif Rahman',
            phone: '01712345678',
            fullAddress: 'House 12, Road 4, Dhanmondi',
            district: 'Dhaka',
            deliveryZone: 'inside_dhaka',
          },
          items: [
            {
              productId: 'prod-shirt',
              quantity: 1,
              selectedSize: 'S',
              product: { id: 'prod-shirt', title: 'Designer Panjabi', price: 1 }, // Client spoof attempt
            },
            {
              productId: 'prod-shirt',
              quantity: 2,
              selectedSize: 'XL',
              product: { id: 'prod-shirt', title: 'Designer Panjabi', price: 1 }, // Client spoof attempt
            },
          ],
          paymentMethod: 'cod',
        }),
      });

      const res = await handleApiRequest(req, env);
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);

      // Authoritative math:
      // Size S (1 * 1200) + Size XL (2 * 1850 = 3700) = 4900 subtotal
      // Delivery fee (inside_dhaka) = 80
      // Total = 4980
      const order = body.order;
      expect(order.subtotal).toBe(4900);
      expect(order.deliveryFee).toBe(80);
      expect(order.totalAmount).toBe(4980);
      expect(order.items[0].sellingPriceSnapshot).toBe(1200);
      expect(order.items[0].product.price).toBe(1200);
      expect(order.items[1].sellingPriceSnapshot).toBe(1850);
      expect(order.items[1].product.price).toBe(1850);
    });

    it('recalculates size-specific catalog price when admin updates order item size via PATCH /api/orders/:id', async () => {
      await insertProduct(db as any, {
        id: 'prod-shirt',
        title: 'Designer Panjabi',
        price: 1500,
        buyingPrice: 800,
        stock: 20,
        sizes: ['S', 'M', 'XL'],
        sizePrices: { S: 1200, M: 1500, XL: 1850 },
      });

      db.orders.set('ord-size-edit', {
        id: 'ord-size-edit',
        order_number: 'RT-2026-0999',
        customer_name: 'Karim',
        customer_phone: '01812345678',
        customer_address: 'Uttara, Dhaka',
        customer_district: 'Dhaka',
        customer_zone: 'inside_dhaka',
        customer_notes: null,
        items_json: JSON.stringify([
          {
            productId: 'prod-shirt',
            selectedSize: 'S',
            quantity: 1,
            sellingPriceSnapshot: 1200,
            buyingPriceSnapshot: 800,
            product: { id: 'prod-shirt', title: 'Designer Panjabi', price: 1200 },
          },
        ]),
        subtotal: 1200,
        delivery_fee: 80,
        total_amount: 1280,
        coupon_code: null,
        discount_amount: 0,
        payment_method: 'COD',
        payment_status: 'Pending',
        shipping_status: 'Pending',
        total_cost: 800,
        total_profit: 400,
        advance_payment: 0,
      });

      const token = await createAuthToken(
        { email: 'admin@test.local', role: 'super_admin', userId: 'usr-super', authTime: Math.floor(Date.now() / 1000) },
        TEST_SECRET,
        3600
      );

      const req = new Request('http://localhost:3000/api/orders/ord-size-edit', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          updates: {
            items: [
              {
                productId: 'prod-shirt',
                selectedSize: 'XL',
                quantity: 1,
              },
            ],
          },
        }),
      });

      const res = await handleApiRequest(req, env);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.order.subtotal).toBe(1850);
      expect(data.order.totalAmount).toBe(1930);
      expect(data.order.totalGrossProfit).toBe(1050);
      expect(data.order.items[0].sellingPriceSnapshot).toBe(1850);
    });
  });
});
