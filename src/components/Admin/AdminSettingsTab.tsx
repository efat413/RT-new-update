import React from 'react';
import {
  Check,
  X,
  Filter,
  FileText,
  PhoneCall,
  Mail,
  MessageCircle,
  ExternalLink,
  Clock,
  MapPin,
  Building2,
  Upload,
  Truck,
  EyeOff,
  Eye,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Bell,
  Send,
  RotateCcw,
} from 'lucide-react';
import { ErrorBoundary } from '../ErrorBoundary';
import { ImageUploadField } from '../ImageUploadField';
import { orderApi } from '../../services/orderApi';
import { formatWhatsAppLink, normalizeWhatsAppNumber } from '../../utils/phone';
import { lazyWithRetry, AdminTabFallback } from './adminLazy';
import type { StoreSettings } from '../../types';

const AdminMarketingPixelsTab = lazyWithRetry(
  () => import('../AdminMarketingPixelsTab').then((m) => ({ default: m.AdminMarketingPixelsTab })),
  'pixels_tab'
);

export interface AdminSettingsTabProps {
  settings: StoreSettings;
  settingsForm: StoreSettings;
  setSettingsForm: React.Dispatch<React.SetStateAction<StoreSettings>>;
  isSettingsFormDirty: boolean;
  setIsSettingsFormDirty: (val: boolean) => void;
  isSavingSettings: boolean;
  settingsSavedNotice: boolean;
  settingsError: string | null;
  setSettingsError: (val: string | null) => void;
  settingsSectionFilter: 'all' | 'bank' | 'delivery' | 'footer' | 'general' | 'pixels' | 'courier';
  setSettingsSectionFilter: (filter: 'all' | 'bank' | 'delivery' | 'footer' | 'general' | 'pixels' | 'courier') => void;
  handleSaveSettings: (e: React.FormEvent) => Promise<void>;
  updateSetting: <K extends keyof StoreSettings>(field: K, value: StoreSettings[K]) => void;
  updateDbblSetting: (field: string, value: any) => void;
  updateFooterSetting: (field: string, value: any) => void;
  handleQrUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  showInlineSfKeys: boolean;
  setShowInlineSfKeys: (val: boolean) => void;
  isTestingSettingsSf: boolean;
  setIsTestingSettingsSf: (val: boolean) => void;
  settingsSfTestResult: { success: boolean; message: string } | null;
  setSettingsSfTestResult: (val: { success: boolean; message: string } | null) => void;
  showTelegramToken: boolean;
  setShowTelegramToken: (val: boolean) => void;
  isTestingTelegram: boolean;
  setIsTestingTelegram: (val: boolean) => void;
  telegramTestResult: { success: boolean; message: string } | null;
  setTelegramTestResult: (val: { success: boolean; message: string } | null) => void;
  resetToDefaultSeed: () => void;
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

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  settingsForm,
  setSettingsForm,
  isSettingsFormDirty,
  setIsSettingsFormDirty,
  isSavingSettings,
  settingsSavedNotice,
  settingsError,
  setSettingsError,
  settingsSectionFilter,
  setSettingsSectionFilter,
  handleSaveSettings,
  updateSetting,
  updateDbblSetting,
  updateFooterSetting,
  handleQrUpload,
  showInlineSfKeys,
  setShowInlineSfKeys,
  isTestingSettingsSf,
  setIsTestingSettingsSf,
  settingsSfTestResult,
  setSettingsSfTestResult,
  showTelegramToken,
  setShowTelegramToken,
  isTestingTelegram,
  setIsTestingTelegram,
  telegramTestResult,
  setTelegramTestResult,
  resetToDefaultSeed,
  setConfirmDialog,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200 max-w-3xl">
      <div>
        <h2 className="font-display font-bold text-xl text-slate-900">
          Store Customization &amp; Delivery Settings
        </h2>
        <p className="text-xs text-slate-500">
          Configure brand name, address, contact hotline, delivery fees, and promo headlines.
        </p>
      </div>

      {settingsSavedNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-700 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Settings saved successfully to Cloudflare D1! Persistent across all visits.</span>
        </div>
      )}

      {settingsError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <X className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Save Error: {settingsError}</span>
        </div>
      )}

      {/* Store Settings Section Filter Bar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-1.5 flex-wrap">
        <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          Settings Filter:
        </span>
        <button
          type="button"
          id="filter-settings-all"
          onClick={() => setSettingsSectionFilter('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'all'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          All Settings
        </button>
        <button
          type="button"
          id="filter-settings-general"
          onClick={() => setSettingsSectionFilter('general')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'general'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
          }`}
        >
          Store / Header Settings
        </button>
        <button
          type="button"
          id="filter-settings-delivery"
          onClick={() => setSettingsSectionFilter('delivery')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'delivery'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
          }`}
        >
          Delivery Fees
        </button>
        <button
          type="button"
          id="filter-settings-bank"
          onClick={() => setSettingsSectionFilter('bank')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'bank'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-blue-50 hover:bg-blue-100 text-blue-800'
          }`}
        >
          DBBL Bank &amp; NexusPay
        </button>
        <button
          type="button"
          id="filter-settings-footer"
          onClick={() => setSettingsSectionFilter('footer')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'footer'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-purple-50 hover:bg-purple-100 text-purple-800'
          }`}
        >
          Footer &amp; Legal Policies
        </button>
        <button
          type="button"
          id="filter-settings-pixels"
          onClick={() => setSettingsSectionFilter('pixels')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            settingsSectionFilter === 'pixels'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
          }`}
        >
          Marketing Pixels &amp; Tracking
        </button>
      </div>

      {settingsSectionFilter !== 'all' && (
        <div className="flex items-center justify-between text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-600">
          <span>
            Filtering active: Only showing{' '}
            <strong>
              {settingsSectionFilter === 'general'
                ? 'Store / Header Settings'
                : settingsSectionFilter === 'delivery'
                ? 'Delivery Fees'
                : settingsSectionFilter === 'bank'
                ? 'DBBL Bank & NexusPay'
                : settingsSectionFilter === 'footer'
                ? 'Footer & Legal Policies'
                : 'Marketing Pixels & Tracking'}
            </strong>
            . Other sections are hidden.
          </span>
          <button
            type="button"
            onClick={() => setSettingsSectionFilter('all')}
            className="font-bold text-rose-600 hover:underline cursor-pointer"
          >
            Show All Settings
          </button>
        </div>
      )}

      {/* MARKETING PIXELS & ADVANCED MATCHING SECTION */}
      {(settingsSectionFilter === 'all' || settingsSectionFilter === 'pixels') && (
        <div id="settings-pixels-section" className="space-y-4">
          <ErrorBoundary
            compact
            fallbackTitle="Pixels Unavailable"
            fallbackMessage="Could not load marketing pixels management."
          >
            <React.Suspense fallback={<AdminTabFallback />}>
              <AdminMarketingPixelsTab />
            </React.Suspense>
          </ErrorBoundary>
        </div>
      )}

      <form
        onSubmit={handleSaveSettings}
        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4"
      >
        {/* General & Contact Section */}
        {(settingsSectionFilter === 'all' || settingsSectionFilter === 'general') && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Store Name
              </label>
              <input
                type="text"
                value={settingsForm.siteName}
                onChange={(e) => updateSetting('siteName', e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            {/* Website Brand Logo Upload Field */}
            <ImageUploadField
              label="Website Logo"
              sublabel="Upload brand logo directly from your device (PNG, JPG, WEBP, SVG)."
              value={settingsForm.logoUrl}
              onChange={(val) => updateSetting('logoUrl', val)}
              recommendedSize="500 × 500 px"
              aspectRatioLabel="Square / Transparent PNG"
              maxDimension={800}
              idPrefix="store-brand-logo"
              previewHeightClass="h-20"
            />

            {/* Website Favicon / Browser Tab Icon Upload Field */}
            <ImageUploadField
              label="Website Icon / Favicon"
              sublabel="Upload browser tab icon directly from your device (.ico, .png, .svg)."
              value={settingsForm.faviconUrl || ''}
              onChange={(val) => updateSetting('faviconUrl', val)}
              recommendedSize="64 × 64 px"
              aspectRatioLabel="1:1 App Icon"
              maxDimension={256}
              idPrefix="store-tab-icon"
              previewHeightClass="h-16"
              isIcon={true}
            />

            {/* Storefront Promotional Banner Upload Field */}
            <ImageUploadField
              label="Storefront Promotional Banner"
              sublabel="Upload promotional banner directly from your device."
              value={settingsForm.bannerUrl || ''}
              onChange={(val) => updateSetting('bannerUrl', val)}
              recommendedSize="1200 × 480 px (or 1400 × 560 px)"
              aspectRatioLabel="5:2 Master Ratio (Unified All Devices)"
              targetAspectRatio={2.5}
              aspectRatioTolerance={0.35}
              maxDimension={1600}
              idPrefix="store-promo-banner"
              previewHeightClass="h-28"
            />

            {/* Slider Master Aspect Ratio & Fit Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50/80 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                  Slider Master Aspect Ratio (All Devices)
                </label>
                <select
                  value={settingsForm.sliderAspectRatio || '1200 / 480'}
                  onChange={(e) => updateSetting('sliderAspectRatio', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                >
                  <option value="1200 / 480">5:2 Master Ratio (1200 × 480 px) - Default</option>
                  <option value="21 / 9">21:9 Cinema Ultra-Wide (1400 × 600 px)</option>
                  <option value="16 / 9">16:9 Standard Wide (1280 × 720 px)</option>
                  <option value="3 / 1">3:1 Panorama Banner (1500 × 500 px)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Phones, tablets, and laptops all render this identical ratio with automatic height calculation.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
                  Banner Image Fitting Strategy
                </label>
                <select
                  value={settingsForm.bannerFitMode || 'contain'}
                  onChange={(e) =>
                    updateSetting('bannerFitMode', e.target.value as 'contain' | 'cover')
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                >
                  <option value="contain">Contain (Full Image Preserved - Zero Cropping)</option>
                  <option value="cover">Cover (Fill Whole Frame - May Crop Edges)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Contain guarantees 100% of promotional text and artwork is never cropped on any device.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Contact Phone / WhatsApp Hotline
                </label>
                <input
                  type="text"
                  value={settingsForm.phone}
                  onChange={(e) => updateSetting('phone', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Physical Store Address
                </label>
                <input
                  type="text"
                  value={settingsForm.address}
                  onChange={(e) => updateSetting('address', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="top-bar-announcement-input"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  Top Bar Announcement Text
                </label>
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                  Optional
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-1.5">
                Optional. Leave empty to hide the announcement bar.
              </p>
              <textarea
                id="top-bar-announcement-input"
                rows={2}
                value={
                  settingsForm.topBarAnnouncementText !== undefined &&
                  settingsForm.topBarAnnouncementText !== null
                    ? settingsForm.topBarAnnouncementText
                    : settingsForm.announcementText ?? ''
                }
                onChange={(e) => {
                  setIsSettingsFormDirty(true);
                  setSettingsForm((prev) => ({
                    ...prev,
                    topBarAnnouncementText: e.target.value,
                    announcementText: e.target.value,
                  }));
                }}
                placeholder="e.g. 🚚 Free Nationwide Delivery Active! or 🌟 Flash Sale Active!"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500 focus:bg-white transition-all resize-y"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                {(
                  settingsForm.topBarAnnouncementText ??
                  settingsForm.announcementText ??
                  ''
                ).trim().length > 0 ? (
                  <div className="flex items-center gap-1.5 text-emerald-600 font-semibold">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Top Bar will be <strong>visible</strong> at the top of the storefront.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                    <span>
                      Top Bar is <strong>hidden</strong> (empty or whitespace only).
                    </span>
                  </div>
                )}
                {(settingsForm.topBarAnnouncementText || settingsForm.announcementText) && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsFormDirty(true);
                      setSettingsForm((prev) => ({
                        ...prev,
                        topBarAnnouncementText: '',
                        announcementText: '',
                      }));
                    }}
                    className="text-[10px] text-rose-600 hover:text-rose-700 font-bold hover:underline cursor-pointer"
                  >
                    Clear Text
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Delivery Fees Section */}
        {(settingsSectionFilter === 'all' || settingsSectionFilter === 'delivery') && (
          <div className="pt-2">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Delivery Rates
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Delivery Fee - Inside Dhaka (৳ BDT)
                </label>
                <input
                  type="number"
                  value={settingsForm.insideDhakaFee}
                  onChange={(e) => updateSetting('insideDhakaFee', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Delivery Fee - Outside Dhaka (৳ BDT)
                </label>
                <input
                  type="number"
                  value={settingsForm.outsideDhakaFee}
                  onChange={(e) => updateSetting('outsideDhakaFee', Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
            </div>
          </div>
        )}

        {/* Dynamic DBBL Bank Transfer & NexusPay Settings Section */}
        {(settingsSectionFilter === 'all' || settingsSectionFilter === 'bank') && (
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display font-bold text-sm text-slate-900">
                  DBBL Bank Transfer &amp; NexusPay Settings
                </h3>
                <p className="text-[11px] text-slate-500">
                  Dynamic Dutch-Bangla Bank credentials presented to customers during checkout.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dbblBank?.bankName || ''}
                    onChange={(e) => updateDbblSetting('bankName', e.target.value)}
                    placeholder="Dutch-Bangla Bank PLC"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dbblBank?.accountHolderName || ''}
                    onChange={(e) => updateDbblSetting('accountHolderName', e.target.value)}
                    placeholder="Rongdhonu Trade / Personal Name"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dbblBank?.accountNumber || ''}
                    onChange={(e) => updateDbblSetting('accountNumber', e.target.value)}
                    placeholder="148.151.0029341"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Branch Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dbblBank?.branchName || ''}
                    onChange={(e) => updateDbblSetting('branchName', e.target.value)}
                    placeholder="Uttara Branch, Dhaka"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Routing Number
                  </label>
                  <input
                    type="text"
                    value={settingsForm.dbblBank?.routingNumber || ''}
                    onChange={(e) => updateDbblSetting('routingNumber', e.target.value)}
                    placeholder="090264000"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  NexusPay / Bangla QR Code (Upload Image)
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-2xs">
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>Upload QR Image from Device</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrUpload}
                      className="hidden"
                    />
                  </label>
                  {settingsForm.dbblBank?.qrCodeUrl && (
                    <button
                      type="button"
                      onClick={() => updateDbblSetting('qrCodeUrl', '')}
                      className="px-3 py-2 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                      title="Remove QR code image"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                {settingsForm.dbblBank?.qrCodeUrl && (
                  <div className="mt-2 flex items-center gap-3 bg-white p-2 rounded-lg border border-slate-200 w-fit">
                    <img
                      src={settingsForm.dbblBank.qrCodeUrl}
                      alt="NexusPay QR Preview"
                      className="w-14 h-14 object-contain rounded border border-slate-100"
                    />
                    <div className="text-[10px] text-slate-500">
                      <span className="font-bold text-slate-700 block">QR Code Preview</span>
                      <span>Shown on checkout for DBBL / NexusPay orders</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Payment Instructions for Checkout
                </label>
                <textarea
                  rows={2}
                  value={settingsForm.dbblBank?.instructions || ''}
                  onChange={(e) => updateDbblSetting('instructions', e.target.value)}
                  placeholder="Transfer instructions displayed to customers..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Steadfast Courier API Settings Section */}
        {(settingsSectionFilter === 'all' ||
          settingsSectionFilter === 'delivery' ||
          settingsSectionFilter === 'courier') && (
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Steadfast Courier API Settings
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Direct live parcel booking &amp; consignment generation with Steadfast Courier.
                  </p>
                </div>
              </div>
              <a
                href="https://portal.steadfast.com.bd/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-1"
              >
                <span>Steadfast Portal</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Steadfast API Key
                  </label>
                  <input
                    type={showInlineSfKeys ? 'text' : 'password'}
                    value={settingsForm.steadfastApiKey || ''}
                    onChange={(e) => updateSetting('steadfastApiKey', e.target.value)}
                    placeholder="Enter your Steadfast API Key"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Steadfast Secret Key
                  </label>
                  <input
                    type={showInlineSfKeys ? 'text' : 'password'}
                    value={settingsForm.steadfastSecretKey || ''}
                    onChange={(e) => updateSetting('steadfastSecretKey', e.target.value)}
                    placeholder="Enter your Steadfast Secret Key"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowInlineSfKeys(!showInlineSfKeys)}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    {showInlineSfKeys ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showInlineSfKeys ? 'Hide Keys' : 'Reveal Keys'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isTestingSettingsSf || !settingsForm.steadfastApiKey}
                    onClick={async () => {
                      setIsTestingSettingsSf(true);
                      const res = await orderApi.testSteadfastConnection({
                        apiKey: settingsForm.steadfastApiKey?.trim(),
                        secretKey: settingsForm.steadfastSecretKey?.trim(),
                      });
                      setIsTestingSettingsSf(false);
                      setSettingsSfTestResult({
                        success: res.success,
                        message: res.success
                          ? `${res.message}${
                              res.balance !== undefined ? ` • Current Balance: ৳${res.balance}` : ''
                            }`
                          : res.message || res.error || 'Connection test failed',
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    {isTestingSettingsSf ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Testing...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Test Connection &amp; Balance</span>
                      </>
                    )}
                  </button>
                </div>

                <span className="text-[10px] text-slate-500">
                  Saved directly to Cloudflare D1 settings upon &quot;Save Store Settings&quot;.
                </span>
              </div>

              {settingsSfTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    settingsSfTestResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {settingsSfTestResult.success ? (
                    <CheckCircle2Icon />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{settingsSfTestResult.message}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dynamic Footer & Customer Policy Customization Section */}
        {(settingsSectionFilter === 'all' || settingsSectionFilter === 'footer') && (
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Dynamic Footer &amp; Customer Policy Settings
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Customize all storefront footer texts, contact addresses, column headings, delivery badges, and policy modals in real-time.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-purple-100 text-purple-700 text-[10px] font-bold">
                Dynamic Footer
              </span>
            </div>

            {/* 1. Brand Description & Copyright */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                1. Brand Story &amp; Copyright Notice
              </h5>
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Footer About / Brand Intro
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.footer?.aboutText || ''}
                    onChange={(e) => updateFooterSetting('aboutText', e.target.value)}
                    placeholder="Short intro shown under the logo in the footer..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Copyright Notice (Use {'{year}'} for dynamic current year)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.copyrightText || ''}
                    onChange={(e) => updateFooterSetting('copyrightText', e.target.value)}
                    placeholder="© {year} Rongdhonu Trade. All rights reserved."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* 2. Contact & Office Address & Operating Hours */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                2. Support Hotline, WhatsApp Helpline &amp; Operating Hours
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Support Hotline Phone (Voice Calls)
                  </label>
                  <div className="relative">
                    <PhoneCall className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={settingsForm.footer?.supportPhone || ''}
                      onChange={(e) => updateFooterSetting('supportPhone', e.target.value)}
                      placeholder="+8801518739561"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Support Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={settingsForm.footer?.supportEmail || ''}
                      onChange={(e) => updateFooterSetting('supportEmail', e.target.value)}
                      placeholder="support@rongdhonutrade.com"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              </div>

              {/* Primary WhatsApp Support Hotline Card */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-300/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>Support WhatsApp Number (Live Order Assistance &amp; Hotline)</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-800 text-[10px] font-bold">
                      Store-Wide Active
                    </span>
                  </label>
                  {settingsForm.phone &&
                    settingsForm.footer?.supportWhatsApp !== settingsForm.phone && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFooterSetting('supportWhatsApp', settingsForm.phone)
                        }
                        className="text-[11px] text-emerald-700 hover:text-emerald-900 underline font-semibold cursor-pointer"
                      >
                        Sync with Store Phone ({settingsForm.phone})
                      </button>
                    )}
                </div>

                <div className="relative">
                  <PhoneCall className="w-4 h-4 text-emerald-600 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    value={settingsForm.footer?.supportWhatsApp || ''}
                    onChange={(e) => updateFooterSetting('supportWhatsApp', e.target.value)}
                    placeholder="+8801518739561 or 017XXXXXXXX"
                    className="w-full pl-10 pr-24 py-2 bg-white border border-emerald-400 focus:border-emerald-600 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-emerald-500/30 font-mono shadow-2xs"
                  />
                  <div className="absolute right-2 top-1.5 flex items-center gap-1">
                    <a
                      href={formatWhatsAppLink(
                        settingsForm.footer?.supportWhatsApp || settingsForm.phone || '',
                        `Testing ${settingsForm.siteName || 'Store'} WhatsApp support connection!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all shadow-2xs cursor-pointer"
                      title="Open WhatsApp in new tab to test connectivity"
                    >
                      <span>Test Link</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-0.5">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-800 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                    <span>Target:</span>
                    <span className="font-bold">
                      https://wa.me/
                      {normalizeWhatsAppNumber(
                        settingsForm.footer?.supportWhatsApp || settingsForm.phone || ''
                      )}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Updates footer WhatsApp badge, mobile menu hotline, floating chat button, and order tracking contact.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Physical Office / Warehouse Address
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={settingsForm.footer?.officeAddress || ''}
                      onChange={(e) => updateFooterSetting('officeAddress', e.target.value)}
                      placeholder="Uttara, Dhaka 1230"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Support Operating Hours Badge
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-amber-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={settingsForm.footer?.supportHoursText || ''}
                      onChange={(e) => updateFooterSetting('supportHoursText', e.target.value)}
                      placeholder="Daily 9:00 AM – 10:00 PM (Instant Response)"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Footer Column Titles & Action Labels */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                3. Footer Column Titles &amp; WhatsApp Action
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Categories Column Title
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.categoriesTitle || ''}
                    onChange={(e) => updateFooterSetting('categoriesTitle', e.target.value)}
                    placeholder="Product Categories"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Support &amp; Delivery Column Title
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.supportDeliveryTitle || ''}
                    onChange={(e) => updateFooterSetting('supportDeliveryTitle', e.target.value)}
                    placeholder="Customer Support & Delivery"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    WhatsApp Live Order Button Text
                  </label>
                  <div className="relative">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={settingsForm.footer?.whatsAppButtonText || ''}
                      onChange={(e) => updateFooterSetting('whatsAppButtonText', e.target.value)}
                      placeholder="WhatsApp Live Order Assistance"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Delivery Service & Guarantee Badges */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                4. Delivery &amp; Guarantee Badges
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Inside Dhaka Badge Text
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.deliveryInsideDhakaText || ''}
                    onChange={(e) =>
                      updateFooterSetting('deliveryInsideDhakaText', e.target.value)
                    }
                    placeholder="Inside Dhaka Delivery: 24-48 Hours (৳80)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Outside Dhaka Badge Text
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.deliveryOutsideDhakaText || ''}
                    onChange={(e) =>
                      updateFooterSetting('deliveryOutsideDhakaText', e.target.value)
                    }
                    placeholder="Outside Dhaka Courier: 48-72 Hours (৳150)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Cash on Delivery Badge Text
                  </label>
                  <input
                    type="text"
                    value={settingsForm.footer?.cashOnDeliveryText || ''}
                    onChange={(e) => updateFooterSetting('cashOnDeliveryText', e.target.value)}
                    placeholder="Cash on Delivery (COD) Available Nationwide"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Warranty &amp; Return Badge Text (Optional)
                  </label>
                  <input
                    type="text"
                    value={
                      settingsForm.footer?.warrantyBadgeText ===
                      '7-Day Return & Replacement Warranty'
                        ? ''
                        : settingsForm.footer?.warrantyBadgeText || ''
                    }
                    onChange={(e) => updateFooterSetting('warrantyBadgeText', e.target.value)}
                    placeholder="Leave blank to hide warranty badge"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* 5. Courier & Logistics Partners */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  5. Official Logistics &amp; Courier Partners
                </h5>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={settingsForm.footer?.showCourierPartners !== false}
                    onChange={(e) =>
                      updateFooterSetting('showCourierPartners', e.target.checked)
                    }
                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-300"
                  />
                  <span>Show Delivery Partners on Footer</span>
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Logistics &amp; Courier Partners (Separate with commas)</span>
                  <span className="text-[10px] text-slate-400">Comma separated</span>
                </label>
                <input
                  type="text"
                  value={settingsForm.footer?.courierPartners?.join(', ') || ''}
                  onChange={(e) =>
                    updateFooterSetting(
                      'courierPartners',
                      e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder="Steadfast Courier, Pathao Courier, RedX Logistics, Paperfly Express"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(settingsForm.footer?.courierPartners || []).map((cp, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold"
                    >
                      {cp}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 6. Social Media Links */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                6. Social Media Links (Optional)
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Facebook Page URL
                  </label>
                  <input
                    type="url"
                    value={settingsForm.footer?.facebookUrl || ''}
                    onChange={(e) => updateFooterSetting('facebookUrl', e.target.value)}
                    placeholder="https://facebook.com/yourpage"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Instagram Profile URL
                  </label>
                  <input
                    type="url"
                    value={settingsForm.footer?.instagramUrl || ''}
                    onChange={(e) => updateFooterSetting('instagramUrl', e.target.value)}
                    placeholder="https://instagram.com/yourprofile"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    YouTube Channel URL
                  </label>
                  <input
                    type="url"
                    value={settingsForm.footer?.youtubeUrl || ''}
                    onChange={(e) => updateFooterSetting('youtubeUrl', e.target.value)}
                    placeholder="https://youtube.com/@yourchannel"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* 7. Legal Policies */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                7. Legal Policies (Viewed in Customer Footer Popups)
              </h5>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Privacy Policy Content
                  </label>
                  <textarea
                    rows={3}
                    value={settingsForm.footer?.privacyPolicyText || ''}
                    onChange={(e) => updateFooterSetting('privacyPolicyText', e.target.value)}
                    placeholder="Detailed privacy terms..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Terms of Service Content
                  </label>
                  <textarea
                    rows={3}
                    value={settingsForm.footer?.termsOfServiceText || ''}
                    onChange={(e) => updateFooterSetting('termsOfServiceText', e.target.value)}
                    placeholder="Detailed terms of service..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Return &amp; 7-Day Replacement Policy Content
                  </label>
                  <textarea
                    rows={3}
                    value={settingsForm.footer?.returnRefundPolicyText || ''}
                    onChange={(e) =>
                      updateFooterSetting('returnRefundPolicyText', e.target.value)
                    }
                    placeholder="Detailed return, exchange and replacement warranty policy..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Instant Telegram Order Notification Settings */}
        {(settingsSectionFilter === 'all' || settingsSectionFilter === 'general') && (
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Instant Telegram Order Alerts
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Receive an instant Telegram message whenever a customer submits a new order.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  id="telegram-alerts-enabled-checkbox"
                  checked={Boolean(settingsForm.telegramAlertsEnabled)}
                  onChange={(e) => updateSetting('telegramAlertsEnabled', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <span>{settingsForm.telegramAlertsEnabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Telegram Bot Token
                  </label>
                  <input
                    type={showTelegramToken ? 'text' : 'password'}
                    id="telegram-bot-token-input"
                    value={settingsForm.telegramBotToken || ''}
                    onChange={(e) => updateSetting('telegramBotToken', e.target.value)}
                    placeholder="123456789:ABCdef... (or set TELEGRAM_BOT_TOKEN secret)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Telegram Chat / Group ID
                  </label>
                  <input
                    type="text"
                    id="telegram-chat-id-input"
                    value={settingsForm.telegramChatId || ''}
                    onChange={(e) => updateSetting('telegramChatId', e.target.value)}
                    placeholder="e.g. 987654321 or -1001234567890"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowTelegramToken(!showTelegramToken)}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    {showTelegramToken ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showTelegramToken ? 'Hide Token' : 'Show Token'}</span>
                  </button>

                  <button
                    type="button"
                    id="test-telegram-alert-btn"
                    disabled={isTestingTelegram}
                    onClick={async () => {
                      setIsTestingTelegram(true);
                      setTelegramTestResult(null);
                      const res = await orderApi.testTelegramAlert({
                        telegramBotToken: settingsForm.telegramBotToken?.trim(),
                        telegramChatId: settingsForm.telegramChatId?.trim(),
                      });
                      setIsTestingTelegram(false);
                      setTelegramTestResult({
                        success: res.success,
                        message: res.success
                          ? res.message || 'Test order alert sent to Telegram!'
                          : res.error || 'Could not send Telegram test alert.',
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  >
                    {isTestingTelegram ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Test Alert</span>
                      </>
                    )}
                  </button>
                </div>

                <span className="text-[10px] text-slate-500">
                  Get token from @BotFather &amp; Chat ID from @userinfobot. Token is masked once saved.
                </span>
              </div>

              {telegramTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    telegramTestResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {telegramTestResult.success ? (
                    <CheckCircle2Icon />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{telegramTestResult.message}</span>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setConfirmDialog({
                  isOpen: true,
                  title: 'Reset to Default Seed Data?',
                  message:
                    'Are you sure you want to reset all products, categories, orders, and settings back to original seed defaults?',
                  confirmText: 'Yes, Reset Everything',
                  cancelText: 'Cancel',
                  variant: 'danger',
                  onConfirm: () => {
                    resetToDefaultSeed();
                    setSettingsForm(settings);
                    setIsSettingsFormDirty(false);
                  },
                });
              }}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reset to Seed Data
            </button>

            {isSettingsFormDirty && (
              <button
                type="button"
                onClick={() => {
                  setSettingsForm(settings);
                  setIsSettingsFormDirty(false);
                  setSettingsError(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="Discard unsaved changes and reload current saved settings"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Discard Changes</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {isSettingsFormDirty && (
              <span className="text-[11px] font-bold text-amber-600 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Unsaved Changes</span>
              </span>
            )}

            <button
              id="save-settings-btn"
              type="submit"
              disabled={isSavingSettings}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isSavingSettings ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-rose-400" />
                  <span>Saving to D1...</span>
                </>
              ) : (
                <span>Save Store Settings</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const CheckCircle2Icon: React.FC = () => (
  <svg
    className="w-4 h-4 text-emerald-600 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);
