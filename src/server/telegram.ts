import { Order, StoreSettings } from '../types';
import { Env } from './types';

export function escapeTelegramHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readEnvSecret(env: Env | Record<string, any> | undefined, key: string): string {
  if (env && typeof env[key] === 'string' && env[key].trim()) {
    return env[key].trim();
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string' && process.env[key]!.trim()) {
    return process.env[key]!.trim();
  }
  return '';
}

export function formatOrderTelegramMessage(
  order: Order,
  siteName: string = 'Rongdhonu Trade',
  storeOrigin?: string
): string {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemLines = items.slice(0, 6).map((item) => {
    const title = escapeTelegramHtml(item.product?.title || 'Product');
    const qty = Number(item.quantity) || 1;
    const extras = [item.selectedSize, item.selectedColor]
      .filter(Boolean)
      .map((v) => escapeTelegramHtml(String(v).split('|')[0]))
      .join(', ');
    return `• ${title}${extras ? ` (${extras})` : ''} × <b>${qty}</b>`;
  });

  if (items.length > 6) {
    itemLines.push(`• ...and ${items.length - 6} more item(s)`);
  }

  const totalAmount = Number(order.totalAmount) || 0;
  const deliveryFee = Number(order.deliveryFee) || 0;
  const paymentLabel =
    String(order.paymentMethod || '').toLowerCase() === 'dbbl'
      ? `DBBL / NexusPay (${escapeTelegramHtml(order.paymentStatus || 'Unverified')})`
      : 'Cash on Delivery (COD)';

  const locationParts = [order.customer?.fullAddress, order.customer?.district]
    .filter(Boolean)
    .map((v) => escapeTelegramHtml(v));

  const lines = [
    `🛒 <b>New Order Received — ${escapeTelegramHtml(siteName)}</b>`,
    ``,
    `<b>Order #:</b> <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
    `<b>Customer:</b> ${escapeTelegramHtml(order.customer?.fullName || 'Customer')}`,
    `<b>Phone:</b> <code>${escapeTelegramHtml(order.customer?.phone || '')}</code>`,
    `<b>Address:</b> ${locationParts.join(', ') || 'N/A'}`,
    `<b>Payment:</b> ${paymentLabel}`,
    `<b>Total:</b> <b>৳${totalAmount.toLocaleString()}</b> (Delivery: ৳${deliveryFee.toLocaleString()})`,
    ``,
    `<b>Items:</b>`,
    ...(itemLines.length > 0 ? itemLines : ['• N/A']),
  ];

  if (order.customer?.notes) {
    lines.push(``, `<b>Note:</b> ${escapeTelegramHtml(order.customer.notes)}`);
  }

  if (storeOrigin && /^https?:\/\//i.test(storeOrigin)) {
    const cleanOrigin = storeOrigin.replace(/\/+$/, '');
    lines.push(``, `<a href="${escapeTelegramHtml(cleanOrigin)}/admin">Open Admin Panel</a>`);
  }

  return lines.join('\n');
}

export function resolveTelegramConfig(
  env: Env | Record<string, any> | undefined,
  settings?: Partial<StoreSettings> | null
): { enabled: boolean; botToken: string; chatId: string } {
  const envToken = readEnvSecret(env, 'TELEGRAM_BOT_TOKEN');
  const envChatId = readEnvSecret(env, 'TELEGRAM_CHAT_ID');

  const settingsToken =
    typeof settings?.telegramBotToken === 'string' &&
    settings.telegramBotToken.trim() &&
    settings.telegramBotToken.trim() !== '••••••••'
      ? settings.telegramBotToken.trim()
      : '';
  const settingsChatId =
    typeof settings?.telegramChatId === 'string' ? settings.telegramChatId.trim() : '';

  const botToken = envToken || settingsToken;
  const chatId = envChatId || settingsChatId;

  // Enabled if explicitly enabled OR env secrets are set and user did not explicitly disable
  const explicitlyDisabled = settings?.telegramAlertsEnabled === false;
  const enabled =
    !explicitlyDisabled &&
    Boolean(botToken && chatId) &&
    (settings?.telegramAlertsEnabled === true || Boolean(envToken && envChatId));

  return { enabled, botToken, chatId };
}

export async function sendTelegramOrderNotification(
  order: Order,
  env: Env | Record<string, any> | undefined,
  settings?: Partial<StoreSettings> | null,
  storeOrigin?: string
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const { enabled, botToken, chatId } = resolveTelegramConfig(env, settings);
    if (!enabled) {
      return { sent: false, reason: 'Telegram alerts disabled or unconfigured' };
    }

    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
    const text = formatOrderTelegramMessage(order, settings?.siteName || 'Rongdhonu Trade', storeOrigin);

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (!response.ok) {
        return { sent: false, reason: `Telegram API HTTP ${response.status}` };
      }
      return { sent: true };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch {
    return { sent: false, reason: 'Telegram request error' };
  }
}
