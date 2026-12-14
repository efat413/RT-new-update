import React from 'react';
import {
  Search,
  X,
  Plus,
  Filter,
  FolderTree,
  ArrowDownUp,
  Edit2,
  Trash2,
} from 'lucide-react';
import type { Category, Product } from '../../types';

export interface AdminCategoriesTabProps {
  categories: Category[];
  products: Product[];
  displayedCategories: Category[];
  categorySearch: string;
  setCategorySearch: (val: string) => void;
  categoryFilter: 'all' | 'with_products' | 'empty';
  setCategoryFilter: (filter: 'all' | 'with_products' | 'empty') => void;
  openNewCategoryModal: () => void;
  openEditCategoryModal: (category: Category) => void;
  deleteCategory: (id: string) => Promise<any>;
  setActiveTab: (tab: any) => void;
  setProductCategoryFilter: (catId: string) => void;
  setProductStockFilter: (filter: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'featured') => void;
  setSequenceTargetCategoryId: (catId: string) => void;
  setProductsSubView: (view: 'all' | 'featured' | 'sequence') => void;
  setConfirmDialog: (dialog: {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }) => void;
}

export const AdminCategoriesTab: React.FC<AdminCategoriesTabProps> = ({
  categories,
  products,
  displayedCategories,
  categorySearch,
  setCategorySearch,
  categoryFilter,
  setCategoryFilter,
  openNewCategoryModal,
  openEditCategoryModal,
  deleteCategory,
  setActiveTab,
  setProductCategoryFilter,
  setProductStockFilter,
  setSequenceTargetCategoryId,
  setProductsSubView,
  setConfirmDialog,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            Dynamic Category Management
          </h2>
          <p className="text-xs text-slate-500">
            Add, rename, or remove product categories. Storefront navigation and filters update instantaneously.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              placeholder="Search categories..."
              className="pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {categorySearch && (
              <button
                onClick={() => setCategorySearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            id="admin-add-category-btn"
            onClick={openNewCategoryModal}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add New Category
          </button>
        </div>
      </div>

      {/* Category Filter Options Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            Category Filter:
          </span>

          <button
            type="button"
            id="filter-cat-all"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            All Categories ({categories.length})
          </button>

          <button
            type="button"
            id="filter-cat-with-products"
            onClick={() => setCategoryFilter('with_products')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              categoryFilter === 'with_products'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800'
            }`}
          >
            With Products ({categories.filter((c) => products.some((p) => p.categoryId === c.id)).length})
          </button>

          <button
            type="button"
            id="filter-cat-empty"
            onClick={() => setCategoryFilter('empty')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              categoryFilter === 'empty'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
            }`}
          >
            Empty Categories ({categories.filter((c) => !products.some((p) => p.categoryId === c.id)).length})
          </button>
        </div>

        {(categoryFilter !== 'all' || categorySearch.trim()) && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">
              Showing <strong>{displayedCategories.length}</strong> of {categories.length}
              {categories.length - displayedCategories.length > 0 && (
                <span className="text-rose-600 font-semibold ml-1">
                  ({categories.length - displayedCategories.length} hidden)
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setCategorySearch('');
              }}
              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Categories Grid */}
      {displayedCategories.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <FolderTree className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-slate-800 text-sm">No categories match the filter</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            All {categories.length} categories are hidden by your current filter. Clear the filter to view all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setCategorySearch('');
            }}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-black transition-colors cursor-pointer"
          >
            Show All Categories ({categories.length})
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {displayedCategories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            return (
              <div
                key={cat.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:border-indigo-300 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                      {cat.name.slice(0, 1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('products');
                        setProductCategoryFilter(cat.id);
                        setProductStockFilter('all');
                      }}
                      className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 transition-colors cursor-pointer"
                      title="Click to display ONLY products in this category"
                    >
                      {count} Products (Filter →)
                    </button>
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900 mt-3">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {cat.description || 'Category for store collections.'}
                  </p>
                  <span className="inline-block mt-2 font-mono text-[10px] text-slate-400">
                    slug: /{cat.slug}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSequenceTargetCategoryId(cat.id);
                      setProductsSubView('sequence');
                      setActiveTab('products');
                    }}
                    className="py-1.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center gap-1 border border-indigo-200 transition-colors cursor-pointer"
                    title={`Customize product display order for ${cat.name}`}
                  >
                    <ArrowDownUp className="w-3.5 h-3.5 text-indigo-600" />
                    Order
                  </button>
                  <button
                    onClick={() => openEditCategoryModal(cat)}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1 border border-slate-200 transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                    Rename / Edit
                  </button>
                  <button
                    onClick={() => {
                      setConfirmDialog({
                        isOpen: true,
                        title: `Delete Category "${cat.name}"?`,
                        message: `Are you sure you want to delete category "${cat.name}"? Products inside may become uncategorized.`,
                        confirmText: 'Delete Category',
                        cancelText: 'Cancel',
                        variant: 'danger',
                        onConfirm: async () => {
                          await deleteCategory(cat.id);
                        },
                      });
                    }}
                    className="py-1.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs border border-rose-200 transition-colors cursor-pointer"
                    title={`Delete ${cat.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
