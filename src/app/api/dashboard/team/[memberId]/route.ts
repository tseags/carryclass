import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { resolveVendorAccess, revokeVendorMember } from "@/lib/vendor-members";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ memberId: string }> }
) {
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
      { error: "Only the listing owner can remove partners." },
      { status: 403 }
    );
  }

  const { memberId } = await params;
  if (!memberId?.trim()) {
    return NextResponse.json({ error: "Member id required." }, { status: 400 });
  }

  const result = await revokeVendorMember({
    vendorId: access.vendor.id,
    memberId: memberId.trim(),
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true });
}
