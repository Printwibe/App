"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Inbox,
  Search,
  Download,
  FileText,
  MessageCircle,
  Loader2,
  Trash2,
  Save,
  Calendar,
  Building2,
  Mail,
  Phone,
  Package,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildWhatsAppHref } from "@/lib/storefront";
import { isPdfUpload } from "@/lib/customization";

type InquiryTab = "bulk" | "contact";
type InquiryStatus = "new" | "contacted" | "quoted" | "closed";

interface InquiryRecord {
  _id: string;
  name: string;
  phone?: string | null;
  email?: string;
  companyName?: string;
  productName?: string;
  categoryName?: string;
  quantity?: number;
  neededBy?: string;
  designFileUrl?: string;
  designFileName?: string;
  subject?: string;
  message?: string;
  notes?: string;
  status: string;
  ownerNotes?: string;
  createdAt: string;
}

interface TabCounts {
  bulk: number;
  bulkNew: number;
  contact: number;
  contactNew: number;
}

const STATUS_OPTIONS: Array<{ value: InquiryStatus; label: string }> = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "quoted", label: "Quoted" },
  { value: "closed", label: "Closed" },
];

const STATUS_STYLES: Record<string, string> = {
  new: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  contacted: "bg-amber-50 text-amber-800 border-amber-200",
  quoted: "bg-indigo-50 text-indigo-800 border-indigo-200",
  closed: "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]",
  read: "bg-amber-50 text-amber-800 border-amber-200",
  replied: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export default function AdminInquiriesPage() {
  const [activeTab, setActiveTab] = useState<InquiryTab>("bulk");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [counts, setCounts] = useState<TabCounts>({
    bulk: 0,
    bulkNew: 0,
    contact: 0,
    contactNew: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [ownerNotesDraft, setOwnerNotesDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Respect ?tab=contact on initial mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("tab") === "contact") {
        setActiveTab("contact");
      }
    }
  }, []);

  const fetchInquiries = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("type", activeTab);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const res = await fetch(`/api/v1/admin/inquiries?${params.toString()}`);
      if (!res.ok) {
        setFeedback({ type: "error", text: "Failed to load inquiries." });
        return;
      }
      const data = await res.json();
      const rows: InquiryRecord[] = data.inquiries || [];
      setInquiries(rows);
      if (data.counts) setCounts(data.counts);

      const drafts: Record<string, string> = {};
      for (const row of rows) {
        drafts[row._id] = row.ownerNotes || "";
      }
      setOwnerNotesDraft(drafts);
    } catch {
      setFeedback({ type: "error", text: "Could not load inquiries." });
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, statusFilter, searchQuery]);

  useEffect(() => {
    void fetchInquiries();
  }, [fetchInquiries]);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3000);
  };

  const handleUpdateStatus = async (id: string, status: InquiryStatus) => {
    setSavingId(id);
    try {
      const res = await fetch(`/api/v1/admin/inquiries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: activeTab, status }),
      });
      if (!res.ok) {
        showToast("error", "Could not update status.");
        return;
      }
      setInquiries((prev) =>
        prev.map((item) => (item._id === id ? { ...item, status } : item))
      );
      showToast("success", `Marked as ${status}.`);
      void fetchInquiries();
    } catch {
      showToast("error", "Error updating status.");
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveNotes = async (id: string) => {
    setSavingId(id);
    try {
      const res = await fetch(`/api/v1/admin/inquiries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: activeTab,
          ownerNotes: ownerNotesDraft[id] ?? "",
        }),
      });
      if (!res.ok) {
        showToast("error", "Failed to save owner notes.");
        return;
      }
      setInquiries((prev) =>
        prev.map((item) =>
          item._id === id
            ? { ...item, ownerNotes: ownerNotesDraft[id] ?? "" }
            : item
        )
      );
      showToast("success", "Internal notes saved.");
    } catch {
      showToast("error", "Error saving owner notes.");
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this inquiry permanently?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/v1/admin/inquiries/${id}?type=${activeTab}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        showToast("error", "Failed to delete inquiry.");
        return;
      }
      setInquiries((prev) => prev.filter((item) => item._id !== id));
      showToast("success", "Inquiry deleted.");
      void fetchInquiries();
    } catch {
      showToast("error", "Error deleting inquiry.");
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            Inquiries Inbox
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Manage bulk quote requests and customer contact messages in one place.
          </p>
        </div>
        {feedback && (
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            {feedback.text}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#e2e8f0] pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab("bulk");
            setStatusFilter("all");
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "bulk"
              ? "bg-[#0f2744] text-white"
              : "bg-white text-[#475569] border border-[#e2e8f0] hover:bg-[#f8fafc] hover:text-[#0f2744]"
          }`}
        >
          Bulk Quotes
          <span
            className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
              activeTab === "bulk"
                ? "bg-white/20 text-white"
                : "bg-[#f1f5f9] text-[#0f2744]"
            }`}
          >
            {counts.bulk}
          </span>
          {counts.bulkNew > 0 && (
            <span className="rounded-full bg-[#009fe3] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
              {counts.bulkNew} new
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("contact");
            setStatusFilter("all");
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "contact"
              ? "bg-[#0f2744] text-white"
              : "bg-white text-[#475569] border border-[#e2e8f0] hover:bg-[#f8fafc] hover:text-[#0f2744]"
          }`}
        >
          Contact Messages
          <span
            className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
              activeTab === "contact"
                ? "bg-white/20 text-white"
                : "bg-[#f1f5f9] text-[#0f2744]"
            }`}
          >
            {counts.contact}
          </span>
          {counts.contactNew > 0 && (
            <span className="rounded-full bg-[#009fe3] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
              {counts.contactNew} new
            </span>
          )}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
          <Input
            placeholder={
              activeTab === "bulk"
                ? "Search name, phone, company, product..."
                : "Search name, email, subject, message..."
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border-[#e2e8f0] bg-white pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full border-[#e2e8f0] bg-white sm:w-[170px]">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="flex items-center justify-center rounded-xl border border-[#e2e8f0] bg-white py-16">
          <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
        </div>
      ) : inquiries.length === 0 ? (
        <div className="rounded-xl border border-[#e2e8f0] bg-white py-16 text-center">
          <Inbox className="mx-auto mb-3 h-10 w-10 text-[#94a3b8]" />
          <p className="text-sm font-semibold text-[#0f2744]">
            No {activeTab === "bulk" ? "bulk quote requests" : "contact messages"} yet
          </p>
          <p className="mt-1 text-xs text-[#64748b]">
            {statusFilter !== "all" || searchQuery
              ? "Try clearing your search or status filter."
              : "New submissions from the storefront will appear here automatically."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {inquiries.map((inq) => {
            const waHref = buildWhatsAppHref(
              inq.phone || undefined,
              activeTab === "bulk"
                ? `Hi ${inq.name}, thanks for contacting PrintWibe about your bulk quote${inq.productName ? ` for ${inq.productName}` : ""}!`
                : `Hi ${inq.name}, thanks for reaching out to PrintWibe!`
            );
            const isPdf = inq.designFileUrl
              ? isPdfUpload({ filename: inq.designFileName || inq.designFileUrl })
              : false;

            const normalizedStatus =
              inq.status === "read"
                ? "contacted"
                : inq.status === "replied"
                ? "quoted"
                : inq.status || "new";

            return (
              <div
                key={inq._id}
                className="rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-sm space-y-4"
              >
                {/* Top row */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0f2744]">
                        {inq.name}
                      </h3>
                      <Badge
                        variant="outline"
                        className={`capitalize text-[11px] font-semibold ${
                          STATUS_STYLES[inq.status] || STATUS_STYLES.new
                        }`}
                      >
                        {inq.status || "new"}
                      </Badge>
                      {inq.companyName && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#f1f5f9] px-2 py-0.5 text-xs text-[#475569]">
                          <Building2 className="h-3 w-3" />
                          {inq.companyName}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                      {inq.phone && (
                        <a
                          href={`tel:${inq.phone}`}
                          className="inline-flex items-center gap-1 hover:text-[#0369a1] tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {inq.phone}
                        </a>
                      )}
                      {inq.email && (
                        <a
                          href={`mailto:${inq.email}`}
                          className="inline-flex items-center gap-1 hover:text-[#0369a1]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          {inq.email}
                        </a>
                      )}
                      <span className="text-[#64748b] tabular-nums">
                        {formatDate(inq.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Select
                      value={normalizedStatus}
                      onValueChange={(val) =>
                        void handleUpdateStatus(inq._id, val as InquiryStatus)
                      }
                      disabled={savingId === inq._id}
                    >
                      <SelectTrigger className="h-9 w-[140px] border-[#e2e8f0] bg-white text-xs font-medium">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#16a34a] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#15803d]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Reply on WhatsApp
                      </a>
                    )}

                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete inquiry"
                      disabled={deletingId === inq._id}
                      onClick={() => void handleDelete(inq._id)}
                      className="h-9 w-9 text-[#64748b] hover:bg-red-50 hover:text-red-600"
                    >
                      {deletingId === inq._id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* Details block */}
                {activeTab === "bulk" ? (
                  <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 md:grid-cols-12">
                    <div className="space-y-2 md:col-span-8">
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                        <div className="inline-flex items-center gap-1.5 text-[#0f2744]">
                          <Package className="h-4 w-4 text-[#0369a1]" />
                          <span className="font-semibold">
                            {inq.productName || inq.categoryName || "Custom Bulk Order"}
                          </span>
                          {inq.productName && inq.categoryName && (
                            <span className="text-xs text-[#64748b]">
                              ({inq.categoryName})
                            </span>
                          )}
                        </div>
                        <div className="text-[#0f2744]">
                          Qty:{" "}
                          <span className="font-bold tabular-nums">
                            {inq.quantity ?? "—"}
                          </span>
                        </div>
                        {inq.neededBy && (
                          <div className="inline-flex items-center gap-1 text-xs text-[#475569] tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-[#0369a1]" />
                            Needed by {inq.neededBy}
                          </div>
                        )}
                      </div>
                      {inq.notes && (
                        <p className="text-sm text-[#334155] whitespace-pre-line">
                          {inq.notes}
                        </p>
                      )}
                    </div>

                    {/* Attachment */}
                    <div className="md:col-span-4 md:border-l md:border-[#e2e8f0] md:pl-4">
                      {inq.designFileUrl ? (
                        <div className="flex items-center justify-between gap-2.5 rounded-lg border border-[#e2e8f0] bg-white p-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {isPdf ? (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#e0f2fe] text-[#0369a1]">
                                <FileText className="h-5 w-5" />
                              </div>
                            ) : (
                              <img
                                src={inq.designFileUrl}
                                alt={inq.designFileName || "Attachment"}
                                className="h-10 w-10 shrink-0 rounded-md border border-[#e2e8f0] object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[#0f2744]">
                                {inq.designFileName || "Uploaded artwork"}
                              </p>
                              <p className="text-[11px] text-[#64748b]">
                                {isPdf ? "PDF Document" : "Artwork Image"}
                              </p>
                            </div>
                          </div>
                          <a
                            href={inq.designFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={inq.designFileName || true}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2.5 text-xs font-semibold text-[#0f2744] hover:bg-[#e0f2fe] hover:text-[#0369a1]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                        </div>
                      ) : (
                        <p className="text-xs text-[#64748b]">
                          No design file attached.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-1.5">
                    {inq.subject && (
                      <p className="text-sm font-semibold text-[#0f2744]">
                        {inq.subject}
                      </p>
                    )}
                    <p className="text-sm text-[#334155] whitespace-pre-line">
                      {inq.message}
                    </p>
                  </div>
                )}

                {/* Internal owner notes */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor={`owner-notes-${inq._id}`}
                      className="text-xs font-semibold text-[#475569]"
                    >
                      Internal Owner Notes (private)
                    </label>
                    <Textarea
                      id={`owner-notes-${inq._id}`}
                      rows={2}
                      value={ownerNotesDraft[inq._id] ?? ""}
                      onChange={(e) =>
                        setOwnerNotesDraft((prev) => ({
                          ...prev,
                          [inq._id]: e.target.value,
                        }))
                      }
                      placeholder="Quote amount, follow-up date, production notes..."
                      className="border-[#e2e8f0] text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingId === inq._id}
                    onClick={() => void handleSaveNotes(inq._id)}
                    className="h-9 border-[#e2e8f0] text-[#0f2744] hover:bg-[#f1f5f9]"
                  >
                    {savingId === inq._id ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Save Note
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
