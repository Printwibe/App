"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductForm } from "@/components/admin/product-form";

export default function NewProductPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button
          asChild
          variant="outline"
          size="icon"
          className="h-9 w-9 border-[#e2e8f0] bg-white"
        >
          <Link href="/v1/admin/products" aria-label="Back to products">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">Add New Product</h2>
          <p className="text-sm text-[#475569]">
            Pick a category to load its fields, add photos, set variants, and publish.
          </p>
        </div>
      </div>

      <ProductForm />
    </div>
  );
}
