"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  UploadCloud,
  FileText,
  X,
  CheckCircle2,
  Loader2,
  MessageCircle,
  ArrowLeft,
  Building2,
  Package,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatFileSize, isPdfUpload, validateUploadFile } from "@/lib/customization";
import { buildWhatsAppHref } from "@/lib/storefront";
import type { StorefrontCategory } from "./types";

interface BulkProductOption {
  _id: string;
  name: string;
  slug: string;
  category: string;
}

interface BulkQuoteClientProps {
  categories: StorefrontCategory[];
  products: BulkProductOption[];
  whatsappNumber?: string;
  initialProductSlug?: string;
  initialCategorySlug?: string;
}

interface UploadedFileMeta {
  url: string;
  filename: string;
  contentType: string;
  size: number;
}

export function BulkQuoteClient({
  categories,
  products,
  whatsappNumber,
  initialProductSlug,
  initialCategorySlug,
}: BulkQuoteClientProps) {
  const initialProduct = useMemo(() => {
    if (!initialProductSlug) return undefined;
    return products.find((p) => p.slug === initialProductSlug);
  }, [initialProductSlug, products]);

  const initialCategory = useMemo(() => {
    const slug = initialCategorySlug || initialProduct?.category;
    if (!slug) return undefined;
    return categories.find((c) => c.slug === slug);
  }, [initialCategorySlug, initialProduct, categories]);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [selectedCategorySlug, setSelectedCategorySlug] = useState(
    initialCategory?.slug || ""
  );
  const [selectedProductSlug, setSelectedProductSlug] = useState(
    initialProduct?.slug || ""
  );
  const [quantity, setQuantity] = useState("25");
  const [neededBy, setNeededBy] = useState("");
  const [notes, setNotes] = useState("");

  const [uploadedFile, setUploadedFile] = useState<UploadedFileMeta | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<{
    inquiryId: string;
    name: string;
    quantity: number;
    productName?: string;
    categoryName?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync query pre-fill if props change
  useEffect(() => {
    if (initialProduct) {
      setSelectedProductSlug(initialProduct.slug);
      if (initialProduct.category) {
        setSelectedCategorySlug(initialProduct.category);
      }
    } else if (initialCategory) {
      setSelectedCategorySlug(initialCategory.slug);
    }
  }, [initialProduct, initialCategory]);

  const filteredProducts = useMemo(() => {
    if (!selectedCategorySlug) return products;
    return products.filter((p) => p.category === selectedCategorySlug);
  }, [products, selectedCategorySlug]);

  const selectedCategoryObj = categories.find((c) => c.slug === selectedCategorySlug);
  const selectedProductObj = products.find((p) => p.slug === selectedProductSlug);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    const validation = validateUploadFile(
      { name: file.name, type: file.type, size: file.size },
      { mode: "upload_notes" }
    );
    if (!validation.ok) {
      setUploadError(validation.error || "Invalid file.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/bulk-quotes/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(data.error || "Upload failed. Please try again.");
        return;
      }

      setUploadedFile({
        url: data.url,
        filename: data.filename || file.name,
        contentType: data.contentType || file.type,
        size: data.size || file.size,
      });
    } catch {
      setUploadError("Could not upload file. Please check your connection and try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileChange(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const qtyNum = Number.parseInt(quantity, 10);
    if (!Number.isFinite(qtyNum) || qtyNum < 1) {
      setSubmitError("Please enter an approximate quantity of at least 1.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        companyName: companyName.trim(),
        productId: selectedProductObj?._id || "",
        productName: selectedProductObj?.name || "",
        categoryName: selectedCategoryObj?.name || "",
        quantity: qtyNum,
        neededBy: neededBy.trim(),
        designFileUrl: uploadedFile?.url || "",
        designFileName: uploadedFile?.filename || "",
        notes: notes.trim(),
      };

      const res = await fetch("/api/bulk-quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(data.error || "Failed to submit your quote request.");
        return;
      }

      setSubmittedData({
        inquiryId: data.inquiryId,
        name: payload.name,
        quantity: payload.quantity,
        productName: payload.productName || undefined,
        categoryName: payload.categoryName || undefined,
      });
    } catch {
      setSubmitError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappHref = submittedData
    ? buildWhatsAppHref(
        whatsappNumber,
        `Hi PrintWibe! I just submitted a bulk quote request (Ref: ${submittedData.inquiryId.slice(-6).toUpperCase()}) for ${submittedData.quantity} × ${submittedData.productName || submittedData.categoryName || "custom items"}. Name: ${submittedData.name}.`
      )
    : null;

  if (submittedData) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#e2e8f0] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold text-[#0f2744]">
          Quote Request Received!
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          Thank you, <span className="font-semibold text-[#0f172a]">{submittedData.name}</span>.
          Our team will review your requirements for{" "}
          <span className="font-semibold tabular-nums text-[#0f172a]">
            {submittedData.quantity}
          </span>{" "}
          {submittedData.productName || submittedData.categoryName || "custom items"} and get
          back to you with bulk pricing.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] px-3 py-1.5 text-xs font-medium text-[#475569]">
          Reference ID:
          <span className="font-mono font-semibold text-[#0f2744] tabular-nums">
            {submittedData.inquiryId.slice(-8).toUpperCase()}
          </span>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#16a34a] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803d] sm:w-auto"
            >
              <MessageCircle className="h-4 w-4" />
              Also message on WhatsApp
            </a>
          )}
          <Button
            variant="outline"
            className="w-full border-[#e2e8f0] text-[#0f2744] hover:bg-[#f1f5f9] sm:w-auto"
            onClick={() => {
              setSubmittedData(null);
              setNotes("");
              setUploadedFile(null);
            }}
          >
            Submit Another Quote
          </Button>
          <Button
            asChild
            className="w-full bg-[#009fe3] text-white hover:bg-[#0284c7] sm:w-auto"
          >
            <Link href="/products">Browse Products</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-xl border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-sm"
        >
          <div>
            <h2 className="text-xl font-bold text-[#0f2744]">
              Tell us about your order
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              No account needed. Share your quantity and optional design file — we&apos;ll send back a custom quote.
            </p>
          </div>

          {submitError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Contact details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bq-name" className="text-[#0f172a]">
                Full Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="bq-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                required
                className="border-[#e2e8f0]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-phone" className="text-[#0f172a]">
                Phone / WhatsApp Number <span className="text-red-500">*</span>
              </Label>
              <Input
                id="bq-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                required
                className="border-[#e2e8f0] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-email" className="text-[#0f172a]">
                Email <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
              </Label>
              <Input
                id="bq-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="border-[#e2e8f0]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-company" className="text-[#0f172a]">
                Business / Event Name{" "}
                <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
              </Label>
              <Input
                id="bq-company"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Acme Tech Pvt Ltd"
                className="border-[#e2e8f0]"
              />
            </div>
          </div>

          {/* Product & Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bq-category" className="text-[#0f172a]">
                Category
              </Label>
              <Select
                value={selectedCategorySlug || "__any__"}
                onValueChange={(value) => {
                  const next = value === "__any__" ? "" : value;
                  setSelectedCategorySlug(next);
                  if (
                    next &&
                    selectedProductSlug &&
                    !products.some((p) => p.slug === selectedProductSlug && p.category === next)
                  ) {
                    setSelectedProductSlug("");
                  }
                }}
              >
                <SelectTrigger id="bq-category" className="border-[#e2e8f0] bg-white">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">Any / Multiple categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.slug} value={cat.slug}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-product" className="text-[#0f172a]">
                Specific Product{" "}
                <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
              </Label>
              <Select
                value={selectedProductSlug || "__any__"}
                onValueChange={(value) => {
                  const next = value === "__any__" ? "" : value;
                  setSelectedProductSlug(next);
                  const found = products.find((p) => p.slug === next);
                  if (found?.category) {
                    setSelectedCategorySlug(found.category);
                  }
                }}
              >
                <SelectTrigger id="bq-product" className="border-[#e2e8f0] bg-white">
                  <SelectValue placeholder="Choose a product" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">Not sure / Custom mix</SelectItem>
                  {filteredProducts.map((prod) => (
                    <SelectItem key={prod.slug} value={prod.slug}>
                      {prod.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-quantity" className="text-[#0f172a]">
                Approximate Quantity <span className="text-red-500">*</span>
              </Label>
              <Input
                id="bq-quantity"
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="border-[#e2e8f0] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bq-date" className="text-[#0f172a]">
                Needed-by Date{" "}
                <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
              </Label>
              <Input
                id="bq-date"
                type="date"
                value={neededBy}
                onChange={(e) => setNeededBy(e.target.value)}
                className="border-[#e2e8f0] tabular-nums"
              />
            </div>
          </div>

          {/* Design File Upload */}
          <div className="space-y-2">
            <Label className="text-[#0f172a]">
              Design File / Reference{" "}
              <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
            </Label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.svg,.pdf,image/png,image/jpeg,image/svg+xml,application/pdf"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />

            {!uploadedFile ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => !isUploading && fileInputRef.current?.click()}
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-8 text-center transition-colors hover:border-[#009fe3] hover:bg-[#f0f9ff]"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#009fe3]" />
                    <p className="mt-2 text-sm font-medium text-[#0f2744]">
                      Uploading your file...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0369a1] shadow-sm border border-[#e2e8f0]">
                      <UploadCloud className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-[#0f2744]">
                      Click to upload or drag &amp; drop
                    </p>
                    <p className="mt-1 text-xs text-[#64748b]">
                      PNG, JPG, JPEG, SVG, or PDF up to 10 MB
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3">
                <div className="flex min-w-0 items-center gap-3">
                  {isPdfUpload(uploadedFile) ? (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#0369a1]">
                      <FileText className="h-6 w-6" />
                    </div>
                  ) : (
                    <img
                      src={uploadedFile.url}
                      alt={uploadedFile.filename}
                      className="h-12 w-12 shrink-0 rounded-lg border border-[#e2e8f0] bg-white object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#0f2744]">
                      {uploadedFile.filename}
                    </p>
                    <p className="text-xs text-[#64748b] tabular-nums">
                      {formatFileSize(uploadedFile.size)} · Ready to attach
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove uploaded file"
                  onClick={() => setUploadedFile(null)}
                  className="h-8 w-8 shrink-0 text-[#64748b] hover:text-red-600"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}

            {uploadError && (
              <p className="text-xs font-medium text-red-600">{uploadError}</p>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="bq-notes" className="text-[#0f172a]">
              Notes &amp; Requirements
            </Label>
            <Textarea
              id="bq-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tell us about size breakdown, colors, print placement, packaging, or delivery city..."
              className="border-[#e2e8f0]"
            />
          </div>

          <div className="flex flex-col-reverse items-center justify-between gap-3 pt-2 sm:flex-row">
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0f2744]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to catalog
            </Link>
            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting || isUploading}
              className="w-full bg-[#009fe3] px-8 font-semibold text-white hover:bg-[#0284c7] sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending Request...
                </>
              ) : (
                "Request Bulk Quote"
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Info Sidebar */}
      <aside className="space-y-4 lg:col-span-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-6 space-y-5">
          <h3 className="text-base font-bold text-[#0f2744]">
            Why order bulk with PrintWibe?
          </h3>
          <div className="space-y-4 text-sm text-[#475569]">
            <div className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="font-semibold text-[#0f2744]">Teams, Events &amp; Resellers</p>
                <p className="mt-0.5 text-xs leading-relaxed">
                  Ideal for corporate kits, college fests, weddings, cafes, and small-business branding.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e0f2fe] text-[#0369a1]">
                <Package className="h-4 w-4" />
              </div>
              <div>
                <p className="font-semibold text-[#0f2744]">All-India Shipping</p>
                <p className="mt-0.5 text-xs leading-relaxed">
                  Share your city and needed-by date so we can confirm production &amp; dispatch timelines.
                </p>
              </div>
            </div>
          </div>

          <div className="border-t border-[#e2e8f0] pt-4 text-xs text-[#475569] space-y-1.5">
            <p className="font-semibold text-[#0f2744]">Accepted artwork files</p>
            <p>PNG, JPG, JPEG, SVG, or PDF (max 10 MB). 300 DPI recommended for crisp prints.</p>
          </div>

          {buildWhatsAppHref(whatsappNumber, "Hi PrintWibe! I have a question about a bulk order.") && (
            <div className="border-t border-[#e2e8f0] pt-4">
              <a
                href={buildWhatsAppHref(whatsappNumber, "Hi PrintWibe! I have a question about a bulk order.")!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#16a34a]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#15803d] transition-colors hover:bg-[#f0fdf4]"
              >
                <MessageCircle className="h-4 w-4" />
                Chat on WhatsApp
              </a>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
