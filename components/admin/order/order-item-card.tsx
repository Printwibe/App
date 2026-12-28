"use client";

import { Download, Package, FileText, ExternalLink, Palette } from "lucide-react";
import { formatInr } from "@/lib/storefront";
import { isPdfUpload } from "@/lib/customization";
import type { OrderItemData } from "./order-data";
import { extractItemAssets, getItemNotes, getVariantEntries } from "./order-data";

export function OrderItemCard({ item }: { item: OrderItemData }) {
  const assets = extractItemAssets(item);
  const notes = getItemNotes(item);
  const variantEntries = getVariantEntries(item);
  const placement = item.customizationData?.placement;

  return (
    <div
      className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-sm print:shadow-none print:break-inside-avoid"
    >
      {/* Item Header */}
      <div className="flex flex-col gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          {item.productImage ? (
            <img
              src={item.productImage}
              alt={item.name || "Product"}
              className="h-16 w-16 shrink-0 rounded-lg border border-[#e2e8f0] bg-white object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#94a3b8]">
              <Package className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#0f2744]">
                {item.name || "Product"}
              </h3>
              {item.isCustomized && !item.buyPlain && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369a1]">
                  <Palette className="h-3 w-3" />
                  Custom Print
                </span>
              )}
              {item.buyPlain && (
                <span className="rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                  Plain (No Print)
                </span>
              )}
            </div>

            {/* Variant Attributes & SKU */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {variantEntries.map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center rounded-md border border-[#e2e8f0] bg-white px-2 py-0.5 text-xs text-[#0f172a]"
                >
                  <span className="mr-1 capitalize text-[#64748b]">{k}:</span>
                  <span className="font-semibold">{v}</span>
                </span>
              ))}
              {item.variant?.sku && (
                <span className="inline-flex items-center rounded-md border border-[#cbd5e1] bg-[#f1f5f9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0f2744]">
                  SKU: {item.variant.sku}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <div className="text-sm font-bold text-[#0f2744] tabular-nums">
            Qty: {item.quantity}
          </div>
          <div className="text-sm font-semibold text-[#0369a1] tabular-nums">
            {formatInr(item.itemTotal ?? (item.unitPrice || 0) * item.quantity)}
          </div>
          {(item.customizationFee || 0) > 0 && (
            <div className="text-[11px] text-[#64748b] tabular-nums">
              incl. {formatInr(item.customizationFee!)} custom fee
            </div>
          )}
        </div>
      </div>

      {/* Artwork & Printing Notes Body */}
      <div className="p-5 space-y-4">
        {(placement || notes) && (
          <div className="rounded-lg border border-[#bae6fd] bg-[#f0f9ff] p-3.5 text-sm text-[#0f2744] space-y-1">
            {placement && (
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0369a1]">
                Placement: {placement}
              </p>
            )}
            {notes && (
              <p className="whitespace-pre-line">
                <span className="font-semibold">Printing Notes:</span> {notes}
              </p>
            )}
          </div>
        )}

        {assets.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {assets.map((asset, assetIdx) => {
              const pdf = isPdfUpload({
                contentType: asset.contentType,
                filename: asset.filename,
              });
              return (
                <div
                  key={assetIdx}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        asset.isMockup ? "text-[#0369a1]" : "text-[#0f2744]"
                      }`}
                    >
                      {asset.label}
                    </span>
                    <div className="flex items-center gap-1.5 print:hidden">
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded border border-[#e2e8f0] bg-white px-2 text-[11px] font-medium text-[#475569] hover:text-[#0f2744]"
                        title="Open full size"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={asset.url}
                        download={asset.filename}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded bg-[#0f2744] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1e3a5f]"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </a>
                    </div>
                  </div>

                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border border-[#e2e8f0] bg-white">
                    {pdf ? (
                      <div className="flex flex-col items-center gap-2 p-4 text-center">
                        <FileText className="h-10 w-10 text-[#0369a1]" />
                        <p className="text-xs font-semibold text-[#0f2744]">
                          PDF Artwork File
                        </p>
                        <p className="max-w-[200px] truncate text-[11px] text-[#64748b]">
                          {asset.filename}
                        </p>
                      </div>
                    ) : (
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        className="h-full w-full object-contain"
                      />
                    )}
                  </div>

                  <div className="text-[11px] text-[#64748b] space-y-0.5">
                    <p className="truncate font-medium text-[#334155]">
                      {asset.filename}
                    </p>
                    {asset.positionText && (
                      <p className="tabular-nums">Placement: {asset.positionText}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : item.isCustomized && !item.buyPlain ? (
          <p className="text-xs text-[#64748b]">
            No downloadable design files attached to this line item.
          </p>
        ) : null}
      </div>
    </div>
  );
}
