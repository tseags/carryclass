import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { ensureVendorRole } from "@/lib/auth/ensure-vendor-role";
import { acceptVendorInvite } from "@/lib/vendor-members";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const token =
    body && typeof body === "object" && typeof body.token === "string"
      ? body.token
      : "";

  if (!token.trim()) {
    return NextResponse.json({ error: "Invite token required." }, { status: 400 });
  }

  const emails = user.emailAddresses.map((e) => e.emailAddress);
  const result = await acceptVendorInvite({
    rawToken: token,
    clerkUserId: userId,
    userEmails: emails,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  await ensureVendorRole(userId, user);

  return NextResponse.json({
    ok: true,
    vendorName: result.vendor.name || result.vendor.canonical_name,
    slug: result.vendor.slug,
  });
}
