import { redirect } from "next/navigation";

export default function AdminLegalPagesRedirect() {
  redirect("/v1/admin/settings?tab=legal");
}
