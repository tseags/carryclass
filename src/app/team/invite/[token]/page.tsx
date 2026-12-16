import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { pageMetadata } from "@/lib/seo";
import { getPendingInviteByToken } from "@/lib/vendor-members";
import { TeamInviteClient } from "./TeamInviteClient";

export const metadata = pageMetadata({
  title: "Team Invite",
  description: "Accept an invite to join an instructor dashboard on CarryClass.",
  path: "/team/invite",
});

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
      <main className="min-h-screen bg-neutral-200 pt-[var(--header-offset)] pb-16">
        <div className="container-default w-container">
          <div className="mx-auto max-w-3xl">
            <TeamInviteClient
              token={token}
              valid={Boolean(invite)}
              invitedEmail={invite?.email ?? null}
              vendorName={vendorName}
            />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
