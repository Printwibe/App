"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatPrice } from "@/lib/utils";
import type { CustomizationMode, ProductVariant } from "@/lib/types";

const DEFAULT_LOW_STOCK_THRESHOLD = 5;

interface AdminProductRow {
  _id: string;
  name: string;
  slug: string;
  category: string;
  categoryId?: string;
  categoryName?: string;
  categorySlug?: string;
  basePrice: number;
  compareAtPrice?: number;
  images?: string[];
  variants?: ProductVariant[];
  isActive: boolean;
  isFeatured?: boolean;
  allowCustomization: boolean;
  resolvedCustomizationMode?: CustomizationMode;
}

interface AdminCategoryOption {
  _id: string;
  name: string;
  slug: string;
}

const MODE_BADGES: Record<CustomizationMode, { label: string; className: string }> = {
  live_preview: {
    label: "Live Preview",
    className: "bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]",
  },
  upload_notes: {
    label: "Upload & Notes",
    className: "bg-[#f1f5f9] text-[#0f2744] border-[#cbd5e1]",
  },
  none: {
    label: "Buy Plain",
    className: "bg-white text-[#475569] border-[#e2e8f0]",
  },
};

function getTotalStock(variants?: ProductVariant[]): number {
  if (!variants || variants.length === 0) return 0;
  return variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
}

function getStockBadge(totalStock: number, threshold: number) {
  if (totalStock <= 0) {
    return {
      label: "Out of stock",
      className: "bg-red-50 text-red-700 border-red-200",
      isAlert: true,
    };
  }
  if (totalStock <= threshold) {
    return {
      label: `${totalStock} left`,
      className: "bg-amber-50 text-amber-800 border-amber-200",
      isAlert: true,
    };
  }
  return {
    label: `${totalStock} units`,
    className: "bg-[#f8fafc] text-[#0f172a] border-[#e2e8f0]",
    isAlert: false,
  };
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [categories, setCategories] = useState<AdminCategoryOption[]>([]);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(DEFAULT_LOW_STOCK_THRESHOLD);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const loadData = async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch("/api/v1/admin/products"),
        fetch("/api/v1/admin/categories"),
      ]);
      const prodData = (await prodRes.json()) as {
        products?: AdminProductRow[];
        lowStockThreshold?: number;
        error?: string;
      };
      if (!prodRes.ok) {
        throw new Error(prodData.error || "Could not load products");
      }
      setProducts(prodData.products ?? []);
      if (typeof prodData.lowStockThreshold === "number" && Number.isFinite(prodData.lowStockThreshold)) {
        setLowStockThreshold(prodData.lowStockThreshold);
      }

      if (catRes.ok) {
        const catData = (await catRes.json()) as { categories?: AdminCategoryOption[] };
        setCategories(catData.categories ?? []);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not load products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (categoryFilter !== "all") {
        const matchesSlug = product.categorySlug === categoryFilter || product.category === categoryFilter;
        const matchesId = product.categoryId === categoryFilter;
        if (!matchesSlug && !matchesId) return false;
      }
      if (!q) return true;
      const inName = product.name.toLowerCase().includes(q);
      const inCat = (product.categoryName || product.category).toLowerCase().includes(q);
      const inSku = (product.variants ?? []).some((v) => (v.sku || "").toLowerCase().includes(q));
      return inName || inCat || inSku;
    });
  }, [products, searchQuery, categoryFilter]);

  const lowStockCount = useMemo(
    () => products.filter((p) => getTotalStock(p.variants) <= lowStockThreshold).length,
    [products, lowStockThreshold]
  );

  const toggleActive = async (product: AdminProductRow, nextActive: boolean) => {
    setBusyId(product._id);
    setErrorBanner(null);
    try {
      const response = await fetch(`/api/v1/admin/products/${product._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not update product status");
      }
      setProducts((prev) =>
        prev.map((row) => (row._id === product._id ? { ...row, isActive: nextActive } : row))
      );
      toast.success(nextActive ? "Product is now visible" : "Product hidden as draft");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (product: AdminProductRow) => {
    setBusyId(product._id);
    setErrorBanner(null);
    try {
      const response = await fetch(`/api/v1/admin/products/${product._id}/duplicate`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        product?: AdminProductRow;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Could not duplicate product");
      }
      toast.success(`Created draft copy of "${product.name}"`);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not duplicate product";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setErrorBanner(null);
    try {
      const response = await fetch(`/api/v1/admin/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not delete product");
      }
      setProducts((prev) => prev.filter((row) => row._id !== deleteTarget.id));
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete product";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">Products</h2>
          <p className="text-sm text-[#475569]">
            Manage pricing, stock, variants, and customization settings across your catalog.
          </p>
        </div>
        <Button asChild className="bg-[#009fe3] hover:bg-[#008cc8] text-white shrink-0">
          <Link href="/v1/admin/products/new">
            <Plus className="mr-1.5 h-4 w-4" />
            Add Product
          </Link>
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, category, or SKU..."
              className="h-9 border-[#e2e8f0] bg-[#f8fafc] pl-9 text-sm"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-9 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:outline-none"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#475569] tabular-nums">
          <span>
            <strong className="text-[#0f2744]">{filteredProducts.length}</strong> of{" "}
            {products.length} products
          </span>
          {lowStockCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              {lowStockCount} low stock
            </span>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start justify-between gap-3">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* List */}
      <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-[#475569]">
            <Loader2 className="h-4 w-4 animate-spin text-[#009fe3]" />
            Loading products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Package className="h-10 w-10 mx-auto text-[#94a3b8]" />
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#0f2744]">
                {products.length === 0 ? "No products yet" : "No matching products"}
              </p>
              <p className="text-sm text-[#475569]">
                {products.length === 0
                  ? "Add your first product to start selling on PrintWibe."
                  : "Try clearing your search or picking a different category."}
              </p>
            </div>
            {products.length === 0 && (
              <Button asChild className="bg-[#009fe3] hover:bg-[#008cc8] text-white">
                <Link href="/v1/admin/products/new">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Your First Product
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#f8fafc] border-b border-[#e2e8f0] text-left text-xs font-semibold text-[#475569]">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Base Price</th>
                    <th className="py-3 px-4">Stock</th>
                    <th className="py-3 px-4">Customization</th>
                    <th className="py-3 px-4 text-center">Active</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {filteredProducts.map((product) => {
                    const totalStock = getTotalStock(product.variants);
                    const stockBadge = getStockBadge(totalStock, lowStockThreshold);
                    const mode: CustomizationMode =
                      product.resolvedCustomizationMode ??
                      (product.allowCustomization ? "upload_notes" : "none");
                    const modeBadge = MODE_BADGES[mode] ?? MODE_BADGES.upload_notes;
                    const isBusy = busyId === product._id;

                    return (
                      <tr key={product._id} className="hover:bg-[#f8fafc] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-[220px]">
                            <div className="h-12 w-12 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] overflow-hidden shrink-0 flex items-center justify-center">
                              {product.images && product.images[0] ? (
                                <img
                                  src={product.images[0]}
                                  alt={product.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Package className="h-5 w-5 text-[#94a3b8]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={`/v1/admin/products/${product._id}/edit`}
                                className="font-semibold text-[#0f2744] hover:text-[#0369a1] truncate block"
                              >
                                {product.name}
                              </Link>
                              <div className="text-xs text-[#64748b] tabular-nums">
                                {product.variants?.length ?? 0} variant
                                {(product.variants?.length ?? 0) === 1 ? "" : "s"}
                                {product.isFeatured ? " · Featured" : ""}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-[#334155]">
                          {product.categoryName || product.category}
                        </td>

                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-[#0f2744]">
                            {formatPrice(product.basePrice)}
                          </span>
                          {product.compareAtPrice && product.compareAtPrice > product.basePrice && (
                            <span className="block text-xs text-[#94a3b8] line-through">
                              {formatPrice(product.compareAtPrice)}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums ${stockBadge.className}`}
                          >
                            {stockBadge.isAlert && <AlertTriangle className="h-3 w-3" />}
                            {stockBadge.label}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${modeBadge.className}`}
                          >
                            {modeBadge.label}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <Switch
                            checked={product.isActive}
                            disabled={isBusy}
                            onCheckedChange={(checked) => toggleActive(product, checked)}
                            aria-label={`Toggle ${product.name} active`}
                          />
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="h-8 border-[#e2e8f0] bg-white text-[#0f2744]"
                            >
                              <Link href={`/v1/admin/products/${product._id}/edit`}>
                                <Pencil className="mr-1 h-3.5 w-3.5" />
                                Edit
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isBusy}
                              onClick={() => handleDuplicate(product)}
                              className="h-8 w-8 border-[#e2e8f0] bg-white text-[#475569] hover:text-[#0f2744]"
                              title="Duplicate as draft"
                              aria-label={`Duplicate ${product.name}`}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isBusy}
                              onClick={() => toggleActive(product, !product.isActive)}
                              className="h-8 w-8 border-[#e2e8f0] bg-white text-[#475569] hover:text-[#0f2744]"
                              title={product.isActive ? "Hide product" : "Show product"}
                              aria-label={product.isActive ? `Hide ${product.name}` : `Show ${product.name}`}
                            >
                              {product.isActive ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget({ id: product._id, name: product.name })}
                              className="h-8 w-8 border-[#e2e8f0] bg-white text-[#64748b] hover:text-red-600 hover:border-red-200"
                              title="Delete product"
                              aria-label={`Delete ${product.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[#e2e8f0] md:hidden">
              {filteredProducts.map((product) => {
                const totalStock = getTotalStock(product.variants);
                const stockBadge = getStockBadge(totalStock, lowStockThreshold);
                const mode: CustomizationMode =
                  product.resolvedCustomizationMode ??
                  (product.allowCustomization ? "upload_notes" : "none");
                const modeBadge = MODE_BADGES[mode] ?? MODE_BADGES.upload_notes;
                const isBusy = busyId === product._id;

                return (
                  <div key={product._id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="h-14 w-14 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] overflow-hidden shrink-0 flex items-center justify-center">
                        {product.images && product.images[0] ? (
                          <img
                            src={product.images[0]}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-5 w-5 text-[#94a3b8]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/v1/admin/products/${product._id}/edit`}
                            className="font-semibold text-[#0f2744] truncate"
                          >
                            {product.name}
                          </Link>
                          <Switch
                            checked={product.isActive}
                            disabled={isBusy}
                            onCheckedChange={(checked) => toggleActive(product, checked)}
                            aria-label={`Toggle ${product.name} active`}
                          />
                        </div>
                        <p className="text-xs text-[#64748b] mt-0.5">
                          {product.categoryName || product.category}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#0f2744] tabular-nums">
                            {formatPrice(product.basePrice)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${stockBadge.className}`}
                          >
                            {stockBadge.isAlert && <AlertTriangle className="h-3 w-3" />}
                            {stockBadge.label}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${modeBadge.className}`}
                          >
                            {modeBadge.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="flex-1 h-8 border-[#e2e8f0] bg-white text-[#0f2744]"
                      >
                        <Link href={`/v1/admin/products/${product._id}/edit`}>
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Edit
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleDuplicate(product)}
                        className="h-8 border-[#e2e8f0] bg-white text-[#475569]"
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Copy
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={isBusy}
                        onClick={() => toggleActive(product, !product.isActive)}
                        className="h-8 w-8 border-[#e2e8f0] bg-white text-[#475569]"
                        aria-label={product.isActive ? `Hide ${product.name}` : `Show ${product.name}`}
                      >
                        {product.isActive ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget({ id: product._id, name: product.name })}
                        className="h-8 w-8 border-[#e2e8f0] bg-white text-[#64748b] hover:text-red-600"
                        aria-label={`Delete ${product.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
