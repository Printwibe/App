"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Filter, Search, SlidersHorizontal, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { parseColorOption } from "@/lib/storefront";
import { ProductCard } from "./product-card";
import type { StorefrontCategory, StorefrontProduct } from "./types";

interface CatalogClientProps {
  categories: StorefrontCategory[];
  initialProducts: StorefrontProduct[];
  initialPagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  initialFilters: {
    category: string;
    search: string;
    sort: string;
    minPrice: string;
    maxPrice: string;
    customizationMode: string;
    page: number;
    attrs: Record<string, string[]>;
  };
}

const CUSTOMIZATION_MODES = [
  { value: "", label: "All Modes" },
  { value: "live_preview", label: "Live Preview" },
  { value: "upload_notes", label: "Upload & Notes" },
  { value: "none", label: "Ready to Ship" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "name_asc", label: "Name" },
];

export function CatalogClient({
  categories,
  initialProducts,
  initialPagination,
  initialFilters,
}: CatalogClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  const [category, setCategory] = useState(initialFilters.category);
  const [search, setSearch] = useState(initialFilters.search);
  const [debouncedSearch, setDebouncedSearch] = useState(initialFilters.search);
  const [sort, setSort] = useState(initialFilters.sort || "newest");
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [customizationMode, setCustomizationMode] = useState(
    initialFilters.customizationMode
  );
  const [attrs, setAttrs] = useState<Record<string, string[]>>(initialFilters.attrs);
  const [page, setPage] = useState(initialFilters.page || 1);

  const [products, setProducts] = useState<StorefrontProduct[]>(initialProducts);
  const [pagination, setPagination] = useState(initialPagination);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Debounce live search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Sync external navigation changes (e.g. clicking category link in SiteHeader)
  useEffect(() => {
    const paramCat = searchParams.get("category") ?? "";
    const paramSearch = searchParams.get("search") ?? "";
    const paramSort = searchParams.get("sort") ?? "newest";
    const paramMin = searchParams.get("minPrice") ?? "";
    const paramMax = searchParams.get("maxPrice") ?? "";
    const paramMode = searchParams.get("customizationMode") ?? "";
    const paramPage = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
    const nextAttrs: Record<string, string[]> = {};
    for (const [key, value] of searchParams.entries()) {
      if (key.startsWith("attr.")) {
        const attrKey = key.slice(5);
        const vals = value
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);
        if (attrKey && vals.length > 0) {
          nextAttrs[attrKey] = vals;
        }
      }
    }

    setCategory(paramCat);
    setSearch(paramSearch);
    setDebouncedSearch(paramSearch);
    setSort(paramSort);
    setMinPrice(paramMin);
    setMaxPrice(paramMax);
    setCustomizationMode(paramMode);
    setPage(paramPage);
    setAttrs(nextAttrs);
  }, [searchParams]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === category),
    [categories, category]
  );

  const filterableAttributes = useMemo(
    () => (activeCategory?.attributes ?? []).filter((attr) => attr.filterable),
    [activeCategory]
  );

  const buildQueryString = useCallback(
    (overrides?: { page?: number }) => {
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (sort && sort !== "newest") params.set("sort", sort);
      if (minPrice.trim()) params.set("minPrice", minPrice.trim());
      if (maxPrice.trim()) params.set("maxPrice", maxPrice.trim());
      if (customizationMode) params.set("customizationMode", customizationMode);

      for (const [key, vals] of Object.entries(attrs)) {
        if (vals.length > 0) {
          params.set(`attr.${key}`, vals.join(","));
        }
      }

      const targetPage = overrides?.page ?? page;
      if (targetPage > 1) params.set("page", String(targetPage));
      return params.toString();
    },
    [category, debouncedSearch, sort, minPrice, maxPrice, customizationMode, attrs, page]
  );

  // Fetch products & sync URL whenever filters change
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const qs = buildQueryString();
    const targetUrl = qs ? `/products?${qs}` : "/products";
    router.replace(targetUrl, { scroll: false });

    const apiParams = new URLSearchParams(qs);
    apiParams.set("limit", "12");

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    fetch(`/api/products?${apiParams.toString()}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load products");
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setProducts(Array.isArray(data.products) ? data.products : []);
        if (data.pagination) setPagination(data.pagination);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load products. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [buildQueryString, router]);

  const handleCategoryChange = (slug: string) => {
    setCategory(slug);
    setAttrs({}); // Reset dynamic attribute filters when switching category
    setPage(1);
  };

  const toggleAttrValue = (key: string, value: string) => {
    setAttrs((prev) => {
      const current = prev[key] ?? [];
      const exists = current.includes(value);
      const next = exists ? current.filter((v) => v !== value) : [...current, value];
      const updated = { ...prev };
      if (next.length > 0) updated[key] = next;
      else delete updated[key];
      return updated;
    });
    setPage(1);
  };

  const clearAllFilters = () => {
    setCategory("");
    setSearch("");
    setDebouncedSearch("");
    setSort("newest");
    setMinPrice("");
    setMaxPrice("");
    setCustomizationMode("");
    setAttrs({});
    setPage(1);
  };

  const activeFilterCount =
    (category ? 1 : 0) +
    (debouncedSearch ? 1 : 0) +
    (minPrice.trim() || maxPrice.trim() ? 1 : 0) +
    (customizationMode ? 1 : 0) +
    Object.values(attrs).reduce((sum, list) => sum + list.length, 0);

  const renderFilterControls = () => (
    <div className="space-y-6">
      {/* Categories */}
      <div>
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
          Category
        </h3>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleCategoryChange("")}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              !category
                ? "bg-[#e0f2fe] font-semibold text-[#0369a1]"
                : "text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
            }`}
          >
            <span>All Products</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => handleCategoryChange(cat.slug)}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                category === cat.slug
                  ? "bg-[#e0f2fe] font-semibold text-[#0369a1]"
                  : "text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f2744]"
              }`}
            >
              <span className="truncate">{cat.name}</span>
              {typeof cat.productCount === "number" && (
                <span className="tabular-nums ml-2 text-xs text-[#64748b]">
                  {cat.productCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Customization Mode */}
      <div className="border-t border-[#e2e8f0] pt-5">
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
          Customization
        </h3>
        <div className="flex flex-col gap-1.5">
          {CUSTOMIZATION_MODES.map((m) => (
            <label
              key={m.value || "all"}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-[#475569] hover:bg-[#f1f5f9]"
            >
              <input
                type="radio"
                name="customizationMode"
                value={m.value}
                checked={customizationMode === m.value}
                onChange={() => {
                  setCustomizationMode(m.value);
                  setPage(1);
                }}
                className="h-4 w-4 accent-[#009fe3]"
              />
              <span>{m.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div className="border-t border-[#e2e8f0] pt-5">
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
          Price Range (₹)
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="filter-min-price" className="sr-only">
              Minimum price
            </label>
            <input
              id="filter-min-price"
              type="number"
              min={0}
              inputMode="numeric"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              placeholder="Min"
              className="tabular-nums h-9 w-full rounded-lg border border-[#e2e8f0] bg-white px-2.5 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#009fe3] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="filter-max-price" className="sr-only">
              Maximum price
            </label>
            <input
              id="filter-max-price"
              type="number"
              min={0}
              inputMode="numeric"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="Max"
              className="tabular-nums h-9 w-full rounded-lg border border-[#e2e8f0] bg-white px-2.5 text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#009fe3] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Category Filterable Attributes */}
      {filterableAttributes.map((attr) => {
        const options = attr.options ?? [];
        if (options.length === 0) return null;
        const selectedValues = attrs[attr.key] ?? [];

        return (
          <div key={attr.key} className="border-t border-[#e2e8f0] pt-5">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
              {attr.label}
              {attr.unit ? ` (${attr.unit})` : ""}
            </h3>
            {attr.type === "color" ? (
              <div className="flex flex-wrap gap-2">
                {options.map((rawOpt) => {
                  const { name, hex } = parseColorOption(rawOpt);
                  const isSelected = selectedValues.includes(name);
                  return (
                    <button
                      key={rawOpt}
                      type="button"
                      onClick={() => toggleAttrValue(attr.key, name)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[#009fe3] bg-[#e0f2fe] text-[#0369a1]"
                          : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#cbd5e1]"
                      }`}
                    >
                      {hex && (
                        <span
                          className="h-3 w-3 rounded-full border border-[#cbd5e1]"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      )}
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {options.map((opt) => {
                  const isSelected = selectedValues.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleAttrValue(attr.key, opt)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[#009fe3] bg-[#e0f2fe] text-[#0369a1]"
                          : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#cbd5e1] hover:text-[#0f2744]"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={clearAllFilters}
          className="w-full rounded-lg border border-[#e2e8f0] px-3 py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#0f2744]"
        >
          Clear All Filters
        </button>
      )}
    </div>
  );

  // Real links, because search engines do not press buttons to reach page 2.
  const renderPageLink = (label: string, target: number) => {
    const className =
      "inline-flex h-9 items-center rounded-lg border border-[#e2e8f0] bg-white px-3.5 text-sm font-semibold text-[#0f2744]";
    if (target < 1 || target > pagination.pages) {
      return (
        <span aria-disabled="true" className={`${className} opacity-50`}>
          {label}
        </span>
      );
    }
    const query = buildQueryString({ page: target });
    return (
      <a
        href={query ? `/products?${query}` : "/products"}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          setPage(target);
        }}
        className={`${className} transition-colors hover:bg-[#f1f5f9]`}
      >
        {label}
      </a>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Page Header */}
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0f2744] sm:text-3xl">
            {activeCategory ? activeCategory.name : "All Custom Products"}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            {activeCategory?.description ||
              "Browse personalized products ready for live preview or custom artwork upload."}
          </p>
        </div>
        <p className="tabular-nums text-sm font-medium text-[#475569]">
          {pagination.total} {pagination.total === 1 ? "product" : "products"}
        </p>
      </div>

      {/* Toolbar: Search, Mobile Filter Trigger, Sort */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search products or SKU..."
            aria-label="Filter catalog by search term"
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-white pl-9 pr-3 text-sm text-[#0f172a] placeholder:text-[#64748b] focus:border-[#009fe3] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile filter drawer trigger */}
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3.5 text-sm font-semibold text-[#0f2744] lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums rounded-full bg-[#0369a1] px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[300px] overflow-y-auto bg-white p-5">
              <SheetHeader className="mb-4 text-left">
                <SheetTitle className="flex items-center gap-2 text-base font-bold text-[#0f2744]">
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  <span>Filter Products</span>
                </SheetTitle>
              </SheetHeader>
              {renderFilterControls()}
            </SheetContent>
          </Sheet>

          <label htmlFor="catalog-sort" className="sr-only">
            Sort products
          </label>
          <select
            id="catalog-sort"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm font-medium text-[#0f2744] focus:border-[#009fe3] focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeFilterCount > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {activeCategory && (
            <button
              type="button"
              onClick={() => handleCategoryChange("")}
              className="inline-flex items-center gap-1 rounded-full border border-[#bae6fd] bg-[#e0f2fe] px-2.5 py-1 text-xs font-semibold text-[#0369a1]"
            >
              <span>{activeCategory.name}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {customizationMode && (
            <button
              type="button"
              onClick={() => setCustomizationMode("")}
              className="inline-flex items-center gap-1 rounded-full border border-[#bae6fd] bg-[#e0f2fe] px-2.5 py-1 text-xs font-semibold text-[#0369a1]"
            >
              <span>
                {CUSTOMIZATION_MODES.find((m) => m.value === customizationMode)?.label ||
                  customizationMode}
              </span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {(minPrice.trim() || maxPrice.trim()) && (
            <button
              type="button"
              onClick={() => {
                setMinPrice("");
                setMaxPrice("");
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#bae6fd] bg-[#e0f2fe] px-2.5 py-1 text-xs font-semibold text-[#0369a1]"
            >
              <span className="tabular-nums">
                ₹{minPrice || "0"} – ₹{maxPrice || "Any"}
              </span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {Object.entries(attrs).flatMap(([key, values]) =>
            values.map((val) => (
              <button
                key={`${key}-${val}`}
                type="button"
                onClick={() => toggleAttrValue(key, val)}
                className="inline-flex items-center gap-1 rounded-full border border-[#bae6fd] bg-[#e0f2fe] px-2.5 py-1 text-xs font-semibold text-[#0369a1]"
              >
                <span>
                  {key}: {val}
                </span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-[#475569] underline hover:text-[#0f2744]"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="flex flex-col gap-8 lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24 rounded-xl border border-[#e2e8f0] bg-white p-5">
            {renderFilterControls()}
          </div>
        </aside>

        {/* Product Grid */}
        <div className="min-w-0 flex-1">
          {error ? (
            <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-8 text-center">
              <p className="text-sm font-medium text-[#991b1b]">{error}</p>
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white"
                >
                  <div className="aspect-[4/3] animate-pulse bg-[#f1f5f9]" />
                  <div className="space-y-3 p-4">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-[#f1f5f9]" />
                    <div className="h-4 w-1/3 animate-pulse rounded bg-[#f1f5f9]" />
                    <div className="h-9 w-full animate-pulse rounded-lg bg-[#f1f5f9]" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-6 py-16 text-center">
              <h2 className="text-lg font-bold text-[#0f2744]">No matching products found</h2>
              <p className="mt-2 text-sm text-[#475569]">
                Try removing a filter or searching with a different keyword.
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-[#0369a1] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#075985]"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product._id || product.slug} product={product} />
                ))}
              </div>

              {pagination.pages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  {renderPageLink("Previous", page - 1)}
                  <span className="tabular-nums px-3 text-sm text-[#475569]">
                    Page {page} of {pagination.pages}
                  </span>
                  {renderPageLink("Next", page + 1)}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
