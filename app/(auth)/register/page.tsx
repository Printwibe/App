import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { isGoogleOAuthConfigured } from "@/lib/auth/next-auth";
import { getCurrentUser } from "@/lib/auth";
import { sanitizeNextUrl } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Create Account | PrintWibe",
  description: "Create your PrintWibe account for faster checkout and order tracking across India.",
};

interface RegisterPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const nextUrl = sanitizeNextUrl(params?.next);
  // Only a valid session skips this page; an expired cookie must not cause a redirect loop.
  if (await getCurrentUser()) redirect(nextUrl);

  const loginHref =
    nextUrl !== "/" ? `/login?next=${encodeURIComponent(nextUrl)}` : "/login";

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
              Create your account
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Order custom prints &amp; track deliveries across India
            </p>
          </div>

          <RegisterForm
            googleAuthEnabled={isGoogleOAuthConfigured()}
            nextUrl={nextUrl}
          />

          <p className="mt-6 text-center text-sm text-[#475569]">
            Already have an account?{" "}
            <Link
              href={loginHref}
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
