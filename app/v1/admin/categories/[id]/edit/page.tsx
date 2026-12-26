"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { CategoryBuilder, type CategoryFormData } from "@/components/admin/category-builder";
import { Button } from "@/components/ui/button";

export default function EditCategoryPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [category, setCategory] = useState<CategoryFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const response = await fetch(`/api/v1/admin/categories/${id}`);
        const data = (await response.json()) as {
          category?: CategoryFormData;
          error?: string;
        };
        if (!response.ok || !data.category) {
          throw new Error(data.error || "Category not found");
        }
        setCategory({
          ...data.category,
          description: data.category.description ?? "",
          imageUrl: data.category.imageUrl ?? "",
          previewTemplates: data.category.previewTemplates ?? [],
          attributes: data.category.attributes ?? [],
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load category");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center gap-2 text-sm text-[#475569]">
        <Loader2 className="h-4 w-4 animate-spin text-[#009fe3]" />
        Loading category...
      </div>
    );
  }

  if (error || !category) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-8 text-center space-y-3">
        <p className="text-base font-semibold text-[#0f2744]">
          {error || "Category not found"}
        </p>
        <Button asChild variant="outline" className="border-[#e2e8f0]">
          <Link href="/v1/admin/categories">Back to Categories</Link>
        </Button>
      </div>
    );
  }

  return <CategoryBuilder mode="edit" initialData={category} />;
}
