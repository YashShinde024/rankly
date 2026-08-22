"use client";

/**
 * Centralized authenticated fetch for Rankly API calls.
 *
 * Guarantees:
 * - Never sends a protected request without a signed-in Firebase user.
 * - Always attaches `Authorization: Bearer <fresh ID token>`.
 * - Callers get a clean typed result instead of ad-hoc token logic.
 */

import { getFirebaseAuth } from "./client";

export class UnauthenticatedError extends Error {
  constructor() {
    super("Not signed in.");
    this.name = "UnauthenticatedError";
  }
}

export async function authenticatedFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) {
    // Do not call protected endpoints unauthenticated — surface cleanly.
    throw new UnauthenticatedError();
  }

  const token = await user.getIdToken();

  return fetch(url, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  });
}
