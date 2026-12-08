import {
  Product,
  Category,
  CarouselSlide,
  StoreSettings,
  Coupon,
  ProductReview,
  UserAccount,
  Expense,
  ExpenseType,
  ProfitAnalyticsSummary,
  CourierWebhookConfig,
  CourierWebhookLog,
} from '../types';
import { isSessionUnauthorizedError, notifyAuthUnauthorized, getAuthToken } from './authApi';

const API_BASE = '/api';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

function safeErrorMessage(rawMsg: any, status: number = 200): string {
  const fallback = status >= 500 ? 'Something went wrong. Please try again.' : 'Invalid request.';
  if (!rawMsg || typeof rawMsg !== 'string') return fallback;
  if (/sqlite|syntax error|d1|table |column |foreign key|prepare|bind|database disk|file not found|\/app\/|\/src\/|\.ts:\d+|\.js:\d+|admin_secret|token|credential|api[_-]?key/i.test(rawMsg)) {
    return fallback;
  }
  return rawMsg;
}

async function apiRequest<T>(
  url: string,
  options?: RequestInit,
  timeoutMs = 45000
): Promise<{ success: boolean; data?: T; error?: string; status?: number }> {
  const controller = new AbortController();
  let isTimedOut = false;
  const timeoutId = setTimeout(() => {
    isTimedOut = true;
    controller.abort();
  }, timeoutMs);

  if (options?.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  try {
    const isMutation = options?.method && options.method.toUpperCase() !== 'GET' && options.method.toUpperCase() !== 'HEAD';
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(isMutation ? { 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0' } : {}),
      ...(options?.headers as Record<string, string> || {}),
    };

    const effectiveUrl = typeof window === 'undefined' && url.startsWith('/')
      ? `http://localhost:3000${url}`
      : url;

    let res = await fetch(effectiveUrl, {
      ...options,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });

    // 1 automatic bounded retry on initial 401 to handle auth state initialization race condition
    if (res.status === 401) {
      await new Promise((r) => setTimeout(r, 150));
      const retryToken = getAuthToken();
      const retryHeaders: Record<string, string> = {
        ...headers,
        ...(retryToken ? { Authorization: `Bearer ${retryToken}` } : {}),
      };
      try {
        const retryRes = await fetch(effectiveUrl, {
          ...options,
          credentials: 'include',
          headers: retryHeaders,
          signal: controller.signal,
        });
        if (retryRes.ok) {
          res = retryRes;
        }
      } catch {}
    }

    clearTimeout(timeoutId);

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const rawError = json.error || json.message || (res.status >= 500 ? 'Something went wrong. Please try again.' : `Request failed (status ${res.status}).`);
      const errorMsg = safeErrorMessage(rawError, res.status);
      if (isSessionUnauthorizedError(res.status, errorMsg)) {
        // Authenticated request rejected with 401 after retry: Cookie/token is invalid or revoked
        notifyAuthUnauthorized({ url, error: errorMsg });
      }
      return {
        success: false,
        error: errorMsg,
        status: res.status,
      };
    }
    if (json && json.success === false && json.error) {
      return {
        success: false,
        error: safeErrorMessage(json.error, res.status),
        status: res.status,
      };
    }
    return {
      success: true,
      data: json as T,
      status: res.status,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (options?.signal?.aborted) {
      throw new DOMException('The user aborted a request.', 'AbortError');
    }
    if (isTimedOut || err?.name === 'AbortError' || err?.message?.toLowerCase().includes('abort')) {
      return {
        success: false,
        error: 'Request timed out while contacting the server. Please try again.',
        status: 408,
      };
    }
    return {
      success: false,
      error: 'Unable to communicate with the server. Please try again.',
      status: 0,
    };
  }
}

// ==========================================
// 0. OPTIMIZED HOMEPAGE API
// ==========================================
export interface HomepageData {
  settings: StoreSettings;
  categories: Category[];
  slides: CarouselSlide[];
  categoryProducts: Record<string, Product[]>;
  featuredProducts?: Product[];
  products: Product[];
}

let activeHomepagePromise: Promise<{
  success: boolean;
  data?: HomepageData;
  error?: string;
}> | null = null;

let cachedHomepageData: {
  data: HomepageData;
  timestamp: number;
} | null = null;

let cachedCategories: {
  data: Category[];
  timestamp: number;
} | null = null;

let activeCategoriesPromise: Promise<Category[]> | null = null;

let cachedSliders: {
  data: CarouselSlide[];
  timestamp: number;
} | null = null;

let activeSlidersPromise: Promise<CarouselSlide[]> | null = null;

let cachedSettings: {
  data: StoreSettings;
  timestamp: number;
} | null = null;

let activeSettingsPromise: Promise<StoreSettings> | null = null;

// Generation/Epoch Version Guard for in-flight cache race condition protection
let cacheGeneration = 0;

export function getCacheGeneration(): number {
  return cacheGeneration;
}

// In-memory cache for category products: /api/categories/* or /api/products?category=*
const cachedCategoryProducts = new Map<string, { data: Product[]; timestamp: number }>();
const activeCategoryProductsPromises = new Map<string, Promise<Product[]>>();

export function invalidateStoreCaches(): void {
  cacheGeneration++;
  cachedHomepageData = null;
  cachedCategories = null;
  cachedSliders = null;
  cachedSettings = null;
  cachedCategoryProducts.clear();
}

const CACHE_TTL_MS = 60 * 1000; // 60s matching Cloudflare edge cache max-age

export const storeHomepageApi = {
  async getHomepage(options?: { force?: boolean }): Promise<{
    success: boolean;
    data?: HomepageData;
    error?: string;
  }> {
    if (!options?.force && cachedHomepageData && (Date.now() - cachedHomepageData.timestamp < CACHE_TTL_MS)) {
      return {
        success: true,
        data: cachedHomepageData.data,
      };
    }

    if (activeHomepagePromise) {
      return activeHomepagePromise;
    }

    const requestGen = cacheGeneration;

    activeHomepagePromise = (async () => {
      try {
        const res = await apiRequest<{
          success: boolean;
          settings: StoreSettings;
          categories: Category[];
          slides: CarouselSlide[];
          categoryProducts: Record<string, Product[]>;
          featuredProducts?: Product[];
          products: Product[];
        }>(`${API_BASE}/store/homepage`);

        if (res.success && res.data) {
          const hpData: HomepageData = {
            settings: res.data.settings,
            categories: res.data.categories,
            slides: res.data.slides,
            categoryProducts: res.data.categoryProducts,
            featuredProducts: res.data.featuredProducts,
            products: res.data.products,
          };
          const now = Date.now();

          // Only populate cache if no mutation occurred while request was in-flight
          if (requestGen === cacheGeneration) {
            cachedHomepageData = {
              data: hpData,
              timestamp: now,
            };
            // Cross-populate individual caches to prevent redundant standalone requests
            if (Array.isArray(hpData.categories)) {
              cachedCategories = { data: hpData.categories, timestamp: now };
            }
            if (Array.isArray(hpData.slides)) {
              cachedSliders = { data: hpData.slides, timestamp: now };
            }
            if (hpData.settings) {
              cachedSettings = { data: hpData.settings, timestamp: now };
            }
            if (hpData.categoryProducts && typeof hpData.categoryProducts === 'object') {
              for (const [catKey, prods] of Object.entries(hpData.categoryProducts)) {
                if (Array.isArray(prods)) {
                  cachedCategoryProducts.set(catKey, { data: prods, timestamp: now });
                }
              }
            }
          }

          return {
            success: true,
            data: hpData,
          };
        }
        return {
          success: false,
          error: res.error || 'Failed to fetch homepage data',
        };
      } finally {
        activeHomepagePromise = null;
      }
    })();

    return activeHomepagePromise;
  },

  clearCache(): void {
    invalidateStoreCaches();
  },

  getCached(): HomepageData | null {
    if (cachedHomepageData && (Date.now() - cachedHomepageData.timestamp < CACHE_TTL_MS)) {
      return cachedHomepageData.data;
    }
    return null;
  },
};

// ==========================================
// 1. PRODUCTS API
// ==========================================
export const productsApi = {
  async getAll(params?: {
    category?: string;
    search?: string;
    featured?: boolean;
    page?: number;
    limit?: number;
    sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest';
  }): Promise<Product[]> {
    const url = new URL(`${API_BASE}/products`, window.location.origin);
    if (params?.category) url.searchParams.set('category', params.category);
    if (params?.search) url.searchParams.set('search', params.search);
    if (params?.featured !== undefined) url.searchParams.set('featured', String(params.featured));
    if (params?.page !== undefined) url.searchParams.set('page', String(params.page));
    if (params?.limit !== undefined) url.searchParams.set('limit', String(params.limit));
    if (params?.sortBy) url.searchParams.set('sortBy', params.sortBy);

    const res = await apiRequest<{ success: boolean; products: Product[] }>(url.toString());
    if (res.success && res.data && Array.isArray(res.data.products)) {
      return res.data.products;
    }
    throw new Error(res.error || 'Failed to fetch products. Please try again.');
  },

  async getHomepageCategoryProducts(categoryIdOrSlug: string, limit = 6): Promise<Product[]> {
    const cacheKey = `${categoryIdOrSlug}:${limit}`;
    const cached = cachedCategoryProducts.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      return cached.data;
    }

    if (activeCategoryProductsPromises.has(cacheKey)) {
      return activeCategoryProductsPromises.get(cacheKey)!;
    }

    const requestGen = cacheGeneration;
    const fetchPromise = (async () => {
      try {
        const url = new URL(`${API_BASE}/products`, window.location.origin);
        url.searchParams.set('category', categoryIdOrSlug);
        url.searchParams.set('page', '1');
        url.searchParams.set('limit', String(limit));
        const res = await apiRequest<{ success: boolean; products: Product[] }>(url.toString());
        if (res.success && res.data && Array.isArray(res.data.products)) {
          if (requestGen === cacheGeneration) {
            cachedCategoryProducts.set(cacheKey, { data: res.data.products, timestamp: Date.now() });
          }
          return res.data.products;
        }
        return [];
      } finally {
        activeCategoryProductsPromises.delete(cacheKey);
      }
    })();

    activeCategoryProductsPromises.set(cacheKey, fetchPromise);
    return fetchPromise;
  },

  async getPaginated(params?: {
    category?: string;
    search?: string;
    featured?: boolean;
    page?: number;
    limit?: number;
    sortBy?: 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest';
  }): Promise<{ products: Product[]; total: number; page: number; limit: number; totalPages: number }> {
    const url = new URL(`${API_BASE}/products`, window.location.origin);
    if (params?.category) url.searchParams.set('category', params.category);
    if (params?.search) url.searchParams.set('search', params.search);
    if (params?.featured !== undefined) url.searchParams.set('featured', String(params.featured));
    url.searchParams.set('page', String(params?.page || 1));
    url.searchParams.set('limit', String(params?.limit || 24));
    if (params?.sortBy) url.searchParams.set('sortBy', params.sortBy);

    const res = await apiRequest<{ success: boolean; products?: Product[]; items?: Product[]; data?: Product[]; total: number; page: number; limit: number; totalPages: number }>(url.toString());
    if (res.success && res.data) {
      const rawProducts = res.data.products || (res.data as any).items || (res.data as any).data;
      const products = Array.isArray(rawProducts)
        ? rawProducts
        : Array.isArray(res.data)
        ? (res.data as any)
        : [];
      const total = Number(res.data.total) >= 0 ? Number(res.data.total) : products.length;
      const page = Number(res.data.page) || Number(params?.page) || 1;
      const limit = Number(res.data.limit) || Number(params?.limit) || 24;
      const totalPages = Number(res.data.totalPages) || Math.ceil(total / limit) || 1;
      return { products, total, page, limit, totalPages };
    }
    throw new Error(res.error || 'Failed to fetch paginated products. Please try again.');
  },

  async getById(id: string, options?: { signal?: AbortSignal }): Promise<Product | null> {
    const res = await this.getByIdDetailed(id, options);
    return res.product;
  },

  async getByIdDetailed(id: string, options?: { signal?: AbortSignal }): Promise<{
    success: boolean;
    product: Product | null;
    status: number;
    error?: string;
    isNotFound: boolean;
    isNetworkOrServerError: boolean;
  }> {
    const cleanId = String(id || '').trim();
    if (!cleanId) {
      return {
        success: false,
        product: null,
        status: 400,
        error: 'Product identifier is required',
        isNotFound: true,
        isNetworkOrServerError: false,
      };
    }

    try {
      if (options?.signal?.aborted) {
        throw new DOMException('The user aborted a request.', 'AbortError');
      }

      const res = await apiRequest<{ success: boolean; product: Product }>(
        `${API_BASE}/products/${encodeURIComponent(cleanId)}`,
        options?.signal ? { signal: options.signal } : undefined
      );

      if (options?.signal?.aborted) {
        throw new DOMException('The user aborted a request.', 'AbortError');
      }

      if (res.success && res.data && res.data.product) {
        return {
          success: true,
          product: res.data.product,
          status: 200,
          isNotFound: false,
          isNetworkOrServerError: false,
        };
      }

      const status = typeof res.status === 'number' ? res.status : (res.success ? 200 : 500);
      const isNotFound = status === 404;
      const isNetworkOrServerError = status >= 500 || status === 0 || status === 408;

      return {
        success: false,
        product: null,
        status,
        error: res.error || (isNotFound ? 'Product not found' : 'Unable to load product'),
        isNotFound,
        isNetworkOrServerError,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError' || options?.signal?.aborted) {
        throw err;
      }
      return {
        success: false,
        product: null,
        status: 0,
        error: err?.message || 'Network error while loading product',
        isNotFound: false,
        isNetworkOrServerError: true,
      };
    }
  },

  async create(product: Partial<Product>): Promise<Product> {
    const res = await apiRequest<{ success: boolean; product: Product }>(`${API_BASE}/products`, {
      method: 'POST',
      body: JSON.stringify(product),
    });
    if (!res.success || !res.data?.product) {
      throw new Error(res.error || 'Failed to create product. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.product;
  },

  async update(id: string, updates: Partial<Product>): Promise<Product> {
    const res = await apiRequest<{ success: boolean; product: Product }>(
      `${API_BASE}/products/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates),
      }
    );
    if (!res.success || !res.data?.product) {
      throw new Error(res.error || 'Failed to update product. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.product;
  },

  async setFeatured(id: string, isFeatured: boolean, featuredSortOrder?: number): Promise<Product> {
    const res = await apiRequest<{ success: boolean; product: Product }>(
      `${API_BASE}/products/${encodeURIComponent(id)}/featured`,
      {
        method: 'PUT',
        body: JSON.stringify({ isFeatured, featuredSortOrder }),
      }
    );
    if (!res.success || !res.data?.product) {
      throw new Error(res.error || 'Failed to update featured status. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.product;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete product. Please try again.');
    }
    invalidateStoreCaches();
    return true;
  },
};

// ==========================================
// 2. CATEGORIES API
// ==========================================
export const categoriesApi = {
  async getAll(options?: { force?: boolean }): Promise<Category[]> {
    if (!options?.force && cachedCategories && (Date.now() - cachedCategories.timestamp < CACHE_TTL_MS)) {
      return cachedCategories.data;
    }
    if (activeCategoriesPromise) {
      return activeCategoriesPromise;
    }
    const requestGen = cacheGeneration;
    activeCategoriesPromise = (async () => {
      try {
        const res = await apiRequest<{ success: boolean; categories: Category[] }>(`${API_BASE}/categories`);
        if (res.success && res.data && Array.isArray(res.data.categories)) {
          if (requestGen === cacheGeneration) {
            cachedCategories = { data: res.data.categories, timestamp: Date.now() };
          }
          return res.data.categories;
        }
        throw new Error(res.error || 'Failed to fetch categories. Please try again.');
      } finally {
        activeCategoriesPromise = null;
      }
    })();
    return activeCategoriesPromise;
  },

  clearCache(): void {
    invalidateStoreCaches();
  },

  async create(category: Partial<Category>): Promise<Category> {
    const res = await apiRequest<{ success: boolean; category: Category }>(`${API_BASE}/categories`, {
      method: 'POST',
      body: JSON.stringify(category),
    });
    if (!res.success || !res.data?.category) {
      throw new Error(res.error || 'Failed to create category. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.category;
  },

  async update(id: string, updates: Partial<Category>): Promise<Category> {
    const res = await apiRequest<{ success: boolean; category: Category }>(
      `${API_BASE}/categories/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates),
      }
    );
    if (!res.success || !res.data?.category) {
      throw new Error(res.error || 'Failed to update category. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.category;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete category. Please try again.');
    }
    invalidateStoreCaches();
    return true;
  },

  async reorderProducts(categoryId: string, productOrders: Array<{ id: string; displayOrder: number }>): Promise<Product[]> {
    const res = await apiRequest<{ success: boolean; products: Product[] }>(
      `${API_BASE}/categories/${encodeURIComponent(categoryId)}/products/order`,
      {
        method: 'PUT',
        body: JSON.stringify({ productOrders }),
      }
    );
    if (!res.success) {
      throw new Error(res.error || 'Failed to update category products sequence.');
    }
    invalidateStoreCaches();
    return res.data?.products || [];
  },
};

// ==========================================
// 3. SLIDERS API
// ==========================================
export const slidersApi = {
  async getAll(options?: { force?: boolean }): Promise<CarouselSlide[]> {
    if (!options?.force && cachedSliders && (Date.now() - cachedSliders.timestamp < CACHE_TTL_MS)) {
      return cachedSliders.data;
    }
    if (activeSlidersPromise) {
      return activeSlidersPromise;
    }
    const requestGen = cacheGeneration;
    activeSlidersPromise = (async () => {
      try {
        const res = await apiRequest<{ success: boolean; sliders: CarouselSlide[] }>(`${API_BASE}/sliders`);
        if (res.success && res.data && Array.isArray(res.data.sliders)) {
          if (requestGen === cacheGeneration) {
            cachedSliders = { data: res.data.sliders, timestamp: Date.now() };
          }
          return res.data.sliders;
        }
        throw new Error(res.error || 'Failed to fetch sliders. Please try again.');
      } finally {
        activeSlidersPromise = null;
      }
    })();
    return activeSlidersPromise;
  },

  clearCache(): void {
    invalidateStoreCaches();
  },

  async create(slider: Partial<CarouselSlide>): Promise<CarouselSlide> {
    const res = await apiRequest<{ success: boolean; slider: CarouselSlide }>(`${API_BASE}/sliders`, {
      method: 'POST',
      body: JSON.stringify(slider),
    });
    if (!res.success || !res.data?.slider) {
      throw new Error(res.error || 'Failed to create slider. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.slider;
  },

  async update(id: string, updates: Partial<CarouselSlide>): Promise<CarouselSlide> {
    const res = await apiRequest<{ success: boolean; slider: CarouselSlide }>(
      `${API_BASE}/sliders/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates),
      }
    );
    if (!res.success || !res.data?.slider) {
      throw new Error(res.error || 'Failed to update slider. Please try again.');
    }
    invalidateStoreCaches();
    return res.data.slider;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/sliders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete slider. Please try again.');
    }
    invalidateStoreCaches();
    return true;
  },

  async reorder(orderedItems: Array<{ id: string; sort_order?: number; sortOrder?: number } | string>): Promise<CarouselSlide[]> {
    const payload = orderedItems.map((item, idx) =>
      typeof item === 'string'
        ? { id: item, sort_order: idx + 1 }
        : { id: item.id, sort_order: item.sort_order ?? item.sortOrder ?? idx + 1 }
    );
    const res = await apiRequest<{ success: boolean; sliders: CarouselSlide[] }>(`${API_BASE}/sliders/order`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.success || !res.data?.sliders) {
      throw new Error(res.error || 'Failed to update slider order. Please try again.');
    }
    invalidateStoreCaches();
    cachedSliders = { data: res.data.sliders, timestamp: Date.now() };
    return res.data.sliders;
  },
};

// ==========================================
// 4. STORE SETTINGS API
// ==========================================
export const settingsApi = {
  async get(options?: { force?: boolean }): Promise<StoreSettings> {
    if (!options?.force && cachedSettings && (Date.now() - cachedSettings.timestamp < CACHE_TTL_MS)) {
      return cachedSettings.data;
    }
    if (activeSettingsPromise) {
      return activeSettingsPromise;
    }
    const requestGen = cacheGeneration;
    activeSettingsPromise = (async () => {
      try {
        let res = await apiRequest<any>(`${API_BASE}/settings`);
        if (!res.success) {
          // Retry once after 250ms for dev server restart resilience
          await new Promise((r) => setTimeout(r, 250));
          res = await apiRequest<any>(`${API_BASE}/settings`);
        }

        if (res.success && res.data) {
          const candidate = res.data.settings || (res.data.siteName ? res.data : null);
          if (candidate && typeof candidate === 'object') {
            if (requestGen === cacheGeneration) {
              cachedSettings = { data: candidate as StoreSettings, timestamp: Date.now() };
            }
            return candidate as StoreSettings;
          }
        }
        throw new Error(res.error || 'Failed to fetch settings. Please try again.');
      } finally {
        activeSettingsPromise = null;
      }
    })();
    return activeSettingsPromise;
  },

  clearCache(): void {
    invalidateStoreCaches();
  },

  async update(settings: Partial<StoreSettings>): Promise<StoreSettings> {
    const res = await apiRequest<any>(`${API_BASE}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    if (res.success && res.data) {
      const candidate = res.data.settings || (res.data.siteName ? res.data : null);
      if (candidate && typeof candidate === 'object') {
        invalidateStoreCaches();
        cachedSettings = { data: candidate as StoreSettings, timestamp: Date.now() };
        return candidate as StoreSettings;
      }
    }
    throw new Error(res.error || 'Failed to update settings. Please try again.');
  },
};

// ==========================================
// 5. COUPONS API
// ==========================================
export const couponsApi = {
  async getAll(): Promise<Coupon[]> {
    const res = await apiRequest<{ success: boolean; coupons: Coupon[] }>(`${API_BASE}/coupons`);
    if (res.success && res.data && Array.isArray(res.data.coupons)) {
      return res.data.coupons;
    }
    throw new Error(res.error || 'Failed to fetch coupons. Please try again.');
  },

  async create(coupon: Coupon): Promise<Coupon> {
    const res = await apiRequest<{ success: boolean; coupon: Coupon }>(`${API_BASE}/coupons`, {
      method: 'POST',
      body: JSON.stringify(coupon),
    });
    if (!res.success || !res.data?.coupon) {
      throw new Error(res.error || 'Failed to create coupon. Please try again.');
    }
    return res.data.coupon;
  },

  async update(code: string, updates: Partial<Coupon>): Promise<Coupon> {
    const res = await apiRequest<{ success: boolean; coupon: Coupon }>(
      `${API_BASE}/coupons/${encodeURIComponent(code)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates),
      }
    );
    if (!res.success || !res.data?.coupon) {
      throw new Error(res.error || 'Failed to update coupon. Please try again.');
    }
    return res.data.coupon;
  },

  async delete(code: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/coupons/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete coupon. Please try again.');
    }
    return true;
  },
};

// ==========================================
// 6. REVIEWS API
// ==========================================
export const reviewsApi = {
  async getAll(params?: string | { productId?: string; status?: string }): Promise<ProductReview[]> {
    const url = new URL(`${API_BASE}/reviews`, window.location.origin);
    if (typeof params === 'string') {
      if (params) url.searchParams.set('productId', params);
    } else if (params) {
      if (params.productId) url.searchParams.set('productId', params.productId);
      if (params.status) url.searchParams.set('status', params.status);
    }

    const res = await apiRequest<{ success: boolean; reviews: ProductReview[] }>(url.toString());
    if (res.success && res.data && Array.isArray(res.data.reviews)) {
      return res.data.reviews;
    }
    throw new Error(res.error || 'Failed to fetch reviews. Please try again.');
  },

  async create(review: Partial<ProductReview>): Promise<ProductReview> {
    const res = await apiRequest<{ success: boolean; review: ProductReview }>(`${API_BASE}/reviews`, {
      method: 'POST',
      body: JSON.stringify(review),
    });
    if (!res.success || !res.data?.review) {
      throw new Error(res.error || 'Failed to create review. Please try again.');
    }
    return res.data.review;
  },

  async update(id: string, updates: Partial<ProductReview>): Promise<ProductReview> {
    const res = await apiRequest<{ success: boolean; review: ProductReview }>(
      `${API_BASE}/reviews/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ updates }),
      }
    );
    if (!res.success || !res.data?.review) {
      throw new Error(res.error || 'Failed to update review. Please try again.');
    }
    return res.data.review;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete review. Please try again.');
    }
    return true;
  },
};

// ==========================================
// 7. USERS API
// ==========================================
export const usersApi = {
  async getAll(): Promise<UserAccount[]> {
    const res = await apiRequest<{ success: boolean; users: UserAccount[] }>(`${API_BASE}/users`);
    if (res.success && res.data && Array.isArray(res.data.users)) {
      return res.data.users;
    }
    throw new Error(res.error || 'Failed to fetch users. Please try again.');
  },

  async create(user: Partial<UserAccount>): Promise<UserAccount> {
    const res = await apiRequest<{ success: boolean; user: UserAccount }>(`${API_BASE}/users`, {
      method: 'POST',
      body: JSON.stringify(user),
    });
    if (!res.success || !res.data?.user) {
      throw new Error(res.error || 'Failed to create user. Please try again.');
    }
    return res.data.user;
  },

  async update(id: string, updates: Partial<UserAccount>): Promise<UserAccount> {
    const res = await apiRequest<{ success: boolean; user: UserAccount }>(
      `${API_BASE}/users/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(updates),
      }
    );
    if (!res.success || !res.data?.user) {
      throw new Error(res.error || 'Failed to update user. Please try again.');
    }
    return res.data.user;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete user. Please try again.');
    }
    return true;
  },

  async getPermissions(
    userId: string
  ): Promise<{ success: boolean; userId: string; role: string; permissions: Record<string, boolean> }> {
    const res = await apiRequest<{ success: boolean; userId: string; role: string; permissions: Record<string, boolean> }>(
      `${API_BASE}/users/${encodeURIComponent(userId)}/permissions`
    );
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Failed to fetch user permissions from server');
    }
    return res.data;
  },

  async updatePermissions(
    userId: string,
    permissions: Record<string, boolean>
  ): Promise<{ success: boolean; message?: string; permissions?: Record<string, boolean>; user?: UserAccount }> {
    const res = await apiRequest<{ success: boolean; message?: string; permissions?: Record<string, boolean>; user?: UserAccount }>(
      `${API_BASE}/users/${encodeURIComponent(userId)}/permissions`,
      {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      }
    );
    if (!res.success || !res.data) {
      throw new Error(res.error || 'Failed to update user permissions in database');
    }
    return res.data;
  },

  async resetPassword(
    userId: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const res = await apiRequest<{ success: boolean; message: string }>(
      `${API_BASE}/users/${encodeURIComponent(userId)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      }
    );
    if (!res.success) {
      throw new Error(res.error || 'Failed to reset user password in database');
    }
    return res.data || { success: true, message: 'Password reset successfully' };
  },
};

// ==========================================
// 8. MEDIA UPLOAD API (D1 STORED)
// ==========================================
export const uploadApi = {
  async upload(
    file: File,
    purpose?: string
  ): Promise<{ success: boolean; url?: string; key?: string; error?: string }> {
    const formData = new FormData();
    formData.append('file', file);
    if (purpose) {
      formData.append('purpose', purpose);
    }

    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const rawErr = json.error || (res.status >= 500 ? 'Something went wrong. Please try again.' : `Upload failed with status HTTP ${res.status}`);
        const errorMsg = safeErrorMessage(rawErr, res.status);
        if (res.status === 401) {
          notifyAuthUnauthorized({ url: `${API_BASE}/upload`, error: errorMsg });
        }
        return {
          success: false,
          error: errorMsg,
        };
      }

      return {
        success: true,
        url: json.url,
        key: json.key,
      };
    } catch (err: any) {
      return {
        success: false,
        error: 'Network error during media upload. Please try again.',
      };
    }
  },
};

export const uploadImage = uploadApi.upload;

// ==========================================
// 9. PROFIT & FINANCIAL ANALYTICS API (SUPER ADMIN ONLY)
// ==========================================
export const profitAnalyticsApi = {
  async getSummary(params?: {
    period?: 'today' | 'month' | 'previous_month' | 'custom';
    startDate?: string;
    endDate?: string;
  }): Promise<ProfitAnalyticsSummary> {
    const url = new URL(`${API_BASE}/analytics/profit`, window.location.origin);
    if (params?.period) url.searchParams.set('period', params.period);
    if (params?.startDate) url.searchParams.set('startDate', params.startDate);
    if (params?.endDate) url.searchParams.set('endDate', params.endDate);

    const res = await apiRequest<{ success: boolean; summary: ProfitAnalyticsSummary }>(url.toString());
    if (res.success && res.data?.summary) {
      return res.data.summary;
    }
    throw new Error(res.error || 'Failed to fetch profit analytics from server');
  },
};

// ==========================================
// 10. EXPENSES API (SUPER ADMIN ONLY)
// ==========================================
export const expensesApi = {
  async getAll(params?: { startDate?: string; endDate?: string; expenseType?: string }): Promise<Expense[]> {
    const url = new URL(`${API_BASE}/expenses`, window.location.origin);
    if (params?.startDate) url.searchParams.set('startDate', params.startDate);
    if (params?.endDate) url.searchParams.set('endDate', params.endDate);
    if (params?.expenseType && params.expenseType !== 'all') url.searchParams.set('expenseType', params.expenseType);

    const res = await apiRequest<{ success: boolean; expenses: Expense[] }>(url.toString());
    if (res.success && res.data && Array.isArray(res.data.expenses)) {
      return res.data.expenses;
    }
    throw new Error(res.error || 'Failed to fetch expenses from server');
  },

  async create(expense: { expenseType: ExpenseType; amount: number; date: string; note?: string }): Promise<Expense> {
    const res = await apiRequest<{ success: boolean; expense: Expense; message?: string }>(`${API_BASE}/expenses`, {
      method: 'POST',
      body: JSON.stringify({ expense }),
    });
    if (!res.success || !res.data?.expense) {
      throw new Error(res.error || 'Failed to save expense');
    }
    return res.data.expense;
  },

  async delete(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.success) {
      throw new Error(res.error || 'Failed to delete expense');
    }
    return true;
  },
};

// ==========================================
// 11. COURIER WEBHOOKS API
// ==========================================
export const courierWebhooksApi = {
  async getAll(): Promise<CourierWebhookConfig[]> {
    const res = await apiRequest<{ success: boolean; webhooks: CourierWebhookConfig[] }>(`${API_BASE}/courier/webhooks`);
    if (res.success && Array.isArray(res.data?.webhooks)) {
      return res.data.webhooks;
    }
    return [];
  },

  async saveAll(webhooks: CourierWebhookConfig[]): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(`${API_BASE}/courier/webhooks`, {
      method: 'POST',
      body: JSON.stringify({ webhooks }),
    });
    return Boolean(res.success);
  },

  async test(params: {
    url: string;
    secret?: string;
    webhookId?: string;
    event?: string;
    courier?: any;
    payload?: any;
  }): Promise<{ success: boolean; status?: number; latencyMs?: number; responsePreview?: string; error?: string }> {
    const res = await apiRequest<{
      success: boolean;
      status?: number;
      latencyMs?: number;
      responsePreview?: string;
      error?: string;
    }>(`${API_BASE}/courier/webhooks/test`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
    if (res.success && res.data) {
      return res.data;
    }
    return {
      success: false,
      error: res.error || 'Webhook test request failed',
    };
  },

  async trigger(
    event: string,
    courier: any,
    options?: {
      targetUrl?: string;
      secret?: string;
      webhooks?: CourierWebhookConfig[];
    }
  ): Promise<{ success: boolean; dispatchedCount: number; results: any[]; error?: string }> {
    const res = await apiRequest<{
      success: boolean;
      dispatchedCount: number;
      results: any[];
      error?: string;
    }>(`${API_BASE}/courier/webhooks/trigger`, {
      method: 'POST',
      body: JSON.stringify({
        event,
        courier,
        targetUrl: options?.targetUrl,
        secret: options?.secret,
        webhooks: options?.webhooks,
      }),
    });
    if (res.success && res.data) {
      return res.data;
    }
    return {
      success: false,
      dispatchedCount: 0,
      results: [],
      error: res.error || 'Failed to trigger webhooks',
    };
  },

  async getLogs(): Promise<CourierWebhookLog[]> {
    const res = await apiRequest<{ success: boolean; logs: CourierWebhookLog[] }>(`${API_BASE}/courier/webhooks/logs`);
    if (res.success && Array.isArray(res.data?.logs)) {
      return res.data.logs;
    }
    return [];
  },
};

// ==========================================
// 12. CLOUDFLARE DATABASE VARIABLES & SECRETS API (Super Admin Only)
// ==========================================
export interface DatabaseConfigStatus {
  bindingConfigured: boolean;
  bindingHealthy: boolean;
  bindingName: string;
  databaseName: string;
  databaseIdConfigured: boolean;
  maskedDatabaseId: string | null;
  databaseIdSource: 'worker_secret' | 'worker_variable' | 'local_dev_vars' | 'unconfigured';
  cloudflareSyncConfigured: {
    accountId: boolean;
    apiToken: boolean;
    workerName: string;
  };
  environment: 'cloudflare_worker' | 'local_dev';
  availableTables?: string[];
  wranglerCommands?: string[];
}

export interface SaveDatabaseConfigPayload {
  databaseId?: string;
  databaseName?: string;
  bindingName?: string;
  cloudflareAccountId?: string;
  cloudflareApiToken?: string;
  workerName?: string;
  syncToCloudflare?: boolean;
}

export const databaseConfigApi = {
  async getStatus(): Promise<{ success: boolean; status?: DatabaseConfigStatus; error?: string }> {
    const res = await apiRequest<{ success: boolean } & DatabaseConfigStatus>(
      `${API_BASE}/admin/database/config/status`
    );
    if (res.success && res.data) {
      const { success: _s, ...status } = res.data;
      return { success: true, status: status as DatabaseConfigStatus };
    }
    return { success: false, error: res.error || 'Failed to load database configuration status.' };
  },

  async saveConfig(payload: SaveDatabaseConfigPayload): Promise<{
    success: boolean;
    message?: string;
    cloudflareSynced?: boolean;
    localDevSaved?: boolean;
    status?: Partial<DatabaseConfigStatus>;
    wranglerCommands?: string[];
    error?: string;
  }> {
    const res = await apiRequest<{
      success: boolean;
      message?: string;
      cloudflareSynced?: boolean;
      localDevSaved?: boolean;
      status?: Partial<DatabaseConfigStatus>;
      wranglerCommands?: string[];
      error?: string;
    }>(`${API_BASE}/admin/database/config`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.success && res.data) {
      return res.data;
    }
    return {
      success: false,
      error: res.error || 'Failed to save database configuration.',
    };
  },

  async verifyConnection(): Promise<{
    success: boolean;
    healthy?: boolean;
    latencyMs?: number;
    tableCount?: number;
    message?: string;
    error?: string;
  }> {
    const res = await apiRequest<{
      success: boolean;
      healthy?: boolean;
      latencyMs?: number;
      tableCount?: number;
      message?: string;
      error?: string;
    }>(`${API_BASE}/admin/database/config/verify`, {
      method: 'POST',
    });
    if (res.success && res.data) {
      return res.data;
    }
    return {
      success: false,
      healthy: false,
      error: res.error || 'Database verification failed.',
    };
  },
};



