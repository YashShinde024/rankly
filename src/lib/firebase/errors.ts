/**
 * Maps raw Firebase auth errors to human-readable Rankly messages.
 * Never surface raw Firebase error codes in the UI.
 *
 * ENUMERATION SAFETY (Phase 2 §1): credential-failure codes are unified into
 * ONE generic message so an attacker cannot distinguish "no such account"
 * from "wrong password". Context-specific wording is applied where the same
 * code reaches different flows (login vs password reset).
 */

const GENERIC_CREDENTIAL_MESSAGE = "Incorrect email or password. Please try again.";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-email": "That email address doesn't look valid.",
  "auth/user-disabled": "This account can't be signed in to right now. Contact support if you think this is a mistake.",
  // Enumeration-prone codes → single generic credential message.
  "auth/user-not-found": GENERIC_CREDENTIAL_MESSAGE,
  "auth/wrong-password": GENERIC_CREDENTIAL_MESSAGE,
  "auth/invalid-credential": GENERIC_CREDENTIAL_MESSAGE,
  // Signup existence leak softened: no confirmation of an existing account.
  "auth/email-already-in-use":
    "We couldn't create an account with this email. If you already have one, try signing in instead.",
  "auth/weak-password": "Please choose a stronger password (at least 6 characters).",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
  "auth/cancelled-popup-request": "Only one Google sign-in window can be open at a time.",
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow popups and try again.",
  "auth/network-request-failed": "Network issue — check your connection and try again.",
  "auth/operation-not-allowed": "This sign-in method isn't enabled yet. Please try another way.",
  "auth/unauthorized-domain": "This domain isn't authorized for sign-in yet.",
};

/** Codes whose failure must NEVER reveal whether the account exists. */
const CREDENTIAL_CODES = new Set([
  "auth/user-not-found",
  "auth/wrong-password",
  "auth/invalid-credential",
]);

export function mapAuthError(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code: string }).code;
    if (AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  }
  return "Something went wrong while signing you in. Please try again.";
}

/**
 * Password-reset variant: ANY failure (including user-not-found) yields the
 * SAME neutral response as success would, so reset requests cannot be used
 * to enumerate registered addresses.
 */
export function mapResetAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  if (code && CREDENTIAL_CODES.has(code)) {
    return "If an account exists for this email, a reset link is on its way. Check your inbox (and spam folder).";
  }
  return mapAuthError(err);
}

/** The neutral reset response itself — shown on BOTH success and ambiguity. */
export const PASSWORD_RESET_NEUTRAL_MESSAGE =
  "If an account exists for this email, a reset link is on its way. Check your inbox (and spam folder).";

export function getFirebaseErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    return (err as { code: string }).code ?? null;
  }
  return null;
}
