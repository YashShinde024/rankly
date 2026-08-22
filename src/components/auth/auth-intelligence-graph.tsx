"use client";

import React from "react";
import { useReducedMotion } from "framer-motion";

/**
 * Rankly Intelligence Graph — the signature auth visual.
 *
 *         SEARCH
 *           ●
 *          / \
 *         /   \
 *    ANSWER   GENERATIVE
 *
 * Thin spectral connectors, calm nodes, subtle pulse. Static under
 * prefers-reduced-motion. Pure SVG — no chart libraries.
 */
export function AuthIntelligenceGraph({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();

  return (
    <div
      aria-hidden={compact ? true : undefined}
      className={`select-none ${compact ? "max-w-[240px] mx-auto" : "max-w-[340px]"}`}
    >
      <svg
        viewBox="0 0 320 216"
        className="w-full"
        role="img"
        aria-label="Rankly analyzes three layers of visibility: Search, Answer engines, and Generative AI."
      >
        <defs>
          <linearGradient id="auth-graph-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>

        {/* Connectors */}
        <path
          d="M160 62 L160 96 M160 96 L74 140 M160 96 L246 140"
          fill="none"
          stroke="url(#auth-graph-grad)"
          strokeWidth="1.4"
          opacity="0.65"
        />

        {/* SEARCH — primary node */}
        <circle cx="160" cy="44" r="26" fill="#FFFFFF" stroke="#121214" strokeWidth="1.4" />
        {!reduce && (
          <circle cx="160" cy="44" r="4" fill="url(#auth-graph-grad)">
            <animate attributeName="opacity" values="1;0.35;1" dur="3s" repeatCount="indefinite" />
          </circle>
        )}
        {reduce && <circle cx="160" cy="44" r="4" fill="url(#auth-graph-grad)" />}
        <text x="160" y="90" textAnchor="middle" fontSize="9" letterSpacing="2.5" fill="#121214" fontWeight="600" fontFamily="ui-monospace, monospace">
          SEARCH
        </text>
        <text x="160" y="103" textAnchor="middle" fontSize="7" letterSpacing="1" fill="#B9B9B4" fontFamily="ui-monospace, monospace">
          RANKINGS · CRAWL · INDEX
        </text>

        {/* ANSWER */}
        <circle cx="74" cy="158" r="20" fill="#FFFFFF" stroke="#D4D4D0" strokeWidth="1.2" />
        {!reduce && (
          <circle cx="74" cy="158" r="3" fill="url(#auth-graph-grad)" opacity="0.85">
            <animate attributeName="opacity" values="0.85;0.3;0.85" dur="3.6s" repeatCount="indefinite" />
          </circle>
        )}
        {reduce && <circle cx="74" cy="158" r="3" fill="url(#auth-graph-grad)" />}
        <text x="74" y="196" textAnchor="middle" fontSize="8.5" letterSpacing="2" fill="#66666E" fontWeight="600" fontFamily="ui-monospace, monospace">
          ANSWER
        </text>

        {/* GENERATIVE */}
        <circle cx="246" cy="158" r="20" fill="#FFFFFF" stroke="#D4D4D0" strokeWidth="1.2" />
        {!reduce && (
          <circle cx="246" cy="158" r="3" fill="url(#auth-graph-grad)" opacity="0.85">
            <animate attributeName="opacity" values="0.85;0.3;0.85" dur="4.2s" repeatCount="indefinite" />
          </circle>
        )}
        {reduce && <circle cx="246" cy="158" r="3" fill="url(#auth-graph-grad)" />}
        <text x="246" y="196" textAnchor="middle" fontSize="8.5" letterSpacing="2" fill="#66666E" fontWeight="600" fontFamily="ui-monospace, monospace">
          GENERATIVE
        </text>
      </svg>
    </div>
  );
}
