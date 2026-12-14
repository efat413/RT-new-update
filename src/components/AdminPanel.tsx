import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Activity,
  LayoutDashboard,
  Package,
  ShoppingBag,
  FolderTree,
  Settings,
  LogOut,
  TrendingUp,
  ArrowUpRight,
  ArrowDownUp,
  AlertTriangle,
  Plus,
  Edit2,
  Trash2,
  Send,
  ExternalLink,
  Copy,
  CheckCircle,
  Truck,
  ArrowLeft,
  Search,
  Check,
  Download,
  X,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  Clock,
  Calendar,
  DollarSign,
  ShieldCheck,
  User,
  Sliders,
  Star,
  MessageSquare,
  Users,
  Mail,
  UserPlus,
  Minus,
  Building2,
  QrCode,
  Upload,
  UploadCloud,
  Image as ImageIcon,
  Images,
  Info,
  Layers,
  CheckCircle2,
  AlertCircle,
  Key,
  Loader2,
  Shield,
  ShieldAlert,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  XCircle,
  Ban,
  Bold,
  List,
  ListOrdered,
  FileText,
  Sparkles,
  HelpCircle,
  Globe,
  PhoneCall,
  MapPin,
  CreditCard,
  MessageCircle,
  RotateCcw,
  TicketPercent,
  Menu,
  Bug,
  Palette,
  TrendingDown,
  Hash,
  Ruler,
  Video,
  Play,
  Printer,
  Bell,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  isOrderSoundAlertEnabled,
  setOrderSoundAlertEnabled,
  playNewOrderChime,
} from '../utils/orderAlertSound';
import { extractYouTubeVideoId } from '../utils/youtube';
import { generateProductSlug } from '../utils/seo';
import {
  parseColorOption,
  formatColorOption,
  POPULAR_COLOR_PALETTES,
  getProductSizePrice,
  getProductPriceRange,
} from '../utils/productVariants';
import { useStore } from '../context/StoreContext';
import {
  Product,
  Category,
  Order,
  CourierProvider,
  ShippingStatus,
  StoreSettings,
  CarouselSlide,
  CourierApiConfig,
  UserAccount,
  UserRole,
  AdminPermissions,
  ProfitAnalyticsSummary,
  MIN_PASSWORD_LENGTH,
  BlockedIp,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { ConfirmModal } from './ConfirmModal';
import { ErrorBoundary } from './ErrorBoundary';
import { FormattedDescription } from './FormattedDescription';
import { ImageUploadField } from './ImageUploadField';
import { AdminSidebar } from './AdminSidebar';
import { STORAGE_KEYS } from '../context/storageKeys';
import { BANGLADESH_DIVISIONS, ALL_BANGLADESH_DISTRICT_NAMES, formatCityDistrict } from '../data/bangladeshAreas';
import { SearchableDistrictSelect } from './SearchableDistrictSelect';

import { lazyWithRetry, AdminTabFallback } from './Admin/adminLazy';

// Code-splitting: Lazy-load large admin-only feature tabs and modals
const AdminOverviewTab = lazyWithRetry(
  () => import('./Admin/AdminOverviewTab').then((m) => ({ default: m.AdminOverviewTab })),
  'overview_tab'
);
const AdminOrdersTab = lazyWithRetry(
  () => import('./Admin/AdminOrdersTab').then((m) => ({ default: m.AdminOrdersTab })),
  'orders_tab'
);
const AdminProductsTab = lazyWithRetry(
  () => import('./Admin/AdminProductsTab').then((m) => ({ default: m.AdminProductsTab })),
  'products_tab'
);
const AdminCategoriesTab = lazyWithRetry(
  () => import('./Admin/AdminCategoriesTab').then((m) => ({ default: m.AdminCategoriesTab })),
  'categories_tab'
);
const AdminSettingsTab = lazyWithRetry(
  () => import('./Admin/AdminSettingsTab').then((m) => ({ default: m.AdminSettingsTab })),
  'settings_tab'
);
const AdminUsersTab = lazyWithRetry(
  () => import('./Admin/AdminUsersTab').then((m) => ({ default: m.AdminUsersTab })),
  'users_tab'
);
const PermissionManagementModal = lazyWithRetry(
  () => import('./Admin/PermissionManagementModal').then((m) => ({ default: m.PermissionManagementModal })),
  'permission_modal'
);
const AdminSlidesTab = lazyWithRetry(
  () => import('./AdminSlidesTab').then((m) => ({ default: m.AdminSlidesTab })),
  'slides_tab'
);
const AdminCouriersTab = lazyWithRetry(
  () => import('./AdminCouriersTab').then((m) => ({ default: m.AdminCouriersTab })),
  'couriers_tab'
);
const AdminMarketingPixelsTab = lazyWithRetry(
  () => import('./AdminMarketingPixelsTab').then((m) => ({ default: m.AdminMarketingPixelsTab })),
  'pixels_tab'
);
const AdminFacebookBroadcasterTab = lazyWithRetry(
  () => import('./AdminFacebookBroadcasterTab').then((m) => ({ default: m.AdminFacebookBroadcasterTab })),
  'broadcaster_tab'
);
const AdminVouchersTab = lazyWithRetry(
  () => import('./AdminVouchersTab').then((m) => ({ default: m.AdminVouchersTab })),
  'vouchers_tab'
);
const AdminDebugTab = lazyWithRetry(
  () => import('./AdminDebugTab').then((m) => ({ default: m.AdminDebugTab })),
  'debug_tab'
);
const AdminProfitAnalyticsTab = lazyWithRetry(
  () => import('./AdminProfitAnalyticsTab').then((m) => ({ default: m.AdminProfitAnalyticsTab })),
  'profit_tab'
);
const AdminReviewsTab = lazyWithRetry(
  () => import('./AdminReviewsTab').then((m) => ({ default: m.AdminReviewsTab })),
  'reviews_tab'
);
const InvoiceModal = lazyWithRetry(
  () => import('./InvoiceModal').then((m) => ({ default: m.InvoiceModal })),
  'invoice_modal'
);
import { uploadApi, profitAnalyticsApi, productsApi } from '../services/storeApi';
import { orderApi } from '../services/orderApi';
import { formatWhatsAppLink, normalizeWhatsAppNumber, normalizeAndValidatePhone } from '../utils/phone';
import { copyToClipboardSafe } from '../utils/clipboard';
import { AdminProvider } from '../context/AdminProvider';


/**
 * Helper to compute subtotal for order items in the order edit modal.
 * Declared at module level to prevent Temporal Dead Zone ReferenceError during initial render.
 */
export const getEditOrderSubtotal = (items: any[]): number => {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, item) => {
    const p =
      item?.sellingPriceSnapshot != null && !isNaN(Number(item.sellingPriceSnapshot))
        ? Number(item.sellingPriceSnapshot)
        : Number(item?.product?.price || 0);
    return sum + p * Number(item?.quantity || 1);
  }, 0);
};

const AdminPanelContent: React.FC = () => {
  const {
    products,
    categories,
    orders,
    settings,
    isAdminLoggedIn,
    isAuthInitializing,
    adminLogin,
    adminLogout,
    setCurrentView,
    addProduct,
    updateProduct,
    deleteProduct,
    increaseStock,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategoryProducts,
    updateOrderStatus,
    updateOrder,
    verifyAndMarkPaid,
    deleteOrder,
    deleteCustomer,
    bookCourier,
    bookWithCourier,
    bookWithSteadfast,
    syncCourierStatus,
    syncAllCourierStatuses,
    cancelCourierBooking,
    blockPhoneNumber,
    unblockPhoneNumber,
    slides,
    addSlide,
    updateSlide,
    deleteSlide,
    resetSlides,
    reorderSlides,
    courierConfigs,
    addCourierConfig,
    updateCourierConfig,
    deleteCourierConfig,
    resetCourierConfigs,
    updateSettings,
    resetToDefaultSeed,
    users,
    currentUser,
    fetchUsers,
    deleteUser,
    resetCustomerPassword,
    changeSuperAdminPassword,
    updateUserRoleAndPermissions,
    hasPermission,
    setIsAuthModalOpen,
    setAuthModalMode,
    isUserAccountModalOpen,
    setIsUserAccountModalOpen,
    setUserAccountModalTab,
    showNotification,
    coupons,
    adminActiveTab,
    setAdminActiveTab,
    adminSettingsSection,
    setSelectedCategory,
    setSearchQuery,
    isOrdersLoading,
    orderPage,
    setOrderPage,
    orderPageSize,
    setOrderPageSize,
    orderTotalCount,
    orderTotalPages,
    orderSummary,
    setOrderQueryFilters,
    featuredProducts,
    toggleProductFeatured,
    reviews,
    refreshReviews,
    refreshProductsByIds,
    refreshOrders,
  } = useStore();

  const [selectedReviewProductFilter, setSelectedReviewProductFilter] = useState<string>('all');

  const [accountFeedback, setAccountFeedback] = useState<string | null>(null);
  const [accountSearch, setAccountSearch] = useState('');

  // 1-Click Steadfast Booking States
  const [isBookingSteadfast, setIsBookingSteadfast] = useState<string | null>(null);
  const [isSyncingCouriers, setIsSyncingCouriers] = useState(false);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [steadfastNotice, setSteadfastNotice] = useState<{
    id: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  // RBAC & Permissions Management Modal States
  const [permissionsModalUser, setPermissionsModalUser] = useState<UserAccount | null>(null);
  const [selectedStaffUserId, setSelectedStaffUserId] = useState<string>('');

  // Blocked IPs / IP Blacklist & Fraud Prevention States
  const [blockedIps, setBlockedIps] = useState<BlockedIp[]>([]);
  const [isBlockedIpsLoading, setIsBlockedIpsLoading] = useState(false);
  const [isIpBlacklistModalOpen, setIsIpBlacklistModalOpen] = useState(false);
  const [blockingIpInput, setBlockingIpInput] = useState('');
  const [blockingReasonInput, setBlockingReasonInput] = useState('');
  const [isBlockingSubmitting, setIsBlockingSubmitting] = useState(false);
  const [blockedIpSearchQuery, setBlockedIpSearchQuery] = useState('');
  const [ipActionFeedback, setIpActionFeedback] = useState<string | null>(null);

  const blockedIpSet = useMemo(() => {
    return new Set(blockedIps.map((b) => b.ip.trim()));
  }, [blockedIps]);

  const fetchBlockedIps = useCallback(async () => {
    if (!isAdminLoggedIn) return;
    setIsBlockedIpsLoading(true);
    try {
      const res = await orderApi.getBlockedIps();
      if (res.success && res.blockedIps) {
        setBlockedIps(res.blockedIps);
      }
    } catch (err) {
      console.error('Error loading blocked IPs:', err);
    } finally {
      setIsBlockedIpsLoading(false);
    }
  }, [isAdminLoggedIn]);

  useEffect(() => {
    if (isAdminLoggedIn) {
      fetchBlockedIps();
    }
  }, [isAdminLoggedIn, fetchBlockedIps]);

  const handleBlockIp = async (ipToBlock: string, reason?: string) => {
    const cleanIp = ipToBlock.trim();
    if (!cleanIp) return;
    setIsBlockingSubmitting(true);
    setIpActionFeedback(null);
    try {
      const res = await orderApi.blockIp(cleanIp, reason);
      if (res.success) {
        setAccountFeedback(`IP ${cleanIp} has been blocked from placing orders.`);
        setIpActionFeedback(`IP ${cleanIp} blocked successfully.`);
        setBlockingIpInput('');
        setBlockingReasonInput('');
        await fetchBlockedIps();
      } else {
        setIpActionFeedback(res.error || 'Failed to block IP.');
      }
    } catch (err: any) {
      setIpActionFeedback(err?.message || 'Error blocking IP.');
    } finally {
      setIsBlockingSubmitting(false);
    }
  };

  const handleUnblockIp = async (ipToUnblock: string) => {
    setIpActionFeedback(null);
    try {
      const res = await orderApi.unblockIp(ipToUnblock);
      if (res.success) {
        setAccountFeedback(`IP ${ipToUnblock} has been unblocked.`);
        setIpActionFeedback(`IP ${ipToUnblock} unblocked.`);
        await fetchBlockedIps();
      } else {
        setIpActionFeedback(res.error || 'Failed to unblock IP.');
      }
    } catch (err: any) {
      setIpActionFeedback(err?.message || 'Error unblocking IP.');
    }
  };

  const handlePromptBlockIp = (ipAddress: string) => {
    setBlockingIpInput(ipAddress);
    setBlockingReasonInput(`Manual block from Order inspection (${new Date().toLocaleDateString('en-GB')})`);
    setIsIpBlacklistModalOpen(true);
  };

  // Blocked Phone Numbers / Phone Blacklist & Fraud Prevention States
  const [isPhoneBlacklistModalOpen, setIsPhoneBlacklistModalOpen] = useState(false);
  const [blockingPhoneInput, setBlockingPhoneInput] = useState('');
  const [phoneSearchQuery, setPhoneSearchQuery] = useState('');
  const [isBlockingPhoneSubmitting, setIsBlockingPhoneSubmitting] = useState(false);
  const [unblockingPhone, setUnblockingPhone] = useState<string | null>(null);
  const [phoneActionError, setPhoneActionError] = useState<string | null>(null);
  const [phoneActionFeedback, setPhoneActionFeedback] = useState<string | null>(null);

  const blockedPhonesList = useMemo(() => {
    return Array.isArray(settings?.blockedPhoneNumbers) ? settings.blockedPhoneNumbers : [];
  }, [settings?.blockedPhoneNumbers]);

  const blockedPhoneSet = useMemo(() => {
    return new Set(blockedPhonesList.map((p) => (p || '').trim().replace(/\D/g, '')));
  }, [blockedPhonesList]);

  const handleBlockPhone = async (phoneToBlock: string) => {
    const raw = phoneToBlock.trim();
    if (!raw) return;
    const validation = normalizeAndValidatePhone(raw);
    if (!validation.isValid) {
      setPhoneActionError(validation.error || 'Invalid phone number format.');
      return;
    }
    const cleanPhone = validation.normalized;
    if (blockedPhoneSet.has(cleanPhone)) {
      setPhoneActionError(`Phone number ${cleanPhone} is already in the blacklist.`);
      return;
    }

    setIsBlockingPhoneSubmitting(true);
    setPhoneActionError(null);
    setPhoneActionFeedback(null);
    try {
      await blockPhoneNumber(cleanPhone);
      setPhoneActionFeedback(`Phone number ${cleanPhone} blocked successfully.`);
      setBlockingPhoneInput('');
    } catch (err: any) {
      setPhoneActionError(err?.message || 'Failed to block phone number.');
    } finally {
      setIsBlockingPhoneSubmitting(false);
    }
  };

  const handleUnblockPhone = async (phoneToUnblock: string) => {
    setPhoneActionError(null);
    setPhoneActionFeedback(null);
    setUnblockingPhone(phoneToUnblock);
    try {
      await unblockPhoneNumber(phoneToUnblock);
      setPhoneActionFeedback(`Phone number ${phoneToUnblock} unblocked.`);
    } catch (err: any) {
      setPhoneActionError(err?.message || 'Failed to unblock phone number.');
    } finally {
      setUnblockingPhone(null);
    }
  };

  const handlePromptBlockPhone = (phoneNum: string) => {
    setBlockingPhoneInput(phoneNum);
    setPhoneActionError(null);
    setPhoneActionFeedback(null);
    setIsPhoneBlacklistModalOpen(true);
  };

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'overview' | 'profit' | 'orders' | 'products' | 'categories' | 'slides' | 'couriers' | 'settings' | 'users' | 'pixels' | 'broadcaster' | 'vouchers' | 'debug' | 'reviews'
  >((adminActiveTab as any) || 'overview');

  const handleSelectTab = useCallback((tabId: string) => {
    if (tabId === 'pixels') {
      setActiveTab('settings');
      setAdminActiveTab('settings');
      setSettingsSectionFilter('pixels');
      return;
    }
    if (tabId === 'debug' && currentUser?.role !== 'super_admin') {
      setActiveTab('overview');
      setAdminActiveTab('overview');
      return;
    }
    const targetTab = tabId === 'customers' || tabId === 'accounts' ? 'users' : tabId;
    setActiveTab(targetTab as any);
    setAdminActiveTab(targetTab);
  }, [currentUser?.role, setAdminActiveTab]);

  const handleManualLogout = useCallback(() => {
    setIsAdminProfileDropdownOpen(false);
    adminLogout();
    setCurrentView('store');
    try {
      localStorage.removeItem(STORAGE_KEYS.ADMIN_LAST_TAB);
      localStorage.removeItem(STORAGE_KEYS.ADMIN_LAST_ACTIVITY);
    } catch {}
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
  }, [adminLogout, setCurrentView]);

  // Product stock filter
  const [filterLowStockOnly, setFilterLowStockOnly] = useState(false);
  const [stockQuickAddAmount, setStockQuickAddAmount] = useState<Record<string, number>>({});
  const [stockSuccessNotice, setStockSuccessNotice] = useState<string | null>(null);

  // Product CRUD states
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodTitle, setProdTitle] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
  const [prodPrice, setProdPrice] = useState<number | string>(0);
  const [prodOriginalPrice, setProdOriginalPrice] = useState<number>(0);
  const [prodBuyingPrice, setProdBuyingPrice] = useState<number | string>('');
  const [showBuyingPrice, setShowBuyingPrice] = useState(false);
  const [showUnitProfit, setShowUnitProfit] = useState(false);
  const [showOrderCostProfit, setShowOrderCostProfit] = useState(false);
  const [prodCategory, setProdCategory] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodImageMode, setProdImageMode] = useState<'single' | 'multiple'>('single');
  const [prodGalleryImages, setProdGalleryImages] = useState<string[]>([]);
  const [prodImageSource, setProdImageSource] = useState<'upload' | 'url'>('upload');
  const [isDraggingPrimary, setIsDraggingPrimary] = useState(false);
  const [isDraggingGallery, setIsDraggingGallery] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const primaryFileInputRef = useRef<HTMLInputElement>(null);
  const galleryFileInputRef = useRef<HTMLInputElement>(null);
  const [prodStock, setProdStock] = useState<number>(10);
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodDisplayOrder, setProdDisplayOrder] = useState<number | ''>('');
  const [prodVideoUrl, setProdVideoUrl] = useState('');
  const [productSearch, setProductSearch] = useState('');

  // Description formatting states & ref
  const descTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [showDescPreview, setShowDescPreview] = useState(false);

  // Custom Product Sizes & Colors states
  const [prodSizes, setProdSizes] = useState<string[]>([]);
  const [prodSizePrices, setProdSizePrices] = useState<Record<string, string>>({});
  const [newSizeInput, setNewSizeInput] = useState('');
  const [numericSizeVal, setNumericSizeVal] = useState('');
  const [numericSizeUnit, setNumericSizeUnit] = useState<string>('none');
  const [customNumericSuffix, setCustomNumericSuffix] = useState('');
  const [showRangeTool, setShowRangeTool] = useState(false);
  const [rangeStart, setRangeStart] = useState<number | ''>(28);
  const [rangeEnd, setRangeEnd] = useState<number | ''>(38);
  const [rangeStep, setRangeStep] = useState<number | ''>(2);
  const [rangeUnit, setRangeUnit] = useState<string>('none');

  const [prodColors, setProdColors] = useState<string[]>([]);
  const [newColorInput, setNewColorInput] = useState('');
  const [newColorHex, setNewColorHex] = useState('#1e3a8a');
  const [displaySpecificColor, setDisplaySpecificColor] = useState(true);

  // Category CRUD states
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');

  // D1 Database saving and error states
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryFormError, setCategoryFormError] = useState<string | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Courier parcel booking modal states
  const [courierModalOrder, setCourierModalOrder] = useState<Order | null>(null);
  const [selectedCourier, setSelectedCourier] = useState<CourierProvider>('Steadfast');
  const [rowSelectedCouriers, setRowSelectedCouriers] = useState<Record<string, string>>({});
  const [isBookingLoading, setIsBookingLoading] = useState(false);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [courierDeliveryType, setCourierDeliveryType] = useState<number>(0); // 0 = Home Delivery, 1 = Point Delivery / Hub Pickup
  const [courierRecipientName, setCourierRecipientName] = useState('');
  const [courierRecipientPhone, setCourierRecipientPhone] = useState('');
  const [courierAltPhone, setCourierAltPhone] = useState('');
  const [courierRecipientEmail, setCourierRecipientEmail] = useState('');
  const [courierRecipientAddress, setCourierRecipientAddress] = useState('');
  const [courierRecipientArea, setCourierRecipientArea] = useState('');
  const [courierRecipientDistrict, setCourierRecipientDistrict] = useState('');
  const [courierCodAmount, setCourierCodAmount] = useState<number>(0);
  const [courierWeight, setCourierWeight] = useState('0.5');
  const [courierTotalLot, setCourierTotalLot] = useState<number>(1);
  const [courierItemDescription, setCourierItemDescription] = useState('');
  const [courierNote, setCourierNote] = useState('');
  const [courierBookingError, setCourierBookingError] = useState<string | null>(null);
  const [courierForceDuplicate, setCourierForceDuplicate] = useState(false);
  const [inlineSfApiKey, setInlineSfApiKey] = useState('');
  const [inlineSfSecretKey, setInlineSfSecretKey] = useState('');
  const [showInlineSfKeys, setShowInlineSfKeys] = useState(false);
  const [isTestingSettingsSf, setIsTestingSettingsSf] = useState(false);
  const [settingsSfTestResult, setSettingsSfTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Order Export Modal states
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportDatePreset, setExportDatePreset] = useState<'all' | 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'custom'>('all');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [exportStatusFilter, setExportStatusFilter] = useState<string>('all');
  const [exportPaymentFilter, setExportPaymentFilter] = useState<string>('all');
  const [exportScope, setExportScope] = useState<'filter' | 'selected'>('filter');
  const [isExporting, setIsExporting] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [bulkDispatchCourier, setBulkDispatchCourier] = useState<string>('');
  const [isBulkDispatching, setIsBulkDispatching] = useState(false);
  const [bulkDispatchProgress, setBulkDispatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [orderSoundEnabled, setOrderSoundEnabled] = useState<boolean>(() => isOrderSoundAlertEnabled());
  const [showTelegramToken, setShowTelegramToken] = useState(false);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const toggleOrderExpanded = useCallback((orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  }, []);

  // Order Edit Modal state
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editCustomerDistrict, setEditCustomerDistrict] = useState('');
  const [editCustomerAddress, setEditCustomerAddress] = useState('');
  const [editCustomerNotes, setEditCustomerNotes] = useState('');
  const [editCustomerZone, setEditCustomerZone] = useState<'inside_dhaka' | 'outside_dhaka'>('inside_dhaka');
  const [editDeliveryFee, setEditDeliveryFee] = useState<number>(80);
  const [editTotalAmount, setEditTotalAmount] = useState<number>(0);
  const [editShippingStatus, setEditShippingStatus] = useState<ShippingStatus>('Pending');
  const [editPaymentStatus, setEditPaymentStatus] = useState<'DUE' | 'PAID' | 'UNVERIFIED' | 'Pending COD'>('DUE');
  const [editBankTrxId, setEditBankTrxId] = useState('');
  const [editSenderBank, setEditSenderBank] = useState('');
  const [editSenderAccount, setEditSenderAccount] = useState('');
  const [editCourierProvider, setEditCourierProvider] = useState('');
  const [editCourierWaybill, setEditCourierWaybill] = useState('');
  const [editOrderItems, setEditOrderItems] = useState<any[]>([]);
  const [isAddItemToOrderOpen, setIsAddItemToOrderOpen] = useState(false);
  const [selectedAddProductId, setSelectedAddProductId] = useState('');
  const [orderItemCustomAdjust, setOrderItemCustomAdjust] = useState<Record<number, string>>({});
  const [editAdvancePayment, setEditAdvancePayment] = useState<number | string>(0);
  const [editAdvanceMethod, setEditAdvanceMethod] = useState<string>('Cash / Advance');
  const [editAdvanceNote, setEditAdvanceNote] = useState<string>('');
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);
  const [persistedInvoiceSnapshot, setPersistedInvoiceSnapshot] = useState<Order | null>(null);

  // Password Reset Modal state
  const [resettingUser, setResettingUser] = useState<UserAccount | null>(null);
  const [newPasswordValue, setNewPasswordValue] = useState('');

  // Super Admin Password Change & Testing Credentials Visibility
  const [isSuperAdminPwModalOpen, setIsSuperAdminPwModalOpen] = useState(false);
  const [superAdminCurrentPw, setSuperAdminCurrentPw] = useState('');
  const [superAdminNewPw, setSuperAdminNewPw] = useState('');
  const [superAdminConfirmPw, setSuperAdminConfirmPw] = useState('');
  const [showSuperAdminPwInputs, setShowSuperAdminPwInputs] = useState(false);
  const [superAdminPwError, setSuperAdminPwError] = useState('');
  const [visibleCredentialsPasswords, setVisibleCredentialsPasswords] = useState<Record<string, boolean>>({});

  // Screenshot Preview Modal
  const [previewSlipUrl, setPreviewSlipUrl] = useState<string | null>(null);

  // Settings local state initialized directly from canonical StoreContext / D1 settings
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState(false);
  const [isSettingsFormDirty, setIsSettingsFormDirty] = useState(false);

  // In-app unified confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    variant: 'danger',
    onConfirm: () => {},
  });

  // Navigation & Sub-nav States
  const [isAdminProfileDropdownOpen, setIsAdminProfileDropdownOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const adminProfileDropdownRef = useRef<HTMLDivElement>(null);
  const [isSubNavExpanded, setIsSubNavExpanded] = useState(true);

  // Tabs scroll container ref & bidirectional navigation handlers
  const tabsContainerRef = useRef<HTMLDivElement>(null);

  const handleScrollTabs = (direction: 'left' | 'right') => {
    if (tabsContainerRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      tabsContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Status & entity filters across modules
  // 1. Orders & Courier API status filter: displays only selected status items and hides the rest
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'Pending' | 'Shipped' | 'Delivered' | 'Cancelled'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | 'PAID' | 'DUE' | 'dbbl' | 'cod'>('all');
  const [orderSortBy, setOrderSortBy] = useState<'newest' | 'oldest' | 'amount-desc' | 'amount-asc'>('newest');

  // Synchronize Admin Orders filter/search/sort state with server-side paginated query in StoreContext
  const prevOrderFilterKeyRef = useRef<string>('all__all____newest__25');
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmedSearch = orderSearch.trim();
      const filterKey = `${orderStatusFilter}__${orderPaymentFilter}__${trimmedSearch}__${orderSortBy}__${orderPageSize}`;
      if (prevOrderFilterKeyRef.current !== filterKey) {
        prevOrderFilterKeyRef.current = filterKey;
        setOrderPage(1);
      }
      setOrderQueryFilters((prev) => {
        if (
          prev.status === orderStatusFilter &&
          prev.payment === orderPaymentFilter &&
          prev.search === trimmedSearch &&
          prev.sortBy === orderSortBy
        ) {
          return prev;
        }
        return {
          status: orderStatusFilter,
          payment: orderPaymentFilter,
          search: trimmedSearch,
          sortBy: orderSortBy,
        };
      });
    }, orderSearch.trim() ? 220 : 0);

    return () => clearTimeout(timer);
  }, [orderStatusFilter, orderPaymentFilter, orderSearch, orderSortBy, orderPageSize, setOrderPage, setOrderQueryFilters]);

  // 2. Product Management filters
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'featured'>('all');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [productsSubView, setProductsSubView] = useState<'all' | 'featured' | 'sequence'>('all');
  const [sequenceTargetCategoryId, setSequenceTargetCategoryId] = useState<string>('');

  // 3. Categories filters
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'with_products' | 'empty'>('all');
  const [categorySearch, setCategorySearch] = useState('');

  // 4. Overview & Analytics focus filter
  const [overviewFocusFilter, setOverviewFocusFilter] = useState<'all' | 'revenue' | 'orders_health' | 'inventory'>('all');

  // 5. Store Settings section filter
  const [settingsSectionFilter, setSettingsSectionFilter] = useState<'all' | 'bank' | 'delivery' | 'footer' | 'general' | 'pixels' | 'courier'>(
    (adminSettingsSection as any) || 'all'
  );

  // 6. Accounts role filter
  const [accountRoleFilter, setAccountRoleFilter] = useState<'all' | 'super_admin' | 'sub_admin' | 'admin' | 'customer'>('all');

  // Sync tab & section when externally requested via openAdminSettingsSection or deep-linking
  useEffect(() => {
    if (adminActiveTab) {
      setActiveTab(adminActiveTab as any);
    }
  }, [adminActiveTab]);

  useEffect(() => {
    if (adminSettingsSection) {
      setSettingsSectionFilter(adminSettingsSection as any);
    }
  }, [adminSettingsSection]);

  // Keep settingsForm fresh when canonical store settings update from D1, but NEVER overwrite while user is on settings tab or has unsaved edits
  const prevActiveTabRef = useRef(activeTab);
  useEffect(() => {
    if (activeTab === 'settings') {
      // If user just navigated to the settings tab from another tab and form is not dirty, load latest canonical settings
      if (prevActiveTabRef.current !== 'settings' && !isSettingsFormDirty && !isSavingSettings) {
        setSettingsForm(settings);
      }
      // While activeTab === 'settings', do NOT allow background polling (every 7s) to overwrite form state
    } else {
      // When on other tabs and form is clean, keep settings in sync
      if (!isSettingsFormDirty && !isSavingSettings) {
        setSettingsForm(settings);
      }
    }
    prevActiveTabRef.current = activeTab;
  }, [activeTab, settings, isSettingsFormDirty, isSavingSettings]);

  // Robust field updater helpers that reliably flag form dirty and preserve state
  const updateSetting = <K extends keyof StoreSettings>(field: K, value: StoreSettings[K]) => {
    setIsSettingsFormDirty(true);
    setSettingsForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateFooterSetting = (field: string, value: any) => {
    setIsSettingsFormDirty(true);
    setSettingsForm((prev) => ({
      ...prev,
      footer: {
        ...(prev.footer || {}),
        [field]: value,
      },
    }));
  };

  const updateDbblSetting = (field: string, value: any) => {
    setIsSettingsFormDirty(true);
    setSettingsForm((prev) => ({
      ...prev,
      dbblBank: {
        ...(prev.dbblBank || {
          bankName: '',
          accountHolderName: '',
          accountNumber: '',
          branchName: '',
          routingNumber: '',
          qrCodeUrl: '',
          instructions: '',
        }),
        [field]: value,
      },
    }));
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        adminProfileDropdownRef.current &&
        !adminProfileDropdownRef.current.contains(event.target as Node)
      ) {
        setIsAdminProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Privileged check: Strictly requires valid authenticated admin session AND privileged user role
  const isPrivilegedAdmin =
    isAdminLoggedIn &&
    Boolean(
      currentUser &&
      (currentUser.role === 'super_admin' ||
        currentUser.role === 'admin' ||
        currentUser.role === 'sub_admin')
    );

  // Super Admin security check: Strictly Super Administrator only
  const isSuperAdmin = Boolean(
    isPrivilegedAdmin &&
    currentUser &&
    currentUser.role === 'super_admin'
  );

  // Granular financial permissions for buying prices and profit visibility
  const canViewBuyingPrice = Boolean(
    isSuperAdmin ||
    hasPermission('product.view_buying_price') ||
    hasPermission('product.manage_buying_price') ||
    hasPermission('product.buying_price')
  );

  const canViewProfit = Boolean(
    isSuperAdmin ||
    hasPermission('product.view_profit') ||
    hasPermission('report.profit')
  );

  const canManageOrders = Boolean(
    isSuperAdmin ||
    hasPermission('order.manage') ||
    hasPermission('canManageOrders')
  );

  // Computed values for current order being edited (Authoritative live preview)
  const editComputedSubtotal = useMemo(() => {
    return getEditOrderSubtotal(editOrderItems);
  }, [editOrderItems]);

  const editComputedDiscount = editingOrder?.discountAmount || 0;
  const editComputedGrandTotal = Math.max(0, editComputedSubtotal + editDeliveryFee - editComputedDiscount);

  const editParsedAdvance = useMemo(() => {
    if (typeof editAdvancePayment === 'number') return editAdvancePayment;
    if (!editAdvancePayment || String(editAdvancePayment).trim() === '') return 0;
    return Number(editAdvancePayment);
  }, [editAdvancePayment]);

  const isEditAdvanceInvalid = typeof editAdvancePayment === 'string' && editAdvancePayment.trim() !== '' && isNaN(Number(editAdvancePayment));
  const isEditAdvanceNegative = !isEditAdvanceInvalid && editParsedAdvance < 0;
  const isEditAdvanceExceedingTotal = !isEditAdvanceInvalid && !isEditAdvanceNegative && editParsedAdvance > editComputedGrandTotal;

  const editAdvanceValidationError = useMemo(() => {
    if (isEditAdvanceInvalid) {
      return 'Invalid advance payment amount: Please enter a valid number.';
    }
    if (isEditAdvanceNegative) {
      return 'Invalid advance payment: Advance payment cannot be negative (must be 0 or more).';
    }
    if (isEditAdvanceExceedingTotal) {
      return `Advance payment (৳${editParsedAdvance.toLocaleString()} BDT) cannot exceed order total (৳${editComputedGrandTotal.toLocaleString()} BDT).`;
    }
    return null;
  }, [isEditAdvanceInvalid, isEditAdvanceNegative, isEditAdvanceExceedingTotal, editParsedAdvance, editComputedGrandTotal]);

  const editComputedCustomerDue = Math.max(
    0,
    Math.round((editComputedGrandTotal - (isEditAdvanceInvalid || isEditAdvanceNegative ? 0 : editParsedAdvance)) * 100) / 100
  );

  const { editLiveCost, editLiveProfit } = useMemo(() => {
    let costSum = 0;
    for (const it of editOrderItems) {
      const bp = it.buyingPriceSnapshot != null
        ? Number(it.buyingPriceSnapshot)
        : (it.product?.buyingPrice != null ? Number(it.product.buyingPrice) : 0);
      costSum += bp * Number(it.quantity || 1);
    }
    return {
      editLiveCost: costSum,
      editLiveProfit: editComputedSubtotal - costSum,
    };
  }, [editOrderItems, editComputedSubtotal]);

  // Executive Dashboard Profit & Financial summaries
  const [todayProfit, setTodayProfit] = useState<ProfitAnalyticsSummary | null>(null);
  const [monthProfit, setMonthProfit] = useState<ProfitAnalyticsSummary | null>(null);

  useEffect(() => {
    if (canViewProfit && isPrivilegedAdmin && !isAuthInitializing && currentUser) {
      profitAnalyticsApi.getSummary({ period: 'today' }).then((res) => setTodayProfit(res)).catch(() => {});
      profitAnalyticsApi.getSummary({ period: 'month' }).then((res) => setMonthProfit(res)).catch(() => {});
    }
  }, [canViewProfit, isPrivilegedAdmin, isAuthInitializing, currentUser, orders.length]);

  // Auto-Sync: When Admin Panel loads, run a background sync for active 'Shipped' orders to capture real-time delivery confirmations
  useEffect(() => {
    if (isPrivilegedAdmin && !isAuthInitializing && currentUser && (hasPermission('order.manage') || hasPermission('courier.dispatch') || hasPermission('canManageOrders'))) {
      const activeShipped = orders.filter(
        (o) =>
          (o.shippingStatus === 'Shipped' || o.courierStatus === 'In Transit') &&
          (o.courierWaybill || o.courierBooking?.waybillId || o.consignmentId)
      );
      if (activeShipped.length > 0) {
        syncAllCourierStatuses().catch(() => {});
      }
    }
  }, [isPrivilegedAdmin, isAuthInitializing, currentUser]);

  // Synchronize users directory directly from authoritative D1 database when Users tab is opened
  useEffect(() => {
    if (activeTab === 'users' && isPrivilegedAdmin && !isAuthInitializing && currentUser && hasPermission('canManageAccounts')) {
      fetchUsers().catch(() => {});
    }
  }, [activeTab, isPrivilegedAdmin, isAuthInitializing, currentUser, hasPermission, fetchUsers]);

  // --- INACTIVITY AUTO-LOGOUT (30 MINUTES CONTINUOUS INACTIVITY) ---
  const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
  const ACTIVITY_THROTTLE_MS = 3000; // 3 seconds write throttle
  const ADMIN_ACTIVITY_KEY = STORAGE_KEYS.ADMIN_LAST_ACTIVITY;

  useEffect(() => {
    if (!isPrivilegedAdmin) return;

    let lastRecorded = Date.now();
    try {
      localStorage.setItem(ADMIN_ACTIVITY_KEY, lastRecorded.toString());
    } catch {}

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastRecorded > ACTIVITY_THROTTLE_MS) {
        lastRecorded = now;
        try {
          localStorage.setItem(ADMIN_ACTIVITY_KEY, now.toString());
        } catch {}
      }
    };

    // Meaningful interactions: movement, click, typing, scrolling, touching across Admin Panel
    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'pointerdown'];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    // Check timer every 10 seconds
    const interval = setInterval(() => {
      let lastActivityTime = lastRecorded;
      try {
        const stored = localStorage.getItem(ADMIN_ACTIVITY_KEY);
        if (stored) {
          const parsed = parseInt(stored, 10);
          if (!isNaN(parsed)) {
            lastActivityTime = Math.max(lastActivityTime, parsed);
          }
        }
      } catch {}

      if (Date.now() - lastActivityTime >= INACTIVITY_TIMEOUT_MS) {
        // 30 minutes of continuous inactivity reached!
        try {
          localStorage.removeItem(ADMIN_ACTIVITY_KEY);
          localStorage.removeItem(STORAGE_KEYS.ADMIN_LAST_TAB);
        } catch {}
        // Invalidate session on server and client, and automatically redirect to homepage without any pop-up
        adminLogout();
        setCurrentView('store');
        setIsAuthModalOpen(false);
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', '/');
        }
      }
    }, 10000);

    // Synchronize across multiple open browser tabs of the same authenticated Admin session
    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === ADMIN_ACTIVITY_KEY && e.newValue) {
        const val = parseInt(e.newValue, 10);
        if (!isNaN(val)) {
          lastRecorded = Math.max(lastRecorded, val);
        }
      } else if (e.key === STORAGE_KEYS.ADMIN_AUTH && e.newValue === null) {
        adminLogout();
        setCurrentView('store');
        setIsAuthModalOpen(false);
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', '/');
        }
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      window.removeEventListener('storage', handleStorageEvent);
      clearInterval(interval);
    };
  }, [isPrivilegedAdmin, adminLogout, setCurrentView, setIsAuthModalOpen]);

  // Automatic redirect to homepage once session expires or when unauthenticated
  useEffect(() => {
    if (!isAuthInitializing && !isPrivilegedAdmin) {
      setCurrentView('store');
      setIsAuthModalOpen(false);
      try {
        localStorage.removeItem(STORAGE_KEYS.ADMIN_LAST_TAB);
        localStorage.removeItem(STORAGE_KEYS.ADMIN_LAST_ACTIVITY);
      } catch {}
      if (typeof window !== 'undefined') {
        if (window.location.pathname.startsWith('/admin') || window.location.pathname === '/admin') {
          window.history.pushState({}, '', '/');
        }
      }
    }
  }, [isAuthInitializing, isPrivilegedAdmin, setCurrentView, setIsAuthModalOpen]);

  // While startup server-session verification (/api/auth/me) is in flight, show clean loading screen
  if (isAuthInitializing) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-white">
          <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
          <p className="text-sm font-medium text-slate-300">Verifying security session...</p>
        </div>
      </div>
    );
  }

  // If session expired or unauthenticated, do not render any login prompt box; redirecting to homepage
  if (!isPrivilegedAdmin) {
    return null;
  }

  // --- METRICS COMPUTATION (Backed by authoritative server-side D1 summary stats) ---
  const totalRevenue = orderSummary ? orderSummary.totalRevenue : orders.reduce((sum, ord) => sum + ord.totalAmount, 0);
  const totalOrdersCount = orderSummary ? orderSummary.totalAll : (orderTotalCount || orders.length);
  const totalProductsCount = products.length;
  const lowStockProducts = products.filter((p) => p.stock <= 5);

  // Dedicated Admin Dashboard metrics requested:
  // 1. Total Delivery Value
  const totalDeliveryValue = orderSummary ? orderSummary.totalDeliveryValue : orders.reduce((sum, ord) => sum + (ord.deliveryFee || 0), 0);

  // 2. Cancelled Orders & Count
  const cancelledOrders = orders.filter(
    (ord) => ord.shippingStatus === 'Cancelled' || ord.courierStatus === 'Returned / Cancelled'
  );
  const cancelledOrdersCount = orderSummary ? orderSummary.cancelledCount : cancelledOrders.length;

  // 3. Total Value of Cancelled Products
  const totalCancelledProductsValue = orderSummary
    ? orderSummary.cancelledProductsValue
    : cancelledOrders.reduce((sum, ord) => {
        if (ord.items && ord.items.length > 0) {
          return sum + ord.items.reduce((itemSum, it) => itemSum + ((it.product?.price || 0) * it.quantity), 0);
        }
        return sum + (ord.subtotal ?? Math.max(0, ord.totalAmount - (ord.deliveryFee || 0)));
      }, 0);

  const totalCancelledOrdersValue = orderSummary
    ? orderSummary.cancelledOrdersValue
    : cancelledOrders.reduce((sum, ord) => sum + ord.totalAmount, 0);

  // Status breakdown counts (matching case-insensitively and across status variants)
  const pendingOrdersCount = orderSummary
    ? orderSummary.pendingCount
    : orders.filter(
        (ord) =>
          (ord.shippingStatus || '').toLowerCase() === 'pending' ||
          ((ord as any).status || '').toLowerCase() === 'pending' ||
          ((ord as any).status || '').toLowerCase() === 'processing'
      ).length;
  const shippedOrdersCount = orderSummary
    ? orderSummary.shippedCount
    : orders.filter(
        (ord) =>
          (ord.shippingStatus || '').toLowerCase() === 'shipped' ||
          ((ord as any).status || '').toLowerCase() === 'shipped'
      ).length;
  const deliveredOrdersCount = orderSummary
    ? orderSummary.deliveredCount
    : orders.filter(
        (ord) =>
          (ord.shippingStatus || '').toLowerCase() === 'delivered' ||
          ((ord as any).status || '').toLowerCase() === 'delivered'
      ).length;

  // Real-time backend system warning counter for the App Debug & Warnings tab
  const totalWarningsCount = useMemo(() => {
    let count = 0;
    const outOfStock = products.filter((p) => p.stock === 0).length;
    const pendingOrd = orderSummary
      ? orderSummary.pendingCount
      : orders.filter(
          (o) => (o.shippingStatus || '').toLowerCase() === 'pending' || ((o as any).status || '').toLowerCase() === 'pending'
        ).length;
    const unverifiedDBBL = orderSummary
      ? orderSummary.unverifiedDbblCount
      : orders.filter(
          (o) => o.paymentMethod === 'dbbl' && (o.paymentStatus === 'DUE' || o.paymentStatus === 'Pending COD')
        ).length;
    count += outOfStock;
    count += pendingOrd;
    count += unverifiedDBBL;
    const steadfast = courierConfigs.find((c) => c.code.toLowerCase().includes('steadfast'));
    if (!steadfast || !steadfast.apiKey || steadfast.apiKey.includes('YOUR_')) {
      count += 1;
    }
    return count;
  }, [products, orders, orderSummary, courierConfigs]);

  // Orders displayed in table:
  // Server-side pagination and database-level filtering return the exact page slice in `orders`,
  // while keeping local optimistic responsiveness for immediate status/search feedback.
  const displayedOrders = orders.filter((ord) => {
    // 1. Shipping Status Filter
    if (orderStatusFilter !== 'all') {
      const filterKey = orderStatusFilter.toLowerCase();
      const currentShipping = (ord.shippingStatus || '').toLowerCase();
      const currentStatus = ((ord as any).status || '').toLowerCase();
      const currentCourier = (ord.courierStatus || '').toLowerCase();

      if (filterKey === 'cancelled') {
        const isCancelled =
          currentShipping === 'cancelled' ||
          currentStatus === 'cancelled' ||
          currentCourier.includes('cancel') ||
          currentCourier.includes('return');
        if (!isCancelled) return false;
      } else if (filterKey === 'pending') {
        const isPending =
          currentShipping === 'pending' ||
          currentStatus === 'pending' ||
          currentStatus === 'processing' ||
          currentCourier.includes('pending') ||
          currentCourier.includes('pickup');
        if (!isPending) return false;
      } else if (filterKey === 'shipped') {
        const isShipped =
          currentShipping === 'shipped' ||
          currentStatus === 'shipped' ||
          currentCourier.includes('ship') ||
          currentCourier.includes('transit');
        if (!isShipped) return false;
      } else if (filterKey === 'delivered') {
        const isDelivered =
          currentShipping === 'delivered' ||
          currentStatus === 'delivered' ||
          currentCourier.includes('deliver');
        if (!isDelivered) return false;
      } else {
        if (currentShipping !== filterKey && currentStatus !== filterKey) {
          return false;
        }
      }
    }

    // 2. Payment Filter
    if (orderPaymentFilter !== 'all') {
      const isPaid = ord.paymentStatus === 'Paid' || ord.paymentStatus === 'PAID';
      if (orderPaymentFilter === 'PAID' && !isPaid) return false;
      if (orderPaymentFilter === 'DUE' && isPaid) return false;
      if (orderPaymentFilter === 'dbbl' && ord.paymentMethod !== 'dbbl') return false;
      if (orderPaymentFilter === 'cod' && ord.paymentMethod !== 'cod') return false;
    }

    // 3. Search query
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase().trim();
      const matchNum = ord.orderNumber.toLowerCase().includes(q);
      const matchName = ord.customer.fullName.toLowerCase().includes(q);
      const matchPhone = ord.customer.phone.includes(q);
      const matchAddress = ord.customer.fullAddress.toLowerCase().includes(q) || (ord.customer.district && ord.customer.district.toLowerCase().includes(q));
      const matchWaybill = ord.courierBooking?.waybillId?.toLowerCase().includes(q);
      const matchTrx = ord.transactionId?.toLowerCase().includes(q);
      if (!matchNum && !matchName && !matchPhone && !matchAddress && !matchWaybill && !matchTrx) {
        return false;
      }
    }
    return true;
  });

  // Filtered Products list:
  const inStockProductsCount = products.filter((p) => p.stock > 5).length;
  const outOfStockProductsCount = products.filter((p) => p.stock === 0).length;
  const featuredProductsCount = products.filter((p) => p.featured).length;

  const displayedProducts = products.filter((p) => {
    // Stock filter
    if (productStockFilter === 'low_stock' && p.stock > 5) return false;
    if (productStockFilter === 'out_of_stock' && p.stock !== 0) return false;
    if (productStockFilter === 'in_stock' && p.stock <= 5) return false;
    if (productStockFilter === 'featured' && !p.featured) return false;
    if (filterLowStockOnly && p.stock > 5) return false;

    // Category filter
    if (productCategoryFilter !== 'all' && p.categoryId !== productCategoryFilter) return false;

    // Search query
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchDesc = p.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }
    return true;
  });

  // Filtered Categories list:
  const displayedCategories = categories.filter((cat) => {
    const productCount = products.filter((p) => p.categoryId === cat.id).length;
    if (categoryFilter === 'with_products' && productCount === 0) return false;
    if (categoryFilter === 'empty' && productCount > 0) return false;
    if (categorySearch.trim()) {
      const q = categorySearch.toLowerCase();
      const matchName = cat.name.toLowerCase().includes(q);
      const matchDesc = cat.description ? cat.description.toLowerCase().includes(q) : false;
      if (!matchName && !matchDesc) return false;
    }
    return true;
  });

  // Filtered Accounts list:
  const displayedUsers = users.filter((u) => {
    const isSuperAdminAccount = u.role === 'super_admin';
    if (accountRoleFilter !== 'all') {
      if (accountRoleFilter === 'super_admin' && !isSuperAdminAccount) return false;
      if (accountRoleFilter === 'sub_admin' && u.role !== 'sub_admin') return false;
      if (accountRoleFilter === 'admin' && u.role !== 'admin') return false;
      if (accountRoleFilter === 'customer' && u.role !== 'customer') return false;
    }
    if (accountSearch.trim()) {
      const q = accountSearch.toLowerCase();
      const matchName = u.name.toLowerCase().includes(q);
      const matchEmail = u.email.toLowerCase().includes(q);
      const matchRole = u.role.toLowerCase().includes(q);
      const matchPhone = u.phone ? u.phone.includes(q) : false;
      if (!matchName && !matchEmail && !matchRole && !matchPhone) return false;
    }
    return true;
  });

  // --- PRODUCT IMAGE PROCESSING & UPLOAD HELPERS ---
  const processImageFile = async (file: File): Promise<string> => {
    if (!file.type.startsWith('image/')) {
      throw new Error(`"${file.name}" is not a recognized image. Please select a JPG, PNG, WebP, GIF, or SVG file.`);
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new Error(`"${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Maximum allowed is 15MB.`);
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file from device.'));
      reader.onload = () => {
        const rawResult = reader.result as string;
        if (file.type === 'image/svg+xml' || file.size < 60 * 1024) {
          resolve(rawResult);
          return;
        }

        const img = new Image();
        img.onerror = () => resolve(rawResult);
        img.onload = () => {
          try {
            const maxDim = 1200;
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(rawResult);
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            const compressed = canvas.toDataURL(mime, 0.85);
            resolve(compressed);
          } catch {
            resolve(rawResult);
          }
        };
        img.src = rawResult;
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePrimaryFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    try {
      setIsProcessingImage(true);
      const dataUrl = await processImageFile(file);
      setProdImage(dataUrl);
      setProdImageSource('upload');
      showNotification('success', 'Cover Photo Uploaded', `Loaded "${file.name}" from your device.`);
    } catch (err: any) {
      showNotification('error', 'Upload Failed', err.message || 'Could not process image.');
    } finally {
      setIsProcessingImage(false);
      if (primaryFileInputRef.current) {
        primaryFileInputRef.current.value = '';
      }
    }
  };

  const handleGalleryFilesSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      setIsProcessingImage(true);
      const newUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type.startsWith('image/')) {
          try {
            const dataUrl = await processImageFile(file);
            newUrls.push(dataUrl);
          } catch {
            // skip invalid file
          }
        }
      }
      if (newUrls.length > 0) {
        setProdGalleryImages((prev) => [...prev, ...newUrls]);
        showNotification(
          'success',
          'Gallery Photos Added',
          `Added ${newUrls.length} image${newUrls.length > 1 ? 's' : ''} from your device to the gallery.`
        );
      } else {
        showNotification('error', 'No Valid Images', 'Please select valid image files.');
      }
    } catch (err: any) {
      showNotification('error', 'Gallery Upload Error', err.message || 'Could not process images.');
    } finally {
      setIsProcessingImage(false);
      if (galleryFileInputRef.current) {
        galleryFileInputRef.current.value = '';
      }
    }
  };

  // --- PRODUCT CRUD HANDLERS ---
  const openNewProductModal = () => {
    if (!hasPermission('product.create')) {
      showNotification('error', 'Access Denied', 'Permission required: product.create to add new products.');
      return;
    }
    setEditingProduct(null);
    setProductFormError(null);
    setProdTitle('');
    setProdSlug('');
    setIsSlugManuallyEdited(false);
    setProdPrice(1000);
    setProdOriginalPrice(1300);
    setProdBuyingPrice('');
    setShowBuyingPrice(false);
    setShowUnitProfit(false);
    setProdCategory(categories[0]?.id || '');
    setProdDescription('');
    setShowDescPreview(false);
    setProdImage('');
    setProdImageSource('upload');
    setIsDraggingPrimary(false);
    setIsDraggingGallery(false);
    setProdGalleryImages([]);
    setProdImageMode('single');
    setProdStock(15);
    setProdFeatured(false);
    setProdVideoUrl('');
    setProdSizes([]);
    setProdSizePrices({});
    setNewSizeInput('');
    setNumericSizeVal('');
    setNumericSizeUnit('none');
    setCustomNumericSuffix('');
    setShowRangeTool(false);
    setProdColors([]);
    setNewColorInput('');
    setNewColorHex('#1e3a8a');
    setDisplaySpecificColor(true);
    setProdDisplayOrder('');
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    if (!hasPermission('product.update')) {
      showNotification('error', 'Access Denied', 'Permission required: product.update to edit products.');
      return;
    }
    setEditingProduct(product);
    setProductFormError(null);
    setProdTitle(product.title);
    setProdSlug(product.slug || generateProductSlug(product.title));
    setIsSlugManuallyEdited(true);
    setProdPrice(product.price);
    setProdOriginalPrice(product.originalPrice || 0);

    // Root cause fix & debugging:
    // Support both camelCase (buyingPrice) and snake_case (buying_price) representations.
    // If the product in the local table was loaded before authentication was elevated,
    // also fetch the fresh single-product details asynchronously to ensure the persisted
    // buying price is reliably populated into the edit form state.
    const initialBuyingPrice = product.buyingPrice != null
      ? product.buyingPrice
      : ((product as any).buying_price != null ? (product as any).buying_price : '');
    setProdBuyingPrice(initialBuyingPrice);
    setShowBuyingPrice(false);
    setShowUnitProfit(false);

    if (isSuperAdmin || hasPermission('product.view_buying_price') || hasPermission('product.manage_buying_price')) {
      productsApi.getById(product.id).then((freshProduct) => {
        if (freshProduct) {
          const freshBp = freshProduct.buyingPrice != null
            ? freshProduct.buyingPrice
            : ((freshProduct as any).buying_price != null ? (freshProduct as any).buying_price : null);
          if (freshBp != null) {
            setProdBuyingPrice(freshBp);
            setEditingProduct((prev) => (prev && prev.id === product.id ? { ...prev, buyingPrice: freshBp } : prev));
          }
        }
      }).catch(() => {});
    }

    setProdCategory(product.categoryId);
    setProdDescription(product.description);
    setShowDescPreview(false);
    setProdImage(product.imageUrl);
    setProdImageSource('upload');
    setIsDraggingPrimary(false);
    setIsDraggingGallery(false);

    // Extract any additional gallery images
    const extraImages = (product.images && product.images.length > 0)
      ? product.images.filter((img) => img && img.trim() && img.trim() !== product.imageUrl.trim())
      : [];
    setProdGalleryImages(extraImages);
    setProdImageMode(extraImages.length > 0 ? 'multiple' : 'single');

    setProdStock(product.stock);
    setProdFeatured(product.featured);
    setProdVideoUrl(product.videoUrl || '');
    setProdSizes(product.sizes ? [...product.sizes] : []);
    const initialSizePrices: Record<string, string> = {};
    if (product.sizePrices && typeof product.sizePrices === 'object') {
      for (const [szKey, szPriceVal] of Object.entries(product.sizePrices)) {
        if (typeof szPriceVal === 'number' && Number.isFinite(szPriceVal) && szPriceVal >= 0) {
          initialSizePrices[szKey] = String(szPriceVal);
        }
      }
    }
    setProdSizePrices(initialSizePrices);
    setNewSizeInput('');
    setNumericSizeVal('');
    setNumericSizeUnit('none');
    setCustomNumericSuffix('');
    setShowRangeTool(false);
    setProdColors(product.colors ? [...product.colors] : []);
    setNewColorInput('');
    setNewColorHex('#1e3a8a');
    setDisplaySpecificColor(true);
    setProdDisplayOrder(product.displayOrder || (product as any).display_order || '');
    setIsProductModalOpen(true);
  };

  // Description rich text formatting helpers (bold, numbered lists, bullet lists, symbols)
  const handleInsertFormatting = (prefix: string, suffix: string = '', defaultPlaceholder: string = '') => {
    const textarea = descTextareaRef.current;
    if (!textarea) {
      setProdDescription((prev) => prev + prefix + defaultPlaceholder + suffix);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentText = prodDescription;
    const selectedText = currentText.substring(start, end);

    let insertion = '';
    if (selectedText) {
      insertion = `${prefix}${selectedText}${suffix}`;
    } else {
      insertion = `${prefix}${defaultPlaceholder}${suffix}`;
    }

    const newText = currentText.substring(0, start) + insertion + currentText.substring(end);
    setProdDescription(newText);

    setTimeout(() => {
      textarea.focus();
      const newCursor = start + insertion.length;
      textarea.setSelectionRange(newCursor, newCursor);
    }, 0);
  };

  const handleInsertNumberedList = () => {
    const textarea = descTextareaRef.current;
    if (!textarea) {
      setProdDescription((prev) => prev + (prev.endsWith('\n') ? '' : '\n') + '1. Feature one\n2. Feature two\n3. Feature three');
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentText = prodDescription;
    const selectedText = currentText.substring(start, end);

    if (selectedText) {
      const lines = selectedText.split('\n');
      const numbered = lines.map((line, i) => `${i + 1}. ${line.replace(/^\d+\.\s*/, '')}`).join('\n');
      const newText = currentText.substring(0, start) + numbered + currentText.substring(end);
      setProdDescription(newText);
    } else {
      const prefix = currentText.length === 0 || currentText.endsWith('\n') ? '' : '\n';
      const insertion = `${prefix}1. Feature one\n2. Feature two\n3. Feature three`;
      const newText = currentText.substring(0, start) + insertion + currentText.substring(end);
      setProdDescription(newText);
    }
    setTimeout(() => textarea.focus(), 0);
  };

  const handleInsertBulletList = () => {
    const textarea = descTextareaRef.current;
    if (!textarea) {
      setProdDescription((prev) => prev + (prev.endsWith('\n') ? '' : '\n') + '• Highlight one\n• Highlight two\n• Highlight three');
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentText = prodDescription;
    const selectedText = currentText.substring(start, end);

    if (selectedText) {
      const lines = selectedText.split('\n');
      const bulleted = lines.map((line) => `• ${line.replace(/^[•\-\*]\s*/, '')}`).join('\n');
      const newText = currentText.substring(0, start) + bulleted + currentText.substring(end);
      setProdDescription(newText);
    } else {
      const prefix = currentText.length === 0 || currentText.endsWith('\n') ? '' : '\n';
      const insertion = `${prefix}• Highlight one\n• Highlight two\n• Highlight three`;
      const newText = currentText.substring(0, start) + insertion + currentText.substring(end);
      setProdDescription(newText);
    }
    setTimeout(() => textarea.focus(), 0);
  };

  // --- VARIANT HELPER HANDLERS (Numerical Sizes & Colors) ---
  const handleAddNumericalSize = () => {
    const raw = numericSizeVal.toString().trim();
    if (!raw) return;
    let formattedSize = raw;
    if (numericSizeUnit === 'EU') formattedSize = `EU ${raw}`;
    else if (numericSizeUnit === 'US') formattedSize = `US ${raw}`;
    else if (numericSizeUnit === 'UK') formattedSize = `UK ${raw}`;
    else if (numericSizeUnit === 'inch') formattedSize = `${raw}"`;
    else if (numericSizeUnit === 'mm') formattedSize = `${raw}mm`;
    else if (numericSizeUnit === 'cm') formattedSize = `${raw}cm`;
    else if (numericSizeUnit === 'ml') formattedSize = `${raw}ml`;
    else if (numericSizeUnit === 'gm') formattedSize = `${raw}gm`;
    else if (numericSizeUnit === 'kg') formattedSize = `${raw}kg`;
    else if (numericSizeUnit === 'custom' && customNumericSuffix.trim()) {
      formattedSize = `${raw}${customNumericSuffix.trim()}`;
    }

    if (!prodSizes.includes(formattedSize)) {
      setProdSizes((prev) => [...prev, formattedSize]);
      setNumericSizeVal('');
    }
  };

  const handleAddRangeSizes = () => {
    const start = Number(rangeStart);
    const end = Number(rangeEnd);
    const step = Number(rangeStep) || 1;
    if (isNaN(start) || isNaN(end) || step <= 0 || start > end) return;

    const newItems: string[] = [];
    for (let v = start; v <= end; v += step) {
      let formatted = v.toString();
      if (rangeUnit === 'EU') formatted = `EU ${v}`;
      else if (rangeUnit === 'US') formatted = `US ${v}`;
      else if (rangeUnit === 'UK') formatted = `UK ${v}`;
      else if (rangeUnit === 'inch') formatted = `${v}"`;
      else if (rangeUnit === 'mm') formatted = `${v}mm`;
      else if (rangeUnit === 'cm') formatted = `${v}cm`;
      if (!prodSizes.includes(formatted) && !newItems.includes(formatted)) {
        newItems.push(formatted);
      }
    }
    if (newItems.length > 0) {
      setProdSizes((prev) => [...prev, ...newItems]);
      setShowRangeTool(false);
    }
  };

  const handleAddColor = () => {
    const name = newColorInput.trim();
    if (!name) return;
    const formatted = formatColorOption(name, newColorHex, displaySpecificColor);
    if (formatted && !prodColors.includes(formatted)) {
      setProdColors((prev) => [...prev, formatted]);
      setNewColorInput('');
    }
  };

  const handleProductFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericProdPrice = typeof prodPrice === 'string' ? parseInt(prodPrice, 10) : prodPrice;
    if (!prodTitle.trim() || isNaN(numericProdPrice) || numericProdPrice <= 0) {
      setProductFormError('Please enter a valid product title and price.');
      return;
    }

    const parsedSizePrices: Record<string, number> = {};
    for (const sz of prodSizes) {
      const rawPriceStr = prodSizePrices[sz];
      if (rawPriceStr !== undefined && rawPriceStr.trim() !== '') {
        const parsedSzPrice = Number(rawPriceStr.trim());
        if (!Number.isFinite(parsedSzPrice) || parsedSzPrice < 0) {
          setProductFormError(`Please enter a valid price for size "${sz}".`);
          return;
        }
        parsedSizePrices[sz] = Math.round(parsedSzPrice * 100) / 100;
      }
    }

    setProductFormError(null);
    setIsSavingProduct(true);

    const primaryImg =
      prodImage.trim() ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';

    // In multiple mode, collect valid additional gallery images; in single mode, only primaryImg is used
    const validGallery =
      prodImageMode === 'multiple'
        ? prodGalleryImages
            .map((img) => img.trim())
            .filter((img) => img && img !== primaryImg)
        : [];
    const allImages = [primaryImg, ...validGallery];

    const canManageBuying = isSuperAdmin || hasPermission('product.manage_buying_price');
    const buyingPriceVal =
      canManageBuying && prodBuyingPrice !== '' && !isNaN(Number(prodBuyingPrice))
        ? Math.max(0, Number(prodBuyingPrice))
        : undefined;

    if (editingProduct && !hasPermission('product.update')) {
      setProductFormError('Permission denied: product.update required to update products.');
      return;
    }
    if (!editingProduct && !hasPermission('product.create')) {
      setProductFormError('Permission denied: product.create required to add new products.');
      return;
    }

    try {
      if (editingProduct) {
        const res = await updateProduct(editingProduct.id, {
          title: prodTitle.trim(),
          slug: prodSlug.trim() || undefined,
          price: Number(prodPrice),
          originalPrice: prodOriginalPrice ? Number(prodOriginalPrice) : undefined,
          ...(buyingPriceVal !== undefined ? { buyingPrice: buyingPriceVal } : {}),
          categoryId: prodCategory,
          description: prodDescription.trim(),
          imageUrl: primaryImg,
          images: allImages.length > 1 ? allImages : [primaryImg],
          stock: Number(prodStock),
          featured: prodFeatured,
          displayOrder: prodDisplayOrder !== '' ? Number(prodDisplayOrder) : undefined,
          rating: editingProduct.rating ?? 5.0,
          reviewsCount: editingProduct.reviewsCount ?? 0,
          sizes: prodSizes.length > 0 ? prodSizes : undefined,
          sizePrices: prodSizes.length > 0 ? parsedSizePrices : {},
          colors: prodColors.length > 0 ? prodColors : undefined,
          videoUrl: prodVideoUrl.trim(),
        });
        if (res && res.success === false) {
          setProductFormError(res.error || 'Failed to update product in D1 database');
          return;
        }
      } else {
        const res = await addProduct({
          title: prodTitle.trim(),
          slug: prodSlug.trim() || undefined,
          price: Number(prodPrice),
          originalPrice: prodOriginalPrice ? Number(prodOriginalPrice) : undefined,
          ...(buyingPriceVal !== undefined ? { buyingPrice: buyingPriceVal } : {}),
          categoryId: prodCategory || categories[0]?.id || 'cat-general',
          description: prodDescription.trim(),
          imageUrl: primaryImg,
          images: allImages.length > 1 ? allImages : [primaryImg],
          stock: Number(prodStock),
          featured: prodFeatured,
          displayOrder: prodDisplayOrder !== '' ? Number(prodDisplayOrder) : undefined,
          rating: 5.0,
          reviewsCount: 0,
          specs: ['Standard 1-year authentic warranty', 'Verified Bangladeshi import'],
          sizes: prodSizes.length > 0 ? prodSizes : undefined,
          sizePrices:
            prodSizes.length > 0 && Object.keys(parsedSizePrices).length > 0
              ? parsedSizePrices
              : undefined,
          colors: prodColors.length > 0 ? prodColors : undefined,
          videoUrl: prodVideoUrl.trim() || undefined,
        });
        if (res && res.success === false) {
          setProductFormError(res.error || 'Failed to create product in D1 database');
          return;
        }
      }

      setIsProductModalOpen(false);
    } catch (err: any) {
      setProductFormError(err?.message || 'Error communicating with D1 database');
    } finally {
      setIsSavingProduct(false);
    }
  };

  // --- CATEGORY CRUD HANDLERS ---
  const openNewCategoryModal = () => {
    setEditingCategory(null);
    setCategoryFormError(null);
    setCatName('');
    setCatDescription('');
    setIsCategoryModalOpen(true);
  };

  const openEditCategoryModal = (category: Category) => {
    setEditingCategory(category);
    setCategoryFormError(null);
    setCatName(category.name);
    setCatDescription(category.description || '');
    setIsCategoryModalOpen(true);
  };

  const handleCategoryFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;

    setCategoryFormError(null);
    setIsSavingCategory(true);
    try {
      if (editingCategory) {
        const res = await updateCategory(editingCategory.id, {
          name: catName.trim(),
          description: catDescription.trim(),
        });
        if (res && res.success === false) {
          setCategoryFormError(res.error || 'Failed to update category in D1');
          return;
        }
      } else {
        const res = await addCategory({
          name: catName.trim(),
          description: catDescription.trim(),
        });
        if (res && res.success === false) {
          setCategoryFormError(res.error || 'Failed to create category in D1');
          return;
        }
      }
      setIsCategoryModalOpen(false);
    } catch (err: any) {
      setCategoryFormError(err?.message || 'Error communicating with D1 database');
    } finally {
      setIsSavingCategory(false);
    }
  };

  // --- COURIER PARCEL BOOKING HANDLERS ---
  const openCourierBookingModal = (order: Order, preferredCourier?: string) => {
    setCourierModalOrder(order);
    const activeCourier = courierConfigs.find((c) => c.isActive)?.code;
    const chosenCourier = preferredCourier || rowSelectedCouriers[order.id] || order.courierBooking?.provider || order.courierName || activeCourier || courierConfigs[0]?.code || 'Steadfast';
    setSelectedCourier(chosenCourier);
    setCourierBookingError(null);
    setCourierForceDuplicate(false);

    // Delivery Type: 0 = Home Delivery, 1 = Point Delivery / Hub Pickup
    setCourierDeliveryType(0);

    // Recipient Information
    setCourierRecipientName(order.customer.fullName || '');
    setCourierRecipientPhone(order.customer.phone || '');
    setCourierAltPhone('');
    setCourierRecipientEmail(order.customer.email || order.userEmail || '');
    setCourierRecipientAddress(order.customer.fullAddress || '');
    setCourierRecipientArea('');
    setCourierRecipientDistrict(order.customer.district ? formatCityDistrict(order.customer.district) : 'Dhaka');

    // Parcel Information: Cash on Delivery amount (Courier COD = Customer Due)
    const effectiveDue = order.customerDue != null && !isNaN(Number(order.customerDue))
      ? Math.max(0, Number(order.customerDue))
      : Math.max(0, Math.round(((Number(order.totalAmount) || 0) - (Number(order.advancePayment) || 0)) * 100) / 100);
    const isPaid = order.paymentStatus === 'Paid' || order.paymentStatus === 'PAID' || effectiveDue === 0;
    setCourierCodAmount(isPaid ? 0 : effectiveDue);
    setCourierWeight('0.5');

    const totalQty = Array.isArray(order.items) && order.items.length > 0
      ? order.items.reduce((sum, it) => sum + (it.quantity || 1), 0)
      : 1;
    setCourierTotalLot(totalQty);

    const desc = Array.isArray(order.items) && order.items.length > 0
      ? order.items.map((it) => `${it.product?.title || 'Product'} x ${it.quantity}`).join(', ')
      : 'E-commerce Item';
    setCourierItemDescription(desc);

    setCourierNote(order.customer.notes || `Order #${order.orderNumber} - Rongdhonu Trade`);

    // Reset temporary validation keys on open
    setInlineSfApiKey('');
    setInlineSfSecretKey('');
    setCourierBookingError(null);
  };

  const handleModalCourierChange = (newCourier: string) => {
    setSelectedCourier(newCourier);
    setCourierBookingError(null);
    setInlineSfApiKey('');
    setInlineSfSecretKey('');
  };

  const copyTrackingLink = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedTrackingId(id);
    setTimeout(() => setCopiedTrackingId(null), 2000);
  };

  const handleExecuteCourierBooking = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!courierModalOrder) return;

    if (!courierRecipientName.trim() || courierRecipientName.trim().length < 3) {
      setCourierBookingError('Recipient name must be at least 3 characters.');
      return;
    }

    const cleanPhone = courierRecipientPhone.trim().replace(/[^0-9]/g, '');
    const bdPhoneRegex = /^01[3-9]\d{8}$/;
    if (!bdPhoneRegex.test(cleanPhone)) {
      setCourierBookingError('Recipient phone must be a valid 11-digit Bangladeshi mobile number (013-019XXXXXXXX).');
      return;
    }

    if (courierAltPhone.trim()) {
      const cleanAlt = courierAltPhone.trim().replace(/[^0-9]/g, '');
      if (!bdPhoneRegex.test(cleanAlt)) {
        setCourierBookingError('Alternative phone must be a valid 11-digit Bangladeshi mobile number.');
        return;
      }
    }

    if (!courierRecipientAddress.trim() || courierRecipientAddress.trim().length < 5) {
      setCourierBookingError('Delivery address must contain at least 5 characters with detailed road/house/thana.');
      return;
    }

    if (!courierRecipientDistrict.trim()) {
      setCourierBookingError('District is required for courier delivery route.');
      return;
    }

    if (courierCodAmount < 0) {
      setCourierBookingError('Cash on Delivery (COD) amount cannot be negative.');
      return;
    }

    const hasExistingConsignment = Boolean(courierModalOrder.consignmentId || courierModalOrder.courierWaybill);
    if (hasExistingConsignment && !courierForceDuplicate) {
      setCourierBookingError(
        `Order #${courierModalOrder.orderNumber} is already booked (Consignment: #${courierModalOrder.consignmentId || courierModalOrder.courierWaybill}). Please check the "Confirm duplicate booking" box below if you intend to create another parcel.`
      );
      return;
    }

    setCourierBookingError(null);
    setIsBookingLoading(true);

    try {
      const addressParts: string[] = [courierRecipientAddress.trim()];
      if (courierRecipientArea.trim() && !courierRecipientAddress.toLowerCase().includes(courierRecipientArea.toLowerCase())) {
        addressParts.push(courierRecipientArea.trim());
      }
      if (courierRecipientDistrict.trim() && !courierRecipientAddress.toLowerCase().includes(courierRecipientDistrict.toLowerCase())) {
        addressParts.push(courierRecipientDistrict.trim());
      }
      const combinedAddress = addressParts.join(', ').substring(0, 250);

      const isSf = selectedCourier.toLowerCase().includes('steadfast');
      const chosenConfig = courierConfigs.find(
        (c) => c.code.toLowerCase() === selectedCourier.toLowerCase() || c.name.toLowerCase() === selectedCourier.toLowerCase() || c.id === selectedCourier
      ) || courierConfigs[0];
      const courierDisplayName = chosenConfig?.name || selectedCourier;

      const apiKeyToSend = inlineSfApiKey.trim() || (isSf ? settings.steadfastApiKey : chosenConfig?.apiKey) || undefined;
      const secretKeyToSend = inlineSfSecretKey.trim() || (isSf ? settings.steadfastSecretKey : chosenConfig?.secretKey) || undefined;

      const res = await bookWithCourier(courierModalOrder, selectedCourier, {
        delivery_type: courierDeliveryType,
        recipient_name: courierRecipientName.trim(),
        recipient_phone: cleanPhone,
        alternative_phone: courierAltPhone.trim().replace(/[^0-9]/g, '') || undefined,
        recipient_email: courierRecipientEmail.trim() || undefined,
        recipient_address: combinedAddress,
        area: courierRecipientArea.trim() || undefined,
        district: courierRecipientDistrict.trim() || undefined,
        cod_amount: Number(courierCodAmount),
        item_description: courierItemDescription.trim() || undefined,
        total_lot: Number(courierTotalLot) || 1,
        weight: Number(courierWeight) || 0.5,
        note: courierNote.trim() || undefined,
        apiKey: apiKeyToSend,
        secretKey: secretKeyToSend,
        baseUrl: chosenConfig?.baseUrl,
        trackingUrlPattern: chosenConfig?.trackingUrlPattern,
      } as any);

      if (res.success) {
        // Clear any temporary credentials from component state immediately
        setInlineSfApiKey('');
        setInlineSfSecretKey('');
        if (res.trackingCode) {
          const pattern = chosenConfig?.trackingUrlPattern || (isSf ? 'https://steadfast.com.bd/t/{trackingCode}' : 'https://steadfast.com.bd/t/{trackingCode}');
          const trackingUrl = pattern.includes('{trackingCode}') ? pattern.replace('{trackingCode}', res.trackingCode) : `${pattern}/${res.trackingCode}`;
          copyTrackingLink(trackingUrl, res.trackingCode);
        }
        setCourierModalOrder(null);
      } else {
        setCourierBookingError(res.message || `${courierDisplayName} rejected parcel creation.`);
      }
    } catch (err: any) {
      setCourierBookingError(err?.message || `Error communicating with ${selectedCourier} Courier API.`);
    } finally {
      setIsBookingLoading(false);
    }
  };

  // Skip Courier toggle handler
  const handleSkipCourierStatusChange = (orderId: string, status: ShippingStatus) => {
    updateOrderStatus(orderId, status);
  };

  // --- ORDER EDIT & DELETE HANDLERS ---
  const handleUpdateOrderItemPrice = (index: number, newPrice: number | string) => {
    let priceToStore: number | string = newPrice;
    let numericPrice = 0;

    if (typeof newPrice === 'string') {
      const trimmed = newPrice.trim();
      if (trimmed === '') {
        priceToStore = '';
        numericPrice = 0;
      } else {
        const parsed = parseInt(trimmed, 10);
        numericPrice = isNaN(parsed) ? 0 : Math.max(0, parsed);
        priceToStore = trimmed;
      }
    } else {
      numericPrice = Math.max(0, Math.round(newPrice));
      priceToStore = numericPrice;
    }

    const nextItems = editOrderItems.map((item, i) => {
      if (i !== index) return item;
      return {
        ...item,
        product: {
          ...item.product,
          price: priceToStore,
        },
        sellingPriceSnapshot: numericPrice,
      };
    });
    setEditOrderItems(nextItems);
    const subtotal = getEditOrderSubtotal(nextItems);
    const discount = editingOrder?.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + editDeliveryFee - discount));
  };

  const handleBlurOrderItemPrice = (index: number) => {
    const item = editOrderItems[index];
    if (!item) return;
    const cur = item.product?.price;
    if (cur === '' || cur == null || isNaN(Number(cur))) {
      handleUpdateOrderItemPrice(index, 0);
    } else {
      handleUpdateOrderItemPrice(index, Math.max(0, parseInt(String(cur), 10)));
    }
  };

  const handleAdjustOrderItemPriceDelta = (index: number, delta: number) => {
    const currentPrice = Number(editOrderItems[index]?.product?.price || 0);
    const targetPrice = Math.max(0, Math.round(currentPrice + delta));
    handleUpdateOrderItemPrice(index, targetPrice);
  };

  const handleResetOrderItemToPublishedPrice = (index: number) => {
    const item = editOrderItems[index];
    if (!item) return;
    const published = products.find((p) => p.id === item.product?.id);
    const catalogPrice = published
      ? getProductSizePrice(published, item.selectedSize)
      : Number(item.product?.price || 0);
    handleUpdateOrderItemPrice(index, catalogPrice);
  };

  const handleUpdateOrderItemQuantity = (index: number, newQty: number) => {
    const validQty = Math.max(1, Math.round(newQty));
    const nextItems = editOrderItems.map((item, i) => {
      if (i !== index) return item;
      return {
        ...item,
        quantity: validQty,
      };
    });
    setEditOrderItems(nextItems);
    const subtotal = getEditOrderSubtotal(nextItems);
    const discount = editingOrder?.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + editDeliveryFee - discount));
  };

  const handleUpdateOrderItemSize = (index: number, newSize: string) => {
    const trimmedSize = newSize.trim() || undefined;
    const nextItems = editOrderItems.map((item, i) => {
      if (i !== index) return item;
      const published = products.find((p) => p.id === item.product?.id);
      const hasSizePrices = Boolean(
        published?.sizePrices && Object.keys(published.sizePrices).length > 0
      );
      if (hasSizePrices && published) {
        const sizeUnitPrice = getProductSizePrice(published, trimmedSize);
        return {
          ...item,
          selectedSize: trimmedSize,
          product: {
            ...item.product,
            price: sizeUnitPrice,
          },
          sellingPriceSnapshot: sizeUnitPrice,
        };
      }
      return {
        ...item,
        selectedSize: trimmedSize,
      };
    });
    setEditOrderItems(nextItems);
    const subtotal = getEditOrderSubtotal(nextItems);
    const discount = editingOrder?.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + editDeliveryFee - discount));
  };

  const handleUpdateOrderItemColor = (index: number, newColor: string) => {
    const nextItems = editOrderItems.map((item, i) => {
      if (i !== index) return item;
      return {
        ...item,
        selectedColor: newColor.trim() || undefined,
      };
    });
    setEditOrderItems(nextItems);
  };

  const handleRemoveOrderItem = (index: number) => {
    if (editOrderItems.length <= 1) {
      showNotification('error', 'Cannot Remove Item', 'An order must contain at least one product.');
      return;
    }
    const nextItems = editOrderItems.filter((_, i) => i !== index);
    setEditOrderItems(nextItems);
    const subtotal = getEditOrderSubtotal(nextItems);
    const discount = editingOrder?.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + editDeliveryFee - discount));
  };

  const handleAddPublishedProductToOrder = () => {
    if (!selectedAddProductId) return;
    const pub = products.find((p) => p.id === selectedAddProductId);
    if (!pub) return;

    const defaultSize = pub.sizes?.[0];
    const resolvedPrice = getProductSizePrice(pub, defaultSize);
    const existingIdx = editOrderItems.findIndex(
      (it) => it.product?.id === pub.id && it.selectedSize === defaultSize
    );
    let nextItems: any[];
    if (existingIdx >= 0) {
      nextItems = editOrderItems.map((it, idx) =>
        idx === existingIdx ? { ...it, quantity: (it.quantity || 1) + 1 } : it
      );
    } else {
      const newItem = {
        product: { ...pub, price: resolvedPrice },
        quantity: 1,
        selectedSize: defaultSize,
        selectedColor: pub.colors?.[0],
        sellingPriceSnapshot: resolvedPrice,
        buyingPriceSnapshot: pub.buyingPrice,
      };
      nextItems = [...editOrderItems, newItem];
    }
    setEditOrderItems(nextItems);
    const subtotal = getEditOrderSubtotal(nextItems);
    const discount = editingOrder?.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + editDeliveryFee - discount));
    setSelectedAddProductId('');
    setIsAddItemToOrderOpen(false);
  };

  const openEditOrderModal = (order: Order) => {
    setEditingOrder(order);
    const initialItems = order.items ? JSON.parse(JSON.stringify(order.items)) : [];
    setEditOrderItems(initialItems);
    setOrderItemCustomAdjust({});
    setIsAddItemToOrderOpen(false);
    setSelectedAddProductId('');
    setEditCustomerName(order.customer.fullName);
    setEditCustomerPhone(order.customer.phone);
    setEditCustomerDistrict(order.customer.district ? formatCityDistrict(order.customer.district) : '');
    setEditCustomerAddress(order.customer.fullAddress);
    setEditCustomerNotes(order.customer.notes || '');
    const zone = order.customer.deliveryZone || 'inside_dhaka';
    setEditCustomerZone(zone);
    const fee = order.deliveryFee || (zone === 'inside_dhaka' ? (settings.insideDhakaFee || 80) : (settings.outsideDhakaFee || 150));
    setEditDeliveryFee(fee);
    const subtotal = getEditOrderSubtotal(initialItems) || order.subtotal;
    const discount = order.discountAmount || 0;
    setEditTotalAmount(Math.max(0, subtotal + fee - discount));
    setEditAdvancePayment(order.advancePayment != null ? Number(order.advancePayment) : 0);
    setEditAdvanceMethod(order.advancePaymentMethod || 'Cash / Advance');
    setEditAdvanceNote(order.advancePaymentNote || '');
    setEditShippingStatus(order.shippingStatus);
    setEditPaymentStatus(order.paymentStatus as any);
    setEditBankTrxId(order.transactionId || order.dbblDetails?.transactionId || '');
    setEditSenderBank(order.dbblDetails?.senderBank || '');
    setEditSenderAccount(order.dbblDetails?.senderAccountOrPhone || '');
    setEditCourierProvider(order.courierBooking?.provider || '');
    setEditCourierWaybill(order.courierBooking?.waybillId || '');
  };

  const handleAdminZoneChange = (newZone: 'inside_dhaka' | 'outside_dhaka') => {
    setEditCustomerZone(newZone);
    const fee = newZone === 'inside_dhaka' ? (settings.insideDhakaFee || 80) : (settings.outsideDhakaFee || 150);
    setEditDeliveryFee(fee);
    if (editingOrder) {
      const subtotal = getEditOrderSubtotal(editOrderItems);
      const discount = editingOrder.discountAmount || 0;
      setEditTotalAmount(Math.max(0, subtotal + fee - discount));
    }
  };

  // Data Source Guard: Resolves ONLY the persisted saved order record (never unsaved form state)
  const persistedInvoiceOrder = useMemo<Order | null>(() => {
    if (!invoiceOrderId) return null;
    const savedInStore = orders.find((o) => o.id === invoiceOrderId);
    if (savedInStore) return savedInStore;
    if (persistedInvoiceSnapshot && persistedInvoiceSnapshot.id === invoiceOrderId) {
      return persistedInvoiceSnapshot;
    }
    return null;
  }, [invoiceOrderId, orders, persistedInvoiceSnapshot]);

  // Pure read-only invoice action handler: Does NOT mutate order status, inventory, or payment data
  const handleOpenOrderInvoice = useCallback(
    (targetOrderOrId: Order | string) => {
      const targetId = typeof targetOrderOrId === 'string' ? targetOrderOrId : targetOrderOrId.id;
      const savedOrder =
        orders.find((o) => o.id === targetId) ||
        (editingOrder && editingOrder.id === targetId ? editingOrder : null) ||
        (typeof targetOrderOrId === 'object' ? targetOrderOrId : null);

      if (!savedOrder) return;

      // Deep-freeze snapshot of the persisted record so draft edits cannot leak into the invoice
      setPersistedInvoiceSnapshot(JSON.parse(JSON.stringify(savedOrder)));
      setInvoiceOrderId(savedOrder.id);
    },
    [orders, editingOrder]
  );

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;

    const subtotal = getEditOrderSubtotal(editOrderItems);
    const discount = editingOrder.discountAmount || 0;
    const totalAmount = Math.max(0, subtotal + editDeliveryFee - discount);

    const parsedAdvance = typeof editAdvancePayment === 'number'
      ? editAdvancePayment
      : (!editAdvancePayment || String(editAdvancePayment).trim() === '')
      ? 0
      : Number(editAdvancePayment);

    // Validation 1: Valid numeric format
    if (typeof editAdvancePayment === 'string' && editAdvancePayment.trim() !== '' && isNaN(Number(editAdvancePayment))) {
      showNotification('error', 'Invalid Advance Payment', 'Advance payment must be a valid numeric amount.');
      return;
    }

    // Validation 2: Non-negative
    if (parsedAdvance < 0) {
      showNotification('error', 'Invalid Advance Payment', 'Advance payment cannot be negative. Value must be 0 or more.');
      return;
    }

    // Validation 3 & 4: Advance cannot exceed order total / price reduction conflict
    if (parsedAdvance > totalAmount) {
      showNotification(
        'error',
        'Cannot Reduce Below Advance Payment',
        `Advance payment (৳${parsedAdvance.toLocaleString()}) cannot exceed the order total (৳${totalAmount.toLocaleString()}).`
      );
      return;
    }

    const validatedAdvance = parsedAdvance;
    const customerDue = Math.max(0, Math.round((totalAmount - validatedAdvance) * 100) / 100);

    let totalCost = 0;
    const enrichedItems = editOrderItems.map((it) => {
      const prodId = String(it.product?.id || (it as any).productId || '').trim();
      const unitPrice =
        it.sellingPriceSnapshot != null && !isNaN(Number(it.sellingPriceSnapshot))
          ? Number(it.sellingPriceSnapshot)
          : Number(it.product?.price || 0);
      const buyingPrice =
        it.buyingPriceSnapshot != null && !isNaN(Number(it.buyingPriceSnapshot))
          ? Number(it.buyingPriceSnapshot)
          : it.product?.buyingPrice != null && !isNaN(Number(it.product.buyingPrice))
          ? Number(it.product.buyingPrice)
          : 0;
      const qty = Number(it.quantity) || 1;
      const itemCost = buyingPrice * qty;
      const itemProfit = (unitPrice - buyingPrice) * qty;
      totalCost += itemCost;
      return {
        productId: prodId,
        quantity: qty,
        sellingPriceSnapshot: unitPrice,
        buyingPriceSnapshot: buyingPrice,
        productCost: itemCost,
        productGrossProfit: itemProfit,
        selectedColor: it.selectedColor || undefined,
        selectedSize: it.selectedSize || undefined,
        selectedVariant: (it as any).selectedVariant || undefined,
        customization: (it as any).customization || undefined,
        overrideReason: (it as any).overrideReason || undefined,
        product: {
          id: prodId,
          title: it.product?.title || '',
          price: unitPrice,
          imageUrl: it.product?.imageUrl || '',
        },
      };
    });
    // Requirement 6: Do NOT clamp loss with Math.max(0, ...)
    // Advance Payment never reduces profit
    const totalGrossProfit = subtotal - totalCost;

    let nextPaymentStatus = editPaymentStatus;
    if (validatedAdvance > 0) {
      if (customerDue === 0 && totalAmount > 0) {
        nextPaymentStatus = 'PAID' as any;
      } else if (customerDue > 0) {
        nextPaymentStatus = 'PARTIAL' as any;
      }
    } else if (validatedAdvance === 0 && (editPaymentStatus === 'PARTIAL' as any || editPaymentStatus === 'PAID' as any || editPaymentStatus === 'Paid' as any)) {
      nextPaymentStatus = (editingOrder.paymentMethod === 'dbbl' ? 'UNVERIFIED' : 'DUE') as any;
    }

    const saveRes = await updateOrder(editingOrder.id, {
      items: enrichedItems,
      subtotal,
      deliveryFee: editDeliveryFee,
      totalAmount,
      totalCost,
      totalGrossProfit,
      advancePayment: validatedAdvance,
      advancePaymentMethod: editAdvanceMethod.trim() || undefined,
      advancePaymentNote: editAdvanceNote.trim() || undefined,
      customerDue,
      dueAmount: customerDue,
      customer: {
        ...editingOrder.customer,
        fullName: editCustomerName.trim(),
        phone: editCustomerPhone.trim(),
        district: editCustomerDistrict.trim(),
        fullAddress: editCustomerAddress.trim(),
        notes: editCustomerNotes.trim(),
        deliveryZone: editCustomerZone,
      },
      shippingStatus: editShippingStatus,
      paymentStatus: nextPaymentStatus,
      transactionId: editBankTrxId.trim() || undefined,
      dbblDetails:
        editingOrder.paymentMethod === 'dbbl'
          ? {
              senderBank: editSenderBank.trim() || 'Dutch-Bangla Bank',
              senderAccountOrPhone: editSenderAccount.trim(),
              transactionId: editBankTrxId.trim(),
              depositSlipUrl: editingOrder.dbblDetails?.depositSlipUrl,
            }
          : editingOrder.dbblDetails,
      courierBooking:
        editCourierProvider && editCourierWaybill
          ? {
              provider: editCourierProvider as CourierProvider,
              waybillId: editCourierWaybill.trim(),
              consignmentId: editingOrder.courierBooking?.consignmentId || `CON-${Date.now()}`,
              trackingUrl:
                editingOrder.courierBooking?.trackingUrl ||
                `https://tracking.example.com/${editCourierWaybill.trim()}`,
              bookedAt: editingOrder.courierBooking?.bookedAt || new Date().toISOString(),
            }
          : editCourierProvider === ''
          ? undefined
          : editingOrder.courierBooking,
    });

    if (saveRes && saveRes.success === false) {
      return;
    }

    if (saveRes && saveRes.order) {
      setEditingOrder(saveRes.order);
      if (invoiceOrderId === saveRes.order.id) {
        setPersistedInvoiceSnapshot(JSON.parse(JSON.stringify(saveRes.order)));
      }
    }

    showNotification(
      'success',
      'Order Updated',
      `Order #${editingOrder.orderNumber} successfully updated with adjusted product prices (৳${totalAmount.toLocaleString()} BDT).`
    );

    setEditingOrder(null);
  };

  // --- ORDER EXPORT HANDLERS ---
  const handleOpenExportModal = () => {
    // Sync current table filters as default in modal
    setExportStatusFilter(orderStatusFilter);
    setExportPaymentFilter(orderPaymentFilter);
    if (selectedOrderIds.length > 0) {
      setExportScope('selected');
    } else {
      setExportScope('filter');
    }
    setIsExportModalOpen(true);
  };

  const handleApplyExportDatePreset = (preset: 'all' | 'today' | 'yesterday' | 'last_7_days' | 'this_month' | 'custom') => {
    setExportDatePreset(preset);
    const now = new Date();
    const toYMD = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (preset === 'all') {
      setExportStartDate('');
      setExportEndDate('');
    } else if (preset === 'today') {
      const todayStr = toYMD(now);
      setExportStartDate(todayStr);
      setExportEndDate(todayStr);
    } else if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = toYMD(y);
      setExportStartDate(yStr);
      setExportEndDate(yStr);
    } else if (preset === 'last_7_days') {
      const past = new Date(now);
      past.setDate(past.getDate() - 6);
      setExportStartDate(toYMD(past));
      setExportEndDate(toYMD(now));
    } else if (preset === 'this_month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setExportStartDate(toYMD(startOfMonth));
      setExportEndDate(toYMD(now));
    }
  };

  const handleDownloadExport = async () => {
    setIsExporting(true);
    try {
      const exportParams: {
        startDate?: string;
        endDate?: string;
        status?: string;
        paymentStatus?: string;
        search?: string;
        orderIds?: string[];
      } = {};

      if (exportScope === 'selected') {
        if (selectedOrderIds.length === 0) {
          showNotification('error', 'No Orders Selected', 'Please select at least one order to export, or choose "Export All Matching Filter".');
          setIsExporting(false);
          return;
        }
        exportParams.orderIds = selectedOrderIds;
      } else {
        if (exportStartDate.trim()) exportParams.startDate = exportStartDate.trim();
        if (exportEndDate.trim()) exportParams.endDate = exportEndDate.trim();
        if (exportStatusFilter !== 'all') exportParams.status = exportStatusFilter;
        if (exportPaymentFilter !== 'all') exportParams.paymentStatus = exportPaymentFilter;
        if (orderSearch.trim()) exportParams.search = orderSearch.trim();
      }

      const res = await orderApi.exportOrders(exportParams);
      if (!res.success || !res.blob) {
        showNotification('error', 'Export Failed', res.error || 'Failed to generate order export CSV.');
        setIsExporting(false);
        return;
      }

      // Native file download via blob URL
      const blobUrl = window.URL.createObjectURL(res.blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = blobUrl;
      downloadAnchor.download = res.filename || `orders-export-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      document.body.removeChild(downloadAnchor);

      // Revoke blob URL after small delay
      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);

      showNotification('success', 'Export Downloaded', `Successfully exported orders to ${res.filename || 'CSV file'}.`);
      setIsExportModalOpen(false);
    } catch (err: any) {
      showNotification('error', 'Export Error', err?.message || 'An error occurred while downloading order export.');
    } finally {
      setIsExporting(false);
    }
  };

  // --- PASSWORD RESET HANDLERS ---
  const handleGenerateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    // Security Hardening: Use CSPRNG crypto.getRandomValues for password generation
    const randomBytes = new Uint32Array(12);
    crypto.getRandomValues(randomBytes);
    let result = '';
    for (let i = 0; i < 12; i++) {
      result += chars.charAt(randomBytes[i] % chars.length);
    }
    setNewPasswordValue(result);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !newPasswordValue.trim()) return;

    if (newPasswordValue.trim().length < MIN_PASSWORD_LENGTH) {
      setAccountFeedback('New password must be at least 8 characters long.');
      setTimeout(() => setAccountFeedback(null), 4000);
      return;
    }

    const res = await resetCustomerPassword(resettingUser.email, newPasswordValue.trim());
    if (res.success) {
      setAccountFeedback(`Password for ${resettingUser.email} was reset to: ${newPasswordValue.trim()}`);
      setTimeout(() => setAccountFeedback(null), 6000);
      setResettingUser(null);
      setNewPasswordValue('');
    } else {
      setAccountFeedback(res.message || 'Failed to reset password.');
      setTimeout(() => setAccountFeedback(null), 4000);
    }
  };

  const handleDeleteOrder = (order: Order) => {
    const isDelivered = order.shippingStatus === 'Delivered';
    const msg = isDelivered
      ? `Are you sure you want to permanently delete Order #${order.orderNumber}?\n\n(Note: Order is already marked Delivered, inventory will NOT be restocked).`
      : `Are you sure you want to permanently delete Order #${order.orderNumber}?\n\nThis will remove the order and automatically RESTOCK ${order.items.reduce((s, i) => s + i.quantity, 0)} item(s) back into inventory.`;

    setConfirmDialog({
      isOpen: true,
      title: `Delete Order #${order.orderNumber}?`,
      message: msg,
      confirmText: 'Delete Order',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: () => {
        deleteOrder(order.id, true);
        setAccountFeedback(`Order #${order.orderNumber} deleted successfully.`);
        setTimeout(() => setAccountFeedback(null), 3500);
      },
    });
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSettingsFormDirty(true);

    // Fast data URL fallback immediately for responsive preview
    const reader = new FileReader();
    reader.onloadend = () => {
      if (reader.result) {
        updateDbblSetting('qrCodeUrl', reader.result as string);
      }
    };
    reader.readAsDataURL(file);

    try {
      const uploadRes = await uploadApi.upload(file);
      if (uploadRes.success && uploadRes.url) {
        updateDbblSetting('qrCodeUrl', uploadRes.url);
      }
    } catch {}
    e.target.value = '';
  };

  // --- SETTINGS SAVE (AWAITED PERSISTENCE TO CLOUDFLARE D1) ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission('settings.manage')) {
      setSettingsError('Access Denied: Protected store-level settings can be managed only by Super Administrator.');
      return;
    }
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      const res = await updateSettings({
        ...settingsForm,
        gtmId: settings.gtmId,
        tiktokPixelId: settings.tiktokPixelId,
        tiktokTestEventCode: settings.tiktokTestEventCode,
        fbPixelId: settings.fbPixelId,
        fbTestEventCode: settings.fbTestEventCode,
        trackingEnabled: settings.trackingEnabled,
        advancedMatchingEnabled: settings.advancedMatchingEnabled,
        trackingDebugMode: settings.trackingDebugMode,
      });
      if (res.success && res.settings) {
        setSettingsForm(res.settings);
        setIsSettingsFormDirty(false);
        setSettingsSavedNotice(true);
        setTimeout(() => setSettingsSavedNotice(false), 3500);
      } else {
        const errMessage = res.error || 'Failed to save settings to D1 database';
        setSettingsError(errMessage);
      }
    } catch (err: any) {
      setSettingsError(err?.message || 'Error communicating with D1 database');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // --- 1-CLICK COURIER DISPATCH HANDLER ---
  const handleOneClickCourierBooking = async (order: Order, courierCodeOrName?: string) => {
    if (!hasPermission('canManageOrders')) {
      setAccountFeedback('Access Denied: You lack the "canManageOrders" permission required to book couriers.');
      setTimeout(() => setAccountFeedback(null), 4000);
      return;
    }
    const defaultCourier = courierConfigs.find((c) => c.isActive)?.code || courierConfigs[0]?.code || 'Steadfast';
    const courierToUse = courierCodeOrName || rowSelectedCouriers[order.id] || defaultCourier;
    const chosenConfig = courierConfigs.find(
      (c) => c.code.toLowerCase() === courierToUse.toLowerCase() || c.name.toLowerCase() === courierToUse.toLowerCase() || c.id === courierToUse
    );
    const courierDisplayName = chosenConfig?.name || courierToUse;

    setIsBookingSteadfast(order.id);
    try {
      const res = await bookWithCourier(order, courierToUse);
      if (res.success) {
        setSteadfastNotice({
          id: order.id,
          message: res.message,
        });
        setTimeout(() => setSteadfastNotice(null), 6000);
      } else {
        setAccountFeedback(res.message || `Failed to book order with ${courierDisplayName}.`);
        setTimeout(() => setAccountFeedback(null), 4000);
      }
    } catch (err: any) {
      setAccountFeedback(err?.message || `Error occurred while communicating with ${courierDisplayName} API.`);
      setTimeout(() => setAccountFeedback(null), 4000);
    } finally {
      setIsBookingSteadfast(null);
    }
  };

  const handleOneClickSteadfastBooking = (order: Order) => handleOneClickCourierBooking(order, 'Steadfast');

  const handleBulkCourierDispatch = async () => {
    if (!hasPermission('canManageOrders')) {
      setAccountFeedback('Access Denied: You lack the "canManageOrders" permission required to dispatch orders.');
      setTimeout(() => setAccountFeedback(null), 4000);
      return;
    }
    if (selectedOrderIds.length === 0 || isBulkDispatching) return;

    const selectedSet = new Set(selectedOrderIds);
    const chosenOrders = orders.filter((o) => selectedSet.has(o.id));
    const eligibleOrders = chosenOrders.filter(
      (o) => !o.courierBooking && o.shippingStatus !== 'Cancelled' && o.shippingStatus !== 'Delivered'
    );
    const skippedCount = chosenOrders.length - eligibleOrders.length;

    if (eligibleOrders.length === 0) {
      showNotification(
        'warning',
        'No Eligible Orders Selected',
        'All selected orders are already dispatched, delivered, or cancelled.',
        4500
      );
      return;
    }

    const defaultCourier =
      bulkDispatchCourier ||
      courierConfigs.find((c) => c.isActive)?.code ||
      courierConfigs[0]?.code ||
      'Steadfast';

    setIsBulkDispatching(true);
    setBulkDispatchProgress({ done: 0, total: eligibleOrders.length });

    let bookedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < eligibleOrders.length; i++) {
        const ord = eligibleOrders[i];
        try {
          const res = await bookWithCourier(ord, defaultCourier);
          if (res.success) bookedCount++;
          else failedCount++;
        } catch {
          failedCount++;
        }
        setBulkDispatchProgress({ done: i + 1, total: eligibleOrders.length });
      }
      await refreshOrders({ silent: true });
      setSelectedOrderIds([]);
      const summaryParts = [`Booked ${bookedCount}`];
      if (skippedCount > 0) summaryParts.push(`Skipped ${skippedCount}`);
      if (failedCount > 0) summaryParts.push(`Failed ${failedCount}`);
      showNotification(
        failedCount > 0 && bookedCount === 0 ? 'error' : 'success',
        'Bulk Courier Dispatch Complete',
        summaryParts.join(' · '),
        6000
      );
    } finally {
      setIsBulkDispatching(false);
      setBulkDispatchProgress(null);
    }
  };

  // --- COURIER PARCEL STATUS SYNC HANDLERS ---
  const handleSyncSingleCourier = async (orderId: string) => {
    setSyncingOrderId(orderId);
    try {
      const res = await syncCourierStatus(orderId);
      setAccountFeedback(res.message);
      setTimeout(() => setAccountFeedback(null), 4500);
    } catch (err: any) {
      setAccountFeedback(err?.message || 'Failed to sync courier parcel status.');
      setTimeout(() => setAccountFeedback(null), 4000);
    } finally {
      setSyncingOrderId(null);
    }
  };

  const handleSyncAllCouriers = async () => {
    setIsSyncingCouriers(true);
    try {
      const res = await syncAllCourierStatuses();
      setAccountFeedback(res.message);
      setTimeout(() => setAccountFeedback(null), 5000);
    } catch (err: any) {
      setAccountFeedback(err?.message || 'Failed to synchronize courier statuses.');
      setTimeout(() => setAccountFeedback(null), 4000);
    } finally {
      setIsSyncingCouriers(false);
    }
  };

  // --- ROLE & PERMISSIONS MODAL HANDLERS ---
  const openManagePermissionsModal = (targetUser: UserAccount) => {
    // Permission Management requires: permission.manage + super_admin
    if (!currentUser || currentUser.role !== 'super_admin' || !hasPermission('permission.manage')) {
      showNotification('error', 'Access Denied', 'Only Master Super Administrators are authorized to manage permissions.');
      return;
    }
    // Super Admin accounts cannot be edited via ordinary permission editing
    if (targetUser.role === 'super_admin') {
      showNotification('warning', 'Action Prohibited', 'Super Administrator accounts cannot be modified through ordinary permission editing.');
      return;
    }
    setPermissionsModalUser(targetUser);
  };

  const handleSuperAdminPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuperAdminPwError('');

    if (!superAdminNewPw || superAdminNewPw.trim().length < MIN_PASSWORD_LENGTH) {
      setSuperAdminPwError('New password must be at least 8 characters long.');
      return;
    }

    if (superAdminNewPw !== superAdminConfirmPw) {
      setSuperAdminPwError('New password and confirmation do not match.');
      return;
    }

    const res = await changeSuperAdminPassword(superAdminNewPw.trim(), superAdminCurrentPw.trim() || undefined);
    if (!res.success) {
      setSuperAdminPwError(res.message);
    } else {
      showNotification(
        'success',
        'Password Updated Successfully! 🔐',
        'Super Admin master password has been changed in Cloudflare D1.'
      );
      setAccountFeedback('Super Admin master password changed successfully!');
      setTimeout(() => setAccountFeedback(null), 5000);
      setIsSuperAdminPwModalOpen(false);
      setSuperAdminCurrentPw('');
      setSuperAdminNewPw('');
      setSuperAdminConfirmPw('');
      setSuperAdminPwError('');
    }
  };

  const toggleCredentialPasswordVisibility = (userId: string) => {
    setVisibleCredentialsPasswords((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  };

  const renderPermissionRestrictedNotice = (permKey: string, moduleName: string) => (
    <div className="p-8 sm:p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs max-w-xl mx-auto my-12 space-y-4 animate-in fade-in duration-200">
      <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100 shadow-2xs">
        <Lock className="w-7 h-7" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-xl font-bold font-display text-slate-900">
          Access Restricted: {moduleName}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
          Your current account role does not have the <code className="bg-slate-100 px-1.5 py-0.5 rounded text-rose-600 font-mono font-bold text-xs">{permKey}</code> permission required to view or perform operations in this module.
        </p>
      </div>
      <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
        Contact the Super Administrator or store owner to adjust your RBAC permissions.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      {/* Top Admin Header Bar */}
      <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Mobile Menu Options Toggle Button */}
            <button
              type="button"
              id="admin-mobile-nav-toggle"
              onClick={() => setIsMobileNavOpen((prev) => !prev)}
              className="md:hidden p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              title="Toggle Menu Options List"
              aria-label="Toggle navigation menu"
            >
              {isMobileNavOpen ? <X className="w-5 h-5 text-rose-400" /> : <Menu className="w-5 h-5 text-slate-200" />}
            </button>

            <button
              onClick={() => setCurrentView('store')}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="Back to Storefront"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div
              onClick={() => {
                setCurrentView('store');
                setSelectedCategory(null);
                setSearchQuery('');
              }}
              className="cursor-pointer"
              title="Return to Storefront Homepage"
              role="button"
              tabIndex={0}
            >
              <BrandLogo size="sm" showText={false} />
            </div>
            <button
              onClick={() => setIsUserAccountModalOpen(true)}
              className="text-left group transition-opacity hover:opacity-90"
              title="View Admin Profile"
            >
              <h1 className="font-display font-bold text-sm sm:text-base leading-tight group-hover:text-purple-300 transition-colors">
                Rongdhonu Trade Control Center
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-[10px] text-emerald-400 font-mono">
                  {currentUser?.email || ''}
                </p>
                <span
                  className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                    currentUser?.role === 'super_admin'
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                      : currentUser?.role === 'sub_admin'
                      ? 'bg-purple-400/20 text-purple-300 border border-purple-400/40'
                      : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                  }`}
                >
                  {currentUser?.role === 'super_admin'
                    ? 'Super Admin'
                    : currentUser?.role === 'sub_admin'
                    ? 'Sub-Admin Staff'
                    : 'Admin'}
                </span>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative" ref={adminProfileDropdownRef}>
              <button
                id="admin-profile-header-btn"
                type="button"
                onClick={() => setIsAdminProfileDropdownOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1.5 border border-slate-700/60 shadow-2xs cursor-pointer"
                title="View Admin Profile & Privileges"
              >
                <User className="w-3.5 h-3.5 text-purple-400" />
                <span className="hidden sm:inline">Profile</span>
                <ChevronDown
                  className={`w-3 h-3 text-slate-400 transition-transform ${
                    isAdminProfileDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isAdminProfileDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl py-1.5 z-50 animate-scaleUp overflow-hidden text-slate-200">
                  <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-purple-700 text-white font-bold flex items-center justify-center text-xs shrink-0">
                        {currentUser?.name?.charAt(0).toUpperCase() || 'A'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-xs font-bold text-white truncate">
                            {currentUser?.name || 'Administrator'}
                          </h4>
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-purple-900/60 text-purple-300 border border-purple-700">
                            {currentUser?.role === 'super_admin'
                              ? 'Super Admin'
                              : currentUser?.role === 'sub_admin'
                              ? 'Sub-Admin'
                              : 'Admin'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {currentUser?.email}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Option to access Admin Dashboard */}
                  <div className="p-2 border-b border-slate-800 bg-purple-950/20">
                    <button
                      type="button"
                      id="admin-dropdown-dashboard-btn"
                      onClick={() => {
                        setIsAdminProfileDropdownOpen(false);
                        handleSelectTab('overview');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>Admin Dashboard</span>
                      </div>
                      <span className="text-[10px] text-purple-200 font-medium">Overview</span>
                    </button>
                  </div>

                  <div className="p-1.5 space-y-0.5 text-xs">
                    <button
                      type="button"
                      id="admin-dropdown-orders-btn"
                      onClick={() => {
                        setIsAdminProfileDropdownOpen(false);
                        setUserAccountModalTab('orders');
                        setIsUserAccountModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4 text-rose-400" />
                      <span>My Orders</span>
                    </button>

                    <button
                      type="button"
                      id="admin-dropdown-profile-btn"
                      onClick={() => {
                        setIsAdminProfileDropdownOpen(false);
                        setUserAccountModalTab('profile');
                        setIsUserAccountModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <User className="w-4 h-4 text-purple-400" />
                      <span>Edit Profile Info</span>
                    </button>

                    <button
                      type="button"
                      id="admin-dropdown-privileges-btn"
                      onClick={() => {
                        setIsAdminProfileDropdownOpen(false);
                        setUserAccountModalTab('profile');
                        setIsUserAccountModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>Admin Profile & Privileges</span>
                    </button>

                    <button
                      type="button"
                      id="admin-dropdown-storefront-btn"
                      onClick={() => {
                        setIsAdminProfileDropdownOpen(false);
                        setCurrentView('store');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-300 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4 text-slate-400" />
                      <span>View Storefront</span>
                    </button>
                  </div>

                  <div className="p-1.5 border-t border-slate-800">
                    <button
                      type="button"
                      id="admin-dropdown-logout-btn"
                      onClick={handleManualLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-rose-950/30 text-rose-400 hover:text-rose-300 font-bold text-xs transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quick App Debug & Warnings Launcher (Super Admin Only) */}
            {isSuperAdmin && (
              <button
                id="admin-header-debug-btn"
                type="button"
                onClick={() => {
                  handleSelectTab('debug');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                  activeTab === 'debug'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20 ring-2 ring-amber-400/40'
                    : totalWarningsCount > 0
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="Open App Debug Panel to view warnings and system health diagnostics"
              >
                <Bug className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Debug Panel</span>
                {totalWarningsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                    {totalWarningsCount}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => setCurrentView('store')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors hidden sm:flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Storefront
            </button>

            <button
              id="admin-logout-btn"
              onClick={handleManualLogout}
              className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>

      </header>

      {/* Dashboard Body: Left Sidebar Navigation List + Main Content Area */}
      <div className="flex-1 flex flex-col md:flex-row w-full max-w-[1600px] mx-auto min-h-[calc(100vh-64px)]">
        {/* ======================================================== */}
        {/* LEFT SIDEBAR NAVIGATION: 10 MENU OPTIONS LIST            */}
        {/* ======================================================== */}
        <AdminSidebar
          activeTab={activeTab}
          setActiveTab={handleSelectTab}
          isMobileNavOpen={isMobileNavOpen}
          setIsMobileNavOpen={setIsMobileNavOpen}
          ordersCount={totalOrdersCount}
          productsCount={products.length}
          reviewsCount={reviews.length}
          pendingReviewsCount={reviews.filter((r) => r.status === 'pending').length}
          featuredProductsCount={featuredProductsCount}
          categoriesCount={categories.length}
          slidesCount={slides.length}
          couriersCount={courierConfigs.length}
          couponsCount={coupons.length}
          usersCount={users.length}
          pendingOrdersCount={pendingOrdersCount}
          lowStockProductsCount={products.filter((p) => p.stock < 5).length}
          hasPermission={hasPermission}
          orderStatusFilter={orderStatusFilter}
          setOrderStatusFilter={setOrderStatusFilter}
          productStockFilter={productStockFilter}
          setProductStockFilter={setProductStockFilter}
          settingsSectionFilter={settingsSectionFilter}
          setSettingsSectionFilter={setSettingsSectionFilter}
          openAddModal={openNewProductModal}
          openAddCategoryModal={openNewCategoryModal}
          openCreateUserModal={() => setIsUserAccountModalOpen(true)}
          currentUser={currentUser}
          setCurrentView={setCurrentView}
        />

        {/* ======================================================== */}
        {/* MAIN CONTENT PANE (RIGHT OF SIDEBAR)                     */}
        {/* ======================================================== */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 bg-slate-100 overflow-y-auto">
        {/* ============================================================ */}
        {/* TAB 1: OVERVIEW & ANALYTICS                                  */}
        {/* ============================================================ */}
        {activeTab === 'overview' && (
          <ErrorBoundary compact fallbackTitle="Overview Unavailable" fallbackMessage="Could not load overview metrics.">
            <React.Suspense fallback={<AdminTabFallback />}>
              <AdminOverviewTab
                overviewFocusFilter={overviewFocusFilter}
                setOverviewFocusFilter={setOverviewFocusFilter}
                isSuperAdmin={isSuperAdmin}
                setActiveTab={setActiveTab}
                todayProfit={todayProfit}
                monthProfit={monthProfit}
                totalOrdersCount={totalOrdersCount}
                setOrderStatusFilter={setOrderStatusFilter}
                totalDeliveryValue={totalDeliveryValue}
                cancelledOrdersCount={cancelledOrdersCount}
                orders={orders}
                totalCancelledProductsValue={totalCancelledProductsValue}
                pendingOrdersCount={pendingOrdersCount}
                shippedOrdersCount={shippedOrdersCount}
                deliveredOrdersCount={deliveredOrdersCount}
                totalRevenue={totalRevenue}
                totalProductsCount={totalProductsCount}
                categories={categories}
                lowStockProducts={lowStockProducts}
                hasPermission={hasPermission}
                openEditProductModal={openEditProductModal}
                setProductStockFilter={setProductStockFilter}
              />
            </React.Suspense>
          </ErrorBoundary>
        )}

        {/* ============================================================ */}
        {/* TAB 2: ORDERS & COURIER LOGISTICS                            */}
        {/* ============================================================ */}
        {activeTab === 'orders' && (
          !hasPermission('canManageOrders') ? (
            renderPermissionRestrictedNotice('canManageOrders', 'Order Management')
          ) : (
            <ErrorBoundary compact fallbackTitle="Orders Unavailable" fallbackMessage="Could not load order management module.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminOrdersTab
                  hasPermission={hasPermission}
                  isSuperAdmin={isSuperAdmin}
                  canViewBuyingPrice={canViewBuyingPrice}
                  canViewProfit={canViewProfit}
                  canManageOrders={canManageOrders}
                  orderSoundEnabled={orderSoundEnabled}
                  setOrderSoundEnabled={setOrderSoundEnabled}
                  showNotification={showNotification}
                  showOrderCostProfit={showOrderCostProfit}
                  setShowOrderCostProfit={setShowOrderCostProfit}
                  fetchBlockedIps={fetchBlockedIps}
                  setIsIpBlacklistModalOpen={setIsIpBlacklistModalOpen}
                  blockedIpsCount={blockedIps.length}
                  blockedIpSet={blockedIpSet}
                  setPhoneActionError={setPhoneActionError}
                  setPhoneActionFeedback={setPhoneActionFeedback}
                  setIsPhoneBlacklistModalOpen={setIsPhoneBlacklistModalOpen}
                  blockedPhonesCount={blockedPhonesList.length}
                  blockedPhoneSet={blockedPhoneSet}
                  handleOpenExportModal={handleOpenExportModal}
                  setExportScope={setExportScope}
                  handleSyncAllCouriers={handleSyncAllCouriers}
                  isSyncingCouriers={isSyncingCouriers}
                  orderStatusFilter={orderStatusFilter}
                  setOrderStatusFilter={setOrderStatusFilter}
                  orderSearch={orderSearch}
                  setOrderSearch={setOrderSearch}
                  orderPaymentFilter={orderPaymentFilter}
                  setOrderPaymentFilter={setOrderPaymentFilter}
                  orderSortBy={orderSortBy}
                  setOrderSortBy={setOrderSortBy}
                  totalOrdersCount={totalOrdersCount}
                  pendingOrdersCount={pendingOrdersCount}
                  shippedOrdersCount={shippedOrdersCount}
                  deliveredOrdersCount={deliveredOrdersCount}
                  cancelledOrdersCount={cancelledOrdersCount}
                  orderTotalCount={orderTotalCount}
                  displayedOrders={displayedOrders}
                  selectedOrderIds={selectedOrderIds}
                  setSelectedOrderIds={setSelectedOrderIds}
                  bulkDispatchCourier={bulkDispatchCourier}
                  setBulkDispatchCourier={setBulkDispatchCourier}
                  courierConfigs={courierConfigs}
                  isBulkDispatching={isBulkDispatching}
                  handleBulkCourierDispatch={handleBulkCourierDispatch}
                  bulkDispatchProgress={bulkDispatchProgress}
                  expandedOrderIds={expandedOrderIds}
                  setExpandedOrderIds={setExpandedOrderIds}
                  toggleOrderExpanded={toggleOrderExpanded}
                  rowSelectedCouriers={rowSelectedCouriers}
                  setRowSelectedCouriers={setRowSelectedCouriers}
                  updateOrderStatus={updateOrderStatus}
                  handleUnblockPhone={handleUnblockPhone}
                  handlePromptBlockPhone={handlePromptBlockPhone}
                  handleUnblockIp={handleUnblockIp}
                  handlePromptBlockIp={handlePromptBlockIp}
                  setPreviewSlipUrl={setPreviewSlipUrl}
                  verifyAndMarkPaid={verifyAndMarkPaid}
                  copyTrackingLink={copyTrackingLink}
                  copiedTrackingId={copiedTrackingId}
                  syncingOrderId={syncingOrderId}
                  handleSyncSingleCourier={handleSyncSingleCourier}
                  isBookingSteadfast={isBookingSteadfast}
                  handleOneClickCourierBooking={handleOneClickCourierBooking}
                  openCourierBookingModal={openCourierBookingModal}
                  steadfastNotice={steadfastNotice}
                  handleSkipCourierStatusChange={handleSkipCourierStatusChange}
                  handleOpenOrderInvoice={handleOpenOrderInvoice}
                  openEditOrderModal={openEditOrderModal}
                  handleDeleteOrder={handleDeleteOrder}
                  orderPage={orderPage}
                  setOrderPage={setOrderPage}
                  orderPageSize={orderPageSize}
                  setOrderPageSize={setOrderPageSize}
                  orderTotalPages={orderTotalPages}
                  isOrdersLoading={isOrdersLoading}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 3: PRODUCT MANAGEMENT                                    */}
        {/* ============================================================ */}
        {activeTab === 'products' && (
          !hasPermission('product.view') ? (
            renderPermissionRestrictedNotice('product.view', 'Product Management & Stock Management')
          ) : (
            <ErrorBoundary compact fallbackTitle="Products Unavailable" fallbackMessage="Could not load product management module.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminProductsTab
                  products={products}
                  categories={categories}
                  featuredProducts={featuredProducts}
                  reviews={reviews}
                  hasPermission={hasPermission}
                  isSuperAdmin={isSuperAdmin}
                  showNotification={showNotification}
                  productSearch={productSearch}
                  setProductSearch={setProductSearch}
                  openNewProductModal={openNewProductModal}
                  openEditProductModal={openEditProductModal}
                  productsSubView={productsSubView}
                  setProductsSubView={setProductsSubView}
                  productStockFilter={productStockFilter}
                  setProductStockFilter={setProductStockFilter}
                  productCategoryFilter={productCategoryFilter}
                  setProductCategoryFilter={setProductCategoryFilter}
                  sequenceTargetCategoryId={sequenceTargetCategoryId}
                  reorderCategoryProducts={reorderCategoryProducts}
                  toggleProductFeatured={toggleProductFeatured}
                  filterLowStockOnly={filterLowStockOnly}
                  setFilterLowStockOnly={setFilterLowStockOnly}
                  increaseStock={increaseStock}
                  stockSuccessNotice={stockSuccessNotice}
                  setStockSuccessNotice={setStockSuccessNotice}
                  stockQuickAddAmount={stockQuickAddAmount}
                  setStockQuickAddAmount={setStockQuickAddAmount}
                  inStockProductsCount={inStockProductsCount}
                  lowStockProductsCount={lowStockProducts.length}
                  outOfStockProductsCount={outOfStockProductsCount}
                  featuredProductsCount={featuredProductsCount}
                  displayedProducts={displayedProducts}
                  setSelectedReviewProductFilter={setSelectedReviewProductFilter}
                  handleSelectTab={handleSelectTab}
                  setConfirmDialog={setConfirmDialog}
                  deleteProduct={deleteProduct}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB: CUSTOMER REVIEWS MODERATION                             */}
        {/* ============================================================ */}
        {activeTab === 'reviews' && (
          !(hasPermission('reviews.view') || hasPermission('review.view')) ? (
            renderPermissionRestrictedNotice('reviews.view', 'Customer Reviews Moderation')
          ) : (
            <React.Suspense fallback={<AdminTabFallback />}>
              <AdminReviewsTab
                products={products}
                currentUser={currentUser}
                onRefreshProducts={refreshProductsByIds ? () => refreshProductsByIds(products.map((p) => p.id)) : undefined}
                onRefreshReviews={refreshReviews}
                initialProductFilter={selectedReviewProductFilter}
                onBackToProducts={() => {
                  setSelectedReviewProductFilter('all');
                  handleSelectTab('products');
                }}
              />
            </React.Suspense>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 4: CATEGORIES CRUD                                       */}
        {/* ============================================================ */}
        {activeTab === 'categories' && (
          !hasPermission('canManageCategories') ? (
            renderPermissionRestrictedNotice('canManageCategories', 'Categories Management')
          ) : (
            <ErrorBoundary compact fallbackTitle="Categories Unavailable" fallbackMessage="Could not load categories management module.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminCategoriesTab
                  categories={categories}
                  products={products}
                  displayedCategories={displayedCategories}
                  categorySearch={categorySearch}
                  setCategorySearch={setCategorySearch}
                  categoryFilter={categoryFilter}
                  setCategoryFilter={setCategoryFilter}
                  openNewCategoryModal={openNewCategoryModal}
                  openEditCategoryModal={openEditCategoryModal}
                  deleteCategory={deleteCategory}
                  setActiveTab={setActiveTab}
                  setProductCategoryFilter={setProductCategoryFilter}
                  setProductStockFilter={setProductStockFilter}
                  setSequenceTargetCategoryId={setSequenceTargetCategoryId}
                  setProductsSubView={setProductsSubView}
                  setConfirmDialog={setConfirmDialog}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 5: STORE SETTINGS                                        */}
        {/* ============================================================ */}
        {activeTab === 'settings' && (
          !hasPermission('settings.manage') ? (
            renderPermissionRestrictedNotice('settings.manage', 'Store Settings & Configuration (Super Admin Only)')
          ) : (
            <ErrorBoundary compact fallbackTitle="Settings Unavailable" fallbackMessage="Could not load store settings module.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminSettingsTab
                  settings={settings}
                  settingsForm={settingsForm}
                  setSettingsForm={setSettingsForm}
                  isSettingsFormDirty={isSettingsFormDirty}
                  setIsSettingsFormDirty={setIsSettingsFormDirty}
                  isSavingSettings={isSavingSettings}
                  settingsSavedNotice={settingsSavedNotice}
                  settingsError={settingsError}
                  setSettingsError={setSettingsError}
                  settingsSectionFilter={settingsSectionFilter}
                  setSettingsSectionFilter={setSettingsSectionFilter}
                  handleSaveSettings={handleSaveSettings}
                  updateSetting={updateSetting}
                  updateDbblSetting={updateDbblSetting}
                  updateFooterSetting={updateFooterSetting}
                  handleQrUpload={handleQrUpload}
                  showInlineSfKeys={showInlineSfKeys}
                  setShowInlineSfKeys={setShowInlineSfKeys}
                  isTestingSettingsSf={isTestingSettingsSf}
                  setIsTestingSettingsSf={setIsTestingSettingsSf}
                  settingsSfTestResult={settingsSfTestResult}
                  setSettingsSfTestResult={setSettingsSfTestResult}
                  showTelegramToken={showTelegramToken}
                  setShowTelegramToken={setShowTelegramToken}
                  isTestingTelegram={isTestingTelegram}
                  setIsTestingTelegram={setIsTestingTelegram}
                  telegramTestResult={telegramTestResult}
                  setTelegramTestResult={setTelegramTestResult}
                  resetToDefaultSeed={resetToDefaultSeed}
                  setConfirmDialog={setConfirmDialog}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 6: HERO SLIDES MANAGEMENT                                 */}
        {/* ============================================================ */}
        {activeTab === 'slides' && (
          !hasPermission('canManageSettings') ? (
            renderPermissionRestrictedNotice('canManageSettings', 'Hero Slides')
          ) : (
            <ErrorBoundary compact fallbackTitle="Slides Unavailable" fallbackMessage="Could not load hero slides manager.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminSlidesTab
                  slides={slides}
                  categories={categories}
                  onAddSlide={addSlide}
                  onUpdateSlide={updateSlide}
                  onDeleteSlide={deleteSlide}
                  onResetSlides={resetSlides}
                  onReorderSlides={reorderSlides}
                  canManageSlides={hasPermission('canManageSettings')}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 7: COURIER APIS MANAGEMENT                               */}
        {/* ============================================================ */}
        {activeTab === 'couriers' && (
          !hasPermission('canManageSettings') ? (
            renderPermissionRestrictedNotice('canManageSettings', 'Courier APIs')
          ) : (
            <ErrorBoundary compact fallbackTitle="Couriers Unavailable" fallbackMessage="Could not load courier management.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminCouriersTab
                  courierConfigs={courierConfigs}
                  onAddCourier={addCourierConfig}
                  onUpdateCourier={updateCourierConfig}
                  onDeleteCourier={deleteCourierConfig}
                  onResetCouriers={resetCourierConfigs}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 8: USER & ADMIN ACCOUNTS MANAGEMENT                      */}
        {/* ============================================================ */}
        {activeTab === 'users' && (
          !hasPermission('canManageAccounts') ? (
            renderPermissionRestrictedNotice('canManageAccounts', 'Accounts Directory')
          ) : (
            <ErrorBoundary compact fallbackTitle="Accounts Unavailable" fallbackMessage="Could not load accounts directory module.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminUsersTab
                  users={users}
                  displayedUsers={displayedUsers}
                  currentUser={currentUser}
                  hasPermission={hasPermission}
                  setSuperAdminCurrentPw={setSuperAdminCurrentPw}
                  setSuperAdminNewPw={setSuperAdminNewPw}
                  setSuperAdminConfirmPw={setSuperAdminConfirmPw}
                  setSuperAdminPwError={setSuperAdminPwError}
                  setIsSuperAdminPwModalOpen={setIsSuperAdminPwModalOpen}
                  setAuthModalMode={setAuthModalMode}
                  setIsAuthModalOpen={setIsAuthModalOpen}
                  selectedStaffUserId={selectedStaffUserId}
                  setSelectedStaffUserId={setSelectedStaffUserId}
                  openManagePermissionsModal={openManagePermissionsModal}
                  accountFeedback={accountFeedback}
                  setAccountFeedback={setAccountFeedback}
                  accountRoleFilter={accountRoleFilter}
                  setAccountRoleFilter={setAccountRoleFilter}
                  accountSearch={accountSearch}
                  setAccountSearch={setAccountSearch}
                  setResettingUser={setResettingUser}
                  setNewPasswordValue={setNewPasswordValue}
                  setConfirmDialog={setConfirmDialog}
                  deleteUser={deleteUser}
                  visibleCredentialsPasswords={visibleCredentialsPasswords}
                  toggleCredentialPasswordVisibility={toggleCredentialPasswordVisibility}
                />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 9: MARKETING PIXELS & ADVANCED MATCHING SYNCHRONIZATION   */}
        {/* ============================================================ */}
        {activeTab === 'pixels' && (
          !hasPermission('canManageSettings') ? (
            renderPermissionRestrictedNotice('canManageSettings', 'Marketing Pixels & Event Tracking')
          ) : (
            <ErrorBoundary compact fallbackTitle="Pixels Unavailable" fallbackMessage="Could not load marketing pixels tab.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminMarketingPixelsTab />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* FACEBOOK BROADCASTER: UI scaffold; sending requires Meta API integration */}
        {activeTab === 'broadcaster' && (
          !hasPermission('canManageSettings') ? (
            renderPermissionRestrictedNotice('canManageSettings', 'Facebook Broadcaster')
          ) : (
            <ErrorBoundary compact fallbackTitle="Facebook Broadcaster Unavailable" fallbackMessage="Could not load Facebook Broadcaster tab.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminFacebookBroadcasterTab />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 10: PROMO VOUCHERS & DISCOUNT PERCENTAGES                */}
        {/* ============================================================ */}
        {activeTab === 'vouchers' && (
          !hasPermission('canManageSettings') ? (
            renderPermissionRestrictedNotice('canManageSettings', 'Promo Vouchers & Discounts')
          ) : (
            <ErrorBoundary compact fallbackTitle="Vouchers Unavailable" fallbackMessage="Could not load promo vouchers tab.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminVouchersTab />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 11: APP DEBUG & SYSTEM HEALTH DIAGNOSTICS (SUPER ADMIN)  */}
        {/* ============================================================ */}
        {activeTab === 'debug' && (
          !isSuperAdmin ? (
            renderPermissionRestrictedNotice('canManageSettings' as any, 'App Debug & System Health (Super Admin Only)')
          ) : (
            <ErrorBoundary compact fallbackTitle="Debug Unavailable" fallbackMessage="Could not load system debug tab.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminDebugTab onNavigateTab={(tab) => handleSelectTab(tab)} />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}

        {/* ============================================================ */}
        {/* TAB 12: PROFIT & FINANCIAL ANALYTICS (SUPER ADMIN ONLY)      */}
        {/* ============================================================ */}
        {activeTab === 'profit' && (
          !isSuperAdmin ? (
            renderPermissionRestrictedNotice('canManageSettings' as any, 'Profit & Financial Analytics (Super Admin Only)')
          ) : (
            <ErrorBoundary compact fallbackTitle="Profit Analytics Unavailable" fallbackMessage="Could not load profit analytics tab.">
              <React.Suspense fallback={<AdminTabFallback />}>
                <AdminProfitAnalyticsTab />
              </React.Suspense>
            </ErrorBoundary>
          )
        )}
        </main>
      </div>

      {/* ============================================================ */}
      {/* MODAL: STEADFAST COURIER PARCEL BOOKING FORM                 */}
      {/* ============================================================ */}
      {courierModalOrder && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 my-4 sm:my-6 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)]">
            <div className="h-2 w-full rainbow-gradient-bg shrink-0" />

            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                    <span>Courier Parcel Booking (API)</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase font-mono">
                      Live API
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dispatch Order <strong className="text-slate-800">#{courierModalOrder.orderNumber}</strong> • Select courier provider and verify dispatch parameters
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCourierModalOrder(null)}
                className="p-2 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                title="Close parcel booking"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteCourierBooking} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Existing Consignment Duplicate Warning */}
              {(courierModalOrder.consignmentId || courierModalOrder.courierWaybill) && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Warning: Parcel Already Booked</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Order #{courierModalOrder.orderNumber} already has an existing {courierModalOrder.courierName || 'courier'} consignment (ID: <strong className="font-mono">{courierModalOrder.consignmentId || 'N/A'}</strong>, Tracking: <strong className="font-mono">{courierModalOrder.courierWaybill || 'N/A'}</strong>). Re-booking will generate another consignment with the selected courier.
                  </p>
                  <label className="flex items-center gap-2 pt-1 font-bold text-[11px] text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={courierForceDuplicate}
                      onChange={(e) => setCourierForceDuplicate(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-amber-300"
                    />
                    <span>Yes, create another parcel anyway (Override duplicate check)</span>
                  </label>
                </div>
              )}

              {/* Error Notice */}
              {courierBookingError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 font-semibold leading-snug">{courierBookingError}</div>
                </div>
              )}

              {/* STEP 1: SELECT COURIER PROVIDER (DROPDOWN MENU) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="modal-courier-select" className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <span>1. Select Courier Service *</span>
                  </label>
                  <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                    {courierConfigs.length} couriers available
                  </span>
                </div>

                <select
                  id="modal-courier-select"
                  value={selectedCourier}
                  onChange={(e) => handleModalCourierChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs cursor-pointer"
                >
                  {courierConfigs.map((c) => {
                    const isConfigured = Boolean(
                      (c.code.toLowerCase().includes('steadfast') && (settings.steadfastApiKey || c.apiKey)) ||
                      c.apiKey
                    );
                    return (
                      <option key={c.id || c.code} value={c.code || c.name}>
                        {c.name} {c.isActive ? '• Active' : '• Inactive'} {isConfigured ? '✓ (API Ready)' : '⚠ (Missing API Key)'}
                      </option>
                    );
                  })}
                </select>

                {/* Selected Courier Summary Info & Quick Link */}
                {(() => {
                  const currentConfig = courierConfigs.find(
                    (c) => c.code.toLowerCase() === selectedCourier.toLowerCase() || c.name.toLowerCase() === selectedCourier.toLowerCase() || c.id === selectedCourier
                  ) || courierConfigs[0];
                  const isConfigured = Boolean(
                    (selectedCourier.toLowerCase().includes('steadfast') && Boolean(settings.steadfastApiKey || currentConfig?.hasCredentials)) ||
                    currentConfig?.hasCredentials ||
                    currentConfig?.apiKey
                  );
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600 border-t border-slate-200/60 mt-1">
                      <div className="flex items-center gap-2">
                        <span className={`inline-block w-2 h-2 rounded-full ${currentConfig?.isActive ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                        <span className="font-bold text-slate-800">{currentConfig?.name || selectedCourier}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${isConfigured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                          {isConfigured ? 'API Connected' : 'Credentials Needed'}
                        </span>
                        {currentConfig?.baseUrl && (
                          <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                            {currentConfig.baseUrl}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCourierModalOrder(null);
                          setActiveTab('couriers' as any);
                        }}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Configure in Courier APIs Tab</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Dynamic Courier API Credentials Setup (shown if keys are missing or error mentions credentials) */}
              {(() => {
                const isSf = selectedCourier.toLowerCase().includes('steadfast');
                const currentConfig = courierConfigs.find(
                  (c) => c.code.toLowerCase() === selectedCourier.toLowerCase() || c.name.toLowerCase() === selectedCourier.toLowerCase() || c.id === selectedCourier
                );
                const hasKey = isSf
                  ? Boolean(settings.steadfastApiKey || inlineSfApiKey.trim() || currentConfig?.hasCredentials)
                  : Boolean(currentConfig?.hasCredentials || currentConfig?.apiKey || inlineSfApiKey.trim());
                const isMissing = !hasKey || (courierBookingError && courierBookingError.toLowerCase().includes('credential'));
                if (!isMissing) return null;

                const courierDisplayName = currentConfig?.name || selectedCourier;
                return (
                  <div className="p-4 bg-blue-50/90 border border-blue-200 rounded-2xl text-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-blue-950">
                        <Key className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{courierDisplayName} API Credentials Required</span>
                      </div>
                      {isSf ? (
                        <a
                          href="https://portal.steadfast.com.bd/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1"
                        >
                          <span>Steadfast Portal</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : currentConfig?.baseUrl ? (
                        <span className="text-[10px] font-mono text-blue-700">
                          {currentConfig.baseUrl}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      Enter your {courierDisplayName} API Key {isSf ? 'and Secret Key' : '(and Secret Key if required)'} below. They will be saved so you can dispatch parcels immediately:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                          API Key / Access Token *
                        </label>
                        <input
                          type="text"
                          value={inlineSfApiKey}
                          onChange={(e) => {
                            setInlineSfApiKey(e.target.value);
                            if (courierBookingError) setCourierBookingError(null);
                          }}
                          placeholder={`Paste ${courierDisplayName} API Key...`}
                          className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                          Secret Key / Token {isSf ? '*' : '(Optional)'}
                        </label>
                        <input
                          type="text"
                          value={inlineSfSecretKey}
                          onChange={(e) => {
                            setInlineSfSecretKey(e.target.value);
                            if (courierBookingError) setCourierBookingError(null);
                          }}
                          placeholder={`Paste ${courierDisplayName} Secret Key...`}
                          className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2. Delivery Type Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  1. Delivery Service Type
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCourierDeliveryType(0)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      courierDeliveryType === 0
                        ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500 font-bold text-emerald-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold block">🏠 Home Delivery</span>
                      {courierDeliveryType === 0 && <Check className="w-4 h-4 text-emerald-600" />}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 block font-normal">
                      Direct door-to-door delivery to recipient address (type = 0)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCourierDeliveryType(1)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      courierDeliveryType === 1
                        ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500 font-bold text-emerald-900 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold block">📍 Point Delivery / Hub Pickup</span>
                      {courierDeliveryType === 1 && <Check className="w-4 h-4 text-emerald-600" />}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 block font-normal">
                      Recipient collects parcel from Steadfast local hub (type = 1)
                    </span>
                  </button>
                </div>
              </div>

              {/* 2. Recipient Information */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  2. Recipient Information
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Recipient Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={courierRecipientName}
                      onChange={(e) => setCourierRecipientName(e.target.value)}
                      placeholder="e.g. Tanvir Ahmed"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Recipient Phone (11-digits BD) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={courierRecipientPhone}
                      onChange={(e) => setCourierRecipientPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      maxLength={11}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Alternative Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      value={courierAltPhone}
                      onChange={(e) => setCourierAltPhone(e.target.value)}
                      placeholder="018XXXXXXXX"
                      maxLength={11}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Recipient Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={courierRecipientEmail}
                      onChange={(e) => setCourierRecipientEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Street / House / Village Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={courierRecipientAddress}
                      onChange={(e) => setCourierRecipientAddress(e.target.value)}
                      placeholder="House 12, Road 4, Sector 7"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Area / Thana (Optional)
                    </label>
                    <input
                      type="text"
                      value={courierRecipientArea}
                      onChange={(e) => setCourierRecipientArea(e.target.value)}
                      placeholder="Uttara"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    District / City <span className="text-rose-500">*</span>
                  </label>
                  <SearchableDistrictSelect
                    id="courier-booking-district-select"
                    value={courierRecipientDistrict}
                    onChange={(val) => setCourierRecipientDistrict(val)}
                    placeholder="Select City"
                  />
                </div>
              </div>

              {/* 3. Parcel Details */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  3. Parcel &amp; Payment Specifications
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      COD Collection Amount (৳) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 font-bold text-xs">৳</span>
                      <input
                        type="number"
                        required
                        min="0"
                        step="1"
                        value={courierCodAmount}
                        onChange={(e) => setCourierCodAmount(Number(e.target.value))}
                        className="w-full pl-7 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1 block font-medium">
                      {courierModalOrder.paymentStatus === 'Paid' || courierModalOrder.paymentStatus === 'PAID' || courierModalOrder.customerDue === 0
                        ? 'Order is prepaid / fully paid (Collection = ৳0)'
                        : (Number(courierModalOrder.advancePayment) || 0) > 0
                        ? `Customer Due: ৳${courierModalOrder.customerDue ?? Math.max(0, (courierModalOrder.totalAmount || 0) - (courierModalOrder.advancePayment || 0))} (Total: ৳${courierModalOrder.totalAmount} − Advance: ৳${courierModalOrder.advancePayment})`
                        : `Order total is ৳${courierModalOrder.totalAmount}`}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Parcel Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={courierWeight}
                      onChange={(e) => setCourierWeight(e.target.value)}
                      placeholder="0.5"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Total Lot (Item Qty)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={courierTotalLot}
                      onChange={(e) => setCourierTotalLot(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Item Description Summary
                  </label>
                  <input
                    type="text"
                    value={courierItemDescription}
                    onChange={(e) => setCourierItemDescription(e.target.value)}
                    placeholder="Product A x 1, Product B x 2"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Delivery Note / Special Instruction for Rider
                  </label>
                  <textarea
                    rows={2}
                    value={courierNote}
                    onChange={(e) => setCourierNote(e.target.value)}
                    placeholder="Call customer before delivery..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Form Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCourierModalOrder(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  id="confirm-courier-booking-btn"
                  type="submit"
                  disabled={isBookingLoading}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isBookingLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creating {courierConfigs.find(c => c.code.toLowerCase() === selectedCourier.toLowerCase() || c.name.toLowerCase() === selectedCourier.toLowerCase() || c.id === selectedCourier)?.name || selectedCourier} Consignment...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Book Parcel via {courierConfigs.find(c => c.code.toLowerCase() === selectedCourier.toLowerCase() || c.name.toLowerCase() === selectedCourier.toLowerCase() || c.id === selectedCourier)?.name || selectedCourier}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: PRODUCT CREATE / EDIT                                 */}
      {/* ============================================================ */}
      {isProductModalOpen && ((editingProduct && hasPermission('product.update')) || (!editingProduct && hasPermission('product.create'))) && (
        <div
          id="product-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsProductModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 my-4 sm:my-6 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)]">
            <div className="h-2 w-full rainbow-gradient-bg shrink-0" />

            {/* Modal Header (Fixed at top) */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">
                  {editingProduct ? 'Edit Product' : 'Add New Product'}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingProduct
                    ? 'Modify details, price, inventory stock, images, and variations.'
                    : 'Fill in details below to publish a new product to the catalog.'}
                </p>
              </div>
              <button
                type="button"
                id="close-product-modal-btn"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProductFormSubmit} className="flex-1 flex flex-col overflow-hidden">
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Product Title *
                  </label>
                  <input
                    id="product-modal-title"
                    type="text"
                    value={prodTitle}
                    onChange={(e) => {
                      setProdTitle(e.target.value);
                      if (!editingProduct && !isSlugManuallyEdited) {
                        setProdSlug(generateProductSlug(e.target.value));
                      }
                    }}
                    placeholder="e.g. Luxury Quartz Watch"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      SEO URL Slug
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Preview: /product/{prodSlug || '...'}
                    </span>
                  </div>
                  <input
                    id="product-modal-slug"
                    type="text"
                    value={prodSlug}
                    onChange={(e) => {
                      setIsSlugManuallyEdited(true);
                      setProdSlug(generateProductSlug(e.target.value));
                    }}
                    placeholder="e.g. excel-ep-06-20000mah-22-5w-power-bank"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    SEO-friendly URL path slug. Converts spaces to hyphens and preserves model numbers.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        Price (BDT ৳) *
                      </label>
                      {editingProduct && (
                        <span className="text-[10px] text-slate-400">
                          Published: ৳{editingProduct.price.toLocaleString()}
                        </span>
                      )}
                    </div>
                    {/* Integrated Price Stepper & Direct Keypad Input Box */}
                    {(() => {
                      const canEditSellingPrice = Boolean(!editingProduct ? hasPermission('product.create') : (isSuperAdmin || hasPermission('product.update')));
                      return (
                        <div className="space-y-1">
                          <div className={`flex items-center rounded-xl border bg-white overflow-hidden shadow-2xs ${
                            canEditSellingPrice
                              ? 'border-slate-300 focus-within:ring-2 focus-within:ring-rose-500 focus-within:border-rose-500'
                              : 'border-slate-200 bg-slate-100 opacity-80'
                          }`}>
                            <button
                              type="button"
                              disabled={!canEditSellingPrice}
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(Math.max(0, cur - 50));
                              }}
                              className={`px-3 py-2 text-slate-700 font-extrabold text-sm border-r border-slate-200 select-none ${
                                canEditSellingPrice
                                  ? 'bg-slate-100 hover:bg-slate-200 cursor-pointer active:scale-95 transition-all'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-50'
                              }`}
                              title={canEditSellingPrice ? "Decrease price by ৳50" : "Permission product.update required"}
                            >
                              -
                            </button>
                            <div className="relative flex-1">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none">৳</span>
                              <input
                                id="product-modal-price"
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                disabled={!canEditSellingPrice}
                                readOnly={!canEditSellingPrice}
                                value={prodPrice === '' ? '' : prodPrice}
                                onChange={(e) => {
                                  if (!canEditSellingPrice) return;
                                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                  setProdPrice(cleaned);
                                }}
                                onFocus={(e) => canEditSellingPrice && e.target.select()}
                                onBlur={() => {
                                  if (!canEditSellingPrice) return;
                                  if (prodPrice === '' || isNaN(Number(prodPrice))) {
                                    setProdPrice(0);
                                  } else {
                                    setProdPrice(Math.max(0, parseInt(String(prodPrice), 10)));
                                  }
                                }}
                                className={`w-full pl-6 pr-2 py-2 text-xs font-bold font-mono ${
                                  canEditSellingPrice
                                    ? 'text-slate-900 bg-transparent focus:outline-hidden'
                                    : 'text-slate-500 bg-slate-100 cursor-not-allowed select-none'
                                }`}
                                placeholder="0"
                                title={canEditSellingPrice ? "Type specific price using keypad to increase or decrease" : "Read-only"}
                                required
                              />
                            </div>
                            <button
                              type="button"
                              disabled={!canEditSellingPrice}
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(cur + 50);
                              }}
                              className={`px-3 py-2 text-slate-700 font-extrabold text-sm border-l border-slate-200 select-none ${
                                canEditSellingPrice
                                  ? 'bg-slate-100 hover:bg-slate-200 cursor-pointer active:scale-95 transition-all'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-50'
                              }`}
                              title={canEditSellingPrice ? "Increase price by ৳50" : "Permission product.update required"}
                            >
                              +
                            </button>
                          </div>
                          {!canEditSellingPrice && (
                            <p className="text-[10px] text-amber-700">
                              Permission required: product.update to edit selling price.
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    {/* Quick Increase / Decrease Preset Controls */}
                    {(!editingProduct || isSuperAdmin || hasPermission('product.update')) && (
                      <div className="space-y-1.5 mt-2">
                        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight pl-1">
                            Quick:
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(Math.max(0, cur - 100));
                              }}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Decrease by ৳100"
                            >
                              -100
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(Math.max(0, cur - 50));
                              }}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Decrease by ৳50"
                            >
                              -50
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(cur + 50);
                              }}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Increase by ৳50"
                            >
                              +50
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = Number(prodPrice) || 0;
                                setProdPrice(cur + 100);
                              }}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              title="Increase by ৳100"
                            >
                              +100
                            </button>
                          </div>

                          {editingProduct && Number(prodPrice) !== editingProduct.price && (
                            <button
                              type="button"
                              onClick={() => setProdPrice(editingProduct.price)}
                              className="text-[10px] text-slate-500 hover:text-slate-800 underline ml-auto cursor-pointer"
                              title="Reset to published price"
                            >
                              Reset
                            </button>
                          )}
                        </div>

                        {editingProduct && Number(prodPrice) !== editingProduct.price && (
                          <div className="text-[10px] font-medium flex items-center gap-1">
                            {Number(prodPrice) > editingProduct.price ? (
                              <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 font-bold flex items-center gap-0.5">
                                <TrendingUp className="w-2.5 h-2.5" />
                                +৳{(Number(prodPrice) - editingProduct.price).toLocaleString()} increased (+{Math.round(((Number(prodPrice) - editingProduct.price) / (editingProduct.price || 1)) * 100)}%)
                              </span>
                            ) : (
                              <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-bold flex items-center gap-0.5">
                                <TrendingDown className="w-2.5 h-2.5" />
                                -৳{(editingProduct.price - Number(prodPrice)).toLocaleString()} decreased (-{Math.round(((editingProduct.price - Number(prodPrice)) / (editingProduct.price || 1)) * 100)}%)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Original Price (Optional)
                    </label>
                    <input
                      type="number"
                      value={prodOriginalPrice}
                      onChange={(e) => setProdOriginalPrice(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>

                {/* Published product order history alert */}
                {editingProduct && (() => {
                  const ordersWithProduct = orders.filter((o) =>
                    o.items?.some((it) => it.product?.id === editingProduct.id)
                  );
                  if (ordersWithProduct.length === 0) return null;
                  return (
                    <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 flex items-start gap-2 text-xs">
                      <ShoppingBag className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-blue-900 block text-[11px]">
                          Published Product with Placed Orders ({ordersWithProduct.length} order{ordersWithProduct.length > 1 ? 's' : ''})
                        </span>
                        <p className="text-[10px] text-blue-700 leading-tight mt-0.5">
                          Customers have previously placed orders for this published product. Updating the price here updates the live website price for all future orders. To increase or decrease the price of products on already-placed customer orders, use the 'Edit' button on that specific order in the Orders tab.
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* Financial Buying Price & Calculated Profit */}
                {(() => {
                  const canViewBuying = isSuperAdmin || hasPermission('product.view_buying_price');
                  const canManageBuying = isSuperAdmin || hasPermission('product.manage_buying_price');
                  const canViewProfit = isSuperAdmin || hasPermission('product.view_profit');

                  if (!canViewBuying && !canViewProfit) return null;

                  return (
                    <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          Financial: Buying Price & Unit Profit
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          canManageBuying ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}>
                          {canManageBuying ? 'Confidential' : 'Read Only'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        {canViewBuying ? (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label htmlFor="product-modal-buying-price" className="block text-xs font-bold text-slate-700">
                                Buying Price (৳) {!canManageBuying && <span className="text-[10px] text-amber-700 font-normal">(Read Only)</span>}
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowBuyingPrice((prev) => !prev)}
                                className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-100/60 rounded-md transition-colors inline-flex items-center cursor-pointer"
                                title={showBuyingPrice ? 'Hide Buying Price' : 'Show Buying Price'}
                                aria-label={showBuyingPrice ? 'Hide Buying Price' : 'Show Buying Price'}
                              >
                                {showBuyingPrice ? (
                                  <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                                )}
                              </button>
                            </div>
                            <input
                              id="product-modal-buying-price"
                              type={showBuyingPrice ? 'number' : 'password'}
                              inputMode="numeric"
                              min="0"
                              step="any"
                              value={prodBuyingPrice}
                              readOnly={!canManageBuying}
                              disabled={!canManageBuying}
                              onChange={(e) => {
                                if (canManageBuying) {
                                  setProdBuyingPrice(e.target.value);
                                }
                              }}
                              placeholder={canManageBuying ? 'e.g. 500' : '—'}
                              className={`w-full px-3 py-2 border rounded-xl text-xs font-medium ${
                                canManageBuying
                                  ? 'bg-white border-emerald-300 text-slate-800 focus:ring-2 focus:ring-emerald-500'
                                  : 'bg-slate-100 border-slate-300 text-slate-500 cursor-not-allowed select-none'
                              }`}
                            />
                            {!canManageBuying && (
                              <p className="text-[10px] text-amber-700 mt-1">
                                product.manage_buying_price is required to edit Buying Price.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div />
                        )}
                        {canViewProfit ? (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-xs font-bold text-slate-700">
                                Unit Profit / Margin
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowUnitProfit((prev) => !prev)}
                                className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-100/60 rounded-md transition-colors inline-flex items-center cursor-pointer"
                                title={showUnitProfit ? 'Hide Profit Amount' : 'Show Profit Amount'}
                                aria-label={showUnitProfit ? 'Hide Profit Amount' : 'Show Profit Amount'}
                              >
                                {showUnitProfit ? (
                                  <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                                )}
                              </button>
                            </div>
                            <div className="px-3 py-2 bg-emerald-100/60 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 flex items-center justify-between min-h-[38px]">
                              {showUnitProfit ? (
                                <>
                                  <span>
                                    ৳ {prodBuyingPrice !== '' && !isNaN(Number(prodBuyingPrice))
                                      ? Math.max(0, Number(prodPrice) - Number(prodBuyingPrice)).toLocaleString()
                                      : (editingProduct?.unitProfit !== undefined ? Number(editingProduct.unitProfit).toLocaleString() : '—')}
                                  </span>
                                  {prodBuyingPrice !== '' && !isNaN(Number(prodBuyingPrice)) && Number(prodBuyingPrice) > 0 && Number(prodPrice) > 0 && (
                                    <span className="text-[10px] font-semibold text-emerald-700">
                                      ({Math.round(((Number(prodPrice) - Number(prodBuyingPrice)) / Number(prodPrice)) * 100)}% margin)
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="font-mono tracking-widest text-slate-500 font-semibold select-none">৳ ••••••</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div />
                        )}
                      </div>
                      <p className="text-[10px] text-emerald-700 leading-tight">
                        Buying price is strictly protected. Only authorized administrators with permission can view or manage cost and profit.
                      </p>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Category *
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Stock Quantity *
                    </label>
                    <input
                      type="number"
                      value={prodStock}
                      onChange={(e) => setProdStock(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                      required
                    />
                  </div>
                </div>

                {/* Product Images Configuration: Single Image or Multiple Images Gallery */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          Product Images & Media
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {prodImageMode === 'single'
                            ? 'Single cover photo mode'
                            : `Multiple images gallery (${1 + prodGalleryImages.length} total)`}
                        </span>
                      </div>
                    </div>

                    {/* Image Mode Switcher: Prompt to enable multiple images or stay with single */}
                    <div className="inline-flex p-0.5 bg-slate-200/80 rounded-xl border border-slate-300/70 text-xs font-bold self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setProdImageMode('single')}
                        className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                          prodImageMode === 'single'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Add just 1 single product image"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                        Single Image
                      </button>
                      <button
                        type="button"
                        onClick={() => setProdImageMode('multiple')}
                        className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                          prodImageMode === 'multiple'
                            ? 'bg-white text-rose-600 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Add multiple images for rich customer product slideshow"
                      >
                        <Images className="w-3.5 h-3.5 text-rose-600" />
                        Multiple Images ({1 + prodGalleryImages.length})
                      </button>
                    </div>
                  </div>

                  {/* Contextual User Prompt / Tip Banner */}
                  <div
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                      prodImageMode === 'single'
                        ? 'bg-blue-50/80 border-blue-200 text-blue-950'
                        : 'bg-rose-50/80 border-rose-200 text-rose-950'
                    }`}
                  >
                    <Info
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        prodImageMode === 'single' ? 'text-blue-600' : 'text-rose-600'
                      }`}
                    />
                    <div className="text-[11px] leading-relaxed">
                      {prodImageMode === 'single' ? (
                        <>
                          <strong>Single Image Mode:</strong> Upload 1 primary image below. If you want to showcase additional angles, color variants, or close-ups, click the <strong>Multiple Images</strong> tab above anytime!
                        </>
                      ) : (
                        <>
                          <strong>Multiple Images Gallery Mode:</strong> The primary cover photo is displayed on product cards and catalogs, while all gallery photos appear in an interactive customer photo carousel. You can also save with just 1 image whenever you wish.
                        </>
                      )}
                    </div>
                  </div>

                  {/* Primary / Cover Image Selection (Upload from Device) */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-800 flex items-center gap-1">
                        <span>Primary Cover Image</span>
                        <span className="text-rose-500">*</span>
                        <span className="text-[10px] text-slate-500 font-normal">
                          (Shown in catalogs & cards)
                        </span>
                      </label>
                    </div>

                    {/* Hidden input for primary file upload */}
                    <input
                      ref={primaryFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                      onChange={(e) => handlePrimaryFileSelect(e.target.files)}
                      className="hidden"
                      id="primary-product-image-file-input"
                    />

                    {/* Upload from Device Dropzone */}
                    <div className="space-y-2">
                      <div
                        id="primary-image-dropzone"
                        onClick={() => primaryFileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingPrimary(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingPrimary(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingPrimary(false);
                          handlePrimaryFileSelect(e.dataTransfer.files);
                        }}
                        className={`relative border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
                          isDraggingPrimary
                            ? 'border-rose-500 bg-rose-50/80 ring-2 ring-rose-200'
                            : 'border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shadow-2xs">
                          <UploadCloud className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            <span className="text-rose-600 underline">Click to choose a photo</span> or drag and drop here
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Supports JPG, PNG, WebP, GIF, SVG (up to 15MB)
                          </p>
                        </div>
                        {isProcessingImage && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Optimizing & loading photo...
                          </span>
                        )}
                      </div>

                      {/* Current Cover Preview Card if image is set */}
                      {prodImage && (
                        <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl shadow-2xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-lg border border-slate-200 overflow-hidden shrink-0 bg-slate-100 shadow-2xs">
                              <img
                                src={prodImage}
                                alt="Cover preview"
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src =
                                    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80';
                                }}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  Current Cover Photo
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <Check className="w-2.5 h-2.5" />
                                  Ready
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate max-w-[240px] sm:max-w-xs mt-0.5">
                                {prodImage.startsWith('data:') ? 'Photo loaded from device' : prodImage}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => primaryFileInputRef.current?.click()}
                              className="px-2.5 py-1 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => setProdImage('')}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Remove photo"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multiple Images Options & List */}
                  {prodImageMode === 'multiple' && (
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Images className="w-3.5 h-3.5 text-rose-500" />
                          Additional Gallery Photos ({prodGalleryImages.length})
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => galleryFileInputRef.current?.click()}
                            className="text-[11px] text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Upload from Device
                          </button>
                        </div>
                      </div>

                      {/* Hidden input for gallery file upload */}
                      <input
                        ref={galleryFileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                        onChange={(e) => handleGalleryFilesSelect(e.target.files)}
                        className="hidden"
                        id="gallery-product-image-file-input"
                      />

                      {/* Gallery Drag & Drop Dropzone */}
                      <div
                        id="gallery-image-dropzone"
                        onClick={() => galleryFileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingGallery(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingGallery(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingGallery(false);
                          handleGalleryFilesSelect(e.dataTransfer.files);
                        }}
                        className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-all flex items-center justify-center gap-2 ${
                          isDraggingGallery
                            ? 'border-rose-500 bg-rose-50/80 ring-2 ring-rose-200'
                            : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
                        }`}
                      >
                        <UploadCloud className="w-4 h-4 text-slate-400" />
                        <span className="text-xs font-semibold text-slate-600">
                          Drop additional photos here, or <span className="text-rose-600 font-bold underline">browse from device</span>
                        </span>
                      </div>

                      {/* Gallery Thumbnails List */}
                      {prodGalleryImages.length > 0 ? (
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {prodGalleryImages.map((imgUrl, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-slate-200 text-xs shadow-2xs group hover:border-slate-300 transition-colors"
                            >
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                                <img
                                  src={imgUrl}
                                  alt={`Gallery ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).src =
                                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80';
                                  }}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-800 text-[11px]">
                                    Gallery Photo #{idx + 2}
                                  </span>
                                  <span
                                    className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  >
                                    Device Upload
                                  </span>
                                  <span className="text-[10px] text-slate-400 truncate max-w-[160px]">
                                    {imgUrl.startsWith('data:') ? 'Local file' : imgUrl}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    // Swap with primary cover image
                                    const oldCover = prodImage;
                                    setProdImage(imgUrl);
                                    setProdGalleryImages((prev) =>
                                      prev.map((u, i) => (i === idx ? oldCover : u))
                                    );
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] transition-colors cursor-pointer"
                                  title="Set this photo as primary cover"
                                >
                                  Make Cover
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProdGalleryImages((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    );
                                  }}
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Remove this photo"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 italic bg-white p-2.5 rounded-xl border border-dashed border-slate-200 text-center">
                          No additional gallery images added yet. You can upload photos from your device above.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Product Description with Rich Formatting Toolbar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      Product Description *
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400 font-mono">
                        {prodDescription.length} chars
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDescPreview(!showDescPreview)}
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg border transition-colors flex items-center gap-1 cursor-pointer ${
                          showDescPreview
                            ? 'bg-rose-50 text-rose-600 border-rose-200'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>{showDescPreview ? 'Edit Text' : 'Preview Format'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Formatting Toolbar */}
                  <div className="p-2 bg-slate-100/90 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between flex-wrap gap-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Bold button */}
                        <button
                          type="button"
                          onClick={() => handleInsertFormatting('**', '**', 'Bold Text')}
                          className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                          title="Bold Text (**text**)"
                        >
                          <Bold className="w-3.5 h-3.5 text-slate-900" />
                          <span>Bold</span>
                        </button>

                        {/* Numbered List button */}
                        <button
                          type="button"
                          onClick={handleInsertNumberedList}
                          className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                          title="Numbered List (1. Item)"
                        >
                          <ListOrdered className="w-3.5 h-3.5 text-blue-600" />
                          <span>1, 2, 3 List</span>
                        </button>

                        {/* Bullet List button */}
                        <button
                          type="button"
                          onClick={handleInsertBulletList}
                          className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                          title="Bullet List (• Item)"
                        >
                          <List className="w-3.5 h-3.5 text-emerald-600" />
                          <span>• Bullet List</span>
                        </button>
                      </div>

                      {/* Quick symbols */}
                      <div className="flex items-center gap-1 flex-wrap pl-1 border-l border-slate-200">
                        <span className="text-[10px] text-slate-400 font-medium">Symbols:</span>
                        {['✓', '★', '⚡', '৳', '➤', '🔥', '✔', '•', '◆'].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleInsertFormatting(sym + ' ')}
                            className="w-6 h-6 rounded bg-white hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                            title={`Insert ${sym}`}
                          >
                            {sym}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {showDescPreview ? (
                    <div className="p-3.5 bg-white border border-slate-200 rounded-xl min-h-[380px] max-h-[640px] overflow-y-auto">
                      <div className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        Live Customer View Preview:
                      </div>
                      <FormattedDescription content={prodDescription || '*(No description typed yet)*'} />
                    </div>
                  ) : (
                    <textarea
                      ref={descTextareaRef}
                      rows={12}
                      value={prodDescription}
                      onChange={(e) => setProdDescription(e.target.value)}
                      placeholder="Detailed specs and description for customers... Use **bold text**, numbered lists (1. 2. 3.), bullet points (•), or quick symbols above."
                      className="w-full min-h-[260px] px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500 font-sans leading-relaxed resize-y"
                      required
                    />
                  )}
                  <p className="text-[10px] text-slate-400 italic">
                    Tip: Select text and click <strong>Bold</strong>, or click <strong>1, 2, 3 List</strong> or <strong>• Bullet List</strong> to auto-structure features and specifications.
                  </p>
                </div>

                {/* Product Video Section: Link YouTube Video for Video Play Button */}
                <div className="p-4 bg-rose-50/60 border border-rose-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-xs">
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                          Product Video (YouTube Link)
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Links a playable video to the Video Play Button on the product view page.
                        </span>
                      </div>
                    </div>
                    {prodVideoUrl && extractYouTubeVideoId(prodVideoUrl) && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                        Linked
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      YouTube Video URL (Optional)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Video className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          id="product-modal-video-url"
                          type="text"
                          value={prodVideoUrl}
                          onChange={(e) => setProdVideoUrl(e.target.value)}
                          placeholder="e.g. https://www.youtube.com/watch?v=... or https://youtu.be/..."
                          className="w-full pl-9 pr-8 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                        {prodVideoUrl && (
                          <button
                            type="button"
                            onClick={() => setProdVideoUrl('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                            title="Clear video link"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {prodVideoUrl && extractYouTubeVideoId(prodVideoUrl) && (
                        <a
                          href={prodVideoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 border border-slate-200 shrink-0 transition-colors"
                          title="Test YouTube link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Preview</span>
                        </a>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Paste any YouTube link (Standard, Shorts, or Share link). When provided, customers can click the video play button next to full-screen view to watch in a pop-up or floating window.
                    </p>

                    {/* Video Live Thumbnail Preview if valid YouTube URL */}
                    {prodVideoUrl && extractYouTubeVideoId(prodVideoUrl) && (
                      <div className="mt-2.5 p-2 bg-white border border-rose-200 rounded-xl flex items-center gap-3 shadow-2xs">
                        <div className="relative w-16 h-10 rounded-lg overflow-hidden bg-black shrink-0 border border-slate-200">
                          <img
                            src={`https://img.youtube.com/vi/${extractYouTubeVideoId(prodVideoUrl)}/hqdefault.jpg`}
                            alt="YouTube Thumbnail"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 fill-white text-white" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            YouTube Video Detected
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono truncate">
                            Video ID: {extractYouTubeVideoId(prodVideoUrl)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Custom Product Size & Color Options (Variants) */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-slate-800 text-white flex items-center justify-center shadow-xs">
                        <Layers className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Product Size & Color Options (Custom Variants)
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Optional
                    </span>
                  </div>

                  {/* 1. SIZE OPTIONS */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5 text-slate-500" />
                        Size Options ({prodSizes.length} added)
                      </label>
                      {prodSizes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setProdSizes([]);
                            setProdSizePrices({});
                          }}
                          className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Clear all sizes
                        </button>
                      )}
                    </div>

                    {/* Custom Numerical Size Options Entry Panel */}
                    <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                          <Hash className="w-3 h-3 text-indigo-600" />
                          Add Custom Numerical Sizes
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Shoes, Waist, Watch Cases, Rings, Dimensions
                        </span>
                      </div>

                      {/* Numerical Input + Unit Selector + Add Button */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <input
                            id="new-product-custom-numeric-size-input"
                            type="number"
                            step="any"
                            value={numericSizeVal}
                            onChange={(e) => setNumericSizeVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddNumericalSize();
                              }
                            }}
                            placeholder="Enter numeric value (e.g. 32, 42, 8.5, 40)"
                            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 hover:bg-white border border-slate-300 focus:bg-white rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-600 transition-colors"
                          />
                          <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>

                        <select
                          id="new-product-numeric-size-unit"
                          value={numericSizeUnit}
                          onChange={(e) => setNumericSizeUnit(e.target.value)}
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                        >
                          <option value="none">No unit (Raw number e.g. 32)</option>
                          <option value="EU">EU prefix (e.g. EU 42)</option>
                          <option value="US">US prefix (e.g. US 9)</option>
                          <option value="UK">UK prefix (e.g. UK 8)</option>
                          <option value="inch">Inches " (e.g. 32")</option>
                          <option value="mm">Millimeters mm (e.g. 40mm)</option>
                          <option value="cm">Centimeters cm (e.g. 30cm)</option>
                          <option value="ml">Volume ml (e.g. 100ml)</option>
                          <option value="gm">Grams gm (e.g. 250gm)</option>
                          <option value="kg">Kilograms kg (e.g. 1kg)</option>
                          <option value="custom">Custom Suffix...</option>
                        </select>

                        {numericSizeUnit === 'custom' && (
                          <input
                            type="text"
                            value={customNumericSuffix}
                            onChange={(e) => setCustomNumericSuffix(e.target.value)}
                            placeholder="suffix (e.g. GB, oz)"
                            className="w-24 px-2 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-600"
                          />
                        )}

                        <button
                          type="button"
                          id="add-custom-numeric-size-btn"
                          onClick={handleAddNumericalSize}
                          disabled={!numericSizeVal.toString().trim()}
                          className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          + Add Number Size
                        </button>
                      </div>

                      {/* Quick Numerical Presets */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                          <span>Quick numerical presets:</span>
                          <button
                            type="button"
                            onClick={() => setShowRangeTool(!showRangeTool)}
                            className="text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
                          >
                            {showRangeTool ? 'Hide Range Tool' : '+ Add Sequential Range...'}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          <span className="text-[10px] font-bold text-slate-400 self-center mr-1">Shoes:</span>
                          {['38', '39', '40', '41', '42', '43', '44', '45'].map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                if (!prodSizes.includes(sz)) setProdSizes((prev) => [...prev, sz]);
                              }}
                              disabled={prodSizes.includes(sz)}
                              className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-[11px] font-mono font-bold text-slate-700 disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              +{sz}
                            </button>
                          ))}

                          <span className="text-[10px] font-bold text-slate-400 self-center ml-2 mr-1">Waist:</span>
                          {['28', '30', '32', '34', '36', '38', '40'].map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                if (!prodSizes.includes(sz)) setProdSizes((prev) => [...prev, sz]);
                              }}
                              disabled={prodSizes.includes(sz)}
                              className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-[11px] font-mono font-bold text-slate-700 disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              +{sz}
                            </button>
                          ))}

                          <span className="text-[10px] font-bold text-slate-400 self-center ml-2 mr-1">Watch:</span>
                          {['38mm', '40mm', '42mm', '44mm', '45mm'].map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                if (!prodSizes.includes(sz)) setProdSizes((prev) => [...prev, sz]);
                              }}
                              disabled={prodSizes.includes(sz)}
                              className="px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-[11px] font-mono font-bold text-slate-700 disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              +{sz}
                            </button>
                          ))}
                        </div>

                        {/* Expandable Sequential Range Tool */}
                        {showRangeTool && (
                          <div className="p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 mt-2">
                            <div className="text-[11px] font-bold text-indigo-900 flex items-center justify-between">
                              <span>Generate Sequential Numerical Range</span>
                              <span className="text-[10px] text-indigo-600 font-normal">e.g. 28 to 38 in steps of 2</span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap text-xs">
                              <label className="flex items-center gap-1 font-semibold text-slate-700">
                                <span>From:</span>
                                <input
                                  type="number"
                                  value={rangeStart}
                                  onChange={(e) => setRangeStart(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                                />
                              </label>
                              <label className="flex items-center gap-1 font-semibold text-slate-700">
                                <span>To:</span>
                                <input
                                  type="number"
                                  value={rangeEnd}
                                  onChange={(e) => setRangeEnd(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                                />
                              </label>
                              <label className="flex items-center gap-1 font-semibold text-slate-700">
                                <span>Step:</span>
                                <input
                                  type="number"
                                  value={rangeStep}
                                  onChange={(e) => setRangeStep(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-14 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                                />
                              </label>
                              <select
                                value={rangeUnit}
                                onChange={(e) => setRangeUnit(e.target.value)}
                                className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                              >
                                <option value="none">No unit</option>
                                <option value="EU">EU prefix</option>
                                <option value="US">US prefix</option>
                                <option value="UK">UK prefix</option>
                                <option value="inch">" (inches)</option>
                                <option value="mm">mm</option>
                              </select>
                              <button
                                type="button"
                                onClick={handleAddRangeSizes}
                                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                              >
                                + Generate Range
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Standard Letter Sizes Quick Add */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[10px] text-slate-400 font-medium">Standard letter sizes:</span>
                      {['S', 'M', 'L', 'XL', 'XXL', 'Free Size'].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            if (!prodSizes.includes(sz)) {
                              setProdSizes((prev) => [...prev, sz]);
                            }
                          }}
                          disabled={prodSizes.includes(sz)}
                          className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:border-slate-400 text-[11px] font-semibold text-slate-700 disabled:opacity-40 disabled:hover:border-slate-200 transition-colors cursor-pointer"
                        >
                          +{sz}
                        </button>
                      ))}
                    </div>

                    {/* Freeform Custom Size Text Input */}
                    <div className="flex gap-2">
                      <input
                        id="new-product-custom-size-input"
                        type="text"
                        value={newSizeInput}
                        onChange={(e) => setNewSizeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = newSizeInput.trim();
                            if (val && !prodSizes.includes(val)) {
                              setProdSizes((prev) => [...prev, val]);
                              setNewSizeInput('');
                            }
                          }
                        }}
                        placeholder="Or type any text size (e.g. Free Size, One Size Fits All) & press Enter"
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-slate-900"
                      />
                      <button
                        type="button"
                        id="add-custom-size-btn"
                        onClick={() => {
                          const val = newSizeInput.trim();
                          if (val && !prodSizes.includes(val)) {
                            setProdSizes((prev) => [...prev, val]);
                            setNewSizeInput('');
                          }
                        }}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                      >
                        + Add Size
                      </button>
                    </div>

                    {/* Added Sizes & Individual Per-Size Pricing Table */}
                    {prodSizes.length > 0 ? (
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <div>
                            <span className="text-[11px] font-bold text-slate-800 block">
                              Set Individual Price for Each Size (Optional)
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Leave blank to use the base selling price (৳{Number(prodPrice || 0).toLocaleString()})
                            </span>
                          </div>
                          {Object.keys(prodSizePrices).length > 0 && (
                            <button
                              type="button"
                              onClick={() => setProdSizePrices({})}
                              className="text-[10px] font-bold text-slate-500 hover:text-rose-600 underline cursor-pointer"
                            >
                              Reset all to base price
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {prodSizes.map((sz, idx) => {
                            const rawCustom = prodSizePrices[sz] ?? '';
                            const hasCustom = rawCustom.trim() !== '' && !isNaN(Number(rawCustom));
                            return (
                              <div
                                key={sz}
                                className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                                  hasCustom
                                    ? 'bg-rose-50/50 border-rose-200'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold shrink-0 min-w-[44px] text-center">
                                  {sz}
                                </span>
                                <div className="relative flex-1 min-w-0">
                                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                    ৳
                                  </span>
                                  <input
                                    id={`product-size-price-${idx}`}
                                    type="number"
                                    min="0"
                                    step="any"
                                    inputMode="numeric"
                                    value={rawCustom}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setProdSizePrices((prev) => {
                                        const next = { ...prev };
                                        if (val === '') {
                                          delete next[sz];
                                        } else {
                                          next[sz] = val;
                                        }
                                        return next;
                                      });
                                    }}
                                    placeholder={`Base: ${prodPrice || 0}`}
                                    aria-label={`Price for size ${sz}`}
                                    className="w-full pl-6 pr-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProdSizes((prev) => prev.filter((_, i) => i !== idx));
                                    setProdSizePrices((prev) => {
                                      if (!(sz in prev)) return prev;
                                      const next = { ...prev };
                                      delete next[sz];
                                      return next;
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 transition-colors cursor-pointer shrink-0"
                                  title={`Remove size ${sz}`}
                                  aria-label={`Remove size ${sz}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        No size options added. Product will sell as standard single size.
                      </p>
                    )}
                  </div>

                  {/* 2. COLOR OPTIONS */}
                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-rose-500" />
                        Color Options ({prodColors.length} added)
                      </label>
                      {prodColors.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setProdColors([])}
                          className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Clear all colors
                        </button>
                      )}
                    </div>

                    {/* Option checkbox to display the specific color next to its name */}
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer select-none hover:bg-slate-50 transition-colors shadow-2xs">
                      <input
                        id="product-display-specific-color-toggle"
                        type="checkbox"
                        checked={displaySpecificColor}
                        onChange={(e) => setDisplaySpecificColor(e.target.checked)}
                        className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-slate-300 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-rose-600" />
                          Display specific color next to its name
                        </span>
                        <p className="text-[11px] text-slate-500 leading-tight">
                          Shows an authentic visual color swatch dot next to the color name so viewers and customers can easily identify the exact color shade.
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${displaySpecificColor ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                        {displaySpecificColor ? 'Enabled' : 'Disabled'}
                      </span>
                    </label>

                    {/* Color Creator Bar: Swatch Picker + Hex + Name + Add Button */}
                    <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2.5 shadow-2xs">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        {/* Visual Color Picker (Native HTML5 picker) */}
                        <div className="flex items-center gap-2 shrink-0">
                          <label
                            htmlFor="new-product-color-picker"
                            className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors shadow-2xs"
                            title="Click to pick a specific color"
                          >
                            <span
                              className="w-5 h-5 rounded-full border border-black/20 shadow-xs shrink-0"
                              style={{ backgroundColor: newColorHex }}
                            />
                            <span className="text-xs font-bold font-mono text-slate-700">
                              {newColorHex.toUpperCase()}
                            </span>
                            <input
                              id="new-product-color-picker"
                              type="color"
                              value={newColorHex}
                              onChange={(e) => setNewColorHex(e.target.value)}
                              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                            />
                          </label>
                        </div>

                        {/* Color Name Input */}
                        <input
                          id="new-product-custom-color-input"
                          type="text"
                          value={newColorInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewColorInput(val);
                            // Auto-detect hex if user types a known color name
                            const cleanKey = val.toLowerCase().replace(/[^a-z0-9]/g, '');
                            const matchHex = (POPULAR_COLOR_PALETTES.find((p) => p.name.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanKey))?.hex;
                            if (matchHex) {
                              setNewColorHex(matchHex);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddColor();
                            }
                          }}
                          placeholder="Color name (e.g. Navy Blue, Emerald Green, Space Gray, Rose Gold)"
                          className="flex-1 px-3 py-1.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-rose-500 transition-colors"
                        />

                        {/* Add Color Button */}
                        <button
                          type="button"
                          id="add-custom-color-btn"
                          onClick={handleAddColor}
                          disabled={!newColorInput.trim()}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-black disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          + Add Color
                        </button>
                      </div>

                      {/* Live Viewer Preview */}
                      <div className="flex items-center justify-between p-2 bg-slate-50 rounded-lg text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                            Viewer Preview:
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800 shadow-2xs">
                            {displaySpecificColor && (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/15 shadow-2xs shrink-0"
                                style={{ backgroundColor: newColorHex }}
                              />
                            )}
                            <span>{newColorInput.trim() || 'Color Name'}</span>
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          How viewers will see this option
                        </span>
                      </div>

                      {/* Popular Color Palettes for Instant 1-Click Addition */}
                      <div className="pt-1 space-y-1">
                        <span className="text-[10px] text-slate-400 font-medium">
                          Popular colors (click to select & pick shade):
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap max-h-24 overflow-y-auto">
                          {POPULAR_COLOR_PALETTES.map((c) => {
                            const isAdded = prodColors.some(
                              (col) => parseColorOption(col).name.toLowerCase() === c.name.toLowerCase()
                            );
                            return (
                              <button
                                key={c.name}
                                type="button"
                                onClick={() => {
                                  setNewColorInput(c.name);
                                  setNewColorHex(c.hex);
                                  if (!isAdded) {
                                    const formatted = formatColorOption(c.name, c.hex, displaySpecificColor);
                                    if (!prodColors.includes(formatted)) {
                                      setProdColors((prev) => [...prev, formatted]);
                                    }
                                  }
                                }}
                                disabled={isAdded}
                                className="px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-slate-300 text-[11px] font-semibold text-slate-700 disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: c.hex }}
                                />
                                <span>+{c.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Current Added Colors Chips */}
                    {prodColors.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {prodColors.map((col, idx) => {
                          const parsed = parseColorOption(col);
                          return (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-2xs border border-slate-800"
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/20 shadow-2xs shrink-0"
                                style={{ backgroundColor: parsed.hex }}
                              />
                              <span>{parsed.name}</span>
                              {parsed.hasExplicitHex && (
                                <span className="text-[10px] text-slate-400 font-mono font-normal">
                                  {parsed.hex}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setProdColors((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-white cursor-pointer ml-0.5"
                                title={`Remove color ${parsed.name}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        No custom color options added. Product will sell without color variant selection.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    id="product-featured-checkbox"
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
                  />
                  <label
                    htmlFor="product-featured-checkbox"
                    className="text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Feature this product on homepage hero and top highlights
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <label htmlFor="product-display-order-input" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ArrowDownUp className="w-3.5 h-3.5 text-indigo-600" />
                      Category Sequence Rank (Homepage Slot)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Customize slot number for this product in its category (1 = first at the front, 2 = second, etc.).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-bold text-slate-400">Position:</span>
                    <input
                      id="product-display-order-input"
                      type="number"
                      min="1"
                      placeholder="Auto"
                      value={prodDisplayOrder}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '') {
                          setProdDisplayOrder('');
                        } else {
                          const n = parseInt(val, 10);
                          setProdDisplayOrder(isNaN(n) ? '' : Math.max(1, n));
                        }
                      }}
                      className="w-20 px-2.5 py-1 text-center bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>
              </div>

              {/* Error Message Banner */}
              {productFormError && (
                <div className="mx-6 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{productFormError}</span>
                </div>
              )}

              {/* Action Buttons (Sticky Footer) */}
              <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center gap-3 shrink-0 z-10">
                <button
                  type="button"
                  disabled={isSavingProduct}
                  onClick={() => setIsProductModalOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  id="save-product-submit-btn"
                  type="submit"
                  disabled={isSavingProduct}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSavingProduct ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving to D1...</span>
                    </>
                  ) : (
                    editingProduct ? 'Update Product' : 'Create Product'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: CATEGORY CREATE / EDIT                                */}
      {/* ============================================================ */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="h-2 w-full rainbow-gradient-bg" />

            <form onSubmit={handleCategoryFormSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg text-slate-900">
                  {editingCategory ? 'Edit Category' : 'Add New Category'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    id="category-modal-name"
                    type="text"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Smartphone Accessories"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={catDescription}
                    onChange={(e) => setCatDescription(e.target.value)}
                    placeholder="Brief description for category banner..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {/* Admin Live Category Preview */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Category Preview
                  </span>
                  <div className="font-display font-bold text-sm text-slate-900">
                    {catName.trim() || 'Category Name'}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed break-words whitespace-pre-wrap">
                    {catDescription.trim() || 'Category description will appear here...'}
                  </p>
                </div>
              </div>

              {categoryFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{categoryFormError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSavingCategory}
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  id="save-category-submit-btn"
                  type="submit"
                  disabled={isSavingCategory}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSavingCategory ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving to D1...</span>
                    </>
                  ) : (
                    editingCategory ? 'Update Category' : 'Save Category'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ============================================================ */}
      {/* MODAL: FULL ORDER EDIT                                       */}
      {/* ============================================================ */}
      {editingOrder && (
        <div
          id="edit-order-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingOrder(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-2xl sm:max-w-3xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 my-4 sm:my-6 flex flex-col max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)]">
            <div className="h-2 w-full rainbow-gradient-bg shrink-0" />

            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-rose-600" />
                  Edit Order #{editingOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Modify customer details, increase or decrease product prices, and adjust delivery &amp; payment data.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  id="order-edit-header-invoice-btn"
                  onClick={() => handleOpenOrderInvoice(editingOrder.id)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  title="Download or print invoice from saved order record"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Download / Print Invoice</span>
                </button>
                <button
                  type="button"
                  id="close-order-modal-btn"
                  onClick={() => setEditingOrder(null)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveOrderEdit} className="flex-1 flex flex-col overflow-hidden">
              <div className="p-6 space-y-5 overflow-y-auto flex-1">

              {/* Customer Information */}
              <div className="space-y-3">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-1">
                  Customer &amp; Shipping Destination
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Recipient Full Name *
                    </label>
                    <input
                      type="text"
                      value={editCustomerName}
                      onChange={(e) => setEditCustomerName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Contact Phone *
                    </label>
                    <input
                      type="text"
                      value={editCustomerPhone}
                      onChange={(e) => setEditCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Shipping Zone *
                    </label>
                    <select
                      value={editCustomerZone}
                      onChange={(e) => handleAdminZoneChange(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500"
                    >
                      <option value="inside_dhaka">Inside Dhaka (৳{settings.insideDhakaFee || 80})</option>
                      <option value="outside_dhaka">Outside Dhaka (৳{settings.outsideDhakaFee || 150})</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      District / City
                    </label>
                    <SearchableDistrictSelect
                      id="edit-order-district-select"
                      value={editCustomerDistrict}
                      onChange={(val) => {
                        setEditCustomerDistrict(val);
                        if (val.toLowerCase().includes('dhaka')) {
                          handleAdminZoneChange('inside_dhaka');
                        } else if (val) {
                          handleAdminZoneChange('outside_dhaka');
                        }
                      }}
                      placeholder="Select City"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Full Address *
                  </label>
                  <input
                    type="text"
                    value={editCustomerAddress}
                    onChange={(e) => setEditCustomerAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Special Delivery Instructions
                  </label>
                  <input
                    type="text"
                    value={editCustomerNotes}
                    onChange={(e) => setEditCustomerNotes(e.target.value)}
                    placeholder="e.g. Call before delivery"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* ============================================================ */}
              {/* SECTION: ORDERED PRODUCTS & PRICE ADJUSTMENTS                 */}
              {/* ============================================================ */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <div>
                    <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-rose-600" />
                      Ordered Products &amp; Price Adjustments
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Increase or decrease the unit price of published products in this order. Subtotal and grand total recalculate dynamically.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddItemToOrderOpen(!isAddItemToOrderOpen)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAddItemToOrderOpen ? 'Close Catalog' : 'Add Published Product'}</span>
                  </button>
                </div>

                {/* Add product from published store catalog drawer */}
                {isAddItemToOrderOpen && (
                  <div className="p-3 bg-rose-50/50 border border-rose-200 rounded-2xl space-y-2">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Select Published Product from Website Catalog to Add:
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedAddProductId}
                        onChange={(e) => setSelectedAddProductId(e.target.value)}
                        className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                      >
                        <option value="">-- Choose a published product --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title} — Published at ৳{p.price.toLocaleString()} ({p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddPublishedProductToOrder}
                        disabled={!selectedAddProductId}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                      >
                        Add to Order
                      </button>
                    </div>
                  </div>
                )}

                {/* List of Ordered Products */}
                <div className="space-y-3">
                  {editOrderItems.map((item, idx) => {
                    const publishedProd = products.find((p) => p.id === item.product?.id);
                    const catalogPrice = publishedProd
                      ? getProductSizePrice(publishedProd, item.selectedSize)
                      : Number(item.product?.price || 0);
                    const orderUnitPrice = Number(item.product?.price || 0);
                    const delta = orderUnitPrice - catalogPrice;
                    const itemTotal = orderUnitPrice * Number(item.quantity || 1);
                    const availableSizes = Array.from(
                      new Set([
                        ...(publishedProd?.sizes || []),
                        ...(item.product?.sizes || []),
                        ...(item.selectedSize ? [item.selectedSize] : []),
                      ].filter(Boolean) as string[])
                    );
                    const availableColors = Array.from(
                      new Set([
                        ...(publishedProd?.colors || []),
                        ...(item.product?.colors || []),
                        ...(item.selectedColor ? [item.selectedColor] : []),
                      ].filter(Boolean) as string[])
                    );

                    return (
                      <div
                        key={item.product?.id ? `${item.product.id}-${idx}` : idx}
                        className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all space-y-3 shadow-2xs"
                      >
                        {/* Product Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={item.product?.imageUrl || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100'}
                              alt={item.product?.title || 'Product'}
                              className="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0 bg-slate-100"
                            />
                            <div className="min-w-0">
                              <h4 className="font-bold text-xs text-slate-900 truncate">
                                {item.product?.title || 'Unknown Product'}
                              </h4>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                                  Catalog Published: <strong className="text-slate-800">৳{catalogPrice.toLocaleString()}</strong>
                                </span>
                                {item.selectedSize && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono">
                                    Size: {item.selectedSize}
                                  </span>
                                )}
                                {item.selectedColor && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                    Color: {item.selectedColor}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {editOrderItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOrderItem(idx)}
                              className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                              title="Remove product from this order"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Variant Selection: Color & Size Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 pb-1 border-t border-slate-100">
                          {/* Color Option Selector */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label
                                htmlFor={`order-item-color-select-${idx}`}
                                className="text-[10px] font-bold uppercase tracking-wider text-slate-600"
                              >
                                Product Color
                              </label>
                              {item.selectedColor && (
                                <span className="text-[10px] font-semibold text-rose-600 flex items-center gap-1">
                                  {(() => {
                                    const parsed = parseColorOption(item.selectedColor);
                                    return (
                                      <>
                                        <span
                                          className={`w-2 h-2 rounded-full border shadow-2xs inline-block ${
                                            parsed.isLight ? 'border-slate-300' : 'border-black/20'
                                          }`}
                                          style={{ backgroundColor: parsed.hex }}
                                        />
                                        <span className="truncate max-w-[100px]">{parsed.name}</span>
                                      </>
                                    );
                                  })()}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <select
                                id={`order-item-color-select-${idx}`}
                                value={item.selectedColor || ''}
                                onChange={(e) => {
                                  if (e.target.value === '__custom__') {
                                    handleUpdateOrderItemColor(idx, item.selectedColor || 'Custom');
                                  } else {
                                    handleUpdateOrderItemColor(idx, e.target.value);
                                  }
                                }}
                                className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-rose-500 focus:bg-white transition-all cursor-pointer"
                              >
                                <option value="">-- No Color / None --</option>
                                {availableColors.map((col) => {
                                  const parsed = parseColorOption(col);
                                  return (
                                    <option key={col} value={col}>
                                      {parsed.name}
                                    </option>
                                  );
                                })}
                                <option value="__custom__">Custom / Other Color...</option>
                              </select>
                              {(!availableColors.includes(item.selectedColor || '') && Boolean(item.selectedColor)) && (
                                <input
                                  type="text"
                                  value={item.selectedColor || ''}
                                  onChange={(e) => handleUpdateOrderItemColor(idx, e.target.value)}
                                  placeholder="Type color"
                                  className="w-28 px-2 py-1.5 bg-white border border-rose-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                                  title="Enter custom color name"
                                />
                              )}
                            </div>
                          </div>

                          {/* Size Option Selector */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label
                                htmlFor={`order-item-size-select-${idx}`}
                                className="text-[10px] font-bold uppercase tracking-wider text-slate-600"
                              >
                                Product Size / Option
                              </label>
                              {item.selectedSize && (
                                <span className="text-[10px] font-extrabold text-slate-800 font-mono">
                                  {item.selectedSize}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <select
                                id={`order-item-size-select-${idx}`}
                                value={item.selectedSize || ''}
                                onChange={(e) => {
                                  if (e.target.value === '__custom__') {
                                    handleUpdateOrderItemSize(idx, item.selectedSize || 'Custom');
                                  } else {
                                    handleUpdateOrderItemSize(idx, e.target.value);
                                  }
                                }}
                                className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-rose-500 focus:bg-white transition-all cursor-pointer"
                              >
                                <option value="">-- No Size / None --</option>
                                {availableSizes.map((sz) => (
                                  <option key={sz} value={sz}>
                                    {sz}
                                  </option>
                                ))}
                                <option value="__custom__">Custom / Other Size...</option>
                              </select>
                              {(!availableSizes.includes(item.selectedSize || '') && Boolean(item.selectedSize)) && (
                                <input
                                  type="text"
                                  value={item.selectedSize || ''}
                                  onChange={(e) => handleUpdateOrderItemSize(idx, e.target.value)}
                                  placeholder="Type size"
                                  className="w-24 px-2 py-1.5 bg-white border border-rose-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                                  title="Enter custom size"
                                />
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Interactive Price Adjustment Row */}
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                          {/* Unit price editing & Quick buttons */}
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                Order Unit Price (৳)
                              </label>
                              {delta > 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  <TrendingUp className="w-2.5 h-2.5" />
                                  +৳{delta.toLocaleString()} increased (+{Math.round((delta / (catalogPrice || 1)) * 100)}%)
                                </span>
                              )}
                              {delta < 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  <TrendingDown className="w-2.5 h-2.5" />
                                  -৳{Math.abs(delta).toLocaleString()} discounted (-{Math.round((Math.abs(delta) / (catalogPrice || 1)) * 100)}%)
                                </span>
                              )}
                              {delta === 0 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200/80 text-slate-600">
                                  Catalog price
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {/* Quick Decrement buttons */}
                              <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, -100)}
                                  className="px-2 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 border-r border-slate-200 cursor-pointer"
                                  title="Decrease by ৳100"
                                >
                                  -100
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, -50)}
                                  className="px-2 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 border-r border-slate-200 cursor-pointer"
                                  title="Decrease by ৳50"
                                >
                                  -50
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, -10)}
                                  className="px-1.5 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 cursor-pointer"
                                  title="Decrease by ৳10"
                                >
                                  -10
                                </button>
                              </div>

                              {/* Integrated Numeric Input with Direct Keypad Typing */}
                              <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden shadow-2xs focus-within:ring-2 focus-within:ring-rose-500">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, -10)}
                                  className="px-2 py-1 text-xs font-bold hover:bg-rose-50 text-rose-600 border-r border-slate-200 cursor-pointer active:scale-95 transition-all select-none"
                                  title="Decrease by ৳10"
                                >
                                  -
                                </button>
                                <div className="relative w-24">
                                  <span className="absolute left-2 top-1 text-xs font-bold text-slate-400 select-none">৳</span>
                                  <input
                                    id={`order-item-price-${idx}`}
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    value={item.product?.price === '' ? '' : (item.product?.price ?? '')}
                                    onChange={(e) => {
                                      const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                      handleUpdateOrderItemPrice(idx, cleaned);
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    onBlur={() => handleBlurOrderItemPrice(idx)}
                                    className="w-full pl-5 pr-2 py-1 bg-white text-xs font-bold text-slate-900 focus:outline-hidden font-mono"
                                    placeholder="0"
                                    title="Type specific price directly using keypad"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, 10)}
                                  className="px-2 py-1 text-xs font-bold hover:bg-emerald-50 text-emerald-600 border-l border-slate-200 cursor-pointer active:scale-95 transition-all select-none"
                                  title="Increase by ৳10"
                                >
                                  +
                                </button>
                              </div>

                              {/* Quick Increment buttons */}
                              <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, 10)}
                                  className="px-1.5 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 border-r border-slate-200 cursor-pointer"
                                  title="Increase by ৳10"
                                >
                                  +10
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, 50)}
                                  className="px-2 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 border-r border-slate-200 cursor-pointer"
                                  title="Increase by ৳50"
                                >
                                  +50
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustOrderItemPriceDelta(idx, 100)}
                                  className="px-2 py-1 text-[10px] font-bold hover:bg-slate-100 text-slate-700 cursor-pointer"
                                  title="Increase by ৳100"
                                >
                                  +100
                                </button>
                              </div>

                              {delta !== 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleResetOrderItemToPublishedPrice(idx)}
                                  className="px-1.5 py-1 text-[10px] font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
                                  title="Reset back to published website catalog price"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Quantity & line total */}
                          <div className="flex items-center gap-3">
                            <div className="space-y-0.5 text-center">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                Qty
                              </label>
                              <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderItemQuantity(idx, Number(item.quantity || 1) - 1)}
                                  className="px-2 py-0.5 text-xs font-bold text-slate-600 hover:bg-slate-100 border-r border-slate-200 cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="px-2.5 py-0.5 text-xs font-bold font-mono text-slate-800">
                                  {item.quantity || 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderItemQuantity(idx, Number(item.quantity || 1) + 1)}
                                  className="px-2 py-0.5 text-xs font-bold text-slate-600 hover:bg-slate-100 border-l border-slate-200 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <div className="space-y-0.5 text-right min-w-[80px]">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                                Item Total
                              </label>
                              <span className="font-bold text-xs text-slate-900 block font-mono">
                                ৳{itemTotal.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Dynamically Recalculated Order Breakdown */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-[11px] font-medium">Products Subtotal:</span>
                    <span className="font-bold font-mono text-slate-800">
                      ৳{getEditOrderSubtotal(editOrderItems).toLocaleString()} BDT
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-[11px] font-medium">
                      Delivery Fee ({editCustomerZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'}):
                    </span>
                    <span className="font-bold font-mono text-slate-800">
                      ৳{editDeliveryFee} BDT
                    </span>
                  </div>
                  {editingOrder.discountAmount ? (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span className="text-[11px] font-medium">Discount Applied ({editingOrder.couponCode || 'Coupon'}):</span>
                      <span className="font-bold font-mono">-৳{editingOrder.discountAmount.toLocaleString()} BDT</span>
                    </div>
                  ) : null}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-slate-500 text-[10px] block uppercase font-bold">Recalculated Grand Total</span>
                      <span className="text-[10px] text-slate-400">Dynamically synced across all order tabs &amp; invoices</span>
                    </div>
                    <span className="font-display font-bold text-base text-rose-600">
                      ৳{editComputedGrandTotal.toLocaleString()} BDT
                    </span>
                  </div>

                  {/* Advance Payment & Customer Due preview */}
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between text-blue-700">
                      <span className="text-[11px] font-medium">
                        Advance Payment ({editAdvanceMethod || 'Advance'}):
                      </span>
                      <span className="font-bold font-mono">
                        -৳{editParsedAdvance.toLocaleString()} BDT
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-800 font-bold">
                      <span className="text-[11px]">Customer Due Amount (COD):</span>
                      <span className="font-mono text-xs text-emerald-700 font-bold">
                        ৳{editComputedCustomerDue.toLocaleString()} BDT
                      </span>
                    </div>
                  </div>

                  {/* Permission-Guarded Profit / Loss Estimation */}
                  {(canViewProfit || canViewBuyingPrice) && (() => {
                    return (
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] font-mono">
                        <div className="flex items-center gap-1.5 text-slate-500">
                          <button
                            type="button"
                            onClick={() => setShowOrderCostProfit((prev) => !prev)}
                            className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title={showOrderCostProfit ? 'Hide Cost & Profit' : 'Show Cost & Profit'}
                            aria-label={showOrderCostProfit ? 'Hide Cost & Profit' : 'Show Cost & Profit'}
                          >
                            {showOrderCostProfit ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <span>Estimated Cost &amp; Profit:</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {canViewBuyingPrice && (
                            <>
                              <span className="text-slate-600">
                                Cost: {showOrderCostProfit ? `৳${editLiveCost.toLocaleString()}` : '••••'}
                              </span>
                              {canViewProfit && <span className="text-slate-300">•</span>}
                            </>
                          )}
                          {canViewProfit && (
                            <span className={!showOrderCostProfit ? 'text-slate-500 font-bold' : editLiveProfit < 0 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                              {!showOrderCostProfit
                                ? 'Profit: ••••'
                                : editLiveProfit < 0
                                ? `Loss: -৳${Math.abs(editLiveProfit).toLocaleString()}`
                                : `Profit: ৳${editLiveProfit.toLocaleString()}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Advance Conflict Warning */}
                  {editAdvanceValidationError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        <strong>Validation Error:</strong> {editAdvanceValidationError}
                      </span>
                    </div>
                  )}
                </div>

                {/* Dedicated Advance Payment Management Area */}
                <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200/80 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                        <CreditCard className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-xs text-slate-900 flex items-center gap-2">
                          Advance Payment &amp; Customer Due
                          {editComputedCustomerDue === 0 && editComputedGrandTotal > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Paid in Full (Due: ৳0)
                            </span>
                          ) : editParsedAdvance > 0 && editComputedCustomerDue > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                              Partial Advance
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                              Full Due (COD)
                            </span>
                          )}
                        </h4>
                        <p className="text-[10px] text-slate-500">
                          Authorized admin management for customer advance deposits. Live recalculation.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">
                        Order Total
                      </span>
                      <span className="text-sm font-bold font-mono text-slate-900 block mt-0.5">
                        ৳{editComputedGrandTotal.toLocaleString()} BDT
                      </span>
                    </div>

                    <div className="p-2.5 bg-white rounded-xl border border-blue-200 shadow-2xs">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-blue-700 block">
                        Advance Paid
                      </span>
                      <span className="text-sm font-bold font-mono text-blue-700 block mt-0.5">
                        ৳{editParsedAdvance.toLocaleString()} BDT
                      </span>
                    </div>

                    <div className={`p-2.5 bg-white rounded-xl border shadow-2xs ${editComputedCustomerDue === 0 ? 'border-emerald-300 bg-emerald-50/20' : 'border-amber-300 bg-amber-50/20'}`}>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-700 block">
                        Customer Due
                      </span>
                      <span className={`text-sm font-bold font-mono block mt-0.5 ${editComputedCustomerDue === 0 ? 'text-emerald-700' : 'text-amber-800'}`}>
                        ৳{editComputedCustomerDue.toLocaleString()} BDT
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Advance Payment Amount (৳)
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1.5 text-slate-400 font-bold text-xs">৳</span>
                        <input
                          id="order-edit-advance-input"
                          type="number"
                          min="0"
                          step="1"
                          disabled={!canManageOrders}
                          value={editAdvancePayment}
                          onChange={(e) => setEditAdvancePayment(e.target.value)}
                          placeholder="0"
                          className="w-full pl-6 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <button
                          type="button"
                          disabled={!canManageOrders}
                          onClick={() => setEditAdvancePayment(0)}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Reset (৳0)
                        </button>
                        <button
                          type="button"
                          disabled={!canManageOrders}
                          onClick={() => setEditAdvancePayment(editComputedGrandTotal)}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Full (৳{editComputedGrandTotal.toLocaleString()})
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Payment Method / Channel
                      </label>
                      <select
                        id="order-edit-advance-method-select"
                        disabled={!canManageOrders}
                        value={editAdvanceMethod}
                        onChange={(e) => setEditAdvanceMethod(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="Cash / Advance">Cash in Hand / Delivery Point</option>
                        <option value="bKash">bKash Personal / Merchant</option>
                        <option value="Nagad">Nagad</option>
                        <option value="Rocket">DBBL Rocket</option>
                        <option value="Bank Transfer">Bank Transfer / DBBL</option>
                        <option value="Upay">Upay</option>
                        <option value="Other">Other Gateway</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        TrxID / Reference Note
                      </label>
                      <input
                        id="order-edit-advance-note-input"
                        type="text"
                        disabled={!canManageOrders}
                        value={editAdvanceNote}
                        onChange={(e) => setEditAdvanceNote(e.target.value)}
                        placeholder="e.g. TrxID 9K28F... / Slip #44"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Status & Payment Verification */}
              <div className="space-y-3 pt-2">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-1">
                  Order & Payment Status
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Shipping Status
                    </label>
                    <select
                      value={editShippingStatus}
                      onChange={(e) => setEditShippingStatus(e.target.value as ShippingStatus)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Processing">Processing</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Payment Verification Status
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-rose-500"
                    >
                      <option value="PAID">PAID</option>
                      <option value="UNVERIFIED">UNVERIFIED</option>
                      <option value="DUE">DUE</option>
                      <option value="Pending COD">Pending COD</option>
                    </select>
                  </div>
                </div>

                {/* DBBL Bank Info Fields */}
                <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-900 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      Bank Transfer Verification Details
                    </span>
                    <span className="text-[10px] text-blue-600 font-semibold">
                      Method: {editingOrder.paymentMethod.toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Bank Transaction ID (TrxID)
                      </label>
                      <input
                        type="text"
                        value={editBankTrxId}
                        onChange={(e) => setEditBankTrxId(e.target.value)}
                        placeholder="e.g. DBBL98234190"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Sender Bank Name
                      </label>
                      <input
                        type="text"
                        value={editSenderBank}
                        onChange={(e) => setEditSenderBank(e.target.value)}
                        placeholder="e.g. Dutch-Bangla / NexusPay"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Sender A/C or Phone
                      </label>
                      <input
                        type="text"
                        value={editSenderAccount}
                        onChange={(e) => setEditSenderAccount(e.target.value)}
                        placeholder="e.g. 01712345678"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Courier Waybill Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Courier Logistics Provider
                    </label>
                    <select
                      value={editCourierProvider}
                      onChange={(e) => setEditCourierProvider(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                    >
                      <option value="">None / Not Booked</option>
                      {courierConfigs.map((c) => (
                        <option key={c.id || c.code} value={c.code || c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Waybill / Tracking ID
                    </label>
                    <input
                      type="text"
                      value={editCourierWaybill}
                      onChange={(e) => setEditCourierWaybill(e.target.value)}
                      placeholder="e.g. STDF-123456"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>
              </div>
              </div>

              {/* Modal Buttons (Sticky Footer) */}
              <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex flex-wrap items-center gap-2.5 shrink-0 z-10">
                <button
                  type="button"
                  id="order-edit-footer-invoice-btn"
                  onClick={() => handleOpenOrderInvoice(editingOrder.id)}
                  className="py-2.5 px-4 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  title="Prints saved order record (save changes first to reflect edits)"
                >
                  <Printer className="w-4 h-4" />
                  <span>Download / Print Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="save-order-edit-btn"
                  type="submit"
                  disabled={Boolean(editAdvanceValidationError)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  Save Order Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: ORDER INVOICE (PERSISTED SAVED ORDER RECORD ONLY)     */}
      {/* ============================================================ */}
      {persistedInvoiceOrder && (
        <ErrorBoundary compact fallbackTitle="Invoice Unavailable" fallbackMessage="Could not load order invoice.">
          <React.Suspense fallback={null}>
            <InvoiceModal
              order={persistedInvoiceOrder}
              isOpen={Boolean(persistedInvoiceOrder)}
              onClose={() => {
                setInvoiceOrderId(null);
                setPersistedInvoiceSnapshot(null);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {/* ============================================================ */}
      {/* MODAL: DEPOSIT SLIP SCREENSHOT PREVIEW                       */}
      {/* ============================================================ */}
      {previewSlipUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-400" />
                <h3 className="font-bold text-sm">Customer Deposit Slip / Transfer Screenshot</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSlipUrl(null)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={previewSlipUrl}
                alt="Deposit Slip"
                className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-md border border-slate-200"
              />
            </div>

            <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Verify this transfer with your Dutch-Bangla Bank statement.
              </span>
              <button
                type="button"
                onClick={() => setPreviewSlipUrl(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold transition-all"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: IP BLACKLIST & CHECKOUT FRAUD CONTROL                */}
      {/* ============================================================ */}
      {isIpBlacklistModalOpen && (
        <div
          id="ip-blacklist-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsIpBlacklistModalOpen(false);
          }}
        >
          <div
            id="ip-blacklist-modal-dialog"
            className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Customer IP Blacklist & Fraud Protection</h3>
                  <p className="text-xs text-slate-400">
                    Block abusive IP addresses from placing orders via Cloudflare Workers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsIpBlacklistModalOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Cloudflare Edge Explanation Banner */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Info className="w-4 h-4 text-rose-500" />
                  <span>How IP Blocking Works on Cloudflare Workers:</span>
                </div>
                <p>
                  Every order checkout automatically captures the customer's true IP from the <code className="bg-slate-200 px-1 py-0.5 rounded font-mono text-[11px]">CF-Connecting-IP</code> edge header. When an IP is added to this blacklist, any order submission from that IP is instantly rejected with: <em className="text-rose-700 font-medium">"Your IP has been blocked from placing orders."</em>
                </p>
              </div>

              {/* Form to block a new IP */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-rose-600" />
                  Block an IP Address
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5">
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">IP Address *</label>
                    <input
                      type="text"
                      placeholder="e.g. 103.145.74.22"
                      value={blockingIpInput}
                      onChange={(e) => setBlockingIpInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">Reason (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Fake COD spam / order return fraud"
                      value={blockingReasonInput}
                      onChange={(e) => setBlockingReasonInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="button"
                      disabled={isBlockingSubmitting || !blockingIpInput.trim()}
                      onClick={() => handleBlockIp(blockingIpInput, blockingReasonInput)}
                      className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
                    >
                      {isBlockingSubmitting ? 'Blocking...' : 'Block'}
                    </button>
                  </div>
                </div>
                {ipActionFeedback && (
                  <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    {ipActionFeedback}
                  </p>
                )}
              </div>

              {/* Blocked IPs List Header & Filter */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-slate-500" />
                    Currently Blocked IPs ({blockedIps.length})
                  </h4>
                  <div className="relative w-full sm:w-60">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search blocked IPs..."
                      value={blockedIpSearchQuery}
                      onChange={(e) => setBlockedIpSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                    />
                  </div>
                </div>

                {/* Table of Blocked IPs */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {isBlockedIpsLoading ? (
                    <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                      Loading blocked IP records...
                    </div>
                  ) : blockedIps.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-emerald-500/50" />
                      No IP addresses are currently blocked.
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {blockedIps
                        .filter((b) =>
                          !blockedIpSearchQuery.trim() ||
                          b.ip.toLowerCase().includes(blockedIpSearchQuery.toLowerCase()) ||
                          (b.reason && b.reason.toLowerCase().includes(blockedIpSearchQuery.toLowerCase()))
                        )
                        .map((b) => (
                          <div key={b.id || b.ip} className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-xs">
                                  {b.ip}
                                </span>
                                {b.reason && (
                                  <span className="text-[11px] text-slate-600 truncate max-w-xs">
                                    "{b.reason}"
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                                <span>Blocked: {new Date(b.createdAt).toLocaleDateString('en-GB')}</span>
                                {b.blockedBy && <span>• By: {b.blockedBy}</span>}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUnblockIp(b.ip)}
                              className="px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              Unblock
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setIsIpBlacklistModalOpen(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CUSTOMER PHONE BLACKLIST & FRAUD PREVENTION MODAL        */}
      {/* ======================================================== */}
      {isPhoneBlacklistModalOpen && (
        <div
          id="phone-blacklist-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPhoneBlacklistModalOpen(false);
          }}
        >
          <div
            id="phone-blacklist-modal-dialog"
            className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Customer Phone Blacklist & Fraud Protection</h3>
                  <p className="text-xs text-slate-400">
                    Block abusive or fake phone numbers from placing orders
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="close-phone-blacklist-modal-btn"
                onClick={() => setIsPhoneBlacklistModalOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Policy Explanation Banner */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Info className="w-4 h-4 text-rose-500" />
                  <span>How Phone Number Blocking Works:</span>
                </div>
                <p>
                  Every order submission validates the customer's contact number against this blacklist. When a phone number is added, checkout attempts with this number are rejected immediately with: <em className="text-rose-700 font-medium">"Order submission is temporarily restricted for this contact number."</em> Numbers are normalized to standard 11-digit Bangladeshi format (e.g. <code className="bg-slate-200 px-1 py-0.5 rounded font-mono text-[11px]">017XXXXXXXX</code>), preventing bypass via prefix variations (+880, spaces, or dashes).
                </p>
              </div>

              {/* Form to block a new phone number */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleBlockPhone(blockingPhoneInput);
                }}
                className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3"
              >
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-rose-600" />
                  Block a Phone Number
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-9">
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">
                      Phone Number * (e.g. 017XXXXXXXX or +8801XXXXXXXXX)
                    </label>
                    <input
                      type="tel"
                      id="block-phone-input"
                      placeholder="e.g. 01712345678"
                      value={blockingPhoneInput}
                      onChange={(e) => {
                        setBlockingPhoneInput(e.target.value);
                        if (phoneActionError) setPhoneActionError(null);
                      }}
                      className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      id="submit-block-phone-btn"
                      disabled={isBlockingPhoneSubmitting || !blockingPhoneInput.trim() || !canManageOrders}
                      className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                    >
                      {isBlockingPhoneSubmitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Blocking...</span>
                        </>
                      ) : (
                        <span>Block Number</span>
                      )}
                    </button>
                  </div>
                </div>

                {phoneActionError && (
                  <p className="text-xs text-rose-600 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{phoneActionError}</span>
                  </p>
                )}

                {phoneActionFeedback && (
                  <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{phoneActionFeedback}</span>
                  </p>
                )}
              </form>

              {/* Blocked Phone List Header & Search */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-slate-500" />
                    Currently Blocked Numbers ({blockedPhonesList.length})
                  </h4>
                  <div className="relative w-full sm:w-60">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      id="search-blocked-phones-input"
                      placeholder="Search blocked numbers..."
                      value={phoneSearchQuery}
                      onChange={(e) => setPhoneSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
                    />
                  </div>
                </div>

                {/* Table of Blocked Phones */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {blockedPhonesList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-emerald-500/50" />
                      No phone numbers are currently blocked.
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {blockedPhonesList
                        .filter((p) =>
                          !phoneSearchQuery.trim() ||
                          p.toLowerCase().includes(phoneSearchQuery.toLowerCase())
                        )
                        .map((p) => (
                          <div
                            key={p}
                            className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 text-xs flex items-center gap-1.5">
                                <PhoneCall className="w-3 h-3 text-slate-500" />
                                {p}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {p.length === 11 && p.startsWith('01') ? 'Standard Bangladesh Mobile' : 'Blocked contact format'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUnblockPhone(p)}
                              disabled={unblockingPhone === p || isBlockingPhoneSubmitting || !canManageOrders}
                              className="px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:text-white hover:bg-rose-600 disabled:opacity-50 border border-rose-200 hover:border-rose-600 rounded-lg transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                            >
                              {unblockingPhone === p ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Unblocking...</span>
                                </>
                              ) : (
                                <span>Unblock</span>
                              )}
                            </button>
                          </div>
                        ))}
                      {blockedPhonesList.filter((p) =>
                        !phoneSearchQuery.trim() ||
                        p.toLowerCase().includes(phoneSearchQuery.toLowerCase())
                      ).length === 0 && (
                        <div className="p-6 text-center text-xs text-slate-400">
                          No blocked phone numbers matching "{phoneSearchQuery}".
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                id="done-phone-blacklist-modal-btn"
                onClick={() => setIsPhoneBlacklistModalOpen(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: RESET CUSTOMER PASSWORD                               */}
      {/* ============================================================ */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="h-2 w-full bg-linear-to-r from-amber-500 via-rose-500 to-indigo-500" />

            <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Key className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-slate-900">
                      Reset Customer Password
                    </h3>
                    <p className="text-xs text-slate-500">
                      Update login credentials for customer account
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setResettingUser(null);
                    setNewPasswordValue('');
                  }}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Target User Snapshot */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Customer Name:</span>
                  <span className="font-bold text-slate-800">{resettingUser.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Email Address:</span>
                  <span className="font-mono font-bold text-slate-800">{resettingUser.email}</span>
                </div>
                {resettingUser.phone && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Phone:</span>
                    <span className="font-mono text-slate-700">{resettingUser.phone}</span>
                  </div>
                )}
              </div>

              {/* Password Input & Quick Generator */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    New Password *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateRandomPassword}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Generate Random Password
                  </button>
                </div>

                <div className="relative">
                  <input
                    id="admin-new-password-input"
                    type="text"
                    value={newPasswordValue}
                    onChange={(e) => setNewPasswordValue(e.target.value)}
                    placeholder="Enter or generate new password..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Minimum 8 characters. You can click "Generate Random Password" to auto-create a strong password.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setResettingUser(null);
                    setNewPasswordValue('');
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="confirm-reset-password-btn"
                  disabled={!newPasswordValue.trim() || newPasswordValue.trim().length < MIN_PASSWORD_LENGTH}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  Save & Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: GRANULAR ADMIN RBAC PERMISSION MANAGEMENT             */}
      {/* ============================================================ */}
      {permissionsModalUser && (
        <ErrorBoundary compact fallbackTitle="Permission Modal Unavailable" fallbackMessage="Could not load permissions management modal.">
          <React.Suspense fallback={null}>
            <PermissionManagementModal
              targetUser={permissionsModalUser}
              isOpen={Boolean(permissionsModalUser)}
              onClose={() => setPermissionsModalUser(null)}
              onSaveSuccess={(updatedUser) => {
                if (updatedUser.role === 'customer') {
                  if (selectedStaffUserId === updatedUser.id) {
                    setSelectedStaffUserId('');
                  }
                  setAccountFeedback(`Successfully converted ${updatedUser.name} to Customer and revoked admin access.`);
                } else {
                  setAccountFeedback(`Successfully saved granular permissions for ${updatedUser.name} (${updatedUser.role.toUpperCase()}).`);
                }
                setTimeout(() => setAccountFeedback(null), 4000);
              }}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {/* Super Admin Password Change Modal */}
      {isSuperAdminPwModalOpen && (
        <div
          id="super-admin-pw-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSuperAdminPwModalOpen(false);
          }}
        >
          <div
            id="super-admin-pw-modal-dialog"
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
          >
            <div className="p-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Change Super Admin Password</h4>
                  <p className="text-[11px] text-amber-100">Master Account: {currentUser?.email || 'Super Administrator'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSuperAdminPwModalOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-white/20 flex items-center justify-center text-white/90 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSuperAdminPasswordChange} className="p-5 space-y-4">
              {superAdminPwError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{superAdminPwError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Current Password (optional verification)
                </label>
                <div className="relative">
                  <input
                    type={showSuperAdminPwInputs ? 'text' : 'password'}
                    value={superAdminCurrentPw}
                    onChange={(e) => setSuperAdminCurrentPw(e.target.value)}
                    placeholder="Enter current password (if set)"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSuperAdminPwInputs(!showSuperAdminPwInputs)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showSuperAdminPwInputs ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showSuperAdminPwInputs ? 'text' : 'password'}
                    value={superAdminNewPw}
                    onChange={(e) => setSuperAdminNewPw(e.target.value)}
                    placeholder="Minimum 8 characters"
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSuperAdminPwInputs(!showSuperAdminPwInputs)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showSuperAdminPwInputs ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 block">
                  Must be at least 8 characters. This updates your master login password across all admin sessions.
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Confirm New Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type={showSuperAdminPwInputs ? 'text' : 'password'}
                  value={superAdminConfirmPw}
                  onChange={(e) => setSuperAdminConfirmPw(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-hidden"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSuperAdminPwModalOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="confirm-change-super-admin-pw-btn"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Key className="w-4 h-4" />
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: EXPORT ORDERS (CSV / EXCEL SPREADSHEET)               */}
      {/* ============================================================ */}
      {isExportModalOpen && (
        <div
          id="export-orders-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isExporting) setIsExportModalOpen(false);
          }}
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900">
                    Export Orders
                  </h3>
                  <p className="text-xs text-slate-500">
                    Download UTF-8 BOM CSV spreadsheet compatible with Excel & accounting
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="close-export-modal-btn"
                disabled={isExporting}
                onClick={() => setIsExportModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scope Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Export Scope
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className={`flex items-center gap-2.5 p-3 rounded-2xl border cursor-pointer transition-all ${
                  exportScope === 'filter'
                    ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950 font-bold'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100/70 text-slate-700'
                }`}>
                  <input
                    type="radio"
                    name="exportScope"
                    value="filter"
                    checked={exportScope === 'filter'}
                    onChange={() => setExportScope('filter')}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs block">All Matching Filter</span>
                    <span className="text-[10px] text-slate-500 block font-normal">Based on criteria below</span>
                  </div>
                </label>

                <label className={`flex items-center gap-2.5 p-3 rounded-2xl border cursor-pointer transition-all ${
                  exportScope === 'selected'
                    ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950 font-bold'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100/70 text-slate-700'
                }`}>
                  <input
                    type="radio"
                    name="exportScope"
                    value="selected"
                    checked={exportScope === 'selected'}
                    onChange={() => setExportScope('selected')}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs block">Selected Rows Only</span>
                    <span className="text-[10px] text-slate-500 block font-normal">
                      {selectedOrderIds.length} row{selectedOrderIds.length !== 1 ? 's' : ''} checked
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {exportScope === 'filter' && (
              <div className="space-y-4 pt-1">
                {/* Date Presets */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span>Date Range Preset</span>
                    <span className="text-[11px] text-slate-400 font-normal">Order creation date</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'All Time' },
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: 'last_7_days', label: 'Last 7 Days' },
                      { id: 'this_month', label: 'This Month' },
                      { id: 'custom', label: 'Custom Range' },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        id={`export-preset-${preset.id}`}
                        onClick={() => handleApplyExportDatePreset(preset.id as any)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          exportDatePreset === preset.id
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Date Range Inputs */}
                {exportDatePreset === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        id="export-start-date"
                        value={exportStartDate}
                        onChange={(e) => setExportStartDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        id="export-end-date"
                        value={exportEndDate}
                        onChange={(e) => setExportEndDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                )}

                {/* Dropdowns: Order Status & Payment Status */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Order Status
                    </label>
                    <select
                      id="export-status-select"
                      value={exportStatusFilter}
                      onChange={(e) => setExportStatusFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Pending">Pending / Processing</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Payment Status
                    </label>
                    <select
                      id="export-payment-select"
                      value={exportPaymentFilter}
                      onChange={(e) => setExportPaymentFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="all">All Payments</option>
                      <option value="PAID">Paid / Verified</option>
                      <option value="DUE">Due / Pending</option>
                      <option value="PARTIAL">Partially Paid</option>
                      <option value="dbbl">DBBL / NexusPay</option>
                      <option value="cod">Cash On Delivery</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                id="export-cancel-btn"
                disabled={isExporting}
                onClick={() => setIsExportModalOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                id="export-confirm-download-btn"
                disabled={isExporting || (exportScope === 'selected' && selectedOrderIds.length === 0)}
                onClick={handleDownloadExport}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating CSV...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download CSV</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified In-App Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
      />
    </div>
  );
};

export const AdminPanel: React.FC = () => {
  return (
    <AdminProvider>
      <AdminPanelContent />
    </AdminProvider>
  );
};
