"use client";

import type React from "react";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";

export default function SettingsPage() {
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");

    if (passwords.newPassword !== passwords.confirmPassword) {
      setMessage("New passwords do not match.");
      setIsError(true);
      return;
    }

    if (passwords.newPassword.length < 8) {
      setMessage("Password must be at least 8 characters.");
      setIsError(true);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage("Password updated successfully.");
        setIsError(false);
        setPasswords({ currentPassword: "", newPassword: "", confirmPassword: "" });
      } else {
        setMessage(data.error || "Failed to update password.");
        setIsError(true);
      }
    } catch {
      setMessage("Something went wrong. Please try again.");
      setIsError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
      <div className="mb-6 flex items-center gap-3 border-b border-[#e2e8f0] pb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#f1f5f9] text-[#0f2744]">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#0f2744]">Change Password</h2>
          <p className="text-xs text-[#64748b]">Keep your PrintWibe account secure.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-md space-y-4">
        <div>
          <label
            htmlFor="currentPassword"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            Current Password
          </label>
          <input
            id="currentPassword"
            type="password"
            value={passwords.currentPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, currentPassword: e.target.value }))
            }
            required
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="newPassword"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            New Password
          </label>
          <input
            id="newPassword"
            type="password"
            value={passwords.newPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, newPassword: e.target.value }))
            }
            required
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="mb-1.5 block text-xs font-semibold text-[#0f2744]"
          >
            Confirm New Password
          </label>
          <input
            id="confirmPassword"
            type="password"
            value={passwords.confirmPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, confirmPassword: e.target.value }))
            }
            required
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        {message && (
          <p
            className={`rounded-lg px-3 py-2 text-xs font-medium ${
              isError
                ? "bg-rose-50 text-rose-700"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating…
            </>
          ) : (
            "Update Password"
          )}
        </button>
      </form>
    </div>
  );
}
