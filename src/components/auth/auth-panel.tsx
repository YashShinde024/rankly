"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, MailOpen, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { GoogleIcon } from "@/components/auth/auth-gate-modal";
import { AuthExperience } from "@/components/auth/auth-experience";
import { SpectralEnding } from "@/components/ui/spectral-ending";

type Mode = "signin" | "signup" | "forgot" | "verify";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_RULES = [
  { id: "length", label: "8+ characters", test: (p: string) => p.length >= 8 },
  { id: "upper", label: "Uppercase", test: (p: string) => /[A-Z]/.test(p) },
  { id: "lower", label: "Lowercase", test: (p: string) => /[a-z]/.test(p) },
  { id: "number", label: "Number", test: (p: string) => /[0-9]/.test(p) },
  { id: "special", label: "Special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

function passwordStrength(p: string): number {
  return PASSWORD_RULES.filter((r) => r.test(p)).length;
}

/** Masks an email like ya•••@gmail.com for the verification screen. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${"•".repeat(Math.max(3, Math.min(6, local.length - 2)))}@${domain}`;
}

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

const inputClass =
  "w-full bg-white px-3.5 py-3 text-sm text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none min-h-[46px]";

/** Embedded editorial field: neutral hairline frame, spectral edge on focus. */
function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
        {label}
      </label>
      <div className="field-frame">{children}</div>
      {error && (
        <p className="text-xs text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function AuthPanel({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/onboarding";
  const {
    signInEmail,
    signUpEmail,
    signInWithGoogle,
    resetPassword,
    sendVerificationEmail,
    refreshVerification,
    signOutUser,
    user,
  } = useAuth();

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkingVerified, setCheckingVerified] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const busy = emailLoading || googleLoading;

  const strength = useMemo(() => passwordStrength(password), [password]);
  const allRulesPass = strength === PASSWORD_RULES.length;

  function validate(): boolean {
    const errs: FieldErrors = {};
    if (isSignup && !name.trim()) errs.name = "Enter your name.";
    if (!email.trim()) errs.email = "Email is required.";
    else if (!EMAIL_RE.test(email.trim())) errs.email = "Enter a valid email address.";

    if (!isForgot) {
      if (!password) errs.password = "Password is required.";
      else if (isSignup && !allRulesPass)
        errs.password = "Password doesn't meet all the requirements yet.";
      if (isSignup && confirm !== password) errs.confirm = "Passwords don't match.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !validate()) return;

    setFormError(null);
    setNotice(null);
    setEmailLoading(true);
    try {
      if (isForgot) {
        await resetPassword(email.trim());
        setNotice(`Password reset link sent to ${email.trim()}. Check your inbox.`);
      } else if (isSignup) {
        const created = await signUpEmail(name, email.trim(), password);
        if (!created.emailVerified) {
          try {
            await sendVerificationEmail();
            setResendCooldown(60);
          } catch {
            setResendCooldown(30);
          }
          setMode("verify");
        } else {
          router.push(next);
        }
      } else {
        const signedIn = await signInEmail(email.trim(), password);
        if (!signedIn.emailVerified) {
          setMode("verify");
          setResendCooldown(45);
        } else {
          router.push(next);
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleGoogle() {
    if (busy) return;
    setFormError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      router.push(next);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't sign in with Google.");
      setGoogleLoading(false);
    }
  }

  async function handleCheckVerified() {
    setCheckingVerified(true);
    setFormError(null);
    try {
      const verified = await refreshVerification();
      if (verified) {
        router.push(next);
      } else {
        setNotice(
          "We haven't detected verification yet. Please click the link in your email, then try again."
        );
      }
    } finally {
      setCheckingVerified(false);
    }
  }

  async function handleResend() {
    if (resendCooldown > 0) return;
    setFormError(null);
    try {
      await sendVerificationEmail();
      setNotice("Verification email sent again.");
      setResendCooldown(60);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't resend the email right now.");
      setResendCooldown(20);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Email verification state                                           */
  /* ------------------------------------------------------------------ */

  if (mode === "verify") {
    const displayEmail = user?.email || email;
    return (
      <AuthExperience mode="verify">
        <div className="space-y-8 text-center lg:text-left mx-auto max-w-sm w-full">
          {/* Minimal outlined envelope with spectral line */}
          <div className="flex justify-center lg:justify-start">
            <span className="relative flex items-center justify-center h-14 w-14 border border-[#EFEFEA] bg-white overflow-hidden">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-80" />
              <MailOpen className="h-5 w-5 text-[#121214]" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-2.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
              Rankly account
            </span>
            <h1 className="text-2xl sm:text-3xl font-light tracking-tight leading-tight">
              Check your <SpectralEnding>inbox</SpectralEnding>
            </h1>
            <p className="text-xs text-[#66666E] leading-relaxed">
              We sent a verification link to{" "}
              <span className="font-mono text-[#121214]">{maskEmail(displayEmail)}</span>. Your
              report configuration is saved and waiting.
            </p>
          </div>

          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs text-left" role="alert">
              {formError}
            </div>
          )}
          {notice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs text-left" role="status">
              {notice}
            </div>
          )}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={checkingVerified}
              className="group w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingVerified ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{checkingVerified ? "Checking…" : "I've verified my email"}</span>
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0}
              className="w-full inline-flex items-center justify-center gap-2 border border-[#D4D4D0] bg-white px-4 py-3 min-h-[46px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              {resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Resend verification email"}
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOutUser();
              setMode("signin");
              setPassword("");
              setNotice(null);
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8C8C94] hover:text-[#121214] underline underline-offset-2 cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Use a different account
          </button>
        </div>
      </AuthExperience>
    );
  }

  /* ------------------------------------------------------------------ */
  /*  Sign in / Sign up / Forgot                                         */
  /* ------------------------------------------------------------------ */

  const headline = isForgot ? (
    <>
      Reset your <SpectralEnding>access.</SpectralEnding>
    </>
  ) : isSignup ? (
    <>
      Start with a clearer <SpectralEnding>view.</SpectralEnding>
    </>
  ) : (
    <>
      Welcome back to your <SpectralEnding>workspace.</SpectralEnding>
    </>
  );
  const subtext = isForgot
    ? "We'll email you a secure link to choose a new password."
    : isSignup
      ? "Free to start. Your first analysis is on us."
      : "Sign in to open your workspace and reports.";

  return (
    <AuthExperience mode={mode}>
      <div className="mx-auto max-w-sm w-full space-y-7">
        <div className="space-y-2.5">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
            Rankly account
          </span>
          <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-[#121214] leading-tight">
            {headline}
          </h1>
          <p className="text-xs text-[#66666E] leading-relaxed">{subtext}</p>
        </div>

        {/* Google */}
        {!isForgot && (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2.5 border border-[#D4D4D0] bg-white px-4 py-3 min-h-[46px] text-xs font-medium text-[#121214] hover:bg-[#FAFAF8] hover:border-[#B9B9B4] transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              {googleLoading ? (
                <span>Connecting…</span>
              ) : (
                <>
                  <GoogleIcon />
                  <span>{isSignup ? "Sign up with Google" : "Continue with Google"}</span>
                </>
              )}
            </button>
            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-[#EFEFEA]" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-[#EFEFEA]" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {isSignup && (
            <Field id="auth-name" label="Name" error={fieldErrors.name}>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name or organization"
                autoComplete="name"
                maxLength={60}
                aria-invalid={Boolean(fieldErrors.name)}
                className={inputClass}
              />
            </Field>
          )}

          <Field id="auth-email" label="Email" error={fieldErrors.email}>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              className={inputClass}
            />
          </Field>

          {!isForgot && (
            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
                Password
              </label>
              <div className="field-frame">
                <div className="relative flex items-center">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSignup ? "Create a strong password" : "Your password"}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={isSignup ? "password-rules" : undefined}
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 p-2 text-[#8C8C94] hover:text-[#121214] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Compact strength indicator + live requirement chips */}
              {isSignup && password.length > 0 && (
                <div id="password-rules" className="pt-1 space-y-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {PASSWORD_RULES.map((_, i) => (
                      <span
                        key={i}
                        className={`h-1 flex-1 transition-colors duration-300 ${
                          i < strength
                            ? strength >= 4
                              ? "bg-emerald-600"
                              : strength >= 3
                                ? "bg-amber-500"
                                : "bg-rose-400"
                            : "bg-[#EFEFEA]"
                        }`}
                      />
                    ))}
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#8C8C94] w-12 text-right shrink-0">
                      {strength >= 4 ? "Strong" : strength >= 3 ? "Fair" : "Weak"}
                    </span>
                  </div>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1">
                    {PASSWORD_RULES.map((rule) => {
                      const ok = rule.test(password);
                      return (
                        <li
                          key={rule.id}
                          className={`flex items-center gap-1 font-mono text-[9px] uppercase tracking-wide transition-colors ${
                            ok ? "text-emerald-700" : "text-[#B9B9B4]"
                          }`}
                        >
                          <span
                            className={`h-1 w-1 rounded-full ${ok ? "bg-emerald-600" : "bg-[#D4D4D0]"}`}
                            aria-hidden="true"
                          />
                          {rule.label}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {fieldErrors.password && (
                <p className="text-xs text-rose-700" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>
          )}

          {isSignup && (
            <Field id="auth-confirm" label="Confirm password" error={fieldErrors.confirm}>
              <input
                id="auth-confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.confirm) || (confirm.length > 0 && confirm !== password)}
                className={inputClass}
              />
            </Field>
          )}
          {isSignup && !fieldErrors.confirm && confirm.length > 0 && confirm !== password && (
            <p className="text-xs text-amber-700 -mt-2">Passwords don&apos;t match yet.</p>
          )}

          {!isSignup && !isForgot && (
            <div className="text-right">
              <button
                type="button"
                onClick={() => {
                  setMode("forgot");
                  setFormError(null);
                  setNotice(null);
                  setFieldErrors({});
                }}
                className="text-[11px] font-mono text-[#66666E] hover:text-[#121214] underline underline-offset-2 cursor-pointer min-h-[32px]"
              >
                Forgot password?
              </button>
            </div>
          )}

          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs" role="alert">
              {formError}
            </div>
          )}

          {notice && !isForgot && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs" role="status">
              {notice}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || (isSignup && !allRulesPass)}
            className="group w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
          >
            {emailLoading ? (
              <span>{isForgot ? "Sending…" : isSignup ? "Creating account…" : "Signing in…"}</span>
            ) : (
              <>
                <span>{isForgot ? "Send reset link" : isSignup ? "Create account" : "Sign in"}</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 text-[11px] font-mono text-[#8C8C94] pt-1">
          {isForgot ? (
            <button
              type="button"
              onClick={() => setMode("signin")}
              className="inline-flex items-center gap-1 hover:text-[#121214] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              Back to sign in
            </button>
          ) : (
            <>
              <span>
                {isSignup ? "Already have an account?" : "New to Rankly?"}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode(isSignup ? "signin" : "signup");
                    setFormError(null);
                    setNotice(null);
                    setFieldErrors({});
                  }}
                  className="text-[#121214] underline underline-offset-2 hover:text-black cursor-pointer"
                >
                  {isSignup ? "Sign in" : "Create account"}
                </button>
              </span>
              <Link href="/" className="hover:text-[#121214] transition-colors">
                Home
              </Link>
            </>
          )}
        </div>

        <p className="text-[11px] text-[#B9B9B4] leading-relaxed border-t border-[#EFEFEA] pt-5">
          By continuing you agree to Rankly&apos;s{" "}
          <Link href="/legal?tab=terms" className="underline underline-offset-2 hover:text-[#66666E]">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/legal?tab=privacy" className="underline underline-offset-2 hover:text-[#66666E]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </AuthExperience>
  );
}
