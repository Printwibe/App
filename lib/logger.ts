/**
 * Error Logger
 * Centralized error logging
 */

interface ErrorLog {
  timestamp: Date
  level: "error"
  message: string
  context?: Record<string, unknown>
  stack?: string
  userId?: string
  requestId?: string
}

/** Hides email addresses, which mail server errors often contain. */
export function maskEmails(text: string): string {
  return text.replace(/([^\s@<>"']{1,2})[^\s@<>"']*@/g, "$1***@")
}

/**
 * Log an error to the console
 */
export function logError(
  error: Error | unknown,
  context?: Record<string, unknown>
): void {
  const errorLog: ErrorLog = {
    timestamp: new Date(),
    level: "error",
    message: maskEmails(error instanceof Error ? error.message : String(error)),
    stack: error instanceof Error && error.stack ? maskEmails(error.stack) : undefined,
    context,
  }

  // Console log (development)
  if (process.env.NODE_ENV === "development") {
    console.error("❌ Error:", {
      message: errorLog.message,
      context: errorLog.context,
      stack: errorLog.stack,
    })
  } else {
    // Production - only log message
    console.error("Error:", errorLog.message, errorLog.context)
  }
}
