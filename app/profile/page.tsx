"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { Loader2, Save, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface UserProfile {
  name: string;
  email: string;
  phone: string;
  dob: string;
}

export default function ProfilePage() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<UserProfile>({
    name: "",
    email: "",
    phone: "",
    dob: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await fetch("/api/user/profile", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setProfile({
            name: data.name || "",
            email: data.email || "",
            phone: data.phone || "",
            dob: data.dob ? new Date(data.dob).toISOString().split("T")[0] : "",
          });
        }
      } catch (err) {
        console.error("Failed to load profile:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          phone: profile.phone,
          dob: profile.dob,
        }),
      });
      if (res.ok) {
        toast({ title: "Profile updated", description: "Your account details have been saved." });
        window.dispatchEvent(new Event("auth-change"));
      } else {
        const data = await res.json();
        toast({
          title: "Update failed",
          description: data.error || "Please try again.",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Update failed",
        description: "Something went wrong.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#009fe3]" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#e2e8f0] bg-white p-5 sm:p-6">
      <div className="mb-6 flex items-center gap-3 border-b border-[#e2e8f0] pb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#f1f5f9] text-[#0f2744]">
          <User className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#0f2744]">Account Information</h2>
          <p className="text-xs text-[#64748b]">Update your name, contact number, and profile details.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
        <div>
          <label htmlFor="profile-name" className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
            Full Name
          </label>
          <input
            id="profile-name"
            type="text"
            value={profile.name}
            onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="profile-email" className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
            Email Address
          </label>
          <input
            id="profile-email"
            type="email"
            value={profile.email}
            disabled
            className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f1f5f9] px-3 text-sm text-[#475569]"
          />
          <p className="mt-1 text-[11px] text-[#64748b]">Email address cannot be changed.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-phone" className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
              Phone Number
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={profile.phone}
              onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="profile-dob" className="mb-1.5 block text-xs font-semibold text-[#0f2744]">
              Date of Birth
            </label>
            <input
              id="profile-dob"
              type="date"
              value={profile.dob}
              onChange={(e) => setProfile((p) => ({ ...p, dob: e.target.value }))}
              className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 text-sm text-[#0f172a] focus:border-[#009fe3] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
}
