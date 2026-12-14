import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Mail,
  User as UserIcon,
  Phone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  ShoppingBag,
  RefreshCw,
  KeyRound,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { UserRole, MIN_PASSWORD_LENGTH } from '../types';
import { authApi } from '../services/authApi';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    loginUser,
    registerUser,
    setCurrentView,
  } = useStore();

  // Login form state
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSubmittingForgot, setIsSubmittingForgot] = useState(false);

  // Sign up form state
  const [name, setName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpPhone, setSignUpPhone] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Preview-only admin password setup state (only enabled when Vite dev middleware responds with isPreview: true)
  const [isPreviewAvailable, setIsPreviewAvailable] = useState(false);
  const [isPreviewSetupOpen, setIsPreviewSetupOpen] = useState(false);
  const [previewEmail, setPreviewEmail] = useState('');
  const [previewPassword, setPreviewPassword] = useState('');
  const [previewConfirmPassword, setPreviewConfirmPassword] = useState('');
  const [showPreviewPassword, setShowPreviewPassword] = useState(false);
  const [isSubmittingPreviewSetup, setIsSubmittingPreviewSetup] = useState(false);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/preview/admin-setup', {
          method: 'GET',
          headers: { Accept: 'application/json' },
          credentials: 'same-origin',
        });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const data = await res.json();
        if (!cancelled && data?.success === true && data?.isPreview === true) {
          setIsPreviewAvailable(true);
          if (typeof data.defaultAdminEmail === 'string' && data.defaultAdminEmail) {
            setPreviewEmail((prev) => prev || data.defaultAdminEmail);
            setEmailOrUsername((prev) => prev || data.defaultAdminEmail);
          }
        }
      } catch {
        // Not in Vite preview environment; keep hidden
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const handleClose = () => {
    setErrorMessage('');
    setSuccessMessage('');
    setIsPreviewSetupOpen(false);
    setPreviewPassword('');
    setPreviewConfirmPassword('');
    setIsAuthModalOpen(false);
  };

  const handlePreviewAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const targetEmail = previewEmail.trim().toLowerCase();
    const trimmedPass = previewPassword.trim();
    const trimmedConfirm = previewConfirmPassword.trim();

    if (!targetEmail) {
      setErrorMessage('Please enter an admin email or username.');
      return;
    }

    if (!trimmedPass || trimmedPass.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      return;
    }

    if (trimmedPass !== trimmedConfirm) {
      setErrorMessage('Passwords do not match. Please verify your confirm password.');
      return;
    }

    setIsSubmittingPreviewSetup(true);
    try {
      const setupRes = await fetch('/api/preview/admin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: targetEmail,
          password: trimmedPass,
        }),
      });
      const setupData = await setupRes.json().catch(() => ({}));
      if (!setupRes.ok || !setupData?.success) {
        setErrorMessage(setupData?.error || 'Failed to save preview admin password.');
        return;
      }

      const resolvedEmail = setupData.email || targetEmail;
      setEmailOrUsername(resolvedEmail);
      setPassword(trimmedPass);

      const loginRes = await loginUser(resolvedEmail, trimmedPass);
      if (loginRes.success && loginRes.user) {
        const isPrivilegedAdmin =
          loginRes.user.role === 'super_admin' ||
          loginRes.user.role === 'admin' ||
          loginRes.user.role === 'sub_admin';

        setPreviewPassword('');
        setPreviewConfirmPassword('');
        setIsPreviewSetupOpen(false);

        if (isPrivilegedAdmin) {
          setCurrentView('admin');
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/admin');
          }
          handleClose();
          return;
        }
      }

      setSuccessMessage('Preview admin password saved! You can now sign in above.');
      setIsPreviewSetupOpen(false);
    } catch {
      setErrorMessage('Unable to save preview admin password right now.');
    } finally {
      setIsSubmittingPreviewSetup(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const trimmed = forgotEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsSubmittingForgot(true);
    try {
      const res = await authApi.forgotPassword(trimmed);
      if (res.success) {
        setSuccessMessage(res.message || 'If the account exists, password reset instructions have been sent.');
      } else {
        setErrorMessage(res.message || res.error || 'Unable to process password reset request. Please try again later.');
      }
    } catch {
      setErrorMessage('Unable to process password reset request right now. Please try again later.');
    } finally {
      setIsSubmittingForgot(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const trimmedInput = emailOrUsername.trim();
    const trimmedPass = password.trim();

    if (!trimmedInput || !trimmedPass) {
      setErrorMessage('Please enter both your email or username and password.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await loginUser(trimmedInput, trimmedPass);
      if (res.success && res.user) {
        const isPrivilegedAdmin =
          res.user.role === 'super_admin' ||
          res.user.role === 'admin' ||
          res.user.role === 'sub_admin';

        if (isPrivilegedAdmin) {
          setCurrentView('admin');
          handleClose();
          return;
        }

        setSuccessMessage(`Welcome back, ${res.user.name}!`);
        setTimeout(() => {
          handleClose();
          setCurrentView('store');
        }, 500);
      } else {
        setErrorMessage(res.message || 'Invalid email/username or password. Please try again.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const trimmedName = name.trim();
    const trimmedEmail = signUpEmail.trim().toLowerCase();
    const trimmedPass = signUpPassword.trim();
    const trimmedConfirmPass = signUpConfirmPassword.trim();

    if (!trimmedName) {
      setErrorMessage('Please enter your full name.');
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!trimmedPass || trimmedPass.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (trimmedPass !== trimmedConfirmPass) {
      setErrorMessage('Passwords do not match. Please verify your confirm password.');
      return;
    }

    const res = await registerUser({
      name: trimmedName,
      email: trimmedEmail,
      password: trimmedPass,
      phone: signUpPhone.trim(),
      role: 'customer',
    });

    if (res.success && res.user) {
      setSuccessMessage(`Account registered successfully! Welcome, ${res.user.name}.`);
      setTimeout(() => {
        handleClose();
        setCurrentView('store');
      }, 850);
    } else {
      setErrorMessage(res.message || 'Registration failed. Please check your information.');
    }
  };

  return (
    <div
      id="auth-modal-overlay"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
    >
      <div
        id="auth-modal-content"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Top Rainbow Accent */}
        <div className="h-1.5 w-full rainbow-gradient-bg" />

        {/* Modal Header */}
        <div className="p-5 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold font-display text-slate-900">
                {authModalMode === 'login'
                  ? 'Account Sign In'
                  : authModalMode === 'signup'
                  ? 'Create an Account'
                  : 'Forgot Password'}
              </h2>
              <p className="text-xs text-slate-500">
                {authModalMode === 'login'
                  ? 'Sign in for customers & store administrators'
                  : authModalMode === 'signup'
                  ? 'Register for fast checkout, order tracking & access'
                  : 'Enter your registered email to receive a reset link'}
              </p>
            </div>
          </div>
          <button
            id="close-auth-modal-btn"
            onClick={handleClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs: Sign In / Sign Up */}
        <div className="flex border-b border-slate-100 bg-slate-50/70 p-1 m-4 mb-2 rounded-xl">
          <button
            id="tab-auth-login"
            type="button"
            onClick={() => {
              setAuthModalMode('login');
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
              authModalMode === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Sign In
          </button>
          <button
            id="tab-auth-signup"
            type="button"
            onClick={() => {
              setAuthModalMode('signup');
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
              authModalMode === 'signup'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Sign Up
          </button>
        </div>

        {/* Messages */}
        <div className="px-5 pt-2">
          {errorMessage && (
            <div
              id="auth-error-alert"
              className="p-3 mb-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2 animate-fadeIn"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}
          {successMessage && (
            <div
              id="auth-success-alert"
              className="p-3 mb-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-start gap-2 animate-fadeIn"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}
        </div>

        {/* Form Body with Scroll */}
        <div className="p-5 pt-1 overflow-y-auto space-y-4">
          {authModalMode === 'login' ? (
            <>
              <form id="login-form" onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="login-email-input"
                      type="text"
                      required
                      value={emailOrUsername}
                      onChange={(e) => setEmailOrUsername(e.target.value)}
                      placeholder="you@gmail.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      id="login-password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    id="forgot-password-link"
                    type="button"
                    onClick={() => {
                      setAuthModalMode('forgot-password');
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  id="submit-login-btn"
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
                >
                  <span>{isLoggingIn ? 'Signing In...' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {isPreviewAvailable && (
                <div className="pt-3 border-t border-slate-100">
                  <button
                    id="toggle-preview-admin-setup-btn"
                    type="button"
                    onClick={() => {
                      setIsPreviewSetupOpen((prev) => !prev);
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-amber-900 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Preview Mode: Set Admin Email & Password</span>
                    </span>
                    {isPreviewSetupOpen ? (
                      <ChevronUp className="w-4 h-4 text-amber-700 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                  </button>

                  {isPreviewSetupOpen && (
                    <form
                      id="preview-admin-setup-form"
                      onSubmit={handlePreviewAdminSetup}
                      className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 animate-fadeIn"
                    >
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Set a temporary admin email &amp; password for this AI Studio preview only (your live Cloudflare database and deployment remain untouched).
                      </p>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Admin Email
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input
                            id="preview-setup-email-input"
                            type="text"
                            required
                            value={previewEmail}
                            onChange={(e) => setPreviewEmail(e.target.value)}
                            placeholder="cmt413uec@gmail.com"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          New Preview Password (min 8 characters)
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input
                            id="preview-setup-password-input"
                            type={showPreviewPassword ? 'text' : 'password'}
                            required
                            minLength={MIN_PASSWORD_LENGTH}
                            value={previewPassword}
                            onChange={(e) => setPreviewPassword(e.target.value)}
                            placeholder="Create preview password"
                            className="w-full pl-9 pr-10 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPreviewPassword(!showPreviewPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            aria-label="Toggle preview password visibility"
                          >
                            {showPreviewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Confirm Password
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input
                            id="preview-setup-confirm-password-input"
                            type={showPreviewPassword ? 'text' : 'password'}
                            required
                            minLength={MIN_PASSWORD_LENGTH}
                            value={previewConfirmPassword}
                            onChange={(e) => setPreviewConfirmPassword(e.target.value)}
                            placeholder="Confirm preview password"
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                        </div>
                      </div>

                      <button
                        id="submit-preview-setup-btn"
                        type="submit"
                        disabled={isSubmittingPreviewSetup}
                        className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {isSubmittingPreviewSetup ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Setting Up & Signing In...</span>
                          </>
                        ) : (
                          <>
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Set Password & Open Admin Panel</span>
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          ) : authModalMode === 'signup' ? (
            <form id="signup-form" onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="signup-name-input"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your Name"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="signup-email-input"
                    type="email"
                    required
                    value={signUpEmail}
                    onChange={(e) => setSignUpEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 8 characters)
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="signup-password-input"
                    type={showSignUpPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    placeholder="Create a password (min 8 characters)"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password visibility"
                  >
                    {showSignUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password field */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="signup-confirm-password-input"
                    type={showSignUpPassword ? 'text' : 'password'}
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={signUpConfirmPassword}
                    onChange={(e) => setSignUpConfirmPassword(e.target.value)}
                    placeholder="Confirm your password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number (Optional)
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="signup-phone-input"
                    type="tel"
                    value={signUpPhone}
                    onChange={(e) => setSignUpPhone(e.target.value)}
                    placeholder="e.g. 01712345678"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <button
                id="submit-signup-btn"
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 mt-2"
              >
                <span>Create Account</span>
                <Sparkles className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form id="forgot-password-form" onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="forgot-email-input"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Enter your registered email"
                    disabled={isSubmittingForgot}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 disabled:bg-slate-100"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  We will send a single-use password recovery link to your email. The link remains active for 60 minutes.
                </p>
              </div>

              <button
                id="submit-forgot-btn"
                type="submit"
                disabled={isSubmittingForgot}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 mt-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingForgot ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Sending Reset Link...</span>
                  </>
                ) : (
                  <>
                    <span>Send Reset Link</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex flex-col items-center gap-2 pt-2 text-xs">
                <button
                  id="go-to-reset-token-btn"
                  type="button"
                  onClick={() => {
                    handleClose();
                    setCurrentView('reset-password');
                    if (typeof window !== 'undefined') {
                      window.history.pushState({}, '', '/reset-password');
                    }
                  }}
                  className="font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                >
                  Already have a reset token or link? Enter it here →
                </button>
                <button
                  id="back-to-signin-btn"
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                  className="font-bold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 text-center text-xs text-slate-500">
          {authModalMode === 'login' ? (
            <p>
              Don't have an account yet?{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('signup');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="font-bold text-rose-600 hover:underline"
              >
                Create one here
              </button>
            </p>
          ) : authModalMode === 'signup' ? (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="font-bold text-rose-600 hover:underline"
              >
                Sign in
              </button>
            </p>
          ) : (
            <p>
              Remember your password?{' '}
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
                className="font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Sign in here
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
