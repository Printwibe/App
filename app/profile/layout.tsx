"use client";

import type React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MapPin, Package, Settings, User } from "lucide-react";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { cn } from "@/lib/utils";

const profileLinks = [
  { href: "/profile", label: "Account Info", icon: User },
  { href: "/profile/orders", label: "My Orders", icon: Package },
  { href: "/profile/addresses", label: "Addresses", icon: MapPin },
  { href: "/profile/settings", label: "Settings", icon: Settings },
];

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.dispatchEvent(new Event("auth-change"));
      router.push("/login");
    } catch {
      router.push("/login");
    }
  };

  return (
    <StorefrontShell>
      <div className="bg-[#f1f5f9]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
                My Account
              </h1>
              <p className="mt-0.5 text-sm text-[#475569]">
                Manage your profile, orders, invoices, and delivery addresses.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f2744] transition hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row">
            {/* Sidebar / Mobile horizontal tabs */}
            <aside className="w-full shrink-0 lg:w-60">
              <nav className="overflow-x-auto rounded-xl border border-[#e2e8f0] bg-white p-2">
                <ul className="flex gap-1 lg:flex-col">
                  {profileLinks.map((link) => {
                    const Icon = link.icon;
                    const isActive =
                      link.href === "/profile"
                        ? pathname === "/profile"
                        : pathname.startsWith(link.href);
                    return (
                      <li key={link.href} className="shrink-0">
                        <Link
                          href={link.href}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                            isActive
                              ? "bg-[#0f2744] text-white"
                              : "text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="whitespace-nowrap">{link.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </aside>

            <div className="min-w-0 flex-1">{children}</div>
          </div>
        </div>
      </div>
    </StorefrontShell>
  );
}
