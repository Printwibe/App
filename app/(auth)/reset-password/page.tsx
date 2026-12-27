import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Reset Password | PrintWibe",
  description: "Set a new password for your PrintWibe account.",
};

interface ResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;
  const token = typeof params?.token === "string" ? params.token : undefined;

  return (
    <StorefrontShell>
      <div className="flex min-h-[calc(100vh-12rem)] items-center justify-center bg-[#f1f5f9] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#e2e8f0] bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <Image
              src="/brand/logo-emblem.png"
              alt="PrintWibe"
              width={48}
              height={48}
              className="h-12 w-12 object-contain"
              priority
            />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0f2744]">
              Reset your password
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Choose a new password with at least 8 characters
            </p>
          </div>

          <ResetPasswordForm token={token} />

          <p className="mt-6 text-center text-sm text-[#475569]">
            Back to{" "}
            <Link
              href="/login"
              className="font-semibold text-[#0369a1] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </StorefrontShell>
  );
}
