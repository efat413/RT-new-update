import { handleApiRequest, getCorsHeaders, maskSettings } from './server/router';
import { Env } from './server/types';
import { getBodySizeLimit } from './server/bodyLimits';
import {
  ROBOTS_TXT_CONTENT,
  generateSitemapXml,
  generate404Html,
  injectProductSEOIntoHtml,
  injectCategorySEOIntoHtml,
  injectHomepageDataIntoHtml,
  DEFAULT_SITE_NAME,
} from './utils/seo';
import {
  getAllCategories,
  getAllProducts,
  getStoreSettings,
  getProductById,
  getCategoryById,
  getSitemapData,
  getHomepageMetadata,
  getHomepageProducts,
  sanitizeProductForRole,
} from './server/db';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from './data/seedData';
import { syncAllActiveCourierOrders } from './server/courier';
import { getSecurityHeaders } from './server/securityHeaders';

function getFallbackHtmlTemplate(siteName: string = DEFAULT_SITE_NAME): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${siteName} | রঙধনু ট্রেড - Online Shopping in Bangladesh</title>
    <meta name="description" content="${siteName} (রঙধনু ট্রেড / Rongdhonu) - বাংলাদেশের বিশ্বস্ত অনলাইন শপ।" />
    <link rel="canonical" href="https://rongdhonutrade.com/" />
    <meta name="robots" content="index, follow" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://rongdhonutrade.com/" />
    <meta property="og:title" content="${siteName} | রঙধনু ট্রেড" />
    <meta property="og:description" content="${siteName} (রঙধনু ট্রেড / Rongdhonu) - Online Shopping in Bangladesh" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${siteName} | রঙধনু ট্রেড" />
    <meta name="twitter:description" content="${siteName} (রঙধনু ট্রেড / Rongdhonu) - Online Shopping in Bangladesh" />
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased selection:bg-rose-500 selection:text-white">
    <div id="root"></div>
  </body>
</html>`;
}

// Known valid React client-side SPA routes that serve index.html with HTTP 200
const VALID_SPA_ROUTES = new Set([
  '/',
  '/admin',
  '/reset-password',
  '/tracking',
  '/account',
  '/checkout',
  '/cart',
]);

function isValidSpaRoute(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (VALID_SPA_ROUTES.has(normalized)) return true;
  if (normalized.startsWith('/admin/') || normalized.startsWith('/reset-password/')) return true;
  return false;
}

export default {
  async fetch(request: Request, env: Env, ctx?: any): Promise<Response> {
    const url = new URL(request.url);
    const secHeaders = getSecurityHeaders();

    // 0. Early Pre-Parse Content-Length Header Guard
    const clHeader = request.headers.get('content-length');
    if (clHeader !== null && clHeader !== '') {
      const parsedLen = parseInt(clHeader, 10);
      if (isNaN(parsedLen) || parsedLen < 0) {
        return new Response(JSON.stringify({ success: false, error: 'Invalid Content-Length header.' }), {
          status: 400,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            ...getCorsHeaders(request, env),
          },
        });
      }

      if (url.pathname.startsWith('/api/')) {
        const routeLimit = getBodySizeLimit(url.pathname, request.method);
        if (parsedLen > routeLimit) {
          console.warn(`[Worker Payload Size Guard]: ${request.method} ${url.pathname} Content-Length (${parsedLen} bytes) exceeded route limit of ${routeLimit} bytes.`);
          return new Response(
            JSON.stringify({ success: false, error: 'Payload too large: Request body exceeds maximum allowed size.' }),
            {
              status: 413,
              headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store, no-cache, must-revalidate',
                ...getCorsHeaders(request, env),
              },
            }
          );
        }
      } else if (request.method !== 'GET' && request.method !== 'HEAD' && parsedLen > 0) {
        return new Response(
          JSON.stringify({ success: false, error: 'Payload too large: Non-API endpoints do not accept body payloads.' }),
          {
            status: 413,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
              ...getCorsHeaders(request, env),
            },
          }
        );
      }
    }

    // 1. API router
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, ctx);
      } catch (err: any) {
        console.error('[Worker API Unhandled Error]:', err);
        return new Response(JSON.stringify({ success: false, error: 'Internal server error.' }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            ...getCorsHeaders(request, env),
          },
        });
      }
    }

    // 2. Technical SEO: robots.txt
    if (url.pathname === '/robots.txt') {
      return new Response(ROBOTS_TXT_CONTENT, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=UTF-8',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    // 3. Technical SEO: Dynamic XML Sitemap generated from authoritative D1 database
    if (url.pathname === '/sitemap.xml') {
      let categories: any[] = [];
      let products: any[] = [];

      if (env.DB) {
        try {
          const sitemapData = await getSitemapData(env.DB);
          categories = sitemapData.categories;
          products = sitemapData.products;
        } catch (err) {
          console.warn('Worker could not query D1 for sitemap:', err);
        }
      } else {
        categories = INITIAL_CATEGORIES;
        products = INITIAL_PRODUCTS;
      }

      const xml = generateSitemapXml(categories, products);
      return new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=UTF-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    }

    // 4. Static assets (/assets/* or files with standard file extensions like .js, .css, .png, .ico, etc.)
    const isStaticAsset = url.pathname.startsWith('/assets/') || /\.[a-zA-Z0-9]{2,5}$/.test(url.pathname);
    if (isStaticAsset && env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status === 404) {
        return new Response(
          generate404Html('Resource Not Found', `The requested asset "${url.pathname}" could not be found.`),
          {
            status: 404,
            statusText: 'Not Found',
            headers: {
              'Content-Type': 'text/html; charset=UTF-8',
              'X-Robots-Tag': 'noindex, follow',
              ...secHeaders,
            },
          }
        );
      }

      // Determine optimal caching headers based on static asset type
      const newHeaders = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(secHeaders)) {
        if (!newHeaders.has(k)) newHeaders.set(k, v);
      }

      if (url.pathname.startsWith('/assets/')) {
        // Content-hashed immutable bundles (JavaScript chunks, CSS, fonts, SVG)
        newHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (/\.(woff2?|ttf|otf|eot)$/i.test(url.pathname)) {
        // Font files are static and immutable
        newHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname)) {
        // Public static images outside /assets/ (e.g. /favicon.ico, /screenshot.png)
        newHeaders.set('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
      } else if (url.pathname.endsWith('.html') || url.pathname === '/') {
        // HTML shells must always revalidate so updated chunk hashes are loaded immediately
        newHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
      }

      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: newHeaders,
      });
    }

    // 5. Technical SEO & SSR: Check for Product URL (query param or pathname)
    if (url.searchParams.has('product') || url.searchParams.has('p') || url.pathname.startsWith('/product/')) {
      const rawProdParam = (
        url.searchParams.get('product') ||
        url.searchParams.get('p') ||
        url.pathname.replace(/^\/product\//, '').replace(/\/$/, '')
      ).trim();

      let prodParam = rawProdParam;
      try {
        prodParam = decodeURIComponent(rawProdParam).trim();
      } catch {
        prodParam = rawProdParam;
      }

      if (prodParam) {
        let product = null;
        let dbLookupFailed = false;
        if (env.DB) {
          try {
            product = await getProductById(env.DB, prodParam, { includeBuyingPrice: false, publicOnly: true });
          } catch (err) {
            console.warn('[Worker Product SEO] D1 query error for product:', err);
            dbLookupFailed = true;
          }
        } else {
          product = INITIAL_PRODUCTS.find(
            (p) => p.id === prodParam || p.slug === prodParam || p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') === prodParam
          ) || null;
        }

        // If DB query failed due to transient D1 error, serve the SPA shell so client React can fetch and retry
        if (dbLookupFailed) {
          console.warn('[Worker Product SEO] Serving SPA index.html fallback for:', prodParam);
          if (env.ASSETS) {
            try {
              const indexRes = await env.ASSETS.fetch(new Request(new URL('/', request.url).toString(), {
                headers: request.headers,
              }));
              if (indexRes.ok) {
                const html = await indexRes.text();
                return new Response(html, {
                  status: 200,
                  headers: {
                    'Content-Type': 'text/html; charset=UTF-8',
                    'Cache-Control': 'public, max-age=0, must-revalidate',
                    ...secHeaders,
                  },
                });
              }
            } catch {}
          }
          return new Response(getFallbackHtmlTemplate(), {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=UTF-8',
              'Cache-Control': 'public, max-age=0, must-revalidate',
              ...secHeaders,
            },
          });
        }

        // Return genuine 404 for missing or inactive/deleted products
        if (!product || (product as any).status === 'inactive' || (product as any).isDeleted) {
          return new Response(
            generate404Html('Product Not Found', `The product "${prodParam}" was not found or has been removed.`),
            {
              status: 404,
              statusText: 'Not Found',
              headers: {
                'Content-Type': 'text/html; charset=UTF-8',
                'X-Robots-Tag': 'noindex, follow',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                ...secHeaders,
              },
            }
          );
        }

        // Backward Compatibility (Requirement 4):
        // 1. If accessed via legacy query parameter (?product=... or ?p=...) -> 301 Permanent Redirect to SEO slug
        // 2. If accessed via legacy product ID path (/product/prod-...) while slug exists -> 301 Permanent Redirect to SEO slug
        const canonicalSlug = product.slug || product.id;
        const requestedPathSlug = decodeURIComponent(url.pathname.replace(/^\/product\//, '').replace(/\/$/, '')).trim();

        if (url.searchParams.has('product') || url.searchParams.has('p')) {
          const canonicalUrl = new URL(`/product/${encodeURIComponent(canonicalSlug)}`, request.url);
          return Response.redirect(canonicalUrl.toString(), 301);
        }

        if (product.slug && requestedPathSlug !== product.slug) {
          const canonicalUrl = new URL(`/product/${encodeURIComponent(product.slug)}`, request.url);
          return Response.redirect(canonicalUrl.toString(), 301);
        }

        // Product is valid: Generate Server-Side Rendered SEO HTML response with HTTP 200
        // Concurrently fetch Category Name, Store Settings, and HTML template shell
        const [categoryName, siteName, rawHtml] = await Promise.all([
          (async () => {
            if (!product.categoryId) return undefined;
            if (env.DB) {
              try {
                const cat = await getCategoryById(env.DB, product.categoryId);
                return cat?.name;
              } catch {
                return undefined;
              }
            } else {
              const cat = INITIAL_CATEGORIES.find((c) => c.id === product.categoryId);
              return cat?.name;
            }
          })(),
          (async () => {
            if (env.DB) {
              try {
                const settings = await getStoreSettings(env.DB);
                return settings?.siteName || DEFAULT_SITE_NAME;
              } catch {
                return DEFAULT_SITE_NAME;
              }
            }
            return DEFAULT_SITE_NAME;
          })(),
          (async () => {
            if (env.ASSETS) {
              try {
                const assetRes = await env.ASSETS.fetch(new Request(new URL('/', request.url).toString(), {
                  headers: request.headers,
                }));
                if (assetRes.ok) {
                  return await assetRes.text();
                }
              } catch {}
            }
            return '';
          })(),
        ]);

        const html = rawHtml || getFallbackHtmlTemplate(siteName);
        const injectedHtml = injectProductSEOIntoHtml(html, product, categoryName, siteName);
        return new Response(injectedHtml, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=UTF-8',
            'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=60',
            ...secHeaders,
          },
        });
      }
    }

    // 6. Technical SEO & SSR: Check for Category URL (query param or pathname)
    if (url.searchParams.has('category') || url.searchParams.has('cat') || url.pathname.startsWith('/category/')) {
      const catParam = (
        url.searchParams.get('category') ||
        url.searchParams.get('cat') ||
        url.pathname.replace(/^\/category\//, '').replace(/\/$/, '')
      ).trim();

      if (catParam) {
        let category = null;
        if (env.DB) {
          try {
            category = await getCategoryById(env.DB, catParam);
          } catch {}
        } else {
          category = INITIAL_CATEGORIES.find(
            (c) => c.slug.toLowerCase() === catParam.toLowerCase() || c.id === catParam
          ) || null;
        }

        // Return genuine 404 for invalid category
        if (!category) {
          return new Response(
            generate404Html('Category Not Found', `The category "${catParam}" was not found.`),
            {
              status: 404,
              statusText: 'Not Found',
              headers: {
                'Content-Type': 'text/html; charset=UTF-8',
                'X-Robots-Tag': 'noindex, follow',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                ...secHeaders,
              },
            }
          );
        }

        // Graceful migration from old ?category= query URLs to canonical /category/:slug route (301 Permanent Redirect)
        if (url.searchParams.has('category') || url.searchParams.has('cat')) {
          const canonicalUrl = new URL(`/category/${encodeURIComponent(category.slug || category.id)}`, url.origin);
          return Response.redirect(canonicalUrl.toString(), 301);
        }

        // Category is valid: Concurrently fetch Store Settings and HTML shell
        const [siteName, rawHtml] = await Promise.all([
          (async () => {
            if (env.DB) {
              try {
                const settings = await getStoreSettings(env.DB);
                return settings?.siteName || DEFAULT_SITE_NAME;
              } catch {
                return DEFAULT_SITE_NAME;
              }
            }
            return DEFAULT_SITE_NAME;
          })(),
          (async () => {
            if (env.ASSETS) {
              try {
                const assetRes = await env.ASSETS.fetch(new Request(new URL('/', request.url).toString(), {
                  headers: request.headers,
                }));
                if (assetRes.ok) {
                  return await assetRes.text();
                }
              } catch {}
            }
            return '';
          })(),
        ]);

        const html = rawHtml || getFallbackHtmlTemplate(siteName);
        const injectedHtml = injectCategorySEOIntoHtml(html, category, siteName);
        return new Response(injectedHtml, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=UTF-8',
            'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=120',
            ...secHeaders,
          },
        });
      }
    }

    // 7. Valid React SPA client-side routes: return index.html with HTTP 200 and security headers
    if (isValidSpaRoute(url.pathname)) {
      const isPrivateSpaRoute = url.pathname.startsWith('/admin') || url.pathname === '/account' || url.pathname === '/checkout';
      const isHomepageRoute = url.pathname === '/' && request.method === 'GET' && !url.search;
      const shellCacheControl = isPrivateSpaRoute
        ? 'no-cache, no-store, must-revalidate'
        : isHomepageRoute
          ? 'public, max-age=0, s-maxage=30, stale-while-revalidate=30, must-revalidate'
          : 'public, max-age=0, must-revalidate';

      let edgeCache: any = null;
      try {
        if (isHomepageRoute && typeof caches !== 'undefined' && (caches as any).default) {
          edgeCache = (caches as any).default;
          const cachedHomeHtml = await edgeCache.match(new Request(`${url.origin}/`, { method: 'GET' }));
          if (cachedHomeHtml) {
            const hitHeaders = new Headers(cachedHomeHtml.headers);
            hitHeaders.set('X-Edge-Cache', 'HIT');
            return new Response(cachedHomeHtml.body, {
              status: cachedHomeHtml.status,
              headers: hitHeaders,
            });
          }
        }
      } catch {}

      let htmlShell = '';
      if (env.ASSETS) {
        try {
          const indexRes = await env.ASSETS.fetch(new Request(new URL('/', request.url).toString(), {
            headers: request.headers,
          }));
          if (indexRes.ok) {
            htmlShell = await indexRes.text();
          }
        } catch {}
      }

      if (isHomepageRoute && htmlShell && env.DB) {
        try {
          const { settings: rawSettings, categories, sliders } = await getHomepageMetadata(env.DB);
          const safeSettings = maskSettings(rawSettings, false, false);
          const categoryIds = (categories || []).map((c: any) => c.id);
          const homepageData = await getHomepageProducts(env.DB, categoryIds, {
            perCategoryLimit: 6,
            featuredLimit: 8,
          });

          const toHomepageCardProduct = (raw: any) => {
            const p = sanitizeProductForRole(raw, { isSuperAdmin: false, canViewBuyingPrice: false, canViewProfit: false });
            return {
              id: p.id,
              title: p.title,
              name: p.title,
              slug: p.slug,
              price: p.price,
              originalPrice: p.originalPrice,
              sale_price: p.price,
              stock: p.stock,
              stock_status: p.stock > 0 ? 'instock' : 'outofstock',
              imageUrl: p.imageUrl,
              main_image: p.imageUrl,
              images: p.images,
              categoryId: p.categoryId,
              category_id: p.categoryId,
              display_order: (p as any).display_order ?? (p as any).displayOrder ?? 0,
              displayOrder: (p as any).displayOrder ?? (p as any).display_order ?? 0,
              featured: Boolean(p.featured),
              featuredSortOrder: p.featuredSortOrder,
              rating: p.rating,
              reviewsCount: p.reviewsCount,
              colors: p.colors,
              sizes: p.sizes,
              status: p.status,
              createdAt: p.createdAt,
              updatedAt: p.updatedAt,
            };
          };

          const safeCategoryProducts: Record<string, any[]> = {};
          for (const [catId, prods] of Object.entries(homepageData.categoryProducts)) {
            safeCategoryProducts[catId] = prods.map(toHomepageCardProduct);
          }

          const hydratedPayload = {
            settings: safeSettings,
            categories,
            slides: sliders,
            categoryProducts: safeCategoryProducts,
            featuredProducts: homepageData.featuredProducts.map(toHomepageCardProduct),
            products: homepageData.uniqueProducts.map(toHomepageCardProduct),
          };

          const firstActiveSlide = (sliders || []).find((s: any) => s && s.isActive !== false && s.active !== false) || sliders?.[0];
          const bannerPreloadUrl = safeSettings?.bannerUrl || firstActiveSlide?.imageUrl || undefined;
          const hydratedHtml = injectHomepageDataIntoHtml(htmlShell, hydratedPayload, bannerPreloadUrl);
          const homeHeaders = {
            'Content-Type': 'text/html; charset=UTF-8',
            'Cache-Control': shellCacheControl,
            ...secHeaders,
          };

          if (edgeCache) {
            const cacheEntry = new Response(hydratedHtml, { status: 200, headers: homeHeaders });
            if (ctx && typeof ctx.waitUntil === 'function') {
              ctx.waitUntil(edgeCache.put(new Request(`${url.origin}/`, { method: 'GET' }), cacheEntry).catch(() => {}));
            }
          }

          return new Response(hydratedHtml, {
            status: 200,
            headers: homeHeaders,
          });
        } catch (ssrErr) {
          console.warn('[Worker Homepage SSR] Falling back to static shell:', ssrErr);
        }
      }

      return new Response(htmlShell || getFallbackHtmlTemplate(), {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=UTF-8',
          'Cache-Control': shellCacheControl,
          ...secHeaders,
        },
      });
    }

    // 8. Arbitrary non-existing route: return a genuine HTTP 404 with HTML and security headers
    return new Response(
      generate404Html('Page Not Found', `The page "${url.pathname}" could not be found on Rongdhonu Trade.`),
      {
        status: 404,
        statusText: 'Not Found',
        headers: {
          'Content-Type': 'text/html; charset=UTF-8',
          'X-Robots-Tag': 'noindex, follow',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          ...secHeaders,
        },
      }
    );
  },

  /**
   * Cloudflare Cron Trigger (Runs every 15 minutes)
   * Automatically synchronizes active Steadfast courier parcel statuses
   */
  async scheduled(event: any, env: Env, ctx?: any): Promise<void> {
    if (!env?.DB) return;
    try {
      const apiKey = (env.STEADFAST_API_KEY || '').trim();
      const secretKey = (env.STEADFAST_SECRET_KEY || '').trim();
      if (!apiKey || !secretKey) {
        console.warn('[Courier Cron Sync] Steadfast credentials not configured. Skipping scheduled sync.');
        return;
      }
      const result = await syncAllActiveCourierOrders(env.DB, env);
      console.log(`[Courier Cron Sync] Checked ${result.totalChecked} orders, updated ${result.updatedCount}.`);
    } catch (err) {
      console.error('[Courier Cron Sync Error]:', err);
    }
  },
};
