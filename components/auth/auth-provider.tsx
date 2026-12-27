"use client"

import { SessionProvider } from "next-auth/react"

interface AuthProviderProps {
  children: React.ReactNode
  enabled?: boolean
}

export function AuthProvider({ children, enabled = true }: AuthProviderProps) {
  if (!enabled) {
    return <>{children}</>
  }
  return <SessionProvider>{children}</SessionProvider>
}
