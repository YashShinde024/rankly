"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { AiAccent } from "@/components/ui/ai-accent";

const CATEGORIES = [
  { id: "general", label: "General question", hint: "Ask anything about how Rankly works." },
  { id: "issue", label: "Bug report", hint: "Tell us what happened and where — we'll reproduce it." },
  { id: "feedback", label: "Product feedback", hint: "What worked, what didn't, what you wish existed." },
  { id: "business", label: "Business / collaboration", hint: "Partnerships, integrations, or opportunities." },
  { id: "other", label: "Other", hint: "Anything that doesn't fit the categories above." },
] as const;

/** General enquiries address (official Nyxen/Rankly contact). */
const SUPPORT_EMAIL = "hello@nyxen.in";

type Status = "idle" | "sending" | "success" | "error";

interface FieldErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

export function ContactForm() {
  const searchParams = useSearchParams();
  const initialCategory = (() => {
    const q = searchParams.get("category");
    return q && CATEGORIES.some((c) => c.id === q) ? q : "feedback";
  })();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<string>(initialCategory);
  const [company, setCompany] = useState(""); // honeypot
  const [status, setStatus] = useState<Status>("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [copied, setCopied] = useState(false);
  const [mailtoLink, setMailtoLink] = useState("");

  const isSending = status === "sending";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSending) return;

    // Client-side validation — human-readable, no technical jargon.
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Please add your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "That email address doesn't look right.";
    }
    if (message.trim().length < 10) {
      errs.message = "Tell us a little more so we can help.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setStatus("error");
      return;
    }

    setStatus("sending");
    setServerError(null);
    setFieldErrors({});

    const categoryObj = CATEGORIES.find((c) => c.id === category);
    const categoryLabel = categoryObj ? categoryObj.label : "General";
    const mailSubject = `Rankly — ${categoryLabel}${subject.trim() ? `: ${subject.trim()}` : ""}`;
    const mailBody = `From: ${name.trim()} (${email.trim()})\nCategory: ${categoryLabel}\n\n${message.trim()}`;
    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`;

    setMailtoLink(mailto);
    setStatus("success");

    // Open user's default email client
    try {
      window.location.href = mailto;
    } catch {
      // Fallback handled by the UI
    }
  }

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (status === "success") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="border border-[#EFEFEA] bg-white p-8 sm:p-10 text-center space-y-5 font-mono text-xs"
        role="status"
      >
        <div className="inline-flex items-center justify-center h-11 w-11 border border-[#EFEFEA] bg-[#FBFBFA]">
          <CheckCircle2 className="h-5 w-5 text-violet-600" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-light tracking-tight text-[#121214] font-sans">
            Opening your email client…
          </h2>
          <p className="text-xs text-[#66666E] max-w-md mx-auto leading-relaxed">
            Your message was prepared for <strong className="text-[#121214]">{SUPPORT_EMAIL}</strong>. If your email app didn&apos;t open automatically, you can copy the address below:
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href={mailtoLink}
            className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-5 text-xs font-medium hover:bg-black transition-colors"
          >
            Open email client again
          </a>
          <button
            type="button"
            onClick={() => void copyEmail()}
            className="inline-flex items-center justify-center min-h-[44px] border border-[#D4D4D0] bg-white px-5 text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors cursor-pointer"
          >
            {copied ? "Copied address!" : `Copy ${SUPPORT_EMAIL}`}
          </button>
        </div>

        <div className="pt-4 border-t border-[#EFEFEA] flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/my-reports"
            className="text-xs text-[#66666E] hover:text-[#121214] underline underline-offset-4"
          >
            Back to my workspace
          </Link>
          <span className="hidden sm:inline text-[#D4D4D0]">·</span>
          <button
            type="button"
            onClick={() => {
              setName("");
              setEmail("");
              setSubject("");
              setMessage("");
              setStatus("idle");
            }}
            className="text-xs text-[#66666E] hover:text-[#121214] underline underline-offset-4 cursor-pointer"
          >
            Edit message
          </button>
        </div>
      </motion.div>
    );
  }

  const inputClass =
    "w-full bg-white border border-[#EFEFEA] px-3.5 py-2.5 text-sm text-[#121214] placeholder:text-[#9E9EA4] focus:border-[#121214] focus:outline-none transition-colors";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Category quick-select */}
      <fieldset className="space-y-2">
        <legend className="font-mono text-xs uppercase tracking-wider text-[#66666E] mb-2">
          What can we help with?
        </legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              aria-pressed={category === c.id}
              className={`px-3 py-1.5 border text-xs transition-all cursor-pointer ${
                category === c.id
                  ? "border-[#121214] bg-[#121214] text-white"
                  : "border-[#EFEFEA] bg-white text-[#66666E] hover:border-[#D4D4D0]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {/* Contextual line — changes with the selected category */}
        <p
          key={category}
          className="text-[11px] text-[#8C8C94] font-mono pt-1"
          aria-live="polite"
        >
          {CATEGORIES.find((c) => c.id === category)?.hint}
        </p>
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className="block font-mono text-xs uppercase tracking-wider text-[#66666E]">
            Name
          </label>
          <input
            id="contact-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ada Lovelace"
            autoComplete="name"
            maxLength={80}
            aria-invalid={Boolean(fieldErrors.name)}
            className={inputClass}
          />
          {fieldErrors.name && (
            <p className="text-xs text-rose-700" role="alert">{fieldErrors.name}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block font-mono text-xs uppercase tracking-wider text-[#66666E]">
            Email
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.email)}
            className={inputClass}
          />
          {fieldErrors.email && (
            <p className="text-xs text-rose-700" role="alert">{fieldErrors.email}</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-subject" className="block font-mono text-xs uppercase tracking-wider text-[#66666E]">
          Subject <span className="text-[#9E9EA4] normal-case">(optional)</span>
        </label>
        <input
          id="contact-subject"
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Short summary of your message"
          maxLength={120}
          aria-invalid={Boolean(fieldErrors.subject)}
          className={inputClass}
        />
        {fieldErrors.subject && (
          <p className="text-xs text-rose-700" role="alert">{fieldErrors.subject}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="block font-mono text-xs uppercase tracking-wider text-[#66666E]">
          Message
        </label>
        <textarea
          id="contact-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us what's on your mind — feedback, an issue you hit, or an idea for Rankly."
          rows={6}
          maxLength={2000}
          aria-invalid={Boolean(fieldErrors.message)}
          className={`${inputClass} resize-y min-h-[140px]`}
        />
        <div className="flex items-center justify-between">
          {fieldErrors.message ? (
            <p className="text-xs text-rose-700" role="alert">{fieldErrors.message}</p>
          ) : (
            <span />
          )}
          <span className="font-mono text-[10px] text-[#9E9EA4]" aria-hidden="true">
            {message.length}/2000
          </span>
        </div>
      </div>

      {/* Honeypot — invisible to humans */}
      <input
        type="text"
        name="company"
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute opacity-0 pointer-events-none h-0 w-0"
      />

      {/* Error region — collapses to zero height while idle (no empty mobile
          gap); expands smoothly when an error appears without shifting the
          fields above it. */}
      <div className="grid grid-rows-[0fr] has-[div]:grid-rows-[auto] transition-[grid-template-rows] duration-200 motion-reduce:transition-none">
        <div className="overflow-hidden min-h-0">
          <AnimatePresence initial={false}>
            {status === "error" && serverError && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                role="alert"
                className="border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900"
              >
                {serverError}
                {SUPPORT_EMAIL && (
                  <>
                    {" "}
                    Prefer email? Write to{" "}
                    <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-2 font-medium">
                      {SUPPORT_EMAIL}
                    </a>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="pt-2 flex items-center justify-between gap-4">
        <p className="text-[11px] font-mono text-[#8C8C94] hidden sm:block">
          We reply from the Rankly team at Nyxen.
        </p>
        <button type="submit" disabled={isSending} className="group block relative cursor-pointer disabled:opacity-70 shrink-0">
          <AiAccent variant="border" intensity="active">
            <span className="px-6 py-2.5 text-xs font-medium flex items-center gap-2 text-white">
              {isSending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" />
                  <span>Sending…</span>
                </>
              ) : (
                <>
                  <span>Send message</span>
                  <ArrowRight className="h-3 w-3 text-violet-300 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </span>
          </AiAccent>
        </button>
      </div>
    </form>
  );
}
