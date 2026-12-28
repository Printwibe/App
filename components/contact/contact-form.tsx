"use client";

import type React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

export function ContactForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!formData.subject) {
      setErrorMessage("Please select a subject for your message.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setIsSubmitted(true);
        setFormData({ name: "", email: "", phone: "", subject: "", message: "" });
      } else {
        setErrorMessage(
          data.error || "Could not send your message. Please try again."
        );
      }
    } catch {
      setErrorMessage("Something went wrong. Please try again later.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="rounded-xl border border-[#e2e8f0] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#e0f2fe] text-[#0369a1]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h3 className="text-xl font-bold text-[#0f2744]">Message Sent!</h3>
        <p className="mt-2 text-sm text-[#475569]">
          Thank you for reaching out. Our team will get back to you as soon as possible.
        </p>
        <Button
          variant="outline"
          className="mt-6 border-[#e2e8f0] text-[#0f2744] hover:bg-[#f1f5f9]"
          onClick={() => setIsSubmitted(false)}
        >
          Send Another Message
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl border border-[#e2e8f0] bg-white p-6 sm:p-8 shadow-sm"
    >
      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-name" className="text-[#0f172a]">
            Full Name <span className="text-red-500">*</span>
          </Label>
          <Input
            id="contact-name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Your name"
            required
            className="border-[#e2e8f0]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-email" className="text-[#0f172a]">
            Email Address <span className="text-red-500">*</span>
          </Label>
          <Input
            id="contact-email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="you@example.com"
            required
            className="border-[#e2e8f0]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-phone" className="text-[#0f172a]">
            Phone / WhatsApp{" "}
            <span className="text-xs font-normal text-[#64748b]">(Optional)</span>
          </Label>
          <Input
            id="contact-phone"
            name="phone"
            type="tel"
            value={formData.phone}
            onChange={handleChange}
            placeholder="+91 98765 43210"
            className="border-[#e2e8f0] tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-subject" className="text-[#0f172a]">
            Subject <span className="text-red-500">*</span>
          </Label>
          <Select
            value={formData.subject}
            onValueChange={(value) =>
              setFormData((prev) => ({ ...prev, subject: value }))
            }
          >
            <SelectTrigger
              id="contact-subject"
              className="border-[#e2e8f0] bg-white"
            >
              <SelectValue placeholder="Select a subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="General Inquiry">General Inquiry</SelectItem>
              <SelectItem value="Order Support">Order Support</SelectItem>
              <SelectItem value="Custom Design Help">Custom Design Help</SelectItem>
              <SelectItem value="Bulk Order Request">Bulk Order Request</SelectItem>
              <SelectItem value="Feedback">Feedback</SelectItem>
              <SelectItem value="Other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-message" className="text-[#0f172a]">
          Message <span className="text-red-500">*</span>
        </Label>
        <Textarea
          id="contact-message"
          name="message"
          value={formData.message}
          onChange={handleChange}
          placeholder="How can we help you?"
          rows={5}
          required
          className="border-[#e2e8f0]"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full bg-[#0369a1] font-semibold text-white hover:bg-[#075985] sm:w-auto"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Sending...
          </>
        ) : (
          "Send Message"
        )}
      </Button>
    </form>
  );
}
