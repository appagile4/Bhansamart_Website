"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector, useHydrated } from "@/redux/hooks";
import {
  sendCustomerOtp,
  verifyCustomerOtp,
  completeCustomerRegistration,
  loginCustomerPassword,
  loginCustomerGoogle,
  clearAuthError,
} from "@/redux/slices/authSlice";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Clock,
  Leaf,
  ShoppingBag,
  Home,
} from "lucide-react";

const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  "885243883462-eevrcd81b7fpv375elbelgbcotpfklpf.apps.googleusercontent.com";

export default function CustomerLoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, loading, error, successMessage } = useAppSelector(
    (state) => state.auth
  );
  const hydrated = useHydrated();

  // Authentication tab: "otp" | "password"
  const [emailMethod, setEmailMethod] = useState<"otp" | "password">("otp");

  // Form Fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");

  // OTP State
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(60);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Mandatory New Customer Password Setup Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [modalError, setModalError] = useState("");

  // Countdown timer for OTP resend
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (otpSent && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [otpSent, resendTimer]);

  // Clear errors on initial render
  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  // Navigate on successful login
  useEffect(() => {
    if (hydrated && isAuthenticated) {
      const timer = setTimeout(() => {
        router.push("/");
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [hydrated, isAuthenticated, router]);

  // ── Handlers ────────────────────────────────────────────────────────

  // Send Email OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError("");

    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError("Please enter a valid email address.");
      return;
    }

    try {
      const res = await dispatch(
        sendCustomerOtp({ email: email.trim(), purpose: "login" })
      ).unwrap();

      setOtpSent(true);
      setResendTimer(res?.data?.resendCooldown || 60);
      setOtpDigits(["", "", "", "", "", ""]);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 150);
    } catch (err: any) {
      setFormError(
        typeof err === "string" ? err : "Failed to send verification code."
      );
    }
  };

  // Verify OTP
  const handleVerifyOtp = async (codeToVerify?: string) => {
    setFormError("");
    const finalCode = codeToVerify || otpDigits.join("");

    if (finalCode.length !== 6) {
      setFormError("Please enter the complete 6-digit verification code.");
      return;
    }

    try {
      const res = await dispatch(
        verifyCustomerOtp({ email: email.trim(), otp: finalCode })
      ).unwrap();

      if (res?.isNewCustomer && res?.requiresPasswordSetup) {
        setRegistrationToken(res?.data?.registrationToken);
        setShowPasswordModal(true);
      }
    } catch (err: any) {
      setFormError(
        typeof err === "string" ? err : "Invalid or expired verification code."
      );
    }
  };

  // OTP Digit Change
  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newDigits = [...otpDigits];
    newDigits[index] = value.slice(-1);
    setOtpDigits(newDigits);

    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    if (newDigits.every((d) => d !== "") && index === 5) {
      handleVerifyOtp(newDigits.join(""));
    }
  };

  // OTP Paste Support
  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const newDigits = Array.from({ length: 6 }, (_, i) => pasted[i] || "");
    setOtpDigits(newDigits);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      handleVerifyOtp(pasted);
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  // Complete Password Setup for New Customer
  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError("");

    if (!newPassword || newPassword.length < 6) {
      setModalError("Password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setModalError("Passwords do not match. Please re-enter.");
      return;
    }

    if (!registrationToken) {
      setModalError("Registration session expired. Please verify OTP again.");
      setShowPasswordModal(false);
      return;
    }

    try {
      await dispatch(
        completeCustomerRegistration({
          registrationToken,
          password: newPassword,
          confirmPassword,
        })
      ).unwrap();

      setShowPasswordModal(false);
    } catch (err: any) {
      setModalError(
        typeof err === "string"
          ? err
          : "Failed to set password and create account."
      );
    }
  };

  // Password Login
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setFormError("Please enter your password.");
      return;
    }

    try {
      await dispatch(
        loginCustomerPassword({ email: email.trim(), password })
      ).unwrap();
    } catch (err: any) {
      setFormError(
        typeof err === "string" ? err : "Invalid email or password."
      );
    }
  };

  // Google OAuth Login
  const handleGoogleCredentialResponse = useCallback(
    (response: any) => {
      if (response?.credential) {
        dispatch(loginCustomerGoogle(response.credential));
      }
    },
    [dispatch]
  );

  const renderGoogleButton = useCallback(() => {
    if (typeof window === "undefined" || !(window as any).google?.accounts?.id) {
      return;
    }
    try {
      (window as any).google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
      });

      const btnContainer = document.getElementById("google-signin-btn-container");
      if (btnContainer) {
        btnContainer.innerHTML = "";
        const width = Math.min(360, Math.max(260, btnContainer.offsetWidth || 340));
        (window as any).google.accounts.id.renderButton(btnContainer, {
          theme: "outline",
          size: "large",
          width,
          text: "continue_with",
          shape: "pill",
        });
      }
    } catch (err) {
      console.warn("Google Sign-In initialization:", err);
    }
  }, [handleGoogleCredentialResponse]);

  useEffect(() => {
    renderGoogleButton();
  }, [renderGoogleButton]);

  return (
    <>
      {/* Load Google Identity Services */}
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={renderGoogleButton}
      />

      <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#F2FBF6] via-[#F7FAF9] to-[#EBF7F6] flex flex-col justify-between font-sans">
        {/* Soft Decorative Background Accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-emerald-200/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-teal-200/40 blur-3xl"
        />

        {/* ── Top Bar with Back to Homepage Button ── */}
        <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3.5 sm:pt-4 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-700 hover:text-[#0C831F] text-xs font-bold border border-slate-200/80 shadow-xs hover:shadow-sm transition-all group"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#0C831F] group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to Homepage</span>
          </Link>

          <Link
            href="/contact-us"
            className="text-xs font-semibold text-slate-500 hover:text-[#008080] transition-colors hidden sm:inline-flex items-center gap-1"
          >
            Need help signing in?
          </Link>
        </header>

        {/* ── Main Centered Split Card ── */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-3 sm:py-4">
          <div className="w-full max-w-[900px] bg-white rounded-3xl shadow-[0_20px_60px_-20px_rgba(15,23,42,0.14)] border border-slate-200/70 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* ── Left Column: Brand Experience Panel ── */}
            <section className="hidden lg:flex lg:col-span-5 relative bg-gradient-to-br from-[#064E3B] via-[#0B6E4F] to-[#007373] text-white p-6 xl:p-7 flex-col justify-between overflow-hidden">
              {/* Subtle ambient rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-white/10 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-emerald-300/15 blur-2xl"
              />

              <div className="relative z-10">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 bg-white/95 px-3.5 py-1.5 rounded-xl shadow-md mb-5 hover:scale-[1.02] transition-transform"
                  title="BhansaMart Home"
                >
                  <img
                    src="/images/bhansamart-cart-logo.png"
                    alt="BhansaMart"
                    className="h-7 w-auto object-contain"
                  />
                  <span className="text-sm font-black tracking-tight text-slate-900">
                    Bhansa<span className="text-[#0C831F]">Mart</span>
                  </span>
                </Link>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-semibold tracking-wide text-emerald-50 mb-3">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  Quick-Commerce Grocery Store
                </span>

                <h2 className="text-2xl font-black leading-snug tracking-tight">
                  Fresh groceries delivered in minutes.
                </h2>
                <p className="text-xs text-emerald-100/90 mt-2 leading-relaxed">
                  Sign in to access saved addresses, live order tracking, and
                  one-tap reorders from local stores.
                </p>

                {/* Feature Highlights */}
                <div className="mt-5 space-y-2.5">
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs">
                    <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0 text-amber-300">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        15–25 Min Express Delivery
                      </p>
                      <p className="text-[11px] text-emerald-100/80">
                        Fast doorstep dispatch every day
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs">
                    <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0 text-emerald-200">
                      <Leaf className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        Handpicked Fresh Quality
                      </p>
                      <p className="text-[11px] text-emerald-100/80">
                        Produce, dairy, snacks &amp; staples
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs">
                    <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0 text-sky-200">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white leading-tight">
                        Smart Cart &amp; Live Tracking
                      </p>
                      <p className="text-[11px] text-emerald-100/80">
                        Synced cart with instant updates
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 pt-4 mt-4 border-t border-white/15 flex items-center gap-2 text-[11px] text-emerald-100/80">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Encrypted OTP, Password &amp; Google Login</span>
              </div>
            </section>

            {/* ── Right Column: Clean Interactive Auth Panel ── */}
            <section className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-center">
              <div className="w-full max-w-[380px] mx-auto">
                {/* Mobile Logo */}
                <div className="flex lg:hidden justify-center mb-3.5">
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70"
                    title="BhansaMart Home"
                  >
                    <img
                      src="/images/bhansamart-cart-logo.png"
                      alt="BhansaMart"
                      className="h-7 w-auto object-contain"
                    />
                    <span className="text-sm font-black tracking-tight text-slate-900">
                      Bhansa<span className="text-[#0C831F]">Mart</span>
                    </span>
                  </Link>
                </div>

                {/* Heading */}
                <div className="text-center lg:text-left mb-4">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Sign in to your account
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter your email to sign in or get started in seconds.
                  </p>
                </div>

                {/* ── Alerts ── */}
                {formError || error ? (
                  <div
                    role="alert"
                    className="w-full mb-3.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                    <div className="flex-1">
                      <span className="font-medium leading-snug">
                        {formError || error}
                      </span>
                      {(formError || error)?.includes("Email OTP") &&
                        emailMethod === "password" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEmailMethod("otp");
                              setFormError("");
                            }}
                            className="block mt-1 font-bold text-[#008080] hover:underline text-xs cursor-pointer"
                          >
                            Switch to Email OTP Login &rarr;
                          </button>
                        )}
                    </div>
                  </div>
                ) : null}

                {successMessage ? (
                  <div className="w-full mb-3.5 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{successMessage}! Redirecting to storefront...</span>
                  </div>
                ) : null}

                {/* ── Segmented Method Switcher ── */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/70 mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMethod("otp");
                      setFormError("");
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      emailMethod === "otp"
                        ? "bg-white text-[#008080] shadow-xs ring-1 ring-slate-200/70"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Email OTP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMethod("password");
                      setFormError("");
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      emailMethod === "password"
                        ? "bg-white text-[#008080] shadow-xs ring-1 ring-slate-200/70"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Password</span>
                  </button>
                </div>

                {/* ── Path A: Email OTP ── */}
                {emailMethod === "otp" && (
                  <div>
                    {!otpSent ? (
                      <form onSubmit={handleSendOtp} className="space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Email address
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="email"
                              autoComplete="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="name@example.com"
                              required
                              className="w-full pl-10 pr-4 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 transition"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-5 bg-gradient-to-r from-[#0C831F] to-[#008080] hover:from-[#0a6f1a] hover:to-[#006b6b] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-md shadow-emerald-700/15 hover:shadow-lg disabled:opacity-60 cursor-pointer"
                        >
                          {loading ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <span>Send Verification Code</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>

                        <p className="text-[11px] text-slate-500 text-center leading-snug">
                          We&apos;ll send a 6-digit code to your email. New customers
                          can set a password right after verifying.
                        </p>
                      </form>
                    ) : (
                      <div className="space-y-3.5">
                        <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-center">
                          <span className="inline-flex items-center gap-1.5 text-emerald-800 text-xs font-bold">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#0C831F]" />
                            Code sent to {email}
                          </span>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Enter or paste the 6-digit verification code below
                          </p>
                        </div>

                        {/* 6 Digit Input Boxes */}
                        <div className="grid grid-cols-6 gap-2">
                          {otpDigits.map((digit, idx) => (
                            <input
                              key={idx}
                              ref={(el) => {
                                otpInputRefs.current[idx] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) =>
                                handleOtpChange(idx, e.target.value)
                              }
                              onPaste={handleOtpPaste}
                              onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                              aria-label={`Verification digit ${idx + 1}`}
                              className="w-full h-11 sm:h-12 text-center text-lg font-extrabold text-[#008080] bg-slate-50 border-2 border-slate-200 rounded-xl focus:border-[#008080] focus:bg-white focus:ring-2 focus:ring-[#008080]/15 focus:outline-none transition"
                            />
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleVerifyOtp()}
                          disabled={loading || otpDigits.some((d) => d === "")}
                          className="w-full py-2.5 px-5 bg-gradient-to-r from-[#0C831F] to-[#008080] hover:from-[#0a6f1a] hover:to-[#006b6b] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-md shadow-emerald-700/15 disabled:opacity-60 cursor-pointer"
                        >
                          {loading ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <span>Verify &amp; Sign In</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>

                        {/* Resend & Change Email Row */}
                        <div className="flex items-center justify-between text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpSent(false);
                              setFormError("");
                            }}
                            className="text-slate-500 hover:text-slate-900 font-semibold underline cursor-pointer"
                          >
                            Change email
                          </button>

                          <button
                            type="button"
                            disabled={resendTimer > 0 || loading}
                            onClick={() => handleSendOtp()}
                            className={`font-bold flex items-center gap-1 ${
                              resendTimer > 0
                                ? "text-slate-400 cursor-not-allowed"
                                : "text-[#008080] hover:underline cursor-pointer"
                            }`}
                          >
                            {resendTimer > 0 ? (
                              <span>Resend in {resendTimer}s</span>
                            ) : (
                              <span>Resend Code</span>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ── Path B: Email & Password ── */}
                {emailMethod === "password" && (
                  <form onSubmit={handlePasswordLogin} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          required
                          className="w-full pl-10 pr-4 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          Password
                        </label>
                        <Link
                          href="/forgot-password"
                          className="text-[11px] font-semibold text-[#008080] hover:underline"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          required
                          className="w-full pl-10 pr-11 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-5 bg-gradient-to-r from-[#0C831F] to-[#008080] hover:from-[#0a6f1a] hover:to-[#006b6b] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-md shadow-emerald-700/15 hover:shadow-lg disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                {/* ── Divider ── */}
                <div className="w-full flex items-center my-4">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-3 text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                    or continue with
                  </span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                {/* ── Google Sign-In Container ── */}
                <div
                  id="google-signin-btn-container"
                  className="w-full flex justify-center min-h-[42px]"
                />

                {/* ── Compact Legal Footer ── */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <p className="leading-snug">
                    By signing in, you agree to our{" "}
                    <Link
                      href="/terms"
                      className="text-slate-600 hover:text-[#008080] underline"
                    >
                      Terms
                    </Link>{" "}
                    &amp;{" "}
                    <Link
                      href="/privacy"
                      className="text-slate-600 hover:text-[#008080] underline"
                    >
                      Privacy
                    </Link>
                    .
                  </p>
                  <Link
                    href="/"
                    className="inline-flex items-center gap-1 font-bold text-[#0C831F] hover:underline shrink-0"
                  >
                    <Home className="w-3 h-3" />
                    <span>Home</span>
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </main>

        {/* ── Footer ── */}
        <footer className="relative z-10 py-2.5 text-center text-[11px] text-slate-400">
          BhansaMart &copy; {hydrated ? new Date().getFullYear() : "2026"}{" "}
          &middot; Fresh Groceries Delivered Fast
        </footer>
      </div>

      {/* ══════════════ MANDATORY NEW CUSTOMER PASSWORD MODAL ══════════════ */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-[420px] p-6 sm:p-8 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#0C831F]">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Set Your Password
                </h3>
                <p className="text-xs text-slate-500">
                  One quick step to finish creating your account
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-teal-50/70 border border-teal-100 rounded-2xl mb-4 text-xs text-teal-900 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
              <span>
                Your email <strong>{email}</strong> is verified! Set a password
                so you can sign in anytime using OTP or Password.
              </span>
            </div>

            {modalError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    minLength={6}
                    className="w-full pl-10 pr-11 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    minLength={6}
                    className="w-full pl-10 pr-11 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmPassword && newPassword !== confirmPassword && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  loading ||
                  newPassword.length < 6 ||
                  newPassword !== confirmPassword
                }
                className="w-full py-3.5 bg-gradient-to-r from-[#0C831F] to-[#008080] hover:from-[#0a6f1a] hover:to-[#006b6b] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Complete Account Setup</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
