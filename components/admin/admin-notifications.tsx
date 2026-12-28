"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";

interface Notification {
  _id: string;
  type: "new_order" | "order_cancelled" | "customized_order" | "bulk_inquiry";
  title: string;
  message: string;
  orderId: string;
  orderNumber: string;
  inquiryId?: string;
  isRead: boolean;
  createdAt: string;
}

/** Every check is a paid-for request on the hosting, so do not check too often. */
const REFRESH_MS = 120_000;

export function AdminNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const newestSeenRef = useRef<string | null>(null);
  const router = useRouter();

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/admin/notifications?limit=20", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { notifications: Notification[]; unreadCount: number };
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);

      const newest = data.notifications[0];
      const newestSeen = newestSeenRef.current;
      newestSeenRef.current = newest?._id ?? "";
      // The first load only remembers what is already there.
      if (newest && newestSeen !== null && newest._id !== newestSeen && !newest.isRead) {
        toast.info(newest.title, { description: newest.message });
      }
    } catch {
      // Offline for a moment: the next check tries again.
    }
  }, []);

  // Check on a timer while the tab is visible, so the badge is right even when
  // the panel is closed. A lasting connection would be cut off by the hosting.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    check();
    const timer = setInterval(check, REFRESH_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  const handleNotificationClick = async (notification: Notification) => {
    // Mark as read
    if (!notification.isRead) {
      await fetch("/api/v1/admin/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark-read",
          notificationId: notification._id,
        }),
      });
      void refresh();
    }

    // Navigate to order detail or inquiries inbox
    setOpen(false);
    if (notification.type === "bulk_inquiry") {
      router.push("/v1/admin/inquiries?tab=bulk");
      return;
    }
    router.push(`/v1/admin/orders/${notification.orderNumber}`);
  };

  const handleMarkAllAsRead = async () => {
    try {
      await fetch("/api/v1/admin/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark-all-read" }),
      });
      await refresh();
    } catch (error) {
      console.error("Failed to mark all as read:", error);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "new_order":
        return "🛒";
      case "customized_order":
        return "🎨";
      case "order_cancelled":
        return "❌";
      case "bulk_inquiry":
        return "📦";
      default:
        return "📢";
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case "new_order":
        return "bg-green-50 border-green-200";
      case "customized_order":
        return "bg-blue-50 border-blue-200";
      case "order_cancelled":
        return "bg-red-50 border-red-200";
      case "bulk_inquiry":
        return "bg-cyan-50 border-cyan-200";
      default:
        return "bg-gray-50 border-gray-200";
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center bg-red-500 text-white text-xs"
              variant="destructive"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="font-semibold">Notifications</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkAllAsRead}
              className="text-xs h-7"
            >
              <Check className="h-3 w-3 mr-1" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-[400px] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Bell className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No notifications yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => (
                <div
                  key={notification._id}
                  className={`p-4 cursor-pointer hover:bg-muted/50 transition-colors ${
                    !notification.isRead ? "bg-blue-50/30" : ""
                  }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-lg border ${getNotificationColor(
                        notification.type
                      )}`}
                    >
                      {getNotificationIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <p
                          className={`text-sm font-medium ${
                            !notification.isRead ? "text-primary" : ""
                          }`}
                        >
                          {notification.title}
                        </p>
                        {!notification.isRead && (
                          <div className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mb-1">
                        {notification.message}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(notification.createdAt).toLocaleString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
