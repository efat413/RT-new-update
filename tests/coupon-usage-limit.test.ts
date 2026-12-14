import { describe, it, expect } from 'vitest';
import {
  insertCoupon,
  updateCouponInD1,
  getAllCoupons,
  insertOrder,
  updateOrderInD1,
  deleteOrderFromD1,
} from '../src/server/db';
import { handleApiRequest } from '../src/server/router';

function createCouponTestMockD1(options?: { simulateConcurrentExhaustion?: boolean; withInitialLegacyColumnsOnly?: boolean }) {
  const coupons = new Map<string, any>();
  const products = new Map<string, any>([
    [
      'prod-1',
      {
        id: 'prod-1',
        title: 'Heritage Silk Panjabi',
        price: 2000,
        buying_price: 1200,
        stock: 50,
        status: 'active',
        category_id: 'cat-1',
        description: 'Premium',
        image_url: '/img/p1.webp',
        images_json: '[]',
        featured: 1,
        rating: 5,
        reviews_count: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
  ]);
  const orders = new Map<string, any>();
  const rateLimits = new Map<string, { count: number; reset_at: number }>();

  let couponCols = options?.withInitialLegacyColumnsOnly
    ? ['code', 'discount_type', 'discount_value', 'min_spend', 'description', 'is_active', 'created_at']
    : [
        'code',
        'discount_type',
        'discount_value',
        'min_spend',
        'description',
        'is_active',
        'max_uses',
        'used_count',
        'one_per_customer',
        'created_at',
      ];

  const db = {
    _coupons: coupons,
    _products: products,
    _orders: orders,
    _couponCols: couponCols,
    prepare(query: string) {
      let bound: any[] = [];
      const sql = query.trim();
      const stmt: any = {
        bind(...args: any[]) {
          bound = args;
          return stmt;
        },
        async first() {
          if (sql.includes('FROM store_settings')) {
            return {
              settings_json: JSON.stringify({
                insideDhakaFee: 80,
                outsideDhakaFee: 150,
                antiSpamEnabled: false,
                blockedPhoneNumbers: [],
              }),
            };
          }
          if (sql.includes('FROM blocked_ips')) {
            return null;
          }
          if (sql.includes('FROM rate_limits')) {
            const entry = rateLimits.get(bound[0]);
            return entry ? { ...entry } : null;
          }
          if (sql.includes('SELECT code FROM coupons WHERE code = ?')) {
            const c = coupons.get(String(bound[0]).toUpperCase());
            return c ? { code: c.code } : null;
          }
          if (sql.includes('FROM coupons WHERE UPPER(code) = ?') || sql.includes('FROM coupons WHERE code = ?')) {
            const c = coupons.get(String(bound[0]).toUpperCase());
            return c ? { ...c } : null;
          }
          if (sql.includes('FROM orders') && sql.includes('UPPER(coupon_code) = ?')) {
            const targetCode = String(bound[0]).toUpperCase();
            const exactPhone = String(bound[1] || '');
            const likeSuffix = String(bound[2] || '').replace(/%/g, '');
            for (const o of orders.values()) {
              if (o.shipping_status === 'Cancelled') continue;
              if (String(o.coupon_code || '').toUpperCase() !== targetCode) continue;
              if (o.customer_phone === exactPhone || (likeSuffix && String(o.customer_phone || '').endsWith(likeSuffix))) {
                return { id: o.id };
              }
            }
            return null;
          }
          if (sql.includes('FROM orders WHERE id = ? OR order_number = ?')) {
            const ord = orders.get(bound[0]) || Array.from(orders.values()).find((o) => o.order_number === bound[1]);
            return ord ? { ...ord } : null;
          }
          if (sql.includes('FROM orders WHERE id = ?')) {
            const ord = orders.get(bound[0]);
            return ord ? { ...ord } : null;
          }
          if (sql.includes('FROM products WHERE id = ?')) {
            const prod = products.get(bound[0]);
            return prod ? { ...prod } : null;
          }
          return null;
        },
        async all() {
          if (sql.includes("pragma_table_info('coupons')")) {
            return { results: couponCols.map((name) => ({ name })) };
          }
          if (sql.includes("pragma_table_info('orders')")) {
            return {
              results: [
                { name: 'id' },
                { name: 'order_number' },
                { name: 'customer_phone' },
                { name: 'advance_payment' },
                { name: 'advance_payment_method' },
                { name: 'advance_payment_note' },
                { name: 'advance_payment_updated_at' },
                { name: 'advance_payment_updated_by' },
                { name: 'ip_address' },
              ],
            };
          }
          if (sql.includes('FROM coupons')) {
            const rows = Array.from(coupons.values()).filter((c) =>
              sql.includes('WHERE is_active = 1') ? Boolean(c.is_active) : true
            );
            return { results: rows.map((c) => ({ ...c })) };
          }
          if (sql.includes('FROM products WHERE id IN')) {
            const res = bound.map((id) => products.get(id)).filter(Boolean).map((p) => ({ ...p }));
            return { results: res };
          }
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('ALTER TABLE coupons ADD COLUMN ')) {
            const col = sql.replace('ALTER TABLE coupons ADD COLUMN ', '').split(/\s+/)[0].toLowerCase();
            if (!couponCols.includes(col)) {
              couponCols.push(col);
            }
            return { success: true, meta: { changes: 0 } };
          }
          if (sql.startsWith('INSERT INTO coupons')) {
            const hasLimitCols = sql.includes('max_uses');
            const code = String(bound[0]).toUpperCase();
            coupons.set(code, {
              code,
              discount_type: bound[1],
              discount_value: bound[2],
              min_spend: bound[3],
              description: bound[4],
              is_active: bound[5],
              max_uses: hasLimitCols ? bound[6] : null,
              used_count: hasLimitCols ? bound[7] : 0,
              one_per_customer: hasLimitCols ? bound[8] : 0,
              created_at: new Date().toISOString(),
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE coupons SET') && sql.includes('WHERE code = ?')) {
            const hasLimitCols = sql.includes('max_uses = ?');
            const code = String(bound[hasLimitCols ? 8 : 5]).toUpperCase();
            const cur = coupons.get(code);
            if (!cur) return { success: true, meta: { changes: 0 } };
            coupons.set(code, {
              ...cur,
              discount_type: bound[0],
              discount_value: bound[1],
              min_spend: bound[2],
              description: bound[3],
              is_active: bound[4],
              ...(hasLimitCols
                ? {
                    max_uses: bound[5],
                    used_count: bound[6],
                    one_per_customer: bound[7],
                  }
                : {}),
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE coupons') && sql.includes('COALESCE(used_count, 0) + 1') && sql.includes('max_uses')) {
            if (options?.simulateConcurrentExhaustion) {
              return { success: true, meta: { changes: 0 } };
            }
            const code = String(bound[0]).toUpperCase();
            const cur = coupons.get(code);
            if (!cur || !cur.is_active) return { success: true, meta: { changes: 0 } };
            const used = Number(cur.used_count) || 0;
            const max = cur.max_uses != null && Number(cur.max_uses) > 0 ? Number(cur.max_uses) : null;
            if (max !== null && used >= max) {
              return { success: true, meta: { changes: 0 } };
            }
            cur.used_count = used + 1;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE coupons SET used_count = MAX(0, COALESCE(used_count, 0) - 1)')) {
            const code = String(bound[0]).toUpperCase();
            const cur = coupons.get(code);
            if (!cur) return { success: true, meta: { changes: 0 } };
            cur.used_count = Math.max(0, (Number(cur.used_count) || 0) - 1);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE coupons SET used_count = COALESCE(used_count, 0) + 1 WHERE UPPER(code) = ?')) {
            const code = String(bound[0]).toUpperCase();
            const cur = coupons.get(code);
            if (!cur) return { success: true, meta: { changes: 0 } };
            cur.used_count = (Number(cur.used_count) || 0) + 1;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO orders')) {
            const id = bound[0];
            orders.set(id, {
              id,
              order_number: bound[1],
              user_id: bound[2],
              user_email: bound[3],
              customer_name: bound[4],
              customer_phone: bound[5],
              customer_address: bound[6],
              customer_district: bound[7],
              customer_zone: bound[8],
              customer_notes: bound[9],
              items_json: bound[10],
              subtotal: bound[11],
              delivery_fee: bound[12],
              total_amount: bound[13],
              coupon_code: bound[14],
              discount_amount: bound[15],
              payment_method: bound[16],
              payment_status: bound[17],
              transaction_id: bound[18],
              shipping_status: bound[19],
              dbbl_details_json: bound[25],
              total_cost: bound[28],
              total_profit: bound[29],
              advance_payment: bound[30],
              ip_address: bound[35],
              created_at: bound[36],
              updated_at: new Date().toISOString(),
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE products SET stock = CASE WHEN stock >=')) {
            const qty = Number(bound[0]);
            const prod = products.get(bound[2]);
            if (!prod || prod.stock < qty) return { success: true, meta: { changes: 0 } };
            prod.stock -= qty;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE products SET stock = stock +')) {
            const qty = Number(bound[0]);
            const prod = products.get(bound[1]);
            if (prod) prod.stock += qty;
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE orders SET shipping_status = 'Cancelled'")) {
            const ord = orders.get(bound[0]);
            if (!ord || ord.shipping_status === 'Cancelled') return { success: true, meta: { changes: 0 } };
            ord.shipping_status = 'Cancelled';
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE orders SET') && sql.includes('WHERE id = ?')) {
            const id = bound[31];
            const ord = orders.get(id);
            if (!ord) return { success: true, meta: { changes: 0 } };
            ord.customer_name = bound[0];
            ord.customer_phone = bound[1];
            ord.customer_address = bound[2];
            ord.shipping_status = bound[15];
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('DELETE FROM orders WHERE id = ?')) {
            const existed = orders.delete(bound[0]);
            return { success: true, meta: { changes: existed ? 1 : 0 } };
          }
          if (sql.includes('INSERT INTO rate_limits')) {
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 1 } };
        },
      };
      return stmt;
    },
    async batch(stmts: any[]) {
      const results = [];
      for (const s of stmts) {
        results.push(await s.run());
      }
      return results;
    },
    async exec() {
      return {};
    },
  };

  return db as any;
}

function makeOrderPayload(phone: string, couponCode?: string) {
  return {
    id: `ord-${Math.random().toString(36).slice(2)}`,
    orderNumber: `RT-2026-${Math.floor(10000000 + Math.random() * 89999999)}`,
    customer: {
      fullName: 'Tariqul Islam',
      phone,
      district: 'Dhaka',
      deliveryZone: 'inside_dhaka' as const,
      fullAddress: 'House 12, Road 5, Dhanmondi, Dhaka',
    },
    items: [
      {
        product: { id: 'prod-1', title: 'Heritage Silk Panjabi', price: 2000 } as any,
        quantity: 1,
      },
    ],
    subtotal: 2000,
    deliveryFee: 80,
    totalAmount: 1880,
    couponCode,
    paymentMethod: 'cod' as const,
    paymentStatus: 'Pending' as const,
    shippingStatus: 'Pending' as const,
    createdAt: new Date().toISOString(),
  };
}

describe('Coupon usage limits (maxUses, usedCount, onePerCustomer)', () => {
  it('self-heals legacy coupons schema and persists maxUses + onePerCustomer', async () => {
    const db = createCouponTestMockD1({ withInitialLegacyColumnsOnly: true });

    const created = await insertCoupon(db, {
      code: 'FIRST20',
      discountType: 'percentage',
      discountValue: 10,
      minSpend: 500,
      description: 'First 20 orders get 10% off',
      isActive: true,
      maxUses: 20,
      onePerCustomer: true,
    });

    expect(db._couponCols).toContain('max_uses');
    expect(db._couponCols).toContain('used_count');
    expect(db._couponCols).toContain('one_per_customer');
    expect(created.maxUses).toBe(20);
    expect(created.usedCount).toBe(0);
    expect(created.onePerCustomer).toBe(true);

    const list = await getAllCoupons(db);
    expect(list[0].maxUses).toBe(20);

    // Updating limit to unlimited (null) and resetting usage works cleanly
    const updated = await updateCouponInD1(db, 'FIRST20', { maxUses: null, usedCount: 0 });
    expect(updated.maxUses).toBeNull();
    expect(updated.usedCount).toBe(0);
  });

  it('enforces maxUses strictly and blocks the (N+1)th order without deducting stock', async () => {
    const db = createCouponTestMockD1();
    await insertCoupon(db, {
      code: 'FLASH2',
      discountType: 'fixed',
      discountValue: 200,
      description: 'First 2 customers only',
      isActive: true,
      maxUses: 2,
      onePerCustomer: false,
    });

    const ord1 = await insertOrder(db, makeOrderPayload('01711111111', 'FLASH2'));
    expect(ord1.discountAmount).toBe(200);
    expect(ord1.totalAmount).toBe(1880);
    expect(db._coupons.get('FLASH2').used_count).toBe(1);
    expect(db._products.get('prod-1').stock).toBe(49);

    const ord2 = await insertOrder(db, makeOrderPayload('01822222222', 'FLASH2'));
    expect(ord2.discountAmount).toBe(200);
    expect(db._coupons.get('FLASH2').used_count).toBe(2);
    expect(db._products.get('prod-1').stock).toBe(48);

    // 3rd order must fail cleanly
    await expect(insertOrder(db, makeOrderPayload('01933333333', 'FLASH2'))).rejects.toThrow(
      'Promo code "FLASH2" has reached its maximum usage limit.'
    );
    expect(db._products.get('prod-1').stock).toBe(48);
    expect(db._orders.size).toBe(2);
  });

  it('rolls back order and stock atomically if a concurrent order exhausts the last coupon slot mid-batch', async () => {
    const db = createCouponTestMockD1({ simulateConcurrentExhaustion: true });
    await insertCoupon(db, {
      code: 'RACE1',
      discountType: 'fixed',
      discountValue: 100,
      description: 'Race condition test',
      isActive: true,
      maxUses: 1,
      usedCount: 0,
    });

    await expect(insertOrder(db, makeOrderPayload('01755555555', 'RACE1'))).rejects.toThrow(
      'Promo code "RACE1" has reached its maximum usage limit.'
    );
    // Order must be deleted and stock must remain completely untouched
    expect(db._orders.size).toBe(0);
    expect(db._products.get('prod-1').stock).toBe(50);
  });

  it('enforces onePerCustomer per normalized phone number while allowing other customers', async () => {
    const db = createCouponTestMockD1();
    await insertCoupon(db, {
      code: 'ONCE10',
      discountType: 'percentage',
      discountValue: 10,
      description: '1 use per phone',
      isActive: true,
      maxUses: 10,
      onePerCustomer: true,
    });

    await insertOrder(db, makeOrderPayload('01712345678', 'ONCE10'));
    expect(db._coupons.get('ONCE10').used_count).toBe(1);

    // Same customer with +880 prefix should be rejected
    await expect(insertOrder(db, makeOrderPayload('+8801712345678', 'ONCE10'))).rejects.toThrow(
      'You have already used promo code "ONCE10" with this phone number.'
    );

    // Different customer should succeed
    await insertOrder(db, makeOrderPayload('01812345678', 'ONCE10'));
    expect(db._coupons.get('ONCE10').used_count).toBe(2);
  });

  it('frees up the coupon usage slot when an order is cancelled or deleted', async () => {
    const db = createCouponTestMockD1();
    await insertCoupon(db, {
      code: 'LIMITED1',
      discountType: 'fixed',
      discountValue: 150,
      description: 'Only 1 active redemption',
      isActive: true,
      maxUses: 1,
      onePerCustomer: true,
    });

    const ord = await insertOrder(db, makeOrderPayload('01799998888', 'LIMITED1'));
    expect(db._coupons.get('LIMITED1').used_count).toBe(1);

    // Cancelling the order releases both stock and coupon slot
    await updateOrderInD1(db, ord.id, { shippingStatus: 'Cancelled' });
    expect(db._coupons.get('LIMITED1').used_count).toBe(0);
    expect(db._products.get('prod-1').stock).toBe(50);

    // Even the same customer can now reuse after cancellation, and then delete restores too
    const ord2 = await insertOrder(db, makeOrderPayload('01799998888', 'LIMITED1'));
    expect(db._coupons.get('LIMITED1').used_count).toBe(1);

    await deleteOrderFromD1(db, ord2.id);
    expect(db._coupons.get('LIMITED1').used_count).toBe(0);
    expect(db._products.get('prod-1').stock).toBe(50);
  });

  it('returns HTTP 400 (not 500) from POST /api/orders when a promo code reaches its usage limit', async () => {
    const db = createCouponTestMockD1();
    await insertCoupon(db, {
      code: 'CAP1',
      discountType: 'fixed',
      discountValue: 100,
      description: 'Max 1 order',
      isActive: true,
      maxUses: 1,
      usedCount: 1,
    });

    const req = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'cf-connecting-ip': '103.11.22.33',
      },
      body: JSON.stringify(makeOrderPayload('01744445555', 'CAP1')),
    });

    const res = await handleApiRequest(req, { DB: db, ADMIN_SECRET: 'test-secret' } as any);
    const data = (await res.json()) as any;
    expect(res.status).toBe(400);
    expect(data.success).toBe(false);
    expect(data.error).toContain('maximum usage limit');
  });

  it('validates promo codes via POST /api/coupons/validate (discount, minSpend, maxUses, onePerCustomer)', async () => {
    const db = createCouponTestMockD1();
    await insertCoupon(db, {
      code: 'SAVE15',
      discountType: 'percentage',
      discountValue: 15,
      minSpend: 1000,
      description: '15% off orders over 1000',
      isActive: true,
      maxUses: 2,
      onePerCustomer: true,
    });

    // 1. Rejects when subtotal is below minSpend
    const lowRes = await handleApiRequest(
      new Request('http://localhost/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'save15', subtotal: 800, phone: '01711223344' }),
      }),
      { DB: db } as any
    );
    const lowData = (await lowRes.json()) as any;
    expect(lowRes.status).toBe(400);
    expect(lowData.success).toBe(false);
    expect(lowData.error).toContain('1,000');

    // 2. Approves valid subtotal and calculates discount server-side
    const okRes = await handleApiRequest(
      new Request('http://localhost/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'save15', subtotal: 2000, phone: '01711223344' }),
      }),
      { DB: db } as any
    );
    const okData = (await okRes.json()) as any;
    expect(okRes.status).toBe(200);
    expect(okData.success).toBe(true);
    expect(okData.discountAmount).toBe(300);
    expect(okData.coupon.code).toBe('SAVE15');

    // 3. Rejects same normalized phone after customer has redeemed the coupon once
    await insertOrder(db, makeOrderPayload('01711223344', 'SAVE15'));
    const dupRes = await handleApiRequest(
      new Request('http://localhost/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'SAVE15', subtotal: 2000, phone: '+8801711223344' }),
      }),
      { DB: db } as any
    );
    const dupData = (await dupRes.json()) as any;
    expect(dupRes.status).toBe(400);
    expect(dupData.success).toBe(false);
    expect(dupData.error).toContain('already used');

    // 4. Rejects any new customer once maxUses (2) is exhausted
    await insertOrder(db, makeOrderPayload('01899887766', 'SAVE15'));
    const capRes = await handleApiRequest(
      new Request('http://localhost/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'SAVE15', subtotal: 2000, phone: '01900112233' }),
      }),
      { DB: db } as any
    );
    const capData = (await capRes.json()) as any;
    expect(capRes.status).toBe(400);
    expect(capData.success).toBe(false);
    expect(capData.error).toContain('maximum usage limit');
  });
});

