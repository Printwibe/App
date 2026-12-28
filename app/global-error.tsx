"use client";

import { ErrorView } from "@/components/error-view";
import "./globals.css";

/** Shown when the root layout itself fails, so it needs its own html and body. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | PrintWibe</title>
        <ErrorView reset={reset} />
      </body>
    </html>
  );
}
