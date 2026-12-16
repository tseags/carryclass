import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  createVendorInvite,
  listVendorMembers,
  resolveVendorAccess,
} from "@/lib/vendor-members";
import { sendVendorTeamInviteEmail } from "@/lib/vendor-team-invite-email";

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await resolveVendorAccess(userId);
  if (!access?.vendor.is_published) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const members = await listVendorMembers(access.vendor.id);
  return NextResponse.json({
    role: access.role,
    members,
    unlimited: true,
  });
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await resolveVendorAccess(userId);
  if (!access?.vendor.is_published) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }
  if (access.role !== "owner") {
    return NextResponse.json(
      { error: "Only the listing owner can invite partners." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const email =
    body && typeof body === "object" && typeof body.email === "string"
      ? body.email
      : null;

  const created = await createVendorInvite({
    vendorId: access.vendor.id,
    invitedByClerkUserId: userId,
    email: email ?? "",
    ownerEmail: access.vendor.email,
  });
  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  const sent = await sendVendorTeamInviteEmail({
    vendorId: access.vendor.id,
    vendorName: access.vendor.name || access.vendor.canonical_name,
    vendorEmail: access.vendor.email,
    recipientEmail: created.member.email,
    rawToken: created.rawToken,
    expiresAt: new Date(created.member.expiresAt),
  });

  return NextResponse.json({
    ok: true,
    member: created.member,
    emailSent: sent,
  });
}
