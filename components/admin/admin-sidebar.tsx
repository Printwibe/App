"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  FolderKanban,
  Package,
  ShoppingCart,
  Inbox,
  Store,
  Users,
  Tag,
  Settings,
  LogOut,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const navSections = [
  {
    title: "Dashboard",
    items: [
      { href: "/v1/admin", label: "Overview", icon: LayoutDashboard },
      { href: "/v1/admin/analytics", label: "Analytics", icon: ChartNoAxesCombined },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/v1/admin/orders", label: "Orders", icon: ShoppingCart },
      { href: "/v1/admin/inquiries", label: "Inquiries", icon: Inbox },
      { href: "/v1/admin/customers", label: "Customers", icon: Users },
      { href: "/v1/admin/promo-codes", label: "Promo Codes", icon: Tag },
    ],
  },
  {
    title: "Catalog",
    items: [
      { href: "/v1/admin/products", label: "Products", icon: Package },
      { href: "/v1/admin/categories", label: "Categories", icon: FolderKanban },
    ],
  },
  {
    title: "Website",
    items: [
      { href: "/v1/admin/storefront", label: "Storefront", icon: Store },
      { href: "/v1/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function AdminSidebar({ isOpen = false, onClose }: AdminSidebarProps) {
  const pathname = usePathname();

  const handleLogout = async () => {
    await fetch("/api/v1/admin/auth/logout", { method: "POST" });
    window.location.href = "/v1/admin/login";
  };

  const renderBrandLockup = () => (
    <Link
      href="/v1/admin"
      onClick={onClose}
      className="flex items-center gap-2.5 min-w-0"
    >
      <img
        src="/brand/logo-emblem.png"
        alt="PrintWibe"
        className="h-9 w-9 shrink-0 rounded-md object-contain bg-white/95 p-0.5"
      />
      <div className="min-w-0 leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-white truncate">
          PrintWibe
        </div>
        <div className="text-[11px] font-medium text-[#94a3b8] tracking-wide">
          Store Admin
        </div>
      </div>
    </Link>
  );

  const renderNav = (onLinkClick?: () => void) => (
    <nav aria-label="Admin menu" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {navSections.map((section) => (
        <div key={section.title}>
          <h2 className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]">
            {section.title}
          </h2>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/v1/admin" && pathname.startsWith(item.href));

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onLinkClick}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#0369a1] text-white"
                        : "text-[#cbd5e1] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <item.icon className="h-[18px] w-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const renderFooter = () => (
    <div className="p-3 border-t border-white/10 space-y-1">
      <Link
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-[#94a3b8] hover:text-white hover:bg-white/5 transition-colors"
      >
        <Store className="h-4 w-4 shrink-0" />
        <span>View Storefront</span>
      </Link>
      <Button
        variant="ghost"
        className="w-full justify-start gap-3 px-3 py-2.5 text-sm font-medium text-[#cbd5e1] hover:text-white hover:bg-white/10"
        onClick={handleLogout}
      >
        <LogOut className="h-[18px] w-[18px] shrink-0" />
        <span>Log out</span>
      </Button>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-40 h-screen w-64 bg-[#0f2744] border-r border-[#0b1d33] hidden lg:flex lg:flex-col print:hidden">
        <div className="h-16 flex items-center px-5 border-b border-white/10">
          {renderBrandLockup()}
        </div>
        {renderNav()}
        {renderFooter()}
      </aside>

      {/* Mobile Drawer */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-[#0f172a]/50 backdrop-blur-[1px] lg:hidden"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="fixed left-0 top-0 z-50 h-screen w-72 max-w-[85vw] bg-[#0f2744] border-r border-[#0b1d33] flex flex-col lg:hidden shadow-xl">
            <div className="h-16 flex items-center justify-between px-5 border-b border-white/10">
              {renderBrandLockup()}
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="h-9 w-9 text-[#cbd5e1] hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {renderNav(onClose)}
            {renderFooter()}
          </aside>
        </>
      )}
    </>
  );
}
