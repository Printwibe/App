/** The visitor's answer to the cookie notice. Used by the browser and the server. */
export const CONSENT_COOKIE = "pw_consent";
/** Random number that recognises a returning browser. Only set after "Accept". */
export const VISITOR_COOKIE = "pw_vid";
/** Random number for one visit. Ends after 30 minutes without activity. */
export const VISIT_COOKIE = "pw_sid";

export const CONSENT_DAYS = 180;
export const VISIT_DATA_DAYS = 395;

export type Consent = "all" | "essential";

/** Opens the cookie notice again, for example from the footer. */
export const OPEN_COOKIE_SETTINGS = "open-cookie-settings";
/** Sent when a product was added to the cart. The detail is the product link name. */
export const ADDED_TO_CART = "product-added-to-cart";

export function announceAddedToCart(slug: string): void {
  window.dispatchEvent(new CustomEvent(ADDED_TO_CART, { detail: slug }));
}

export function readConsent(): Consent | null {
  const value = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`))?.[1];
  return value === "all" || value === "essential" ? value : null;
}

export function saveConsent(consent: Consent): void {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${consent}; path=/; max-age=${CONSENT_DAYS * 86400}; samesite=lax${secure}`;
}
