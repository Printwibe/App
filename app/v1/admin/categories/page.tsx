"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { CustomizationMode } from "@/lib/types";

interface AdminCategoryRow {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  customizationMode: CustomizationMode;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  productCount: number;
  attributes: Array<{ key: string; label: string; role: "spec" | "variant" }>;
}

const MODE_LABELS: Record<CustomizationMode, { label: string; className: string }> = {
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

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const fetchCategories = async () => {
    try {
      const response = await fetch("/api/v1/admin/categories");
      const data = (await response.json()) as { categories?: AdminCategoryRow[]; error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not load categories");
      }
      setCategories(data.categories ?? []);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const toggleField = async (
    category: AdminCategoryRow,
    field: "isActive" | "isFeatured",
    nextValue: boolean
  ) => {
    setBusyId(category._id);
    setErrorBanner(null);
    try {
      const response = await fetch(`/api/v1/admin/categories/${category._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextValue }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Could not update category");
      }
      setCategories((prev) =>
        prev.map((row) => (row._id === category._id ? { ...row, [field]: nextValue } : row))
      );
      toast.success("Saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;

    const previous = categories;
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCategories(next);
    setReordering(true);
    setErrorBanner(null);

    try {
      const response = await fetch("/api/v1/admin/categories/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map((c) => c._id) }),
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Could not save order");
      }
      toast.success("Category order updated");
    } catch (err) {
      setCategories(previous);
      toast.error(err instanceof Error ? err.message : "Could not save order");
    } finally {
      setReordering(false);
    }
  };

  const handleLoadStarterCategories = async () => {
    setSeeding(true);
    setErrorBanner(null);
    try {
      const response = await fetch("/api/v1/admin/categories/seed", {
        method: "POST",
      });
      const data = (await response.json()) as {
        created?: number;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Could not load starter categories");
      }
      toast.success(data.message || "Starter categories added");
      await fetchCategories();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not load starter categories";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSeeding(false);
    }
  };

  const handleDelete = async (category: AdminCategoryRow) => {
    setErrorBanner(null);
    const confirmed = window.confirm(
      `Delete "${category.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setBusyId(category._id);
    try {
      const response = await fetch(`/api/v1/admin/categories/${category._id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        const msg = data.error || "Could not delete category.";
        setErrorBanner(msg);
        toast.error(msg);
        return;
      }
      setCategories((prev) => prev.filter((row) => row._id !== category._id));
      toast.success(`Deleted "${category.name}"`);
    } catch {
      const msg = "Could not delete category. Please try again.";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            Categories &amp; Templates
          </h2>
          <p className="text-sm text-[#475569]">
            Organize your product groups, set customization options, and control which fields appear for each product.
          </p>
        </div>
        <Button
          asChild
          className="bg-[#0369a1] hover:bg-[#075985] text-white shrink-0"
        >
          <Link href="/v1/admin/categories/new">
            <Plus className="mr-1.5 h-4 w-4" />
            New Category
          </Link>
        </Button>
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

      <div className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-[#475569]">
            <Loader2 className="h-4 w-4 animate-spin text-[#009fe3]" />
            Loading categories...
          </div>
        ) : categories.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FolderKanban className="h-10 w-10 mx-auto text-[#94a3b8]" />
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#0f2744]">No categories yet</p>
              <p className="text-sm text-[#475569]">
                Create your first category to start organizing your products and customization options.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                onClick={handleLoadStarterCategories}
                disabled={seeding}
                className="bg-[#0369a1] hover:bg-[#075985] text-white"
              >
                {seeding ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Adding categories...
                  </>
                ) : (
                  "Load Starter Categories"
                )}
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-[#e2e8f0] bg-white text-[#0f2744]"
              >
                <Link href="/v1/admin/categories/new">
                  <Plus className="mr-1.5 h-4 w-4" />
                  New Category
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#f8fafc] border-b border-[#e2e8f0] text-left text-xs font-semibold text-[#475569]">
                <tr>
                  <th className="py-3 px-4 w-24">Order</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Products</th>
                  <th className="py-3 px-4 text-center">Homepage</th>
                  <th className="py-3 px-4 text-center">Active</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {categories.map((cat, index) => {
                  const badge = MODE_LABELS[cat.customizationMode] ?? MODE_LABELS.upload_notes;
                  const isBusy = busyId === cat._id;
                  return (
                    <tr key={cat._id} className="hover:bg-[#f8fafc] transition-colors">
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={index === 0 || reordering}
                            onClick={() => handleMove(index, -1)}
                            className="h-8 w-8 border-[#e2e8f0] bg-white"
                            aria-label={`Move ${cat.name} up`}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={index === categories.length - 1 || reordering}
                            onClick={() => handleMove(index, 1)}
                            className="h-8 w-8 border-[#e2e8f0] bg-white"
                            aria-label={`Move ${cat.name} down`}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="h-11 w-11 rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] overflow-hidden shrink-0 flex items-center justify-center">
                            {cat.imageUrl ? (
                              <img
                                src={cat.imageUrl}
                                alt={cat.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <FolderKanban className="h-5 w-5 text-[#94a3b8]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0f2744] truncate">
                              {cat.name}
                            </div>
                            <div className="text-xs text-[#64748b] tabular-nums">
                              {cat.attributes?.length ?? 0} field{(cat.attributes?.length ?? 0) === 1 ? "" : "s"}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right font-semibold text-[#0f2744] tabular-nums">
                        {cat.productCount}
                      </td>

                      <td className="py-3 px-4 text-center">
                        <Switch
                          checked={cat.isFeatured}
                          disabled={isBusy}
                          onCheckedChange={(checked) => toggleField(cat, "isFeatured", checked)}
                          aria-label={`Show ${cat.name} on homepage`}
                        />
                      </td>

                      <td className="py-3 px-4 text-center">
                        <Switch
                          checked={cat.isActive}
                          disabled={isBusy}
                          onCheckedChange={(checked) => toggleField(cat, "isActive", checked)}
                          aria-label={`Toggle ${cat.name} active`}
                        />
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 border-[#e2e8f0] bg-white text-[#0f2744]"
                          >
                            <Link href={`/v1/admin/categories/${cat._id}/edit`}>
                              <Pencil className="mr-1.5 h-3.5 w-3.5" />
                              Edit
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={isBusy}
                            onClick={() => handleDelete(cat)}
                            className="h-8 w-8 border-[#e2e8f0] bg-white text-[#64748b] hover:text-red-600 hover:border-red-200"
                            aria-label={`Delete ${cat.name}`}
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
        )}
      </div>
    </div>
  );
}
