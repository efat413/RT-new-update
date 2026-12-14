import React from 'react';
import {
  Filter,
  TrendingUp,
  ArrowUpRight,
  Calendar,
  ShoppingBag,
  Truck,
  Ban,
  XCircle,
  Clock,
  CheckCircle,
  Package,
  AlertTriangle,
  Bug,
  ExternalLink,
} from 'lucide-react';
import { formatCityDistrict } from '../../data/bangladeshAreas';
import type { Order, Product, Category, ProfitAnalyticsSummary, AdminPermissions } from '../../types';

export interface AdminOverviewTabProps {
  overviewFocusFilter: 'all' | 'revenue' | 'orders_health' | 'inventory';
  setOverviewFocusFilter: (filter: 'all' | 'revenue' | 'orders_health' | 'inventory') => void;
  isSuperAdmin: boolean;
  setActiveTab: (tab: any) => void;
  todayProfit: ProfitAnalyticsSummary | null;
  monthProfit: ProfitAnalyticsSummary | null;
  totalOrdersCount: number;
  setOrderStatusFilter: (filter: 'all' | 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled') => void;
  totalDeliveryValue: number;
  cancelledOrdersCount: number;
  orders: Order[];
  totalCancelledProductsValue: number;
  pendingOrdersCount: number;
  shippedOrdersCount: number;
  deliveredOrdersCount: number;
  totalRevenue: number;
  totalProductsCount: number;
  categories: Category[];
  lowStockProducts: Product[];
  hasPermission: (perm: keyof AdminPermissions | string) => boolean;
  openEditProductModal: (product: Product) => void;
  setProductStockFilter: (filter: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'featured') => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  overviewFocusFilter,
  setOverviewFocusFilter,
  isSuperAdmin,
  setActiveTab,
  todayProfit,
  monthProfit,
  totalOrdersCount,
  setOrderStatusFilter,
  totalDeliveryValue,
  cancelledOrdersCount,
  orders,
  totalCancelledProductsValue,
  pendingOrdersCount,
  shippedOrdersCount,
  deliveredOrdersCount,
  totalRevenue,
  totalProductsCount,
  categories,
  lowStockProducts,
  hasPermission,
  openEditProductModal,
  setProductStockFilter,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Overview Focus Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            Analytics Filter:
          </span>
          <button
            type="button"
            id="overview-filter-all"
            onClick={() => setOverviewFocusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              overviewFocusFilter === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            All Metrics
          </button>
          <button
            type="button"
            id="overview-filter-revenue"
            onClick={() => setOverviewFocusFilter('revenue')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              overviewFocusFilter === 'revenue'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
            }`}
          >
            Revenue &amp; Delivery Value
          </button>
          <button
            type="button"
            id="overview-filter-orders-health"
            onClick={() => setOverviewFocusFilter('orders_health')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              overviewFocusFilter === 'orders_health'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-sky-50 hover:bg-sky-100 text-sky-800'
            }`}
          >
            Order Status Breakdown
          </button>
          <button
            type="button"
            id="overview-filter-inventory"
            onClick={() => setOverviewFocusFilter('inventory')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              overviewFocusFilter === 'inventory'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-purple-50 hover:bg-purple-100 text-purple-800'
            }`}
          >
            Inventory &amp; Stock Health
          </button>
        </div>

        {overviewFocusFilter !== 'all' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Filtered to:{' '}
              <strong className="text-slate-800 capitalize">
                {overviewFocusFilter.replace('_', ' ')}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setOverviewFocusFilter('all')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Show All
            </button>
          </div>
        )}
      </div>

      {/* Top Metric Cards - Core Metrics */}
      <div className="space-y-4">
        {/* Executive Super Admin Profit Dashboard Cards */}
        {isSuperAdmin && (overviewFocusFilter === 'all' || overviewFocusFilter === 'revenue') && (
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 text-white shadow-lg border border-slate-700/60 relative overflow-hidden space-y-5 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-white">
                      Profit &amp; Financial Overview
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-wider">
                      Super Admin Only
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Authoritative server-side cost and net profitability calculated from D1
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profit');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md shadow-emerald-900/30 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <span>Open Profit &amp; Analytics</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* TODAY CARD */}
              <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                      TODAY
                    </h4>
                  </div>
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date().toISOString().slice(0, 10)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Revenue
                    </span>
                    <span className="text-lg font-extrabold text-white font-display">
                      ৳ {todayProfit ? todayProfit.revenue.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-amber-400/90 uppercase tracking-wider block">
                      Product Cost
                    </span>
                    <span className="text-lg font-extrabold text-amber-300 font-display">
                      ৳ {todayProfit ? todayProfit.productCost.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block">
                      Gross Profit
                    </span>
                    <span className="text-lg font-extrabold text-sky-300 font-display">
                      ৳ {todayProfit ? todayProfit.grossProfit.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider block">
                      Expenses
                    </span>
                    <span className="text-lg font-extrabold text-rose-300 font-display">
                      ৳ {todayProfit ? todayProfit.expenses.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-emerald-950/40 p-3 rounded-xl border border-emerald-500/40 sm:col-span-2">
                    <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                      Net Profit
                    </span>
                    <span className="text-xl font-extrabold text-emerald-300 font-display">
                      ৳ {todayProfit ? todayProfit.netProfit.toLocaleString() : '0'}
                    </span>
                  </div>
                </div>
              </div>

              {/* MONTH CARD */}
              <div className="bg-slate-800/80 rounded-2xl p-5 border border-slate-700/80 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                      THIS MONTH
                    </h4>
                  </div>
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Revenue
                    </span>
                    <span className="text-lg font-extrabold text-white font-display">
                      ৳ {monthProfit ? monthProfit.revenue.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-amber-400/90 uppercase tracking-wider block">
                      Product Cost
                    </span>
                    <span className="text-lg font-extrabold text-amber-300 font-display">
                      ৳ {monthProfit ? monthProfit.productCost.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block">
                      Gross Profit
                    </span>
                    <span className="text-lg font-extrabold text-sky-300 font-display">
                      ৳ {monthProfit ? monthProfit.grossProfit.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/40">
                    <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider block">
                      Expenses
                    </span>
                    <span className="text-lg font-extrabold text-rose-300 font-display">
                      ৳ {monthProfit ? monthProfit.expenses.toLocaleString() : '0'}
                    </span>
                  </div>
                  <div className="bg-emerald-950/40 p-3 rounded-xl border border-emerald-500/40 sm:col-span-2">
                    <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                      Net Profit
                    </span>
                    <span className="text-xl font-extrabold text-emerald-300 font-display">
                      ৳ {monthProfit ? monthProfit.netProfit.toLocaleString() : '0'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Primary Order & Delivery Analytics */}
        {(overviewFocusFilter === 'all' || overviewFocusFilter === 'revenue') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in duration-150">
            {/* 1. Total Number of Orders on Website */}
            <div
              onClick={() => {
                setActiveTab('orders');
                setOrderStatusFilter('all');
              }}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition-all cursor-pointer group"
              title="Click to view all orders in Order Management"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                  Total Orders
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <ShoppingBag className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-slate-900">
                  {totalOrdersCount}
                </span>
                <p className="text-[11px] text-blue-600 font-semibold mt-1 flex items-center gap-1">
                  <span>Click to view orders list →</span>
                </p>
              </div>
            </div>

            {/* 2. Total Delivery Value */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Total Delivery Value
                </span>
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-sky-700">
                  ৳ {totalDeliveryValue.toLocaleString()}
                </span>
                <p className="text-[11px] text-slate-500 font-semibold mt-1">
                  Shipping fees across all orders
                </p>
              </div>
            </div>

            {/* 3. Number of Cancelled Orders */}
            <div
              onClick={() => {
                setActiveTab('orders');
                setOrderStatusFilter('Cancelled');
              }}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-rose-400 hover:shadow-md transition-all cursor-pointer group"
              title="Click to display ONLY Cancelled orders"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider group-hover:text-rose-600 transition-colors">
                  Cancelled Orders
                </span>
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Ban className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-rose-600">
                  {cancelledOrdersCount}
                </span>
                <p className="text-[11px] text-rose-600/80 font-semibold mt-1">
                  {orders.length > 0
                    ? ((cancelledOrdersCount / orders.length) * 100).toFixed(1)
                    : 0}
                  % cancellation • Filter →
                </p>
              </div>
            </div>

            {/* 4. Total Value of Cancelled Products */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Cancelled Products Value
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <XCircle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-amber-700">
                  ৳ {totalCancelledProductsValue.toLocaleString()}
                </span>
                <p className="text-[11px] text-amber-700/80 font-semibold mt-1">
                  Lost value from cancelled items
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Order Status Direct Filter Cards */}
        {(overviewFocusFilter === 'all' || overviewFocusFilter === 'orders_health') && (
          <div className="space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Interactive Order Status Filter Cards (Click any to filter orders)
              </h4>
              <span className="text-[11px] text-slate-400">
                Select an option to display only those items
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Pending Status Filter Card */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('Pending');
                }}
                className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 hover:border-amber-400 hover:shadow-md cursor-pointer transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-600" />
                    Pending Orders
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 font-mono text-xs font-bold">
                    {pendingOrdersCount}
                  </span>
                </div>
                <p className="text-xs text-amber-700/80 mt-2 font-medium">
                  Awaiting courier booking or warehouse packaging.
                </p>
                <span className="mt-3 text-[11px] font-bold text-amber-800 flex items-center gap-1 group-hover:underline">
                  Filter &amp; Display Only Pending ({pendingOrdersCount}) →
                </span>
              </div>

              {/* Shipped Status Filter Card */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('Shipped');
                }}
                className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 hover:border-sky-400 hover:shadow-md cursor-pointer transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-800 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-sky-600" />
                    Shipped Orders
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-sky-200/70 text-sky-900 font-mono text-xs font-bold">
                    {shippedOrdersCount}
                  </span>
                </div>
                <p className="text-xs text-sky-700/80 mt-2 font-medium">
                  Dispatched with courier tracking and waybill active.
                </p>
                <span className="mt-3 text-[11px] font-bold text-sky-800 flex items-center gap-1 group-hover:underline">
                  Filter &amp; Display Only Shipped ({shippedOrdersCount}) →
                </span>
              </div>

              {/* Delivered Status Filter Card */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('Delivered');
                }}
                className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 hover:border-emerald-400 hover:shadow-md cursor-pointer transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    Delivered Orders
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900 font-mono text-xs font-bold">
                    {deliveredOrdersCount}
                  </span>
                </div>
                <p className="text-xs text-emerald-700/80 mt-2 font-medium">
                  Customer received parcel; payment completed.
                </p>
                <span className="mt-3 text-[11px] font-bold text-emerald-800 flex items-center gap-1 group-hover:underline">
                  Filter &amp; Display Only Delivered ({deliveredOrdersCount}) →
                </span>
              </div>

              {/* Cancelled Status Filter Card */}
              <div
                onClick={() => {
                  setActiveTab('orders');
                  setOrderStatusFilter('Cancelled');
                }}
                className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 hover:border-rose-400 hover:shadow-md cursor-pointer transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4 text-rose-600" />
                    Cancelled Orders
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-200/70 text-rose-900 font-mono text-xs font-bold">
                    {cancelledOrdersCount}
                  </span>
                </div>
                <p className="text-xs text-rose-700/80 mt-2 font-medium">
                  Returned by courier or rejected before dispatch.
                </p>
                <span className="mt-3 text-[11px] font-bold text-rose-800 flex items-center gap-1 group-hover:underline">
                  Filter &amp; Display Only Cancelled ({cancelledOrdersCount}) →
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Secondary Highlights (Revenue, Catalog Items, Delivered, Stock) */}
        {(overviewFocusFilter === 'all' ||
          overviewFocusFilter === 'inventory' ||
          overviewFocusFilter === 'revenue') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in duration-150">
            {/* Total Revenue */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Total Revenue
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-slate-900">
                  ৳ {totalRevenue.toLocaleString()}
                </span>
                <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                  Total sales volume (BDT)
                </p>
              </div>
            </div>

            {/* Delivered Orders */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Delivered Orders
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-slate-900">
                  {orders.filter((o) => o.shippingStatus === 'Delivered').length}
                </span>
                <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                  Successfully fulfilled orders
                </p>
              </div>
            </div>

            {/* Total Products */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Catalog Items
                </span>
                <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span className="text-2xl font-extrabold font-display text-slate-900">
                  {totalProductsCount}
                </span>
                <p className="text-[11px] text-slate-500 font-semibold mt-1">
                  Across {categories.length} Categories
                </p>
              </div>
            </div>

            {/* Low Stock Alerts */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Low Stock Alerts
                </span>
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3">
                <span
                  className={`text-2xl font-extrabold font-display ${
                    lowStockProducts.length > 0 ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {lowStockProducts.length} Items
                </span>
                <p className="text-[11px] text-slate-500 font-semibold mt-1">
                  Inventory &lt;= 5 units remaining
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Low Stock Alert Banner & List */}
      {(overviewFocusFilter === 'all' || overviewFocusFilter === 'inventory') &&
        lowStockProducts.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 space-y-3 animate-in fade-in duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-rose-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Inventory Warning: Low Stock Items Requiring Restock
              </h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('debug');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Bug className="w-3.5 h-3.5" />
                  <span>Open App Debug Panel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('products');
                    setProductStockFilter('low_stock');
                  }}
                  className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Filter in Product Management →
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white p-3 rounded-xl border border-rose-200 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="truncate">
                      <p className="font-bold text-slate-800 truncate">{p.title}</p>
                      <p className="text-rose-600 font-semibold">Stock: {p.stock} left</p>
                    </div>
                  </div>
                  {hasPermission('product.update') && (
                    <button
                      onClick={() => openEditProductModal(p)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                    >
                      Restock
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Recent Orders Overview */}
      {(overviewFocusFilter === 'all' || overviewFocusFilter === 'orders_health') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden animate-in fade-in duration-150">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-slate-800 text-base">
                Recent Customer Orders
              </h3>
              <p className="text-xs text-slate-500">Live feed of store orders and payment status</p>
            </div>
            <button
              onClick={() => setActiveTab('orders')}
              className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1"
            >
              View All Orders &amp; Dispatch
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 overflow-x-auto">
            {orders.slice(0, 5).map((ord) => (
              <div
                key={ord.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{ord.orderNumber}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ord.paymentStatus === 'Paid' || ord.paymentStatus === 'PAID'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {ord.paymentStatus} ({ord.paymentMethod.toUpperCase()})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ord.shippingStatus === 'Shipped'
                          ? 'bg-blue-100 text-blue-700'
                          : ord.shippingStatus === 'Delivered'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ord.shippingStatus}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    <strong>{ord.customer.fullName}</strong> ({ord.customer.phone}) •{' '}
                    {ord.customer.fullAddress}, {formatCityDistrict(ord.customer.district)}
                  </p>
                  <p className="text-slate-400 text-[11px]">
                    Items: {ord.items.map((i) => `${i.product.title} (x${i.quantity})`).join(', ')}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-sm font-bold font-display text-slate-900 block">
                    ৳ {ord.totalAmount.toLocaleString()} BDT
                  </span>
                  {ord.courierBooking ? (
                    <span className="text-[10px] font-mono text-emerald-600 block mt-0.5">
                      {ord.courierBooking.provider}: {ord.courierBooking.waybillId}
                    </span>
                  ) : (
                    <span className="text-[10px] text-amber-600 block mt-0.5">
                      Awaiting Courier Dispatch
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
