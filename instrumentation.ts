import type { Instrumentation } from "next";

/** Next.js calls this for every server error that no page or route handled. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/alerts");
  await reportError(error, `${request.method} ${context.routePath}`);
};
