"use client";

import { useState } from "react";
import type { KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function OptionsChipInput({
  options,
  isColor,
  onChange,
}: {
  options: string[];
  isColor: boolean;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const addOption = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (options.some((opt) => opt.toLowerCase() === trimmed.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...options, trimmed]);
    setDraft("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addOption();
    }
  };

  const removeOption = (index: number) => {
    onChange(options.filter((_, i) => i !== index));
  };

  const parseColor = (option: string) => {
    const parts = option.split(":");
    if (parts.length === 2 && /^#[0-9a-fA-F]{3,8}$/.test(parts[1].trim())) {
      return { label: parts[0].trim(), hex: parts[1].trim() };
    }
    return { label: option, hex: null };
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt, idx) => {
          const parsed = isColor ? parseColor(opt) : { label: opt, hex: null };
          return (
            <span
              key={`${opt}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-2 py-1 text-xs font-medium text-[#0f172a]"
            >
              {parsed.hex && (
                <span
                  className="h-3 w-3 rounded-full border border-[#cbd5e1] shrink-0"
                  style={{ backgroundColor: parsed.hex }}
                />
              )}
              <span>{parsed.label}</span>
              <button
                type="button"
                onClick={() => removeOption(idx)}
                className="text-[#64748b] hover:text-red-600"
                aria-label={`Remove option ${parsed.label}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isColor
              ? "e.g. Navy:#0F2744 or White (press Enter)"
              : "e.g. Round Neck, Polo (press Enter)"
          }
          className="h-9 text-sm bg-white border-[#e2e8f0]"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addOption}
          className="h-9 shrink-0 border-[#e2e8f0]"
        >
          Add
        </Button>
      </div>
    </div>
  );
}
