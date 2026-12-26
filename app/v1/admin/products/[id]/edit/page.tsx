"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductForm } from "@/components/admin/product-form";
import type { Product } from "@/lib/types";

export default function EditProductPage() {
  const params = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const response = await fetch(`/api/v1/admin/products/${params.id}`);
        if (!response.ok) {
          throw new Error("Could not load product");
        }
        const data = (await response.json()) as { product: Product };
        setProduct(data.product);
      } catch (err) {
        console.error("Error fetching product:", err);
        setError("Could not load product");
      } finally {
        setIsLoading(false);
      }
    };

    if (params.id) {
      fetchProduct();
    }
  }, [params.id]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-80 gap-2 text-sm text-[#475569]">
        <Loader2 className="h-5 w-5 animate-spin text-[#009fe3]" />
        Loading product...
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm" className="border-[#e2e8f0] bg-white">
          <Link href="/v1/admin/products">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Products
          </Link>
        </Button>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-10 text-center space-y-3">
          <p className="text-sm font-medium text-red-700">{error || "Product not found"}</p>
          <Button asChild className="bg-[#009fe3] hover:bg-[#008cc8] text-white">
            <Link href="/v1/admin/products">Go to Products</Link>
          </Button>
        </div>
      </div>
    );
  }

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
          <h2 className="text-2xl font-bold tracking-tight text-[#0f2744]">Edit Product</h2>
          <p className="text-sm text-[#475569]">{product.name}</p>
        </div>
      </div>

      <ProductForm product={product} />
    </div>
  );
}
