"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  Menu,
  Search,
  ShoppingCart,
  User,
  X,
} from "lucide-react";
import type { PublicStoreSettings } from "@/lib/storefront";
import type { StorefrontCategory } from "./types";

interface SiteHeaderProps {
  initialSettings?: PublicStoreSettings;
  initialCategories?: StorefrontCategory[];
}

export function SiteHeader({ initialSettings, initialCategories }: SiteHeaderProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<PublicStoreSettings | undefined>(initialSettings);
  const [categories, setCategories] = useState<StorefrontCategory[]>(initialCategories ?? []);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState("");
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    if (!initialSettings) {
      fetch("/api/settings")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.settings) setSettings(data.settings);
        })
        .catch(() => {});
    }
    if (!initialCategories) {
      fetch("/api/categories")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data?.categories)) setCategories(data.categories);
        })
        .catch(() => {});
    }
  }, [initialSettings, initialCategories]);

  useEffect(() => {
    let active = true;
    let loggedIn = false;

    const fetchCartCount = async () => {
      if (!loggedIn) {
        if (active) setCartCount(0);
        return;
      }
      try {
        const res = await fetch("/api/cart");
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          const items = data.cart?.items || [];
          const count = items.reduce(
            (sum: number, item: { quantity?: number }) => sum + (item.quantity ?? 0),
            0
          );
          setCartCount(count);
        } else {
          setCartCount(0);
        }
      } catch {
        if (active) setCartCount(0);
      }
    };

    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/me");
        const data = res.ok ? await res.json() : null;
        if (!active) return;
        if (res.ok && data?.user) {
          loggedIn = true;
          setIsLoggedIn(true);
          setUserName(data.user?.name || "");
          await fetchCartCount();
        } else {
          loggedIn = false;
          setIsLoggedIn(false);
          setUserName("");
          setCartCount(0);
        }
      } catch {
        if (!active) return;
        loggedIn = false;
        setIsLoggedIn(false);
        setUserName("");
        setCartCount(0);
      }
    };

    const handleCartUpdated = () => {
      if (loggedIn) {
        void fetchCartCount();
      } else {
        void checkAuth();
      }
    };

    void checkAuth();

    window.addEventListener("auth-change", checkAuth);
    window.addEventListener("cart-updated", handleCartUpdated);
    return () => {
      active = false;
      window.removeEventListener("auth-change", checkAuth);
      window.removeEventListener("cart-updated", handleCartUpdated);
    };
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setIsMobileMenuOpen(false);
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/products");
    }
  };

  const showAnnouncement = Boolean(
    settings?.announcementBar?.enabled && settings.announcementBar.text?.trim()
  );

  const accountHref = isLoggedIn ? "/profile" : "/login";
  const accountLabel = isLoggedIn && userName ? userName.split(" ")[0] : "Account";

  return (
    <div className="w-full">
      {/* Slim top navy announcement bar */}
      {showAnnouncement && (
        <div className="bg-[#0f2744] px-4 py-2 text-center text-xs font-medium text-white">
          <p className="mx-auto max-w-7xl truncate">{settings?.announcementBar?.text}</p>
        </div>
      )}

      {/* Sticky white main header */}
      <header className="sticky top-0 z-40 border-b border-[#e2e8f0] bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3 sm:gap-6">
            {/* Mobile menu toggle + Brand lockup */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={isMobileMenuOpen}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e2e8f0] text-[#0f2744] hover:bg-[#f1f5f9] md:hidden"
              >
                {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              <Link
                href="/"
                className="flex shrink-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#009fe3] rounded-md"
              >
                <img
                  src={settings?.logoUrl?.trim() || "/brand/logo-emblem.png"}
                  alt={settings?.storeName || "PrintWibe"}
                  className="h-9 w-9 shrink-0 object-contain"
                />
                <div className="flex flex-col leading-none">
                  <span className="text-lg font-extrabold tracking-tight text-[#0f2744]">
                    print-wibe
                  </span>
                  <span className="mt-0.5 text-[10px] font-medium text-[#475569]">
                    <span className="font-devanagari text-[11px]">प्रिंट-वाईब</span>
                    <span className="hidden sm:inline"> · Wear Ideas | Built Excellence</span>
                  </span>
                </div>
              </Link>
            </div>

            {/* Wide central desktop search bar */}
            <form
              onSubmit={handleSearch}
              role="search"
              className="hidden flex-1 md:flex md:max-w-xl"
            >
              <div className="flex w-full overflow-hidden rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] focus-within:border-[#009fe3] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#009fe3]/20">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search custom T-shirts, mugs, bottles, gifts..."
                  aria-label="Search products"
                  className="h-10 w-full bg-transparent px-3.5 text-sm text-[#0f172a] placeholder:text-[#64748b] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="inline-flex h-10 w-11 shrink-0 items-center justify-center bg-[#009fe3] text-white transition-colors hover:bg-[#008cc8]"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>

            {/* Right action icons */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                href="/bulk-quote"
                className="hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9] hover:text-[#0369a1] sm:inline-flex md:flex-col md:gap-0.5 md:px-3 md:py-1.5"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#0f2744]" aria-hidden="true" />
                <span>Bulk Quote</span>
              </Link>

              <Link
                href={accountHref}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9] hover:text-[#0369a1] md:flex-col md:gap-0.5 md:px-3 md:py-1.5"
              >
                <User className="h-4 w-4 text-[#0f2744]" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[80px] truncate">{accountLabel}</span>
              </Link>

              <Link
                href="/cart"
                aria-label={`Cart (${cartCount} ${cartCount === 1 ? "item" : "items"})`}
                className="relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9] hover:text-[#0369a1] md:flex-col md:gap-0.5 md:px-3 md:py-1.5"
              >
                <span className="relative inline-flex">
                  <ShoppingCart className="h-4 w-4 text-[#0f2744]" aria-hidden="true" />
                  <span className="tabular-nums absolute -right-2.5 -top-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#009fe3] px-1 text-[10px] font-bold leading-none text-white">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                </span>
                <span className="hidden sm:inline">Cart</span>
              </Link>
            </div>
          </div>

          {/* Secondary desktop category strip */}
          <nav
            aria-label="Product categories"
            className="hidden border-t border-[#f1f5f9] md:flex md:items-center md:gap-6 md:overflow-x-auto md:py-2.5"
          >
            <Link
              href="/products"
              className="shrink-0 text-[13px] font-semibold text-[#0f2744] transition-colors hover:text-[#0369a1]"
            >
              Shop All
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={`/products?category=${encodeURIComponent(cat.slug)}`}
                className="shrink-0 text-[13px] font-medium text-[#475569] transition-colors hover:text-[#0369a1]"
              >
                {cat.name}
              </Link>
            ))}
            <Link
              href="/contact"
              className="ml-auto shrink-0 text-[13px] font-medium text-[#475569] transition-colors hover:text-[#0369a1]"
            >
              Contact
            </Link>
          </nav>
        </div>

        {/* Responsive mobile drawer */}
        {isMobileMenuOpen && (
          <div className="border-t border-[#e2e8f0] bg-white px-4 pb-5 pt-4 md:hidden">
            <form onSubmit={handleSearch} role="search" className="mb-4">
              <div className="flex w-full overflow-hidden rounded-lg border border-[#e2e8f0] bg-[#f1f5f9]">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search custom products..."
                  aria-label="Search products"
                  className="h-10 w-full bg-transparent px-3 text-sm text-[#0f172a] placeholder:text-[#64748b] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="inline-flex h-10 w-11 shrink-0 items-center justify-center bg-[#009fe3] text-white"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              <Link
                href="/products"
                onClick={() => setIsMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#0f2744] hover:bg-[#f1f5f9]"
              >
                Shop All Products
              </Link>
              <Link
                href="/bulk-quote"
                onClick={() => setIsMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-[#0369a1] hover:bg-[#f1f5f9]"
              >
                Request Bulk Quote
              </Link>
              {categories.length > 0 && (
                <div className="my-2 border-t border-[#e2e8f0] pt-2">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    Categories
                  </p>
                  {categories.map((cat) => (
                    <Link
                      key={cat.slug}
                      href={`/products?category=${encodeURIComponent(cat.slug)}`}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              )}
              <div className="my-2 border-t border-[#e2e8f0] pt-2">
                <Link
                  href={accountHref}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                >
                  {isLoggedIn ? "My Account" : "Sign In / Register"}
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                >
                  Contact Us
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>
    </div>
  );
}
