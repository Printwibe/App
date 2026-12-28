"use client";

import { Menu, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { AdminNotifications } from "./admin-notifications";

const sectionTitles: Array<{ match: string; title: string; exact?: boolean }> = [
  { match: "/v1/admin", title: "Overview", exact: true },
  { match: "/v1/admin/analytics", title: "Analytics" },
  { match: "/v1/admin/categories", title: "Categories" },
  { match: "/v1/admin/products", title: "Products" },
  { match: "/v1/admin/orders", title: "Orders" },
  { match: "/v1/admin/inquiries", title: "Inquiries" },
  { match: "/v1/admin/storefront", title: "Storefront" },
  { match: "/v1/admin/customers", title: "Customers" },
  { match: "/v1/admin/promo-codes", title: "Promo Codes" },
  { match: "/v1/admin/payments", title: "Payment Methods" },
  { match: "/v1/admin/legal-pages", title: "Legal Pages" },
  { match: "/v1/admin/settings", title: "Settings" },
];

export function AdminHeader({ onMenuClick }: { onMenuClick?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [adminInfo, setAdminInfo] = useState<{
    name: string;
    email: string;
  } | null>(null);

  useEffect(() => {
    const fetchAdminInfo = async () => {
      try {
        const response = await fetch("/api/v1/admin/auth/me");
        if (response.ok) {
          const data = await response.json();
          setAdminInfo(data.admin);
        } else if (response.status === 401) {
          // The session expired or was revoked.
          window.location.href = "/v1/admin/login";
        }
      } catch (error) {
        console.error("Failed to fetch admin info:", error);
      }
    };
    fetchAdminInfo();
  }, []);

  const handleLogout = async () => {
    await fetch("/api/v1/admin/auth/logout", { method: "POST" });
    window.location.href = "/v1/admin/login";
  };

  const getInitials = (name: string) =>
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  const currentSection =
    sectionTitles.find((item) =>
      item.exact ? pathname === item.match : pathname.startsWith(item.match)
    )?.title ?? "Admin";

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#e2e8f0] bg-white flex items-center justify-between px-4 sm:px-6 lg:px-8 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden h-9 w-9 text-[#0f2744]"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-semibold text-[#0f2744] truncate">
            {currentSection}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <AdminNotifications />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex items-center gap-2 h-9 px-2 hover:bg-[#f1f5f9]"
            >
              <Avatar className="h-8 w-8 border border-[#e2e8f0]">
                <AvatarFallback className="bg-[#0f2744] text-white text-xs font-semibold">
                  {adminInfo ? getInitials(adminInfo.name) : "PW"}
                </AvatarFallback>
              </Avatar>
              {adminInfo && (
                <span className="hidden md:inline-block text-sm font-medium text-[#0f172a]">
                  {adminInfo.name}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 border-[#e2e8f0]">
            <DropdownMenuLabel>
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none text-[#0f172a]">
                  {adminInfo?.name || "Store Admin"}
                </p>
                <p className="text-xs leading-none text-[#475569]">
                  {adminInfo?.email || "Signed in"}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/v1/admin/settings")}>
              <Settings className="mr-2 h-4 w-4" />
              <span>Settings</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              className="text-red-600 focus:text-red-600"
            >
              <LogOut className="mr-2 h-4 w-4" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
