import React from 'react';
import {
  Search,
  Plus,
  Package,
  Sparkles,
  ArrowDownUp,
  AlertTriangle,
  Check,
  Filter,
  Images,
  Star,
  Edit2,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { ErrorBoundary } from '../ErrorBoundary';
import { parseColorOption, getProductPriceRange } from '../../utils/productVariants';
import { ConfidentialProfitBadge } from './ConfidentialProfitBadge';
import { lazyWithRetry, AdminTabFallback } from './adminLazy';
import type { Product, Category, ProductReview, AdminPermissions } from '../../types';

const FeaturedProductsManagement = lazyWithRetry(
  () => import('./FeaturedProductsManagement').then((m) => ({ default: m.FeaturedProductsManagement })),
  'featured_products'
);
const CategoryProductSequenceManagement = lazyWithRetry(
  () => import('./CategoryProductSequenceManagement').then((m) => ({ default: m.CategoryProductSequenceManagement })),
  'category_sequence'
);

export interface AdminProductsTabProps {
  products: Product[];
  categories: Category[];
  featuredProducts: Product[];
  reviews: ProductReview[];
  hasPermission: (perm: keyof AdminPermissions | string) => boolean;
  isSuperAdmin: boolean;
  showNotification: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string, duration?: number) => void;
  productSearch: string;
  setProductSearch: (val: string) => void;
  openNewProductModal: () => void;
  openEditProductModal: (product: Product) => void;
  productsSubView: 'all' | 'featured' | 'sequence';
  setProductsSubView: (view: 'all' | 'featured' | 'sequence') => void;
  productStockFilter: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'featured';
  setProductStockFilter: (filter: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'featured') => void;
  productCategoryFilter: string;
  setProductCategoryFilter: (catId: string) => void;
  sequenceTargetCategoryId: string;
  reorderCategoryProducts: (categoryId: string, orderedIds: string[]) => Promise<any>;
  toggleProductFeatured: (productId: string, featured: boolean) => Promise<any>;
  filterLowStockOnly: boolean;
  setFilterLowStockOnly: (val: boolean) => void;
  increaseStock: (productId: string, amount: number) => void;
  stockSuccessNotice: string | null;
  setStockSuccessNotice: (val: string | null) => void;
  stockQuickAddAmount: Record<string, number>;
  setStockQuickAddAmount: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  inStockProductsCount: number;
  lowStockProductsCount: number;
  outOfStockProductsCount: number;
  featuredProductsCount: number;
  displayedProducts: Product[];
  setSelectedReviewProductFilter: (productId: string) => void;
  handleSelectTab: (tabId: string) => void;
  setConfirmDialog: (dialog: {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }) => void;
  deleteProduct: (id: string) => Promise<any>;
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  products,
  categories,
  featuredProducts,
  reviews,
  hasPermission,
  isSuperAdmin,
  showNotification,
  productSearch,
  setProductSearch,
  openNewProductModal,
  openEditProductModal,
  productsSubView,
  setProductsSubView,
  productStockFilter,
  setProductStockFilter,
  productCategoryFilter,
  setProductCategoryFilter,
  sequenceTargetCategoryId,
  reorderCategoryProducts,
  toggleProductFeatured,
  filterLowStockOnly,
  setFilterLowStockOnly,
  increaseStock,
  stockSuccessNotice,
  setStockSuccessNotice,
  stockQuickAddAmount,
  setStockQuickAddAmount,
  inStockProductsCount,
  lowStockProductsCount,
  outOfStockProductsCount,
  featuredProductsCount,
  displayedProducts,
  setSelectedReviewProductFilter,
  handleSelectTab,
  setConfirmDialog,
  deleteProduct,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            Dynamic Product Management
          </h2>
          <p className="text-xs text-slate-500">
            Add, modify prices, edit stock, or delete products with immediate persistent sync.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search products..."
              className="pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {hasPermission('product.create') && (
            <button
              id="admin-add-product-btn"
              onClick={openNewProductModal}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add New Product
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs: All Products vs Featured Products */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          id="subtab-all-products"
          onClick={() => {
            setProductsSubView('all');
            if (productStockFilter === 'featured') setProductStockFilter('all');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            productsSubView === 'all' && productStockFilter !== 'featured'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>All Products ({products.length})</span>
        </button>

        <button
          type="button"
          id="subtab-featured-products"
          onClick={() => {
            setProductsSubView('featured');
            setProductStockFilter('featured');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            productsSubView === 'featured' || productStockFilter === 'featured'
              ? 'bg-gradient-to-r from-rose-600 to-rose-700 text-white shadow-sm'
              : 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>Featured Products ({featuredProductsCount})</span>
        </button>

        <button
          type="button"
          id="subtab-sequence-products"
          onClick={() => {
            setProductsSubView('sequence');
            if (productStockFilter === 'featured') setProductStockFilter('all');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            productsSubView === 'sequence'
              ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-sm'
              : 'bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200'
          }`}
        >
          <ArrowDownUp className="w-4 h-4" />
          <span>Category Product Sequence</span>
        </button>
      </div>

      {productsSubView === 'sequence' ? (
        <ErrorBoundary
          compact
          fallbackTitle="Sequence Manager Unavailable"
          fallbackMessage="Could not load category sequence management module."
        >
          <React.Suspense fallback={<AdminTabFallback />}>
            <CategoryProductSequenceManagement
              products={products}
              categories={categories}
              initialCategoryId={sequenceTargetCategoryId || categories[0]?.id}
              onSaveSequence={reorderCategoryProducts}
              hasPermission={hasPermission}
              onOpenEditModal={openEditProductModal}
            />
          </React.Suspense>
        </ErrorBoundary>
      ) : productsSubView === 'featured' || productStockFilter === 'featured' ? (
        <ErrorBoundary
          compact
          fallbackTitle="Featured Products Unavailable"
          fallbackMessage="Could not load featured products management module."
        >
          <React.Suspense fallback={<AdminTabFallback />}>
            <FeaturedProductsManagement
              products={products}
              categories={categories}
              featuredProducts={featuredProducts}
              onToggleFeatured={toggleProductFeatured}
              hasPermission={hasPermission}
              isSuperAdmin={isSuperAdmin}
              onOpenEditModal={openEditProductModal}
            />
          </React.Suspense>
        </ErrorBoundary>
      ) : (
        <>
          {/* Low Stock Alert & Quick Restock Banner */}
          {products.some((p) => p.stock <= 5) && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-amber-950">
                    {products.filter((p) => p.stock <= 5).length} Products Running Low on Stock!
                  </h4>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Restock inventory directly below with 1-click increment buttons (+5, +10, +25, +50) or custom count.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={() => setFilterLowStockOnly(!filterLowStockOnly)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    filterLowStockOnly
                      ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                      : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {filterLowStockOnly ? 'Show All Products' : 'Show Low Stock Only'}
                </button>

                <button
                  onClick={() => {
                    const low = products.filter((p) => p.stock <= 5);
                    low.forEach((p) => increaseStock(p.id, 10));
                    setStockSuccessNotice(
                      `Successfully added +10 stock to ${low.length} low-stock items!`
                    );
                    setTimeout(() => setStockSuccessNotice(null), 3500);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-xs hover:shadow-md transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Restock All (+10)
                </button>
              </div>
            </div>
          )}

          {stockSuccessNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{stockSuccessNotice}</span>
            </div>
          )}

          {/* Product Status & Category Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Stock Level Filter Options */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  Stock Filter:
                </span>
                <button
                  type="button"
                  id="filter-product-all"
                  onClick={() => {
                    setProductStockFilter('all');
                    setFilterLowStockOnly(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    productStockFilter === 'all' && !filterLowStockOnly
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  All ({products.length})
                </button>

                <button
                  type="button"
                  id="filter-product-in-stock"
                  onClick={() => {
                    setProductStockFilter('in_stock');
                    setFilterLowStockOnly(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    productStockFilter === 'in_stock'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                  }`}
                >
                  In Stock (&gt;5) ({inStockProductsCount})
                </button>

                <button
                  type="button"
                  id="filter-product-low-stock"
                  onClick={() => {
                    setProductStockFilter('low_stock');
                    setFilterLowStockOnly(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    productStockFilter === 'low_stock' || filterLowStockOnly
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                  }`}
                >
                  Low Stock (&le;5) ({lowStockProductsCount})
                </button>

                <button
                  type="button"
                  id="filter-product-out-of-stock"
                  onClick={() => {
                    setProductStockFilter('out_of_stock');
                    setFilterLowStockOnly(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    productStockFilter === 'out_of_stock'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
                  }`}
                >
                  Out of Stock ({outOfStockProductsCount})
                </button>

                <button
                  type="button"
                  id="filter-product-featured"
                  onClick={() => {
                    setProductStockFilter('featured');
                    setFilterLowStockOnly(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    productStockFilter === 'featured'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'bg-violet-50 hover:bg-violet-100 text-violet-800'
                  }`}
                >
                  Featured ({featuredProductsCount})
                </button>
              </div>

              {/* Category Dropdown Filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 shrink-0">Category:</span>
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 cursor-pointer"
                >
                  <option value="all">All Categories ({categories.length})</option>
                  {categories.map((cat) => {
                    const count = products.filter((p) => p.categoryId === cat.id).length;
                    return (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Active Filter Indicator */}
            {(productStockFilter !== 'all' ||
              productCategoryFilter !== 'all' ||
              filterLowStockOnly ||
              productSearch.trim()) && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-slate-600">Active Product Filter:</span>
                  {productStockFilter !== 'all' && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                      Stock: {productStockFilter.replace('_', ' ')}
                    </span>
                  )}
                  {productCategoryFilter !== 'all' && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px] font-bold">
                      Category:{' '}
                      {categories.find((c) => c.id === productCategoryFilter)?.name ||
                        productCategoryFilter}
                    </span>
                  )}
                  {productSearch.trim() && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                      Search: &quot;{productSearch}&quot;
                    </span>
                  )}
                  <span className="text-slate-500 font-medium">
                    Displaying <strong>{displayedProducts.length}</strong> of {products.length}{' '}
                    products
                    {products.length - displayedProducts.length > 0 && (
                      <span className="text-rose-600 font-semibold ml-1">
                        ({products.length - displayedProducts.length} hidden by filter)
                      </span>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProductStockFilter('all');
                    setProductCategoryFilter('all');
                    setFilterLowStockOnly(false);
                    setProductSearch('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer transition-colors"
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </div>

          {/* Products Grid Table */}
          {displayedProducts.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                <Package className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-800 text-sm">
                No products match the selected filter
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                All {products.length} products are currently hidden by your active filter criteria.
                Clear or adjust your filter options to view items.
              </p>
              <button
                type="button"
                onClick={() => {
                  setProductStockFilter('all');
                  setProductCategoryFilter('all');
                  setFilterLowStockOnly(false);
                  setProductSearch('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-black transition-colors cursor-pointer"
              >
                Show All Products ({products.length})
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {displayedProducts.map((product) => {
                const cat = categories.find((c) => c.id === product.categoryId);
                return (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                        <img
                          src={product.imageUrl}
                          alt={product.title}
                          className="w-full h-full object-cover"
                        />
                        {product.images && product.images.length > 1 && (
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold text-white bg-slate-900/80 backdrop-blur-xs flex items-center gap-1 shadow-xs">
                            <Images className="w-3 h-3 text-rose-400" />
                            {product.images.length} photos
                          </span>
                        )}
                        {product.featured && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold text-white bg-slate-900 border border-slate-700/80">
                            Featured
                          </span>
                        )}
                        <span
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold text-white ${
                            product.stock === 0
                              ? 'bg-rose-600 ring-2 ring-rose-300'
                              : product.stock <= 5
                              ? 'bg-rose-500'
                              : 'bg-slate-900/80'
                          }`}
                        >
                          {product.stock === 0 ? 'Out of Stock' : `Stock: ${product.stock}`}
                        </span>
                      </div>

                      <div className="p-4 space-y-2">
                        <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider block">
                          {cat ? cat.name : 'Category'}
                        </span>
                        <h4 className="font-bold text-sm text-slate-800 line-clamp-1">
                          {product.title}
                        </h4>
                        {(() => {
                          const priceRange = getProductPriceRange(product);
                          return (
                            <div className="flex items-baseline gap-2 pt-1 flex-wrap">
                              <span className="text-base font-bold font-display text-slate-900">
                                {priceRange.hasVaryingPrices
                                  ? `৳ ${priceRange.min.toLocaleString()} – ৳ ${priceRange.max.toLocaleString()}`
                                  : `৳ ${priceRange.min.toLocaleString()}`}
                              </span>
                              {product.originalPrice && product.originalPrice > priceRange.min && (
                                <span className="text-xs text-slate-400 line-through">
                                  ৳ {product.originalPrice.toLocaleString()}
                                </span>
                              )}
                            </div>
                          );
                        })()}

                        {/* Product Variants (Sizes & Colors) preview */}
                        {((product.sizes && product.sizes.length > 0) ||
                          (product.colors && product.colors.length > 0)) && (
                          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-xs gap-1 flex-wrap">
                            {product.sizes && product.sizes.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[10px] text-slate-400 font-bold">
                                  Sizes:
                                </span>
                                {product.sizes.slice(0, 3).map((sz, sIdx) => {
                                  const customSzPrice = product.sizePrices?.[sz];
                                  return (
                                    <span
                                      key={sIdx}
                                      className="px-1.5 py-0.2 bg-slate-100 rounded text-[10px] font-bold text-slate-700"
                                    >
                                      {sz}
                                      {customSzPrice != null
                                        ? ` (৳${customSzPrice.toLocaleString()})`
                                        : ''}
                                    </span>
                                  );
                                })}
                                {product.sizes.length > 3 && (
                                  <span className="text-[10px] text-slate-400 font-bold">
                                    +{product.sizes.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                            {product.colors && product.colors.length > 0 && (
                              <div className="flex items-center gap-1">
                                <div className="flex items-center -space-x-1">
                                  {product.colors.slice(0, 4).map((col, cIdx) => {
                                    const parsed = parseColorOption(col);
                                    return (
                                      <span
                                        key={cIdx}
                                        className="w-3 h-3 rounded-full border border-white shadow-2xs shrink-0"
                                        style={{ backgroundColor: parsed.hex }}
                                        title={parsed.name}
                                      />
                                    );
                                  })}
                                </div>
                                <span className="text-[10px] text-slate-500 font-medium">
                                  {product.colors.length}{' '}
                                  {product.colors.length === 1 ? 'col' : 'cols'}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Confidential Cost & Unit Profit Badge */}
                        {(() => {
                          const canViewBuying =
                            isSuperAdmin || hasPermission('product.view_buying_price');
                          const canViewProfit =
                            isSuperAdmin || hasPermission('product.view_profit');
                          if (!canViewBuying && !canViewProfit) return null;

                          const rawCost =
                            product.buyingPrice !== undefined
                              ? product.buyingPrice
                              : (product as any).buying_price;
                          const hasCost =
                            canViewBuying && rawCost !== undefined && rawCost !== null;
                          const costVal = hasCost ? Number(rawCost) : 0;

                          const rawProfit =
                            product.unitProfit !== undefined
                              ? product.unitProfit
                              : (product as any).unit_profit !== undefined
                              ? (product as any).unit_profit
                              : hasCost
                              ? product.price - costVal
                              : undefined;
                          const hasProfit =
                            canViewProfit && rawProfit !== undefined && rawProfit !== null;
                          const profitVal = hasProfit ? Number(rawProfit) : 0;

                          if (!hasCost && !hasProfit) return null;

                          return (
                            <div className="pt-2 mt-1 border-t border-slate-100 flex items-center justify-between text-xs">
                              {hasCost ? (
                                <span className="text-[11px] text-slate-500 font-medium">
                                  Cost:{' '}
                                  <strong className="text-slate-800 font-semibold font-mono">
                                    ৳{costVal.toLocaleString()}
                                  </strong>
                                </span>
                              ) : (
                                <span />
                              )}
                              {hasProfit ? (
                                <ConfidentialProfitBadge profitVal={profitVal} />
                              ) : null}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Stock Restock Quick Controls */}
                    <div className="px-4 py-2.5 bg-slate-50/90 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[11px] font-bold text-slate-500">
                          Available Units:
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                            product.stock === 0
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : product.stock <= 5
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {product.stock === 0
                            ? 'Out of Stock'
                            : `${product.stock} in stock`}
                        </span>
                      </div>

                      {/* Quick stock buttons */}
                      {hasPermission('product.update') && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                              Add:
                            </span>
                            {[5, 10, 25, 50].map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => {
                                  increaseStock(product.id, amt);
                                  setStockSuccessNotice(
                                    `Added +${amt} stock to "${product.title}"! (New: ${
                                      product.stock + amt
                                    })`
                                  );
                                  setTimeout(() => setStockSuccessNotice(null), 3000);
                                }}
                                className="flex-1 py-1 rounded-lg bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 font-bold text-[11px] shadow-xs active:scale-95 transition-all"
                                title={`Increase stock by ${amt}`}
                              >
                                +{amt}
                              </button>
                            ))}
                          </div>

                          {/* Custom amount increment */}
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <input
                              type="number"
                              min="1"
                              placeholder="Custom"
                              value={stockQuickAddAmount[product.id] || ''}
                              onChange={(e) =>
                                setStockQuickAddAmount({
                                  ...stockQuickAddAmount,
                                  [product.id]: parseInt(e.target.value, 10) || 0,
                                })
                              }
                              className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const amt = stockQuickAddAmount[product.id] || 0;
                                if (amt > 0) {
                                  increaseStock(product.id, amt);
                                  setStockSuccessNotice(
                                    `Added +${amt} stock to "${product.title}"!`
                                  );
                                  setStockQuickAddAmount({
                                    ...stockQuickAddAmount,
                                    [product.id]: 0,
                                  });
                                  setTimeout(() => setStockSuccessNotice(null), 3000);
                                }
                              }}
                              className="flex-1 py-1 px-2 rounded-lg bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              Add Custom
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Product Rating & Reviews Display */}
                    <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span className="font-bold text-slate-800">
                          {product.rating !== undefined ? product.rating.toFixed(1) : '5.0'}
                        </span>
                        <span className="text-slate-400 text-[11px]">
                          {(product.reviewsCount ?? 0) > 0
                            ? `(${product.reviewsCount} reviews)`
                            : '(No reviews)'}
                        </span>
                      </div>
                    </div>

                    {(hasPermission('product.update') ||
                      hasPermission('product.delete') ||
                      hasPermission('reviews.view') ||
                      hasPermission('review.view')) && (
                      <div className="p-3 border-t border-slate-100 flex items-center gap-2 bg-white flex-wrap sm:flex-nowrap">
                        {hasPermission('product.update') && (
                          <button
                            id={`edit-product-${product.id}`}
                            onClick={() => openEditProductModal(product)}
                            className="flex-1 py-1.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1 hover:bg-slate-100 transition-colors shadow-xs"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Edit</span>
                          </button>
                        )}
                        {/* Dedicated Reviews Button for every product with actual approved count */}
                        {(() => {
                          const canViewReviews =
                            hasPermission('reviews.view') || hasPermission('review.view');
                          const actualApprovedCount = reviews
                            ? reviews.filter(
                                (r) =>
                                  (r.productId === product.id ||
                                    (product.slug && r.productId === product.slug)) &&
                                  r.status === 'approved'
                              ).length
                            : 0;
                          return canViewReviews ? (
                            <button
                              id={`manage-reviews-${product.id}`}
                              type="button"
                              onClick={() => {
                                setSelectedReviewProductFilter(product.id);
                                handleSelectTab('reviews');
                              }}
                              className="py-1.5 px-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-amber-300 hover:bg-amber-50/50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                              title={`Moderate customer reviews for "${product.title}" (${actualApprovedCount} approved reviews)`}
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Reviews</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-amber-100/80 text-amber-900 border border-amber-200/60">
                                {actualApprovedCount}
                              </span>
                            </button>
                          ) : (
                            <button
                              id={`manage-reviews-${product.id}`}
                              type="button"
                              disabled
                              className="py-1.5 px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 font-bold text-xs flex items-center justify-center gap-1.5 shadow-none cursor-not-allowed opacity-50"
                              title={`Permission required: reviews.view to moderate reviews for "${product.title}"`}
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>Reviews</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-slate-200 text-slate-500">
                                {actualApprovedCount}
                              </span>
                            </button>
                          );
                        })()}
                        {hasPermission('product.update') && (
                          <button
                            id={`toggle-featured-card-${product.id}`}
                            type="button"
                            onClick={() => toggleProductFeatured(product.id, !product.featured)}
                            className={`py-1.5 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer border ${
                              product.featured
                                ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                            title={product.featured ? 'Remove from Featured' : 'Add to Featured'}
                          >
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                product.featured
                                  ? 'text-rose-500 fill-rose-500'
                                  : 'text-slate-400'
                              }`}
                            />
                            <span className="hidden sm:inline">
                              {product.featured ? 'Featured' : 'Feature'}
                            </span>
                          </button>
                        )}
                        {hasPermission('product.delete') && (
                          <button
                            id={`delete-product-${product.id}`}
                            onClick={() => {
                              if (!hasPermission('product.delete')) {
                                showNotification(
                                  'error',
                                  'Access Denied',
                                  'Permission required: product.delete'
                                );
                                return;
                              }
                              setConfirmDialog({
                                isOpen: true,
                                title: `Delete "${product.title}"?`,
                                message: `Are you sure you want to permanently delete "${product.title}"? This action cannot be undone.`,
                                confirmText: 'Delete Product',
                                cancelText: 'Cancel',
                                variant: 'danger',
                                onConfirm: async () => {
                                  const res = await deleteProduct(product.id);
                                  if (res && res.success === false) {
                                    setStockSuccessNotice(
                                      `Failed to delete product from D1: ${res.error}`
                                    );
                                  } else {
                                    setStockSuccessNotice(`Product "${product.title}" deleted.`);
                                  }
                                  setTimeout(() => setStockSuccessNotice(null), 3000);
                                },
                              });
                            }}
                            className="py-1.5 px-3 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs flex items-center justify-center gap-1 hover:bg-rose-100 transition-colors cursor-pointer"
                            title={`Delete ${product.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
