import { redirect } from "next/navigation";

export default function AdminPaymentsRedirect() {
  redirect("/v1/admin/settings?tab=payments");
}
