"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie } from "lucide-react";
import { type Consent, OPEN_COOKIE_SETTINGS, readConsent, saveConsent } from "@/lib/consent";
import { VisitTracking } from "./visit-tracking";

/** Google Analytics keeps its own cookies, so a later "no" must remove them too. */
function removeGoogleCookies() {
  const host = window.location.hostname;
  const domains = ["", `; domain=${host}`, `; domain=.${host.replace(/^www\./, "")}`];
  for (const name of document.cookie.split("; ").map((cookie) => cookie.split("=")[0])) {
    if (!name.startsWith("_ga")) continue;
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/** Asks once, remembers the answer, and starts the analytics only after a yes. */
export function CookieNotice({ gaMeasurementId }: { gaMeasurementId?: string }) {
  const isAdmin = usePathname().startsWith("/v1/");
  const [consent, setConsent] = useState<Consent | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const saved = readConsent();
    setConsent(saved);
    setOpen(saved === null);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
  }, []);

  if (isAdmin) return null;

  const choose = async (choice: Consent) => {
    const withdrawn = consent === "all" && choice === "essential";
    saveConsent(choice);
    setConsent(choice);
    setOpen(false);
    if (withdrawn) {
      removeGoogleCookies();
      await fetch("/api/visit", { method: "DELETE" }).catch(() => {});
      // Scripts that already run can only be stopped by loading the page again.
      window.location.reload();
    }
  };

  return (
    <>
      {consent === "all" && <VisitTracking gaMeasurementId={gaMeasurementId} />}
      {open && (
        <section
          aria-label="Cookie notice"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-lg sm:inset-x-6 sm:bottom-6 sm:p-5 print:hidden"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="flex flex-1 items-start gap-3">
              <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-[#0369a1]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[#0f2744]">We use cookies</h2>
                <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                  Necessary cookies keep your login and cart working. With your permission, we also
                  use analytics cookies to see which pages and products people visit.{" "}
                  <Link
                    href="/privacy#cookies"
                    className="font-medium text-[#0369a1] underline hover:text-[#0f2744]"
                  >
                    Learn more
                  </Link>
                </p>
                {consent && (
                  <p className="mt-1 text-xs text-[#64748b]">
                    Your choice now: {consent === "all" ? "all cookies" : "only necessary cookies"}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 md:shrink-0">
              {(["essential", "all"] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => void choose(choice)}
                  className="h-11 rounded-lg bg-[#0f2744] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1e3a5f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] focus-visible:ring-offset-2"
                >
                  {choice === "all" ? "Accept all" : "Only necessary"}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
