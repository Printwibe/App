"use client";

/** Uses plain links and no shop data, because those may be what failed. */
export function ErrorView({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 text-center">
      <div className="max-w-md">
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744] sm:text-3xl">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm text-[#475569] sm:text-base">
          This is a problem on our side. Please try again. If you were paying, check your orders
          first so that you do not pay twice.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 items-center justify-center rounded-lg bg-[#0369a1] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#075985]"
          >
            Try Again
          </button>
          {/* A full page load on purpose: the router may be what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/profile/orders"
            className="inline-flex h-11 items-center justify-center rounded-lg border border-[#0f2744] bg-white px-6 text-sm font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9]"
          >
            My Orders
          </a>
        </div>
      </div>
    </main>
  );
}
