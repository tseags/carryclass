import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { getPendingInviteByToken } from "@/lib/vendor-members";
import { TeamInviteClient } from "./TeamInviteClient";

export default async function TeamInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token: rawParam } = await params;
  const token = decodeURIComponent(rawParam || "").trim();
  const { userId } = await auth();

  if (!userId) {
    redirect(
      `/sign-in?intent=vendor&redirect_url=${encodeURIComponent(`/team/invite/${encodeURIComponent(token)}`)}`
    );
  }

  const invite = token ? await getPendingInviteByToken(token) : null;
  const vendorName =
    invite?.vendor.name?.trim() ||
    invite?.vendor.canonical_name?.trim() ||
    null;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-lg px-4 py-16 sm:px-6">
        <TeamInviteClient
          token={token}
          valid={Boolean(invite)}
          invitedEmail={invite?.email ?? null}
          vendorName={vendorName}
        />
      </main>
    </>
  );
}
