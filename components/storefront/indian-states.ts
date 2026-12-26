export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
] as const;

export function formatPaymentMethodLabel(method?: string): string {
  switch (method) {
    case "razorpay":
    case "online":
      return "Razorpay (UPI, Cards, Net Banking & Wallets)";
    case "cod":
    case "cash_on_delivery":
      return "Cash on Delivery";
    case "manual_upi":
      return "UPI (Legacy Manual)";
    case "manual_qr":
      return "QR Code (Legacy Manual)";
    default:
      return method || "N/A";
  }
}

export function getOrderStatusStyle(status?: string): string {
  switch (status) {
    case "delivered":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "shipped":
      return "bg-sky-50 text-[#0369a1] border-sky-200";
    case "processing":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "confirmed":
      return "bg-[#e0f2fe] text-[#0f2744] border-[#bae6fd]";
    case "cancelled":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}

export function getPaymentStatusStyle(status?: string): string {
  switch (status) {
    case "paid":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "failed":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}
