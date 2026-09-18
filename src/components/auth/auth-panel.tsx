"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, MailOpen, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { GoogleIcon } from "@/components/auth/auth-gate-modal";
import { AuthExperience, MobileSignalContext } from "@/components/auth/auth-experience";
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
  const [resetSent, setResetSent] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  /** Submit phase drives honest button states around real Firebase calls. */
  const [phase, setPhase] = useState<"idle" | "verifying" | "entering" | "sending">("idle");
  const [unlocked, setUnlocked] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<"idle" | "sent" | "rate-limited" | "failed">("idle");

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const busy = emailLoading || googleLoading;
  const reduce = useReducedMotion();

  // SIGNAL GATE view key — crossfades the shell without remounting it.
  const viewKey =
    mode === "verify"
      ? "verify"
      : isForgot
        ? resetSent
          ? "forgot-sent"
          : "forgot"
        : mode;

  // Resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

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
        setPhase("sending");
        // Anti-enumeration: resetPassword throws a NEUTRAL message for unknown
        // accounts (mapResetAuthError) — success and ambiguity look identical.
        await resetPassword(email.trim());
        setResetSent(true);
      } else if (isSignup) {
        setPhase("verifying");
        const created = await signUpEmail(name, email.trim(), password);
        if (!created.emailVerified) {
          setMode("verify");
          setVerificationStatus("sent");
          setResendCooldown(60);
          setNotice("Verification email sent. Please check your inbox.");
        } else {
          router.push(next);
        }
      } else {
        setPhase("verifying");
        const signedIn = await signInEmail(email.trim(), password);
        if (!signedIn.emailVerified) {
          setMode("verify");
          try {
            await sendVerificationEmail();
            setVerificationStatus("sent");
            setResendCooldown(60);
            setNotice("Verification email sent. Please check your inbox.");
          } catch (verifErr) {
            const msg = verifErr instanceof Error ? verifErr.message : String(verifErr);
            if (/too many attempts|wait a few minutes|auth\/too-many-requests/i.test(msg)) {
              setVerificationStatus("rate-limited");
              setResendCooldown(45);
              setNotice("A verification email was already sent recently. Check your inbox or spam folder.");
            } else {
              setVerificationStatus("failed");
              setFormError("Couldn't send the verification email automatically. Click 'Resend email' below to try again.");
            }
          }
        } else {
          // Identity verified → entering the workspace.
          setPhase("entering");
          router.push(next);
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setEmailLoading(false);
      setPhase("idle");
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
        // Signal completes → "Workspace unlocked" beat → route.
        setUnlocked(true);
        setTimeout(() => router.push(next), 900);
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
    setNotice(null);
    try {
      await sendVerificationEmail();
      setVerificationStatus("sent");
      setNotice("Verification email sent again. Please check your inbox.");
      setResendCooldown(60);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/too many attempts|wait a few minutes|auth\/too-many-requests/i.test(msg)) {
        setVerificationStatus("rate-limited");
        setResendCooldown(45);
        setNotice("A verification email was already sent recently. Please wait before requesting another.");
      } else {
        setVerificationStatus("failed");
        setFormError(msg || "Couldn't resend the email right now.");
        setResendCooldown(20);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Reset email sent — designed neutral confirmation                   */
  /* ------------------------------------------------------------------ */

  if (isForgot && resetSent) {
    return (
      <AuthExperience mode="forgot" viewKey={viewKey}>
        <div className="space-y-7 text-center">
          {/* Signal pulse — spectral line completing into the marker */}
          <motion.div
            className="relative mx-auto h-14 w-40"
            aria-hidden="true"
          >
            <span className="absolute left-0 right-0 top-1/2 h-px bg-[#EFEFEA]" />
            {!reduce && (
              <motion.span
                className="absolute top-1/2 -translate-y-1/2 h-[3px] w-10 spectrum-line"
                initial={{ left: "-12%" }}
                animate={{ left: "104%" }}
                transition={{ duration: 1.1, ease: "easeOut" }}
              />
            )}
            <span className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center h-9 w-9 border border-[#EFEFEA] bg-white">
              <MailOpen className="h-4 w-4 text-[#121214]" aria-hidden="true" />
            </span>
            <span className="absolute left-0 top-1/2 -translate-y-1/2 font-mono text-[9px] tracking-widest text-[#B9B9B4]">
              RESET
            </span>
          </motion.div>
          <div className="space-y-2 text-center">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
              Reset signal sent
            </span>
            <h2 className="text-2xl font-light tracking-tight">Check your inbox.</h2>
            <p className="text-xs text-[#66666E] leading-relaxed max-w-xs mx-auto">
              If an account exists for this email, we&apos;ve sent instructions
              to reset your password.
            </p>
          </div>
          <Link
            href="/login"
            onClick={() => setResetSent(false)}
            className="group w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors"
          >
            Back to sign in
          </Link>
        </div>
      </AuthExperience>
    );
  }

  /* ------------------------------------------------------------------ */
  /*  Email verification state — SIGNAL SENT                             */
  /* ------------------------------------------------------------------ */

  if (mode === "verify") {
    const displayEmail = user?.email || email;
    // Verified → "Workspace unlocked" beat, then continue automatically.
    if (unlocked) {
      return (
        <AuthExperience mode="verify" viewKey="unlocked">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 text-center w-full"
            role="status"
          >
            <div className="relative mx-auto h-12 w-12">
              <span aria-hidden="true" className="absolute inset-0 rounded-full border border-violet-300" />
              <span aria-hidden="true" className="absolute inset-0 rounded-full bg-violet-400/20 animate-ping" />
              <Check className="absolute inset-0 m-auto h-5 w-5 text-emerald-600" strokeWidth={2.5} />
            </div>
            <h2 className="text-2xl font-light tracking-tight">Workspace unlocked.</h2>
            <p className="text-xs text-[#66666E]">Your email is verified. Finalizing your workspace…</p>
          </motion.div>
        </AuthExperience>
      );
    }

    return (
      <AuthExperience mode="verify" viewKey="verify">
        <div className="w-full text-center">
          {/* SIGNAL SENT — spectral pulse completing into the envelope marker */}
          <motion.div className="relative mx-auto h-14 w-40" aria-hidden="true">
            <span className="absolute left-0 right-0 top-1/2 h-px bg-[#EFEFEA]" />
            {!reduce && verificationStatus !== "failed" && (
              <motion.span
                className="absolute top-1/2 -translate-y-1/2 h-[3px] w-10 spectrum-line"
                initial={{ left: "-12%" }}
                animate={{ left: "104%" }}
                transition={{ duration: 1.1, ease: "easeOut", repeat: Infinity, repeatDelay: 2.4 }}
              />
            )}
            <span className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center h-9 w-9 border border-[#EFEFEA] bg-white">
              <MailOpen className="h-4 w-4 text-[#121214]" aria-hidden="true" />
            </span>
            <span className="absolute left-0 top-1/2 -translate-y-1/2 font-mono text-[9px] tracking-widest text-[#B9B9B4]">
              {verificationStatus === "failed" ? "ACTION" : "SIGNAL"}
            </span>
          </motion.div>

          <div className="space-y-2.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
              {verificationStatus === "failed" ? "Verification required" : "Signal sent"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-light tracking-tight leading-tight">
              Check your <SpectralEnding>inbox</SpectralEnding>
            </h2>
            <p className="text-xs text-[#66666E] leading-relaxed">
              {verificationStatus === "failed" ? (
                <>
                  We couldn&apos;t automatically send the verification link to{" "}
                  <span className="font-mono text-[#121214]">{maskEmail(displayEmail)}</span>.
                  Click &ldquo;Resend email&rdquo; to send one.
                </>
              ) : (
                <>
                  We sent a verification link to{" "}
                  <span className="font-mono text-[#121214]">{maskEmail(displayEmail)}</span>.
                  Confirm it to unlock your workspace.
                </>
              )}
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
              onClick={() => void handleCheckVerified()}
              disabled={checkingVerified}
              className="group w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingVerified ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{checkingVerified ? "Checking…" : "I've verified my email →"}</span>
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0}
              className="w-full inline-flex items-center justify-center gap-2 border border-[#D4D4D0] bg-white px-4 py-3 min-h-[46px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              {resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Resend email"}
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOutUser();
              setMode("signin");
              setVerificationStatus("idle");
              setPassword("");
              setNotice(null);
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8C8C94] hover:text-[#121214] underline underline-offset-2 cursor-pointer min-h-[44px]"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Change email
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
      Restore <SpectralEnding>access.</SpectralEnding>
    </>
  ) : isSignup ? (
    <>
      Build your <SpectralEnding>workspace.</SpectralEnding>
    </>
  ) : (
    <>
      Return to your <SpectralEnding>signals.</SpectralEnding>
    </>
  );
  const eyebrow = isForgot
    ? "Restore access"
    : isSignup
      ? "Build your workspace"
      : "Return to your signals";
  const subtext = isForgot
    ? "Enter your email and we'll send a secure reset link."
    : isSignup
      ? "Your Rankly workspace starts with a few details."
      : "Continue where you left off.";

  // Progressive signup: three assembly steps, checked as they complete.
  const signupSteps = [
    { n: "01", label: "IDENTITY", done: name.trim().length > 0 },
    { n: "02", label: "ACCESS", done: EMAIL_RE.test(email.trim()) },
    { n: "03", label: "WORKSPACE", done: allRulesPass && confirm === password && confirm.length > 0 },
  ];
  const signupStepIndex = signupSteps.filter((s) => s.done).length;

  const emailLabel = focusedField === "email" ? "Identity" : "Email";
  const passwordLabel = focusedField === "password" ? "Access" : "Password";

  return (
    <AuthExperience mode={mode} viewKey={viewKey}>
      <div className="w-full space-y-6">
        {/* Compact mobile signal context — desktop gets the full rail */}
        <div className="lg:hidden -mt-1">
          <MobileSignalContext />
        </div>
        <div className="space-y-2.5">
          <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
            {eyebrow}
          </span>
          <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-[#121214] leading-tight">
            {headline}
          </h1>
          <p className="text-xs text-[#66666E] leading-relaxed">{subtext}</p>
        </div>

        {/* SIGNAL GATE — progressive assembly indicator (signup only) */}
        {isSignup && (
          <div className="flex items-center gap-3" aria-label={`Signup progress: step ${signupStepIndex} of 3 complete`}>
            <span className="font-mono text-[10px] tracking-widest text-[#9E9EA4]">
              {String(signupStepIndex).padStart(2, "0")} / 03
            </span>
            <span className="flex-1 h-px bg-[#EFEFEA] relative overflow-hidden">
              <span
                className="absolute left-0 top-0 bottom-0 spectrum-line transition-all duration-300"
                style={{ width: `${(signupStepIndex / 3) * 100}%` }}
              />
            </span>
            <span className="flex items-center gap-2.5">
              {signupSteps.map((s) => (
                <span key={s.n} className="flex items-center gap-1">
                  {s.done && <Check className="h-3 w-3 text-emerald-600" strokeWidth={3} aria-hidden="true" />}
                  <span className={`font-mono text-[8px] uppercase tracking-widest ${s.done ? "text-[#121214]" : "text-[#C9C9C4]"}`}>
                    {s.label}
                  </span>
                </span>
              ))}
            </span>
          </div>
        )}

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

          <Field id="auth-email" label={emailLabel} error={fieldErrors.email}>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setFocusedField("email")}
              onBlur={() => setFocusedField(null)}
              placeholder="your@email.com"
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              className={inputClass}
            />
          </Field>

          {!isForgot && (
            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
                {passwordLabel}
              </label>
              <div className="field-frame">
                <div className="relative flex items-center">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => setFocusedField(null)}
                    placeholder="••••••••••••"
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
            {phase === "verifying" ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Verifying…</span>
              </>
            ) : phase === "entering" ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" aria-hidden="true" />
                <span>Entering workspace…</span>
              </>
            ) : phase === "sending" ? (
              <span>Sending signal…</span>
            ) : (
              <>
                <span>{isForgot ? "Send reset link →" : isSignup ? "Build workspace →" : "Enter workspace →"}</span>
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
