import React from 'react';
import {
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  ShieldAlert,
  PhoneCall,
  Download,
  RefreshCw,
  Filter,
  Clock,
  Truck,
  CheckCircle,
  XCircle,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  ShoppingBag,
  Package,
  MapPin,
  Building2,
  Image as ImageIcon,
  CheckCircle2,
  Copy,
  ExternalLink,
  Send,
  Printer,
  Edit2,
  Trash2,
  Loader2,
  ChevronLeft,
} from 'lucide-react';
import { setOrderSoundAlertEnabled, playNewOrderChime } from '../../utils/orderAlertSound';
import { parseColorOption } from '../../utils/productVariants';
import { formatCityDistrict } from '../../data/bangladeshAreas';
import type { Order, ShippingStatus, CourierApiConfig, AdminPermissions } from '../../types';

export interface AdminOrdersTabProps {
  hasPermission: (perm: keyof AdminPermissions | string) => boolean;
  isSuperAdmin: boolean;
  canViewBuyingPrice: boolean;
  canViewProfit: boolean;
  canManageOrders: boolean;
  orderSoundEnabled: boolean;
  setOrderSoundEnabled: (val: boolean) => void;
  showNotification: (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string, duration?: number) => void;
  showOrderCostProfit: boolean;
  setShowOrderCostProfit: React.Dispatch<React.SetStateAction<boolean>>;
  fetchBlockedIps: () => Promise<void>;
  setIsIpBlacklistModalOpen: (open: boolean) => void;
  blockedIpsCount: number;
  blockedIpSet: Set<string>;
  setPhoneActionError: (err: string | null) => void;
  setPhoneActionFeedback: (msg: string | null) => void;
  setIsPhoneBlacklistModalOpen: (open: boolean) => void;
  blockedPhonesCount: number;
  blockedPhoneSet: Set<string>;
  handleOpenExportModal: () => void;
  setExportScope: (scope: 'filter' | 'selected') => void;
  handleSyncAllCouriers: () => void;
  isSyncingCouriers: boolean;
  orderStatusFilter: 'all' | 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled';
  setOrderStatusFilter: (filter: 'all' | 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled') => void;
  orderSearch: string;
  setOrderSearch: (val: string) => void;
  orderPaymentFilter: 'all' | 'PAID' | 'DUE' | 'dbbl' | 'cod';
  setOrderPaymentFilter: (filter: 'all' | 'PAID' | 'DUE' | 'dbbl' | 'cod') => void;
  orderSortBy: 'newest' | 'oldest' | 'amount-desc' | 'amount-asc';
  setOrderSortBy: (sort: 'newest' | 'oldest' | 'amount-desc' | 'amount-asc') => void;
  totalOrdersCount: number;
  pendingOrdersCount: number;
  shippedOrdersCount: number;
  deliveredOrdersCount: number;
  cancelledOrdersCount: number;
  orderTotalCount: number;
  displayedOrders: Order[];
  selectedOrderIds: string[];
  setSelectedOrderIds: React.Dispatch<React.SetStateAction<string[]>>;
  bulkDispatchCourier: string;
  setBulkDispatchCourier: (val: string) => void;
  courierConfigs: CourierApiConfig[];
  isBulkDispatching: boolean;
  handleBulkCourierDispatch: () => void;
  bulkDispatchProgress: { done: number; total: number } | null;
  expandedOrderIds: Record<string, boolean>;
  setExpandedOrderIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  toggleOrderExpanded: (orderId: string) => void;
  rowSelectedCouriers: Record<string, string>;
  setRowSelectedCouriers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  updateOrderStatus: (orderId: string, status: ShippingStatus) => void;
  handleUnblockPhone: (phone: string) => void;
  handlePromptBlockPhone: (phone: string) => void;
  handleUnblockIp: (ip: string) => void;
  handlePromptBlockIp: (ip: string) => void;
  setPreviewSlipUrl: (url: string | null) => void;
  verifyAndMarkPaid: (orderId: string) => void;
  copyTrackingLink: (url: string, id: string) => void;
  copiedTrackingId: string | null;
  syncingOrderId: string | null;
  handleSyncSingleCourier: (orderId: string) => void;
  isBookingSteadfast: string | null;
  handleOneClickCourierBooking: (order: Order, courierCodeOrName?: string) => void;
  openCourierBookingModal: (order: Order, preferredCourier?: string) => void;
  steadfastNotice: { id: string; message: string; isError?: boolean } | null;
  handleSkipCourierStatusChange: (orderId: string, status: ShippingStatus) => void;
  handleOpenOrderInvoice: (order: Order) => void;
  openEditOrderModal: (order: Order) => void;
  handleDeleteOrder: (order: Order) => void;
  orderPage: number;
  setOrderPage: React.Dispatch<React.SetStateAction<number>>;
  orderPageSize: number;
  setOrderPageSize: React.Dispatch<React.SetStateAction<number>>;
  orderTotalPages: number;
  isOrdersLoading: boolean;
}

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  hasPermission,
  isSuperAdmin,
  canViewBuyingPrice,
  canViewProfit,
  canManageOrders,
  orderSoundEnabled,
  setOrderSoundEnabled,
  showNotification,
  showOrderCostProfit,
  setShowOrderCostProfit,
  fetchBlockedIps,
  setIsIpBlacklistModalOpen,
  blockedIpsCount,
  blockedIpSet,
  setPhoneActionError,
  setPhoneActionFeedback,
  setIsPhoneBlacklistModalOpen,
  blockedPhonesCount,
  blockedPhoneSet,
  handleOpenExportModal,
  setExportScope,
  handleSyncAllCouriers,
  isSyncingCouriers,
  orderStatusFilter,
  setOrderStatusFilter,
  orderSearch,
  setOrderSearch,
  orderPaymentFilter,
  setOrderPaymentFilter,
  orderSortBy,
  setOrderSortBy,
  totalOrdersCount,
  pendingOrdersCount,
  shippedOrdersCount,
  deliveredOrdersCount,
  cancelledOrdersCount,
  orderTotalCount,
  displayedOrders,
  selectedOrderIds,
  setSelectedOrderIds,
  bulkDispatchCourier,
  setBulkDispatchCourier,
  courierConfigs,
  isBulkDispatching,
  handleBulkCourierDispatch,
  bulkDispatchProgress,
  expandedOrderIds,
  setExpandedOrderIds,
  toggleOrderExpanded,
  rowSelectedCouriers,
  setRowSelectedCouriers,
  updateOrderStatus,
  handleUnblockPhone,
  handlePromptBlockPhone,
  handleUnblockIp,
  handlePromptBlockIp,
  setPreviewSlipUrl,
  verifyAndMarkPaid,
  copyTrackingLink,
  copiedTrackingId,
  syncingOrderId,
  handleSyncSingleCourier,
  isBookingSteadfast,
  handleOneClickCourierBooking,
  openCourierBookingModal,
  steadfastNotice,
  handleSkipCourierStatusChange,
  handleOpenOrderInvoice,
  openEditOrderModal,
  handleDeleteOrder,
  orderPage,
  setOrderPage,
  orderPageSize,
  setOrderPageSize,
  orderTotalPages,
  isOrdersLoading,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900">
            Order Management &amp; Courier API Integration
          </h2>
          <p className="text-xs text-slate-500">
            Dispatch packages via simulated Bangladeshi courier APIs (Steadfast / Pathao / RedX), sync parcel status in real time, or manage bookings manually.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="toggle-order-sound-alert-btn"
            onClick={() => {
              const next = !orderSoundEnabled;
              setOrderSoundEnabled(next);
              setOrderSoundAlertEnabled(next);
              if (next) {
                playNewOrderChime();
                showNotification(
                  'info',
                  'Order Sound Alert Enabled',
                  'You will hear a chime whenever a new order arrives.',
                  3000
                );
              }
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer border whitespace-nowrap shrink-0 ${
              orderSoundEnabled
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
            }`}
            title={
              orderSoundEnabled
                ? 'Sound alert active for new orders (click to mute)'
                : 'Sound alert muted (click to enable)'
            }
          >
            {orderSoundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{orderSoundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
          {(isSuperAdmin || canViewBuyingPrice || canViewProfit) && (
            <button
              type="button"
              id="admin-toggle-order-cost-profit-btn"
              onClick={() => setShowOrderCostProfit((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer border ${
                showOrderCostProfit
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500'
                  : 'bg-slate-800 hover:bg-slate-900 text-white border-slate-700'
              }`}
              title={showOrderCostProfit ? 'Hide Cost & Profit amounts' : 'Show Cost & Profit amounts'}
              aria-label={showOrderCostProfit ? 'Hide Cost & Profit amounts' : 'Show Cost & Profit amounts'}
            >
              {showOrderCostProfit ? (
                <EyeOff className="w-3.5 h-3.5 text-white" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>{showOrderCostProfit ? 'Hide Cost & Profit' : 'Show Cost & Profit'}</span>
            </button>
          )}
          <button
            type="button"
            id="admin-ip-blacklist-btn"
            onClick={() => {
              fetchBlockedIps();
              setIsIpBlacklistModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer border border-slate-700"
            title="Manage blocked customer IP addresses"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>IP Blacklist ({blockedIpsCount})</span>
          </button>
          <button
            type="button"
            id="admin-phone-blacklist-btn"
            onClick={() => {
              setPhoneActionError(null);
              setPhoneActionFeedback(null);
              setIsPhoneBlacklistModalOpen(true);
            }}
            disabled={!canManageOrders}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer border border-slate-700"
            title="Manage blocked customer phone numbers"
          >
            <PhoneCall className="w-3.5 h-3.5 text-rose-400" />
            <span>Phone Blacklist ({blockedPhonesCount})</span>
          </button>
          <button
            type="button"
            id="admin-export-orders-btn"
            onClick={handleOpenExportModal}
            disabled={!hasPermission('canManageOrders')}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer"
            title="Export orders as CSV for spreadsheets and accounting"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Orders</span>
          </button>
          <button
            type="button"
            id="sync-all-courier-btn"
            onClick={handleSyncAllCouriers}
            disabled={isSyncingCouriers || !hasPermission('canManageOrders')}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer"
            title="Query courier APIs to update all dispatched parcel statuses automatically"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCouriers ? 'animate-spin' : ''}`} />
            <span>{isSyncingCouriers ? 'Syncing Parcels...' : 'Sync Courier Statuses'}</span>
          </button>
        </div>
      </div>

      {/* Order Status & Entity Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Specific Status Options (Pending, Shipped, Delivered, Cancelled) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              Status Filter:
            </span>
            <button
              type="button"
              id="filter-order-status-all"
              onClick={() => setOrderStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                orderStatusFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <span>All Orders</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono">
                {totalOrdersCount}
              </span>
            </button>
            <button
              type="button"
              id="filter-order-status-pending"
              onClick={() => setOrderStatusFilter('Pending')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                orderStatusFilter === 'Pending'
                  ? 'bg-amber-500 text-white shadow-xs ring-2 ring-amber-300'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/70'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/30 text-[10px] font-mono">
                {pendingOrdersCount}
              </span>
            </button>
            <button
              type="button"
              id="filter-order-status-shipped"
              onClick={() => setOrderStatusFilter('Shipped')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                orderStatusFilter === 'Shipped'
                  ? 'bg-sky-600 text-white shadow-xs ring-2 ring-sky-300'
                  : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/70'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Shipped</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/30 text-[10px] font-mono">
                {shippedOrdersCount}
              </span>
            </button>
            <button
              type="button"
              id="filter-order-status-delivered"
              onClick={() => setOrderStatusFilter('Delivered')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                orderStatusFilter === 'Delivered'
                  ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70'
              }`}
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Delivered</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/30 text-[10px] font-mono">
                {deliveredOrdersCount}
              </span>
            </button>
            <button
              type="button"
              id="filter-order-status-cancelled"
              onClick={() => setOrderStatusFilter('Cancelled')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                orderStatusFilter === 'Cancelled'
                  ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-300'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200/70'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancelled</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/30 text-[10px] font-mono">
                {cancelledOrdersCount}
              </span>
            </button>
          </div>

          {/* Search, Payment Filter & Sort */}
          <div className="flex items-center gap-2 flex-1 max-w-xl flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                id="orders-search-input"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, customer, phone, waybill..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-slate-900 transition-all"
              />
              {orderSearch && (
                <button
                  type="button"
                  onClick={() => setOrderSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              id="orders-payment-filter"
              value={orderPaymentFilter}
              onChange={(e) => setOrderPaymentFilter(e.target.value as any)}
              className="py-1.5 px-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold focus:outline-hidden focus:ring-2 focus:ring-slate-900 cursor-pointer"
            >
              <option value="all">All Payments</option>
              <option value="PAID">Paid / Verified</option>
              <option value="DUE">Due / Pending</option>
              <option value="dbbl">DBBL / NexusPay</option>
              <option value="cod">Cash On Delivery</option>
            </select>

            <select
              id="orders-sort-select"
              value={orderSortBy}
              onChange={(e) => setOrderSortBy(e.target.value as any)}
              className="py-1.5 px-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold focus:outline-hidden focus:ring-2 focus:ring-slate-900 cursor-pointer"
              title="Sort orders"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount-desc">Amount: High to Low</option>
              <option value="amount-asc">Amount: Low to High</option>
            </select>
          </div>
        </div>

        {/* Active Filter Status Indicator & Counter */}
        {(orderStatusFilter !== 'all' || orderPaymentFilter !== 'all' || orderSearch.trim()) && (
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs text-slate-700 animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="font-medium">
                Filter Active: Displaying{' '}
                <strong className="font-bold text-slate-900">
                  {orderStatusFilter !== 'all' ? orderStatusFilter : 'matching'}
                </strong>{' '}
                orders ({orderTotalCount} matching, {displayedOrders.length} on this page) —{' '}
                <span className="text-slate-500">
                  {Math.max(0, totalOrdersCount - orderTotalCount)} orders hidden
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('all');
                setOrderPaymentFilter('all');
                setOrderSearch('');
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Clear Filter / Show All ({totalOrdersCount})
            </button>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Compact Table Utility Bar */}
        <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-slate-600 font-medium tabular-nums">
              <strong className="font-bold text-slate-900">{displayedOrders.length}</strong>{' '}
              {displayedOrders.length === 1 ? 'order' : 'orders'} on this page
            </span>
            {selectedOrderIds.length > 0 && (
              <div className="flex items-center gap-2 pl-3 border-l border-slate-200 flex-wrap">
                <span className="font-bold text-emerald-700 tabular-nums">
                  {selectedOrderIds.length} selected
                </span>
                <div className="flex items-center gap-1.5">
                  <select
                    id="bulk-courier-select"
                    aria-label="Select courier for bulk dispatch"
                    value={
                      bulkDispatchCourier ||
                      courierConfigs.find((c) => c.isActive)?.code ||
                      courierConfigs[0]?.code ||
                      'Steadfast'
                    }
                    onChange={(e) => setBulkDispatchCourier(e.target.value)}
                    disabled={isBulkDispatching}
                    className="py-1 px-2 rounded-md border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    {(courierConfigs.length > 0
                      ? courierConfigs
                      : [
                          { id: 'steadfast', code: 'Steadfast', name: 'Steadfast Courier' },
                          { id: 'pathao', code: 'Pathao', name: 'Pathao Courier' },
                          { id: 'redx', code: 'RedX', name: 'RedX Logistics' },
                        ]
                    ).map((c) => (
                      <option key={c.id || c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    id="bulk-courier-dispatch-btn"
                    disabled={isBulkDispatching || !hasPermission('canManageOrders')}
                    onClick={handleBulkCourierDispatch}
                    className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isBulkDispatching ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>
                          Dispatching{' '}
                          {bulkDispatchProgress
                            ? `${bulkDispatchProgress.done}/${bulkDispatchProgress.total}`
                            : '...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Truck className="w-3 h-3 text-emerald-400" />
                        <span>Bulk Dispatch</span>
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExportScope('selected');
                    handleOpenExportModal();
                  }}
                  className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Export Selected
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderIds([])}
                  disabled={isBulkDispatching}
                  className="text-[11px] text-slate-500 hover:text-slate-800 font-medium underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {displayedOrders.length > 0 && (
            <button
              type="button"
              id="toggle-expand-all-orders-btn"
              onClick={() => {
                const allExpanded = displayedOrders.every((o) => Boolean(expandedOrderIds[o.id]));
                if (allExpanded) {
                  setExpandedOrderIds({});
                } else {
                  const next: Record<string, boolean> = {};
                  displayedOrders.forEach((o) => {
                    next[o.id] = true;
                  });
                  setExpandedOrderIds(next);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 ${
                  displayedOrders.every((o) => Boolean(expandedOrderIds[o.id])) ? 'rotate-180' : ''
                }`}
              />
              <span>
                {displayedOrders.every((o) => Boolean(expandedOrderIds[o.id]))
                  ? 'Collapse All'
                  : 'Expand All Details'}
              </span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 font-semibold text-[11px] border-b border-slate-200">
                <th className="py-2.5 pl-3 pr-2 w-16">
                  <div className="flex items-center gap-2">
                    <span className="w-6" aria-hidden="true" />
                    <input
                      type="checkbox"
                      id="select-all-orders-checkbox"
                      aria-label="Select all orders on this page"
                      checked={
                        displayedOrders.length > 0 &&
                        displayedOrders.every((o) => selectedOrderIds.includes(o.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          const newIds = Array.from(
                            new Set([...selectedOrderIds, ...displayedOrders.map((o) => o.id)])
                          );
                          setSelectedOrderIds(newIds);
                        } else {
                          const pageIds = new Set(displayedOrders.map((o) => o.id));
                          setSelectedOrderIds(selectedOrderIds.filter((id) => !pageIds.has(id)));
                        }
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </div>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Order</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Customer</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Ordered Item</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Total &amp; Payment</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Courier</th>
                <th className="py-2.5 pr-3.5 pl-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {totalOrdersCount === 0 && displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <ShoppingBag className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No customer orders placed yet.
                  </td>
                </tr>
              ) : displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    <Filter className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                    <p className="font-bold text-sm text-slate-800">
                      No {orderStatusFilter !== 'all' ? `"${orderStatusFilter}"` : ''} orders match your current filter.
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      All other orders ({totalOrdersCount} total) are currently hidden by this filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderStatusFilter('all');
                        setOrderPaymentFilter('all');
                        setOrderSearch('');
                      }}
                      className="mt-3 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Show All Orders ({totalOrdersCount})
                    </button>
                  </td>
                </tr>
              ) : (
                displayedOrders.map((ord) => {
                  const isPaid = ord.paymentStatus === 'Paid' || ord.paymentStatus === 'PAID';
                  const isDbbl = ord.paymentMethod === 'dbbl';
                  const isSelected = selectedOrderIds.includes(ord.id);
                  const isExpanded = Boolean(expandedOrderIds[ord.id]);
                  const firstItem = ord.items[0];
                  const totalUnits = ord.items.reduce(
                    (sum, it) => sum + (Number(it.quantity) || 1),
                    0
                  );
                  const cleanPhone = (ord.customer.phone || '').replace(/\D/g, '');
                  const isPhoneBlocked =
                    blockedPhoneSet.has(cleanPhone) ||
                    (cleanPhone.length >= 11 && blockedPhoneSet.has(cleanPhone.slice(-11)));
                  const activeDefaultCourier =
                    rowSelectedCouriers[ord.id] ||
                    courierConfigs.find((c) => c.isActive)?.code ||
                    courierConfigs[0]?.code ||
                    'Steadfast';
                  const resolvedCourierName = (
                    courierConfigs.find(
                      (c) =>
                        c.code.toLowerCase() === activeDefaultCourier.toLowerCase() ||
                        c.name.toLowerCase() === activeDefaultCourier.toLowerCase()
                    )?.name || activeDefaultCourier
                  ).replace(/ Courier| Logistics| Express/gi, '');

                  return (
                    <React.Fragment key={ord.id}>
                      <tr
                        className={`transition-colors ${
                          isExpanded
                            ? 'bg-slate-50/90'
                            : isSelected
                            ? 'bg-emerald-50/60 hover:bg-emerald-50'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        {/* Expand Arrow + Checkbox */}
                        <td className="py-2.5 pl-3 pr-2 align-middle">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              id={`expand-order-btn-${ord.id}`}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Collapse details for ${ord.orderNumber}`
                                  : `Expand details for ${ord.orderNumber}`
                              }
                              onClick={() => toggleOrderExpanded(ord.id)}
                              className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                isExpanded
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                              }`}
                              title={isExpanded ? 'Hide order details' : 'View full order details'}
                            >
                              <ChevronRight
                                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                  isExpanded ? 'rotate-90' : ''
                                }`}
                              />
                            </button>
                            <input
                              type="checkbox"
                              id={`select-order-${ord.id}`}
                              aria-label={`Select order ${ord.orderNumber}`}
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedOrderIds((prev) => [...prev, ord.id]);
                                } else {
                                  setSelectedOrderIds((prev) =>
                                    prev.filter((id) => id !== ord.id)
                                  );
                                }
                              }}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          </div>
                        </td>

                        {/* Order # & Compact Timestamp */}
                        <td
                          className="py-2.5 px-3 align-middle cursor-pointer"
                          onClick={() => toggleOrderExpanded(ord.id)}
                        >
                          <span className="font-mono font-bold text-slate-900 text-xs block whitespace-nowrap tabular-nums">
                            {ord.orderNumber}
                          </span>
                          <span className="text-[10px] text-slate-400 block whitespace-nowrap tabular-nums">
                            {new Date(ord.createdAt).toLocaleDateString('en-GB', {
                              day: 'numeric',
                              month: 'short',
                            })}{' '}
                            ·{' '}
                            {new Date(ord.createdAt).toLocaleTimeString('en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </td>

                        {/* Customer Name, Phone & Repeat/Risk Signal */}
                        <td
                          className="py-2.5 px-3 align-middle cursor-pointer max-w-[220px]"
                          onClick={() => toggleOrderExpanded(ord.id)}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">
                              {ord.customer.fullName}
                            </span>
                            {isPhoneBlocked && (
                              <span className="text-[10px] font-bold text-rose-600 shrink-0">
                                (Blocked)
                              </span>
                            )}
                            {ord.customerOrderStats &&
                              (() => {
                                const st = ord.customerOrderStats!;
                                const isHighRisk =
                                  st.cancelledCount >= 2 ||
                                  (st.cancelledCount >= 1 &&
                                    st.cancelledCount >= st.deliveredCount &&
                                    st.totalOrders >= 2);
                                const isRepeat =
                                  !isHighRisk &&
                                  (st.deliveredCount >= 1 ||
                                    (st.totalOrders >= 2 && st.cancelledCount === 0));
                                if (isHighRisk) {
                                  return (
                                    <span
                                      className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0 tabular-nums"
                                      title={`Fake-Order Risk: ${st.cancelledCount} cancelled out of ${st.totalOrders} order(s)`}
                                    >
                                      Risk {st.cancelledCount}✗
                                    </span>
                                  );
                                }
                                if (isRepeat) {
                                  return (
                                    <span
                                      className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0 tabular-nums"
                                      title={`Repeat Customer: ${st.totalOrders} total orders (${st.deliveredCount} delivered)`}
                                    >
                                      Repeat{' '}
                                      {st.deliveredCount > 0
                                        ? `${st.deliveredCount}✓`
                                        : `${st.totalOrders}×`}
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] min-w-0 mt-0.5">
                            <a
                              href={`tel:${ord.customer.phone.replace(/[^0-9+]/g, '')}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-rose-600 hover:underline font-mono font-semibold whitespace-nowrap tabular-nums shrink-0"
                            >
                              {ord.customer.phone}
                            </a>
                            {ord.customer.district && (
                              <>
                                <span className="text-slate-300 shrink-0" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[10px] text-slate-500 truncate">
                                  {formatCityDistrict(ord.customer.district)}
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Ordered Product Summary */}
                        <td
                          className="py-2.5 px-3 align-middle cursor-pointer max-w-[240px]"
                          onClick={() => toggleOrderExpanded(ord.id)}
                        >
                          {firstItem ? (
                            <div className="flex items-center gap-2 min-w-0">
                              {firstItem.product?.imageUrl || firstItem.product?.images?.[0] ? (
                                <img
                                  src={
                                    firstItem.product.imageUrl || firstItem.product.images?.[0]
                                  }
                                  alt={firstItem.product.title}
                                  referrerPolicy="no-referrer"
                                  className="w-7 h-7 rounded-md object-cover border border-slate-200 bg-slate-100 shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-md border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                                  <Package className="w-3.5 h-3.5 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-medium text-slate-800 truncate">
                                    {firstItem.product?.title || 'Product'}
                                  </span>
                                  <span className="font-mono font-bold text-slate-900 shrink-0 tabular-nums">
                                    ×{firstItem.quantity}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {ord.items.length > 1
                                    ? `+${ord.items.length - 1} more item${
                                        ord.items.length - 1 > 1 ? 's' : ''
                                      } (${totalUnits} total)`
                                    : [
                                        firstItem.selectedSize
                                          ? `Size: ${firstItem.selectedSize}`
                                          : null,
                                        firstItem.selectedColor
                                          ? parseColorOption(firstItem.selectedColor).name
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ') || 'Click arrow for details'}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">No items</span>
                          )}
                        </td>

                        {/* Total & Compact Payment Status */}
                        <td
                          className="py-2.5 px-3 align-middle cursor-pointer whitespace-nowrap"
                          onClick={() => toggleOrderExpanded(ord.id)}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-bold font-display text-slate-900 text-[13px] tabular-nums">
                              ৳{ord.totalAmount.toLocaleString()}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wide ${
                                isPaid
                                  ? 'text-emerald-700'
                                  : ord.paymentStatus === 'UNVERIFIED'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 tabular-nums">
                            <span className="font-medium text-slate-600">
                              {isDbbl ? 'DBBL' : 'COD'}
                            </span>
                            {ord.advancePayment != null && Number(ord.advancePayment) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 font-medium">
                                  Adv ৳{Number(ord.advancePayment).toLocaleString()}
                                </span>
                              </>
                            )}
                            {!isPaid && isDbbl && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 font-semibold">Verify</span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Shipping Status */}
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          <select
                            value={ord.shippingStatus}
                            onChange={(e) =>
                              updateOrderStatus(ord.id, e.target.value as ShippingStatus)
                            }
                            aria-label={`Shipping status for ${ord.orderNumber}`}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                              ord.shippingStatus === 'Shipped'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : ord.shippingStatus === 'Delivered'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : ord.shippingStatus === 'Processing'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : ord.shippingStatus === 'Cancelled'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>

                        {/* Compact Courier Status / 1-Click Dispatch */}
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          {ord.courierBooking ? (
                            <div className="flex items-center gap-1.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-800">
                                  <span>{ord.courierBooking.provider}</span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold ${
                                      (ord.courierStatus || ord.shippingStatus) === 'Delivered'
                                        ? 'text-emerald-700'
                                        : (ord.courierStatus || ord.shippingStatus) === 'Cancelled'
                                        ? 'text-rose-600'
                                        : 'text-sky-700'
                                    }`}
                                  >
                                    {ord.courierStatus || ord.shippingStatus}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 tabular-nums">
                                  <span>{ord.courierBooking.waybillId}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyTrackingLink(
                                        ord.courierBooking!.trackingUrl,
                                        ord.courierBooking!.waybillId
                                      )
                                    }
                                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    title="Copy Tracking ID"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      syncingOrderId === ord.id ||
                                      !hasPermission('canManageOrders')
                                    }
                                    onClick={() => handleSyncSingleCourier(ord.id)}
                                    className="text-slate-400 hover:text-slate-800 disabled:opacity-40 cursor-pointer"
                                    title="Sync status from courier API"
                                  >
                                    <RefreshCw
                                      className={`w-3 h-3 ${
                                        syncingOrderId === ord.id
                                          ? 'animate-spin text-purple-700'
                                          : ''
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : ord.shippingStatus === 'Pending' ? (
                            <button
                              id={`send-steadfast-btn-${ord.id}`}
                              type="button"
                              disabled={
                                isBookingSteadfast === ord.id ||
                                !hasPermission('canManageOrders')
                              }
                              onClick={() =>
                                handleOneClickCourierBooking(ord, rowSelectedCouriers[ord.id])
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-[11px] inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              title={`1-Click Dispatch to ${resolvedCourierName}`}
                            >
                              {isBookingSteadfast === ord.id ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Booking...</span>
                                </>
                              ) : (
                                <>
                                  <Truck className="w-3 h-3" />
                                  <span>Send to {resolvedCourierName}</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!hasPermission('canManageOrders')}
                              onClick={() =>
                                openCourierBookingModal(ord, rowSelectedCouriers[ord.id])
                              }
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold text-[10px] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              title="Book courier parcel"
                            >
                              <Send className="w-3 h-3 text-sky-600" />
                              <span>Book Parcel</span>
                            </button>
                          )}
                        </td>

                        {/* Quick Actions */}
                        <td className="py-2.5 pr-3.5 pl-3 align-middle text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              id={`invoice-order-btn-${ord.id}`}
                              onClick={() => handleOpenOrderInvoice(ord)}
                              className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 hover:text-indigo-900 transition-colors cursor-pointer"
                              title="Download / Print Invoice"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              id={`edit-order-btn-${ord.id}`}
                              disabled={!hasPermission('canManageOrders')}
                              onClick={() => openEditOrderModal(ord)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                              title={
                                hasPermission('canManageOrders')
                                  ? 'Edit Order Details'
                                  : 'Permission required'
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              id={`delete-order-btn-${ord.id}`}
                              disabled={!hasPermission('canManageOrders')}
                              onClick={() => handleDeleteOrder(ord)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-600 hover:text-rose-800 transition-colors cursor-pointer"
                              title={
                                hasPermission('canManageOrders')
                                  ? 'Delete Order (Restores Stock)'
                                  : 'Permission required'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Full Order Details Panel */}
                      {isExpanded && (
                        <tr id={`order-details-row-${ord.id}`} className="bg-slate-50/75">
                          <td colSpan={8} className="px-4 py-4 border-t border-slate-200/80">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                              {/* Panel 1: Customer, Address & Fraud Protection */}
                              <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/90 p-3.5 space-y-3">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                  <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    Customer &amp; Delivery
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    {ord.customer.deliveryZone === 'inside_dhaka'
                                      ? 'Inside Dhaka'
                                      : 'Outside Dhaka'}
                                  </span>
                                </div>

                                <div className="space-y-2 text-xs">
                                  <div>
                                    <p className="font-bold text-slate-900">
                                      {ord.customer.fullName}
                                    </p>
                                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                                      <a
                                        href={`tel:${ord.customer.phone.replace(/[^0-9+]/g, '')}`}
                                        className="text-rose-600 hover:underline font-mono text-[11px] font-semibold tabular-nums"
                                      >
                                        {ord.customer.phone}
                                      </a>
                                      {isPhoneBlocked ? (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                          Blocked
                                          {canManageOrders && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleUnblockPhone(ord.customer.phone)
                                              }
                                              className="hover:underline ml-0.5 text-rose-800 cursor-pointer"
                                            >
                                              (Unblock)
                                            </button>
                                          )}
                                        </span>
                                      ) : canManageOrders ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handlePromptBlockPhone(ord.customer.phone)
                                          }
                                          className="text-[10px] text-rose-600 hover:text-rose-800 font-semibold hover:underline cursor-pointer"
                                        >
                                          Block Phone
                                        </button>
                                      ) : null}
                                    </div>
                                  </div>

                                  <p className="text-slate-600 text-[11px] leading-relaxed">
                                    {ord.customer.fullAddress},{' '}
                                    <span className="font-semibold text-slate-800">
                                      {formatCityDistrict(ord.customer.district)}
                                    </span>
                                  </p>

                                  {ord.customer.notes && (
                                    <p className="text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/70">
                                      <span className="font-semibold text-slate-700">Note:</span>{' '}
                                      {ord.customer.notes}
                                    </p>
                                  )}

                                  {ord.customerOrderStats && (
                                    <div className="flex items-center gap-2 flex-wrap text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/70 tabular-nums">
                                      <span className="font-semibold text-slate-700">
                                        Customer History:
                                      </span>
                                      <span className="text-slate-600">
                                        {ord.customerOrderStats.totalOrders} total
                                      </span>
                                      <span className="text-emerald-700 font-semibold">
                                        {ord.customerOrderStats.deliveredCount} delivered
                                      </span>
                                      {ord.customerOrderStats.cancelledCount > 0 && (
                                        <span className="text-rose-700 font-semibold">
                                          {ord.customerOrderStats.cancelledCount} cancelled
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {ord.ipAddress && (
                                    <div className="pt-1 flex items-center gap-2 flex-wrap">
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] border border-slate-200 tabular-nums"
                                        title="Customer IP captured from Cloudflare CF-Connecting-IP"
                                      >
                                        <ShieldAlert className="w-2.5 h-2.5 text-slate-400" />
                                        {ord.ipAddress}
                                      </span>
                                      {blockedIpSet.has(ord.ipAddress) ? (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                          IP Blocked
                                          <button
                                            type="button"
                                            onClick={() => handleUnblockIp(ord.ipAddress!)}
                                            className="hover:underline ml-0.5 text-rose-800 cursor-pointer"
                                          >
                                            (Unblock)
                                          </button>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handlePromptBlockIp(ord.ipAddress!)}
                                          className="text-[10px] text-rose-600 hover:text-rose-800 font-semibold hover:underline cursor-pointer"
                                        >
                                          Block IP
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Panel 2: Full Items List, Cost/Profit & Payment Verification */}
                              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 p-3.5 space-y-3">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                  <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                                    <ShoppingBag className="w-3.5 h-3.5 text-slate-400" />
                                    Items &amp; Payment Summary
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                    {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
                                  </span>
                                </div>

                                {/* Line Items */}
                                <div className="divide-y divide-slate-100">
                                  {ord.items.map((it, idx) => {
                                    const unitPrice = Number(
                                      it.sellingPriceSnapshot ?? it.product?.price ?? 0
                                    );
                                    const canViewBuying =
                                      isSuperAdmin ||
                                      hasPermission('product.view_buying_price');
                                    const canViewProf =
                                      isSuperAdmin || hasPermission('product.view_profit');
                                    const hasCost =
                                      canViewBuying && it.buyingPriceSnapshot !== undefined;
                                    const profitVal =
                                      it.productGrossProfit != null
                                        ? it.productGrossProfit
                                        : it.buyingPriceSnapshot !== undefined
                                        ? (unitPrice - it.buyingPriceSnapshot) * it.quantity
                                        : undefined;
                                    const hasProfit = canViewProf && profitVal !== undefined;
                                    const isLoss = (profitVal || 0) < 0;

                                    return (
                                      <div
                                        key={idx}
                                        className="py-1.5 first:pt-0 last:pb-0 text-[11px]"
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="flex items-start gap-2 min-w-0">
                                            {it.product?.imageUrl ||
                                            it.product?.images?.[0] ? (
                                              <img
                                                src={
                                                  it.product.imageUrl ||
                                                  it.product.images?.[0]
                                                }
                                                alt={it.product.title}
                                                referrerPolicy="no-referrer"
                                                className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0"
                                              />
                                            ) : (
                                              <div className="w-8 h-8 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                                                <Package className="w-3.5 h-3.5 text-slate-400" />
                                              </div>
                                            )}
                                            <div className="min-w-0">
                                              <p className="font-semibold text-slate-800 truncate">
                                                {it.product?.title}
                                              </p>
                                              {(it.selectedSize || it.selectedColor) && (
                                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px] text-slate-500">
                                                  {it.selectedSize && (
                                                    <span>Size: {it.selectedSize}</span>
                                                  )}
                                                  {it.selectedSize && it.selectedColor && (
                                                    <span aria-hidden="true">·</span>
                                                  )}
                                                  {it.selectedColor &&
                                                    (() => {
                                                      const parsed = parseColorOption(
                                                        it.selectedColor
                                                      );
                                                      return (
                                                        <span className="inline-flex items-center gap-1">
                                                          <span
                                                            className={`w-2 h-2 rounded-full border shrink-0 ${
                                                              parsed.isLight
                                                                ? 'border-slate-300'
                                                                : 'border-black/20'
                                                            }`}
                                                            style={{
                                                              backgroundColor: parsed.hex,
                                                            }}
                                                          />
                                                          <span>{parsed.name}</span>
                                                        </span>
                                                      );
                                                    })()}
                                                </div>
                                              )}
                                              {(hasCost || hasProfit) && (
                                                <div
                                                  className={`flex items-center gap-1.5 mt-0.5 text-[10px] font-mono tabular-nums ${
                                                    !showOrderCostProfit
                                                      ? 'text-slate-400'
                                                      : isLoss
                                                      ? 'text-rose-600'
                                                      : 'text-emerald-700'
                                                  }`}
                                                >
                                                  {hasCost && (
                                                    <span>
                                                      Cost:{' '}
                                                      {showOrderCostProfit
                                                        ? `৳${it.buyingPriceSnapshot}`
                                                        : '••••'}
                                                    </span>
                                                  )}
                                                  {hasCost && hasProfit && (
                                                    <span aria-hidden="true">·</span>
                                                  )}
                                                  {hasProfit && (
                                                    <span>
                                                      {!showOrderCostProfit
                                                        ? 'Profit: ••••'
                                                        : isLoss
                                                        ? `Loss: -৳${Math.abs(profitVal!)}`
                                                        : `Profit: ৳${profitVal}`}
                                                    </span>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                          <div className="text-right shrink-0 tabular-nums font-mono">
                                            <span className="font-bold text-slate-900">
                                              ৳{(unitPrice * it.quantity).toLocaleString()}
                                            </span>
                                            <span className="block text-[10px] text-slate-400">
                                              {it.quantity} × ৳{unitPrice.toLocaleString()}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Pricing Totals + Advance/Due */}
                                <div className="pt-2 border-t border-slate-100 text-[11px] space-y-1 tabular-nums">
                                  <div className="flex justify-between text-slate-500">
                                    <span>
                                      Subtotal + Delivery (৳{(ord.deliveryFee || 0).toLocaleString()})
                                    </span>
                                    <span className="font-mono font-semibold text-slate-800">
                                      ৳
                                      {(
                                        (ord.subtotal ??
                                          Math.max(0, ord.totalAmount - (ord.deliveryFee || 0))) +
                                        (ord.deliveryFee || 0)
                                      ).toLocaleString()}
                                    </span>
                                  </div>
                                  {ord.discountAmount != null && Number(ord.discountAmount) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                      <span>
                                        Discount {ord.couponCode ? `(${ord.couponCode})` : ''}
                                      </span>
                                      <span className="font-mono font-semibold">
                                        -৳{Number(ord.discountAmount).toLocaleString()}
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex justify-between text-slate-900 font-bold text-xs">
                                    <span>
                                      Order Total ({isDbbl ? 'DBBL / NexusPay' : 'Cash on Delivery'})
                                    </span>
                                    <span className="font-mono">
                                      ৳{ord.totalAmount.toLocaleString()}
                                    </span>
                                  </div>

                                  {ord.advancePayment != null && Number(ord.advancePayment) > 0 && (
                                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-blue-50/70 border border-blue-100 text-[11px] font-mono">
                                      <span className="text-blue-800">
                                        Advance:{' '}
                                        <strong>
                                          ৳{Number(ord.advancePayment).toLocaleString()}
                                        </strong>
                                      </span>
                                      <span className="text-emerald-700 font-bold">
                                        Due (COD): ৳
                                        {(
                                          ord.customerDue ??
                                          Math.max(
                                            0,
                                            Math.round(
                                              ((Number(ord.totalAmount) || 0) -
                                                (Number(ord.advancePayment) || 0)) *
                                                100
                                            ) / 100
                                          )
                                        ).toLocaleString()}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {/* Order-level Cost & Profit Toggle */}
                                {((canViewProfit && ord.totalGrossProfit !== undefined) ||
                                  (canViewBuyingPrice && ord.totalCost !== undefined)) && (
                                  <div
                                    className={`px-2.5 py-1.5 border rounded-lg flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
                                      !showOrderCostProfit
                                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                                        : (ord.totalGrossProfit ?? 0) < 0
                                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => setShowOrderCostProfit((prev) => !prev)}
                                        className="p-0.5 rounded hover:bg-black/5 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
                                        title={
                                          showOrderCostProfit
                                            ? 'Hide Cost & Profit'
                                            : 'Show Cost & Profit'
                                        }
                                      >
                                        {showOrderCostProfit ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      {canViewBuyingPrice && ord.totalCost !== undefined ? (
                                        <span>
                                          Cost:{' '}
                                          {showOrderCostProfit
                                            ? `৳${(ord.totalCost || 0).toLocaleString()}`
                                            : '••••'}
                                        </span>
                                      ) : (
                                        <span className="text-slate-500 font-sans text-[10px] font-semibold">
                                          Net Result
                                        </span>
                                      )}
                                    </div>
                                    {canViewProfit && ord.totalGrossProfit !== undefined && (
                                      <span className="font-bold shrink-0">
                                        {!showOrderCostProfit
                                          ? 'Profit: ••••'
                                          : ord.totalGrossProfit < 0
                                          ? `Loss: -৳${Math.abs(ord.totalGrossProfit).toLocaleString()}`
                                          : `Profit: ৳${ord.totalGrossProfit.toLocaleString()}`}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* DBBL Transfer Info + Verify Button */}
                                {isDbbl && (
                                  <div className="p-2.5 bg-blue-50/70 border border-blue-100 rounded-xl space-y-1 text-[11px] text-slate-700">
                                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                                      <span>Direct DBBL Transfer</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-500">TrxID: </span>
                                      <strong className="font-mono font-bold text-slate-900">
                                        {ord.transactionId ||
                                          ord.dbblDetails?.transactionId ||
                                          'None'}
                                      </strong>
                                    </div>
                                    {ord.dbblDetails?.senderBank && (
                                      <div>
                                        <span className="text-slate-500">From Bank: </span>
                                        <span className="font-medium text-slate-800">
                                          {ord.dbblDetails.senderBank}
                                        </span>
                                      </div>
                                    )}
                                    {ord.dbblDetails?.senderAccountOrPhone && (
                                      <div>
                                        <span className="text-slate-500">
                                          Sender A/C or Phone:{' '}
                                        </span>
                                        <strong className="font-mono text-slate-800">
                                          {ord.dbblDetails.senderAccountOrPhone}
                                        </strong>
                                      </div>
                                    )}
                                    {ord.dbblDetails?.depositSlipUrl && (
                                      <div className="pt-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewSlipUrl(ord.dbblDetails!.depositSlipUrl!)
                                          }
                                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-white px-2.5 py-1 rounded-lg border border-blue-200 cursor-pointer"
                                        >
                                          <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
                                          View Deposit Screenshot
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {!isPaid && (
                                  <button
                                    type="button"
                                    onClick={() => verifyAndMarkPaid(ord.id)}
                                    className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                    title="Verify payment and mark order as PAID"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Verify &amp; Mark PAID
                                  </button>
                                )}
                              </div>

                              {/* Panel 3: Courier Logistics & Order Controls */}
                              <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/90 p-3.5 space-y-3 flex flex-col justify-between">
                                <div className="space-y-2.5">
                                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                                      <Truck className="w-3.5 h-3.5 text-slate-400" />
                                      Courier Logistics
                                    </span>
                                  </div>

                                  {ord.courierBooking ? (
                                    <div className="space-y-2 text-[11px]">
                                      <div className="flex items-center justify-between">
                                        <span className="font-bold text-slate-800">
                                          {ord.courierBooking.provider}
                                        </span>
                                        <span
                                          className={`text-[10px] font-bold uppercase ${
                                            (ord.courierStatus || ord.shippingStatus) ===
                                            'Delivered'
                                              ? 'text-emerald-700'
                                              : (ord.courierStatus || ord.shippingStatus) ===
                                                'Cancelled'
                                              ? 'text-rose-700'
                                              : 'text-sky-700'
                                          }`}
                                        >
                                          {ord.courierStatus || ord.shippingStatus}
                                        </span>
                                      </div>
                                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 font-mono text-slate-800 font-semibold text-[11px] tabular-nums">
                                        {ord.courierBooking.waybillId}
                                      </div>
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              copyTrackingLink(
                                                ord.courierBooking!.trackingUrl,
                                                ord.courierBooking!.waybillId
                                              )
                                            }
                                            className="text-rose-600 hover:text-rose-700 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Copy className="w-3 h-3" />
                                            <span>
                                              {copiedTrackingId === ord.courierBooking.waybillId
                                                ? 'Copied!'
                                                : 'Copy'}
                                            </span>
                                          </button>
                                          <a
                                            href={
                                              ord.courierBooking.trackingUrl ||
                                              `https://steadfast.com.bd/t/${ord.courierBooking.waybillId}`
                                            }
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-slate-500 hover:text-slate-800 inline-flex items-center gap-0.5 text-[11px]"
                                            title="Open live tracking page"
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                            <span>Track</span>
                                          </a>
                                        </div>
                                        <button
                                          type="button"
                                          disabled={
                                            syncingOrderId === ord.id ||
                                            !hasPermission('canManageOrders')
                                          }
                                          onClick={() => handleSyncSingleCourier(ord.id)}
                                          className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                        >
                                          <RefreshCw
                                            className={`w-3 h-3 ${
                                              syncingOrderId === ord.id
                                                ? 'animate-spin text-purple-700'
                                                : ''
                                            }`}
                                          />
                                          <span>Sync</span>
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="space-y-2">
                                      <div className="flex items-center gap-1.5">
                                        <select
                                          id={`courier-select-${ord.id}`}
                                          value={activeDefaultCourier}
                                          onChange={(e) =>
                                            setRowSelectedCouriers((prev) => ({
                                              ...prev,
                                              [ord.id]: e.target.value,
                                            }))
                                          }
                                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                                          title="Select courier service"
                                        >
                                          {courierConfigs.map((c) => (
                                            <option key={c.id || c.code} value={c.code || c.name}>
                                              {c.name} {c.isActive ? '' : '(Inactive)'}
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      {ord.shippingStatus === 'Pending' && (
                                        <button
                                          type="button"
                                          disabled={
                                            isBookingSteadfast === ord.id ||
                                            !hasPermission('canManageOrders')
                                          }
                                          onClick={() =>
                                            handleOneClickCourierBooking(
                                              ord,
                                              rowSelectedCouriers[ord.id]
                                            )
                                          }
                                          className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                          {isBookingSteadfast === ord.id ? (
                                            <>
                                              <RefreshCw className="w-3 h-3 animate-spin" />
                                              <span>Booking...</span>
                                            </>
                                          ) : (
                                            <>
                                              <Truck className="w-3.5 h-3.5" />
                                              <span>Send to {resolvedCourierName}</span>
                                            </>
                                          )}
                                        </button>
                                      )}

                                      {steadfastNotice && steadfastNotice.id === ord.id && (
                                        <div className="p-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[10px] text-emerald-800 font-semibold">
                                          ✓ {steadfastNotice.message}
                                        </div>
                                      )}

                                      <button
                                        id={`send-courier-btn-${ord.id}`}
                                        type="button"
                                        disabled={!hasPermission('canManageOrders')}
                                        onClick={() =>
                                          openCourierBookingModal(
                                            ord,
                                            rowSelectedCouriers[ord.id]
                                          )
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                      >
                                        <Send className="w-3 h-3 text-blue-600" />
                                        <span>Enter Parcel (API)</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextStatus =
                                            ord.shippingStatus === 'Shipped'
                                              ? 'Delivered'
                                              : 'Shipped';
                                          handleSkipCourierStatusChange(ord.id, nextStatus);
                                        }}
                                        className="text-[11px] text-slate-500 hover:text-slate-800 underline block cursor-pointer"
                                        title="Update status directly without calling Courier API"
                                      >
                                        Skip Courier Booking
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenOrderInvoice(ord)}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>Invoice</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!hasPermission('canManageOrders')}
                                    onClick={() => openEditOrderModal(ord)}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!hasPermission('canManageOrders')}
                                    onClick={() => handleDeleteOrder(ord)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-600 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server-Side Pagination Footer */}
        <div
          id="admin-orders-pagination"
          className="px-4 py-3.5 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-3 flex-wrap text-slate-600">
            <span>
              Showing{' '}
              <strong className="font-bold text-slate-900">
                {orderTotalCount === 0
                  ? 0
                  : Math.min(orderTotalCount, (orderPage - 1) * orderPageSize + 1)}
              </strong>
              –
              <strong className="font-bold text-slate-900">
                {orderTotalCount === 0
                  ? 0
                  : Math.min(
                      orderTotalCount,
                      (orderPage - 1) * orderPageSize + displayedOrders.length
                    )}
              </strong>{' '}
              of <strong className="font-bold text-slate-900">{orderTotalCount}</strong> orders
              {isOrdersLoading && (
                <span className="ml-2 inline-flex items-center gap-1 text-slate-400 font-medium">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading...
                </span>
              )}
            </span>

            <div className="flex items-center gap-1.5">
              <label htmlFor="orders-page-size-select" className="text-slate-500 font-medium">
                Rows per page:
              </label>
              <select
                id="orders-page-size-select"
                value={orderPageSize}
                onChange={(e) => {
                  const nextSize = Math.min(100, Math.max(1, Number(e.target.value) || 25));
                  setOrderPageSize(nextSize);
                  setOrderPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold text-xs focus:outline-hidden focus:ring-2 focus:ring-slate-900 cursor-pointer"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              id="orders-prev-page-btn"
              disabled={orderPage <= 1 || isOrdersLoading}
              onClick={() => setOrderPage((prev) => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-slate-700 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-1 px-1">
              {Array.from({ length: Math.min(5, Math.max(1, orderTotalPages)) }, (_, idx) => {
                const totalP = Math.max(1, orderTotalPages);
                let startPage = Math.max(1, orderPage - 2);
                if (startPage + 4 > totalP) {
                  startPage = Math.max(1, totalP - 4);
                }
                const pageNum = startPage + idx;
                if (pageNum > totalP) return null;
                const isCurrent = pageNum === orderPage;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    id={`orders-page-btn-${pageNum}`}
                    onClick={() => setOrderPage(pageNum)}
                    disabled={isOrdersLoading}
                    className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              id="orders-next-page-btn"
              disabled={orderPage >= orderTotalPages || isOrdersLoading}
              onClick={() => setOrderPage((prev) => Math.min(orderTotalPages, prev + 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-slate-700 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
