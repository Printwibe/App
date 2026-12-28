"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { FaqItem } from "@/lib/storefront";

interface FaqAccordionProps {
  items: FaqItem[];
}

export function FaqAccordion({ items }: FaqAccordionProps) {
  if (!items || items.length === 0) return null;

  return (
    <Accordion type="single" collapsible className="w-full space-y-3">
      {items.map((item, idx) => (
        <AccordionItem
          key={`${idx}-${item.question}`}
          value={`faq-${idx}`}
          className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white px-5 [&>[role=region][data-state=closed]]:hidden"
        >
          <AccordionTrigger className="py-4 text-left text-[15px] font-semibold text-[#0f2744] hover:no-underline hover:text-[#0369a1]">
            {item.question}
          </AccordionTrigger>
          {/* Always in the HTML, so that search engines can read closed answers too. */}
          <AccordionContent forceMount className="pb-4 text-sm leading-relaxed text-[#475569]">
            {item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
