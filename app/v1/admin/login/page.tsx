"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function AdminLoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Skip the form when this browser already has a valid admin session.
  useEffect(() => {
    fetch("/api/v1/admin/auth/me")
      .then((response) => {
        if (response.ok) router.replace("/v1/admin");
      })
      .catch(() => {});
  }, [router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Login failed");
        return;
      }

      router.push("/v1/admin");
    } catch (err) {
      setError("An error occurred during login");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-md">
        <div className="bg-white border border-[#e2e8f0] rounded-xl shadow-sm p-8">
          {/* Header */}
          <div className="text-center mb-8 space-y-3">
            <img
              src="/brand/logo-emblem.png"
              alt="PrintWibe"
              className="h-12 w-12 mx-auto rounded-lg object-contain border border-[#e2e8f0] bg-[#f8fafc] p-1"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
                PrintWibe
              </h1>
              <p className="text-sm text-[#64748b] mt-0.5">Store Admin Sign In</p>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">
              {error}
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[#0f2744] mb-1.5"
              >
                Admin Email
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="owner@printwibe.com"
                className="w-full px-3.5 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#009fe3]/30 focus:border-[#009fe3] bg-[#f8fafc] text-[#0f172a]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#0f2744] mb-1.5"
              >
                Password
              </label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#009fe3]/30 focus:border-[#009fe3] bg-[#f8fafc] text-[#0f172a]"
                required
              />
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#009fe3] hover:bg-[#008cc8] text-white py-2.5 rounded-lg font-medium transition-colors"
            >
              {isLoading ? "Signing in..." : "Sign in to Store Admin"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
