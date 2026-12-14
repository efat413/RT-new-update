import { describe, it, expect, vi, afterEach } from 'vitest';
import { attachCustomerOrderStatsToOrders } from '../src/server/db';
import {
  escapeTelegramHtml,
  formatOrderTelegramMessage,
  resolveTelegramConfig,
  sendTelegramOrderNotification,
} from '../src/server/telegram';
import { maskSettings } from '../src/server/router';
import { sanitizeSettingsForBrowserStorage } from '../src/utils/courierStorage';
import { playNewOrderChime, isOrderSoundAlertEnabled } from '../src/utils/orderAlertSound';
import { INITIAL_SETTINGS } from '../src/data/seedData';
import type { Order } from '../src/types';

function makeOrder(id: string, phone: string): Order {
  return {
    id,
    orderNumber: `RT-2026-${id}`,
    customer: {
      fullName: 'Test Buyer',
      phone,
      fullAddress: 'House 10, Road 2',
      district: 'Dhaka',
      deliveryZone: 'inside_dhaka',
    },
    items: [],
    subtotal: 1000,
    deliveryFee: 80,
    totalAmount: 1080,
    paymentMethod: 'cod',
    paymentStatus: 'Pending',
    shippingStatus: 'Pending',
    createdAt: '2026-12-14T10:00:00.000Z',
  };
}

describe('Customer repeat & fake-order risk stats', () => {
  it('computes accurate counts across +88 and local BD phone variants', async () => {
    const mockDb: any = {
      prepare: () => ({
        bind: () => ({
          all: async () => ({
            results: [
              { customer_phone: '01711223344', shipping_status: 'Delivered', courier_status: 'Delivered' },
              { customer_phone: '+8801711223344', shipping_status: 'Delivered', courier_status: 'Delivered' },
              { customer_phone: '8801711223344', shipping_status: 'Pending', courier_status: null },
              { customer_phone: '01899887766', shipping_status: 'Cancelled', courier_status: 'Cancelled' },
              { customer_phone: '01899887766', shipping_status: 'Cancelled', courier_status: 'Returned' },
            ],
          }),
        }),
      }),
    };

    const orders = [makeOrder('1', '01711223344'), makeOrder('2', '01899887766')];
    const enriched = await attachCustomerOrderStatsToOrders(mockDb, orders);

    expect(enriched[0].customerOrderStats).toEqual({
      totalOrders: 3,
      deliveredCount: 2,
      cancelledCount: 0,
      pendingCount: 1,
      shippedCount: 0,
    });
    expect(enriched[1].customerOrderStats).toEqual({
      totalOrders: 2,
      deliveredCount: 0,
      cancelledCount: 2,
      pendingCount: 0,
      shippedCount: 0,
    });
  });

  it('falls back gracefully if D1 query fails', async () => {
    const brokenDb: any = {
      prepare: () => {
        throw new Error('Mock DB does not implement query');
      },
    };
    const orders = [makeOrder('1', '01711223344')];
    const result = await attachCustomerOrderStatsToOrders(brokenDb, orders);
    expect(result).toHaveLength(1);
    expect(result[0].customerOrderStats).toBeUndefined();
  });
});

describe('Telegram instant order notifications & secret masking', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('escapes HTML safely in Telegram messages', () => {
    expect(escapeTelegramHtml('<script>alert("x")</script> & Co')).toBe(
      '&lt;script&gt;alert("x")&lt;/script&gt; &amp; Co'
    );
    const ord = makeOrder('99', '01712345678');
    ord.customer.fullName = 'Karim <VIP>';
    ord.items = [{ product: { id: 'p1', title: 'Perfume & Oud' }, quantity: 2 } as any];
    const msg = formatOrderTelegramMessage(ord, 'Rongdhonu Trade', 'https://rongdhonutrade.com');
    expect(msg).toContain('Karim &lt;VIP&gt;');
    expect(msg).toContain('Perfume &amp; Oud');
    expect(msg).toContain('RT-2026-99');
  });

  it('resolves Telegram config safely and disables when toggled off', () => {
    const cfgOn = resolveTelegramConfig(
      { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '999' },
      {}
    );
    expect(cfgOn).toEqual({ enabled: true, botToken: '123:abc', chatId: '999' });

    const cfgOff = resolveTelegramConfig(
      { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '999' },
      { telegramAlertsEnabled: false }
    );
    expect(cfgOff.enabled).toBe(false);
  });

  it('posts to official Telegram Bot API and catches network errors cleanly', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    const okRes = await sendTelegramOrderNotification(
      makeOrder('77', '01712345678'),
      { TELEGRAM_BOT_TOKEN: 'bot-secret', TELEGRAM_CHAT_ID: '12345' },
      undefined,
      'https://rongdhonutrade.com'
    );
    expect(okRes.sent).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toBe(
      'https://api.telegram.org/botbot-secret/sendMessage'
    );

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));
    const failRes = await sendTelegramOrderNotification(
      makeOrder('78', '01712345678'),
      { TELEGRAM_BOT_TOKEN: 'bot-secret', TELEGRAM_CHAT_ID: '12345' }
    );
    expect(failRes.sent).toBe(false);
  });

  it('masks Telegram bot token for admins and strips it for public / browser storage', () => {
    const rawSettings = {
      ...INITIAL_SETTINGS,
      telegramAlertsEnabled: true,
      telegramBotToken: '999999:SECRET_TOKEN',
      telegramChatId: '-10012345',
    };

    const publicMasked = maskSettings(rawSettings, false, false);
    expect(publicMasked.telegramBotToken).toBeUndefined();
    expect(publicMasked.telegramChatId).toBeUndefined();
    expect(publicMasked.telegramAlertsEnabled).toBeUndefined();

    const adminMasked = maskSettings(rawSettings, true, true);
    expect(adminMasked.telegramBotToken).toBe('••••••••');
    expect(adminMasked.hasTelegramBotToken).toBe(true);
    expect(adminMasked.telegramChatId).toBe('-10012345');

    const storageSafe = sanitizeSettingsForBrowserStorage(rawSettings);
    expect(storageSafe.telegramBotToken).toBeUndefined();
    expect(storageSafe.telegramChatId).toBeUndefined();
  });

  it('plays audio safely in non-browser test runtime', () => {
    expect(isOrderSoundAlertEnabled()).toBe(true);
    expect(playNewOrderChime()).toBe(false);
  });
});
