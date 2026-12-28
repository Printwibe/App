import { CONSENT_COOKIE, CONSENT_DAYS, VISIT_COOKIE, VISITOR_COOKIE } from "@/lib/consent";
import { CookieSettingsButton } from "./cookie-settings-button";

const googleAnalytics = Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim());

const NECESSARY = [
  ["auth-token", "Keeps you signed in", "Until you log out, or it expires"],
  ["next-auth.*", "Used during Google sign-in", "Up to 30 days"],
  [CONSENT_COOKIE, "Remembers your cookie choice", `${CONSENT_DAYS} days`],
  ["Razorpay", "Set by Razorpay when you pay online", "Decided by Razorpay"],
];

const ANALYTICS = [
  [VISITOR_COOKIE, "Random number that recognises your browser", "13 months"],
  [VISIT_COOKIE, "Random number for one visit", "30 minutes"],
  ...(googleAnalytics ? [["_ga, _ga_*", "Google Analytics visit statistics", "Up to 2 years"]] : []),
];

function CookieTable({ title, rows }: { title: string; rows: string[][] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-[#0f2744]">{title}</h3>
      <div className="overflow-x-auto rounded-lg border border-[#e2e8f0]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#f8fafc] text-xs text-[#475569]">
            <tr>
              <th className="px-3 py-2 font-semibold">Cookie</th>
              <th className="px-3 py-2 font-semibold">What it is for</th>
              <th className="px-3 py-2 font-semibold">How long</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0] text-[#334155]">
            {rows.map(([name, purpose, time]) => (
              <tr key={name}>
                <td className="px-3 py-2 font-mono text-xs">{name}</td>
                <td className="px-3 py-2">{purpose}</td>
                <td className="px-3 py-2">{time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Shown on the privacy page, below the text that the admin can edit. */
export function CookieDetails() {
  return (
    <section id="cookies" className="mt-8 scroll-mt-28 space-y-5 border-t border-[#e2e8f0] pt-8">
      <div className="space-y-2">
        <h2 className="text-lg font-bold text-[#0f2744]">Cookies</h2>
        <p className="text-sm leading-relaxed text-[#334155]">
          Analytics cookies are only used after you accept them. They record the pages and products
          you open, what you add to the cart, the website you came from and your type of device. We
          store this without your name, email, account or IP address, and delete it after 13 months.
          {" "}The totals help us improve the shop. We also use Vercel Web Analytics
          {googleAnalytics ? " and Google Analytics" : ""} after you accept.
        </p>
        <p className="text-sm leading-relaxed text-[#334155]">
          You can change your mind at any time. If you choose “Only necessary”, we delete the visits
          we stored for your browser.
        </p>
        <CookieSettingsButton className="rounded-lg border border-[#cbd5e1] bg-white px-4 py-2 text-sm font-semibold text-[#0f2744] transition-colors hover:bg-[#f1f5f9]" />
      </div>
      <CookieTable title="Necessary" rows={NECESSARY} />
      <CookieTable title="Analytics (only with your permission)" rows={ANALYTICS} />
    </section>
  );
}
