import React from 'react';
import {
  Key,
  UserPlus,
  Shield,
  ShieldCheck,
  CheckCircle,
  X,
  Users,
  User,
  Search,
  Filter,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import type { UserAccount, AdminPermissions } from '../../types';

export interface AdminUsersTabProps {
  users: UserAccount[];
  displayedUsers: UserAccount[];
  currentUser: UserAccount | null;
  hasPermission: (perm: keyof AdminPermissions | string) => boolean;
  setSuperAdminCurrentPw: (val: string) => void;
  setSuperAdminNewPw: (val: string) => void;
  setSuperAdminConfirmPw: (val: string) => void;
  setSuperAdminPwError: (val: string) => void;
  setIsSuperAdminPwModalOpen: (open: boolean) => void;
  setAuthModalMode: (mode: 'login' | 'signup') => void;
  setIsAuthModalOpen: (open: boolean) => void;
  selectedStaffUserId: string;
  setSelectedStaffUserId: (id: string) => void;
  openManagePermissionsModal: (user: UserAccount) => void;
  accountFeedback: string | null;
  setAccountFeedback: (val: string | null) => void;
  accountRoleFilter: 'all' | 'super_admin' | 'sub_admin' | 'admin' | 'customer';
  setAccountRoleFilter: (filter: 'all' | 'super_admin' | 'sub_admin' | 'admin' | 'customer') => void;
  accountSearch: string;
  setAccountSearch: (val: string) => void;
  setResettingUser: (user: UserAccount | null) => void;
  setNewPasswordValue: (val: string) => void;
  setConfirmDialog: (dialog: {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }) => void;
  deleteUser: (id: string) => Promise<{ success: boolean; message?: string }>;
  visibleCredentialsPasswords: Record<string, boolean>;
  toggleCredentialPasswordVisibility: (userId: string) => void;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  users,
  displayedUsers,
  currentUser,
  hasPermission,
  setSuperAdminCurrentPw,
  setSuperAdminNewPw,
  setSuperAdminConfirmPw,
  setSuperAdminPwError,
  setIsSuperAdminPwModalOpen,
  setAuthModalMode,
  setIsAuthModalOpen,
  selectedStaffUserId,
  setSelectedStaffUserId,
  openManagePermissionsModal,
  accountFeedback,
  setAccountFeedback,
  accountRoleFilter,
  setAccountRoleFilter,
  accountSearch,
  setAccountSearch,
  setResettingUser,
  setNewPasswordValue,
  setConfirmDialog,
  deleteUser,
  visibleCredentialsPasswords,
  toggleCredentialPasswordVisibility,
}) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-bold text-xl text-slate-800">
            User &amp; Admin Accounts Directory
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Manage registered store administrators and regular customer accounts with email and password authentication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="admin-change-superadmin-pwd-header-btn"
            onClick={() => {
              setSuperAdminCurrentPw('');
              setSuperAdminNewPw('');
              setSuperAdminConfirmPw('');
              setSuperAdminPwError('');
              setIsSuperAdminPwModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-2 shadow-md hover:shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Change master password for Super Admin account"
          >
            <Key className="w-4 h-4" />
            <span>Change Super Admin Password</span>
          </button>

          <button
            id="admin-create-account-btn"
            onClick={() => {
              setAuthModalMode('signup');
              setIsAuthModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center gap-2 shadow-md hover:shadow-lg active:scale-95 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Register New Account
          </button>
        </div>
      </div>

      {/* Super Admin Security Banner & Self Password Management */}
      <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-50 via-amber-100/40 to-orange-50 border border-amber-200 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
            <Shield className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-900 text-sm">Super Admin Master Security</span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-200/80 text-amber-900 uppercase tracking-wide border border-amber-300">
                Root RBAC Authority
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Active Account:{' '}
              <code className="font-mono font-bold text-slate-800 bg-white/80 px-1.5 py-0.5 rounded border border-amber-200">
                {currentUser?.email || 'Super Administrator'}
              </code>{' '}
              (Protected account with unrestricted store privileges).
            </p>
          </div>
        </div>

        <button
          type="button"
          id="super-admin-banner-change-pw-btn"
          onClick={() => {
            setSuperAdminCurrentPw('');
            setSuperAdminNewPw('');
            setSuperAdminConfirmPw('');
            setSuperAdminPwError('');
            setIsSuperAdminPwModalOpen(true);
          }}
          className="px-4 py-2.5 rounded-2xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 font-bold text-xs flex items-center justify-center gap-2 shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Key className="w-3.5 h-3.5 text-amber-600" />
          <span>Update Password</span>
        </button>
      </div>

      {/* Super Admin Exclusive: Granular Permission Management Selector */}
      {currentUser?.role === 'super_admin' && hasPermission('permission.manage') && (
        <div className="p-4 sm:p-5 bg-gradient-to-r from-purple-50 via-indigo-50/50 to-slate-50 border border-purple-200 rounded-3xl space-y-3 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-bold text-sm text-slate-800">
                    Admin &amp; Sub-Admin RBAC Permission Manager
                  </h4>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                    Super Admin Only
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select an Admin or Sub Admin account to configure granular module privileges. Super Administrator accounts maintain full authority and cannot be modified.
                </p>
              </div>
            </div>

            {/* Selector Controls */}
            <div className="flex items-center gap-2 self-start sm:self-auto w-full sm:w-auto">
              <select
                id="rbac-quick-select-user"
                value={selectedStaffUserId}
                onChange={(e) => setSelectedStaffUserId(e.target.value)}
                className="px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 flex-1 sm:flex-initial"
              >
                <option value="">-- Choose Staff Account --</option>
                {users
                  .filter((u) => u.role === 'admin' || u.role === 'sub_admin')
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role.toUpperCase()}) — {u.email}
                    </option>
                  ))}
              </select>

              <button
                type="button"
                id="rbac-open-config-btn"
                disabled={!selectedStaffUserId}
                onClick={() => {
                  const target = users.find((u) => u.id === selectedStaffUserId);
                  if (target) {
                    openManagePermissionsModal(target);
                  }
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Configure Permissions</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification alert */}
      {accountFeedback && (
        <div
          id="account-feedback-alert"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between animate-fadeIn"
        >
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{accountFeedback}</span>
          </div>
          <button
            onClick={() => setAccountFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick Metrics (Clickable to Filter) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setAccountRoleFilter('all')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            accountRoleFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-800'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                accountRoleFilter === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Users className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                accountRoleFilter === 'all' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Show All
            </span>
          </div>
          <div
            className={`text-xs font-medium ${
              accountRoleFilter === 'all' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            All Registered
          </div>
          <div className="text-xl font-bold font-display">{users.length}</div>
        </button>

        <button
          type="button"
          onClick={() => setAccountRoleFilter('super_admin')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            accountRoleFilter === 'super_admin'
              ? 'bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-500'
              : 'bg-white hover:bg-amber-50/50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                accountRoleFilter === 'super_admin'
                  ? 'bg-amber-700 text-white'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              <Shield className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                accountRoleFilter === 'super_admin'
                  ? 'bg-amber-700 text-white'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              Filter
            </span>
          </div>
          <div
            className={`text-xs font-medium ${
              accountRoleFilter === 'super_admin' ? 'text-amber-100' : 'text-slate-500'
            }`}
          >
            Super Admins
          </div>
          <div className="text-xl font-bold font-display">
            {users.filter((u) => u.role === 'super_admin').length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setAccountRoleFilter('sub_admin')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            accountRoleFilter === 'sub_admin'
              ? 'bg-purple-600 text-white border-purple-600 shadow-md ring-2 ring-purple-500'
              : 'bg-white hover:bg-purple-50/50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                accountRoleFilter === 'sub_admin'
                  ? 'bg-purple-700 text-white'
                  : 'bg-purple-100 text-purple-700'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                accountRoleFilter === 'sub_admin'
                  ? 'bg-purple-700 text-white'
                  : 'bg-purple-100 text-purple-800'
              }`}
            >
              Filter
            </span>
          </div>
          <div
            className={`text-xs font-medium ${
              accountRoleFilter === 'sub_admin' ? 'text-purple-100' : 'text-slate-500'
            }`}
          >
            Sub-Admin Staff
          </div>
          <div className="text-xl font-bold font-display">
            {users.filter((u) => u.role === 'sub_admin').length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setAccountRoleFilter('customer')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            accountRoleFilter === 'customer'
              ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-500'
              : 'bg-white hover:bg-blue-50/50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                accountRoleFilter === 'customer'
                  ? 'bg-blue-700 text-white'
                  : 'bg-blue-100 text-blue-700'
              }`}
            >
              <User className="w-4 h-4" />
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                accountRoleFilter === 'customer' ? 'bg-blue-700 text-white' : 'bg-blue-100 text-blue-800'
              }`}
            >
              Filter
            </span>
          </div>
          <div
            className={`text-xs font-medium ${
              accountRoleFilter === 'customer' ? 'text-blue-100' : 'text-slate-500'
            }`}
          >
            Customers
          </div>
          <div className="text-xl font-bold font-display">
            {users.filter((u) => u.role === 'customer').length}
          </div>
        </button>
      </div>

      {/* Accounts Table with Search & Role Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-slate-800">Registered Accounts Directory</h4>
              <span className="text-xs text-slate-400">
                Total registered profiles: {users.length}
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Search accounts by name, email..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
              />
              {accountSearch && (
                <button
                  onClick={() => setAccountSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Role Filter Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              Role Filter:
            </span>

            <button
              type="button"
              id="filter-role-all"
              onClick={() => setAccountRoleFilter('all')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                accountRoleFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              All ({users.length})
            </button>

            <button
              type="button"
              id="filter-role-super-admin"
              onClick={() => setAccountRoleFilter('super_admin')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                accountRoleFilter === 'super_admin'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
              }`}
            >
              Super Admins ({users.filter((u) => u.role === 'super_admin').length})
            </button>

            <button
              type="button"
              id="filter-role-sub-admin"
              onClick={() => setAccountRoleFilter('sub_admin')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                accountRoleFilter === 'sub_admin'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-800'
              }`}
            >
              Sub-Admins ({users.filter((u) => u.role === 'sub_admin').length})
            </button>

            <button
              type="button"
              id="filter-role-admin"
              onClick={() => setAccountRoleFilter('admin')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                accountRoleFilter === 'admin'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
              }`}
            >
              Admins ({users.filter((u) => u.role === 'admin').length})
            </button>

            <button
              type="button"
              id="filter-role-customer"
              onClick={() => setAccountRoleFilter('customer')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                accountRoleFilter === 'customer'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-blue-50 hover:bg-blue-100 text-blue-800'
              }`}
            >
              Customers ({users.filter((u) => u.role === 'customer').length})
            </button>
          </div>

          {/* Filter Feedback indicator */}
          {(accountRoleFilter !== 'all' || accountSearch.trim()) && (
            <div className="flex items-center justify-between text-xs pt-1 text-slate-500">
              <div>
                Displaying <strong>{displayedUsers.length}</strong> of {users.length} accounts
                {users.length - displayedUsers.length > 0 && (
                  <span className="text-rose-600 font-semibold ml-1">
                    ({users.length - displayedUsers.length} hidden by filter)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccountRoleFilter('all');
                  setAccountSearch('');
                }}
                className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email Address</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Date Registered</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <div className="max-w-xs mx-auto space-y-2">
                      <Users className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="font-bold text-slate-700 text-sm">No accounts found</div>
                      <div className="text-xs text-slate-400">
                        All {users.length} accounts are currently hidden by your active filter.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountRoleFilter('all');
                          setAccountSearch('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-black transition-colors cursor-pointer"
                      >
                        Clear Filter ({users.length} Accounts)
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedUsers.map((u) => {
                  const isPrimaryMaster = u.role === 'super_admin';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-700">
                            {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block">{u.name}</span>
                            {currentUser?.id === u.id && (
                              <span className="text-[10px] text-emerald-600 font-semibold">
                                (Active Session)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-600">{u.email}</td>
                      <td className="px-5 py-3.5 text-slate-600 font-mono text-[11px]">
                        {u.phone || '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        {isPrimaryMaster || u.role === 'super_admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <Shield className="w-3 h-3 text-amber-600" />
                            Super Admin
                          </span>
                        ) : u.role === 'sub_admin' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
                              <ShieldCheck className="w-3 h-3 text-purple-600" />
                              Sub-Admin Staff
                            </span>
                            {u.permissions && (
                              <div className="text-[9px] text-slate-400 font-mono">
                                {[
                                  u.permissions.canManageOrders && 'Orders',
                                  u.permissions.canManageProducts && 'Products',
                                  u.permissions.canManageCategories && 'Categories',
                                  u.permissions.canManageAccounts && 'Accounts',
                                  u.permissions.canManageSettings && 'Settings',
                                ]
                                  .filter(Boolean)
                                  .join(', ') || 'No permissions'}
                              </div>
                            )}
                          </div>
                        ) : u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <ShieldCheck className="w-3 h-3 text-rose-600" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <User className="w-3 h-3 text-blue-600" />
                            Customer
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 text-[11px]">
                        {new Date(u.createdAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {isPrimaryMaster ? (
                          <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                            title="Super Administrator account is permanently protected against deletion or modification"
                          >
                            ★ Super Admin Protected
                          </span>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Manage Role & Granular Permissions Button (Super Admin Exclusive) */}
                            {currentUser?.role === 'super_admin' &&
                              hasPermission('permission.manage') &&
                              u.role !== 'super_admin' && (
                                <button
                                  type="button"
                                  id={`permissions-btn-${u.id}`}
                                  onClick={() => openManagePermissionsModal(u)}
                                  className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold text-[11px] flex items-center gap-1 transition-colors shadow-2xs active:scale-95 cursor-pointer"
                                  title={`Manage Granular Permissions for ${u.name}`}
                                >
                                  <Shield className="w-3 h-3 text-purple-600" />
                                  <span>Manage Permissions</span>
                                </button>
                              )}

                            <button
                              type="button"
                              id={`reset-pwd-btn-${u.id}`}
                              onClick={() => {
                                setResettingUser(u);
                                setNewPasswordValue('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px] flex items-center gap-1 transition-colors shadow-2xs active:scale-95"
                              title={`Reset password for ${u.name} (${u.email})`}
                            >
                              <Key className="w-3 h-3 text-amber-600" />
                              <span>Reset Password</span>
                            </button>

                            <button
                              type="button"
                              id={`delete-user-${u.id}`}
                              onClick={() => {
                                setConfirmDialog({
                                  isOpen: true,
                                  title: `Delete Account "${u.name}"?`,
                                  message: `Are you sure you want to permanently delete account "${u.name}" (${u.email})? This user will no longer be able to log in.`,
                                  confirmText: 'Delete Account',
                                  cancelText: 'Cancel',
                                  variant: 'danger',
                                  onConfirm: async () => {
                                    const res = await deleteUser(u.id);
                                    setAccountFeedback(
                                      res.message ||
                                        (res.success
                                          ? `Account for ${u.name} deleted.`
                                          : 'Failed to delete account.')
                                    );
                                    setTimeout(() => setAccountFeedback(null), 4000);
                                  },
                                });
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title={`Delete account for ${u.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pre-configured Account Credentials for Testing & RBAC Verification (All Users except Super Admin) */}
      <div className="p-5 bg-slate-50 border border-slate-200 rounded-3xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-600" />
              Pre-configured Account Credentials for Testing &amp; RBAC Verification
            </span>
            <p className="text-xs text-slate-500 mt-0.5">
              Credentials for testing accounts (Super Admin excluded). Passwords remain masked by default; click the eye icon to reveal them, and click &quot;Grant Permissions&quot; to modify access.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-1 rounded-full border border-slate-200 self-start sm:self-auto">
            {users.filter((u) => u.role !== 'super_admin').length} Non-Super Admin Accounts
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {users
            .filter((u) => u.role !== 'super_admin')
            .map((u) => {
              const isPwVisible = Boolean(visibleCredentialsPasswords[u.id]);
              return (
                <div
                  key={`credential-card-${u.id}`}
                  className={`p-3.5 bg-white rounded-2xl border transition-all flex flex-col justify-between ${
                    u.role === 'admin'
                      ? 'border-indigo-200 shadow-2xs'
                      : u.role === 'sub_admin'
                      ? 'border-purple-200 shadow-2xs'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 ${
                          u.role === 'admin'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : u.role === 'sub_admin'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {u.role === 'admin' ? (
                          <Shield className="w-3 h-3 text-indigo-600" />
                        ) : u.role === 'sub_admin' ? (
                          <ShieldCheck className="w-3 h-3 text-purple-600" />
                        ) : (
                          <User className="w-3 h-3 text-slate-500" />
                        )}
                        {u.role.replace('_', ' ')}
                      </span>

                      <span className="text-[10px] text-slate-400 font-mono">
                        ID: {u.id.slice(0, 10)}
                      </span>
                    </div>

                    <div>
                      <div className="font-bold text-xs text-slate-900 truncate">{u.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                        <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                        <code className="font-mono text-slate-700 font-semibold">{u.email}</code>
                      </div>
                    </div>

                    {/* Masked Password Field with Eye Toggle */}
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                          PW:
                        </span>
                        <code className="font-mono text-xs font-bold text-slate-800 tracking-wider truncate">
                          {isPwVisible ? (u as any).password || 'N/A' : '••••••••'}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCredentialPasswordVisibility(u.id)}
                        className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors shrink-0 cursor-pointer"
                        title={isPwVisible ? 'Hide password' : 'Show password (Super Admin)'}
                      >
                        {isPwVisible ? (
                          <EyeOff className="w-3.5 h-3.5 text-slate-700" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    </div>

                    {/* Permissions summary */}
                    <div className="text-[10px] text-slate-500">
                      {u.role === 'admin' ? (
                        <span className="text-indigo-600 font-medium">
                          Full Access across all store modules
                        </span>
                      ) : u.role === 'sub_admin' ? (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {u.permissions?.canManageOrders && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                              Orders
                            </span>
                          )}
                          {u.permissions?.canManageProducts && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                              Products
                            </span>
                          )}
                          {u.permissions?.canManageCategories && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                              Categories
                            </span>
                          )}
                          {u.permissions?.canManageAccounts && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                              Accounts
                            </span>
                          )}
                          {u.permissions?.canManageSettings && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-100">
                              Settings
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          Regular Storefront Customer (Shopping &amp; Wishlist)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Super Admin Grant Permissions Action */}
                  {currentUser?.role === 'super_admin' &&
                    hasPermission('permission.manage') &&
                    u.role !== 'super_admin' && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openManagePermissionsModal(u)}
                          className="w-full py-1.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-xs active:scale-95 transition-all cursor-pointer"
                          title={`Grant or modify RBAC permissions for ${u.name}`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>Grant Permissions</span>
                        </button>
                      </div>
                    )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
