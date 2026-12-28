import { randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { CONSENT_COOKIE, VISIT_COOKIE, VISIT_DATA_DAYS, VISITOR_COOKIE } from "@/lib/consent";
import { getDatabase } from "@/lib/mongodb";
import { getIdentifier, limitRequest } from "@/lib/rate-limit";
import { validateRequestBody } from "@/lib/validate";
import { forgetVisitor, isBot, saveVisit, visitDevice, visitSchema, visitSource } from "@/lib/visits";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const nothing = () => new NextResponse(null, { status: 204 });
const readId = (request: NextRequest, name: string) => {
  const value = request.cookies.get(name)?.value ?? "";
  return UUID.test(value) ? value : null;
};

/** The browser sends the pages of a visit here, together, when the visitor leaves. */
export async function POST(request: NextRequest) {
  // No permission, no record. Admins looking at their own shop are not visitors.
  if (request.cookies.get(CONSENT_COOKIE)?.value !== "all") return nothing();
  const userAgent = request.headers.get("user-agent") ?? "";
  if (request.cookies.has("admin-token") || isBot(userAgent)) return nothing();

  try {
    const limited = await limitRequest("visit", getIdentifier(request));
    if (limited) return limited;
    const body = await validateRequestBody(visitSchema, request);
    if (!body.success) return body.error;

    const visitorId = readId(request, VISITOR_COOKIE) ?? randomUUID();
    const visitId = readId(request, VISIT_COOKIE) ?? randomUUID();
    const { pages, cart, referrer, utmSource } = body.data;
    await saveVisit(await getDatabase(), {
      _id: visitId,
      visitorId,
      source: visitSource(referrer, utmSource, request.nextUrl.hostname),
      device: visitDevice(userAgent),
      pages,
      cart,
    });

    const response = nothing();
    const options = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
    };
    response.cookies.set(VISITOR_COOKIE, visitorId, { ...options, maxAge: VISIT_DATA_DAYS * 86400 });
    response.cookies.set(VISIT_COOKIE, visitId, { ...options, maxAge: 30 * 60 });
    return response;
  } catch (error) {
    console.error("Visit could not be saved:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

/** The visitor took the permission back: delete the stored visits and the cookies. */
export async function DELETE(request: NextRequest) {
  try {
    const visitorId = readId(request, VISITOR_COOKIE);
    if (visitorId) await forgetVisitor(await getDatabase(), visitorId);
    const response = nothing();
    response.cookies.delete(VISITOR_COOKIE);
    response.cookies.delete(VISIT_COOKIE);
    return response;
  } catch (error) {
    console.error("Visits could not be deleted:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
