/**
 * Shared pure helpers for safe post-login redirect URLs and OAuth error messages.
 * Safe to import in middleware, Server Components, and Client Components.
 */

const BLOCKED_NEXT_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password"];

export function sanitizeNextUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") {
    return "/";
  }

  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }

  const pathname = trimmed.split(/[?#]/)[0] || "/";
  if (BLOCKED_NEXT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return "/";
  }

  return trimmed;
}

export function getAuthErrorMessage(code?: string | null): string {
  if (!code) return "";

  switch (code) {
    case "OAuthSignin":
    case "OAuthCallback":
    case "OAuthCreateAccount":
    case "Callback":
    case "callback_error":
      return "We couldn't complete Google sign-in. Please try again or sign in with your email and password.";
    case "OAuthAccountNotLinked":
      return "An account with this email already exists. Please sign in with your email and password.";
    case "AccessDenied":
      return "Sign-in was cancelled or denied. If your account is deactivated, please contact support.";
    case "Configuration":
    case "OAuthNotConfigured":
      return "Google sign-in is currently unavailable. Please sign in with your email and password.";
    default:
      return "Sign-in failed. Please try again or sign in with your email and password.";
  }
}
