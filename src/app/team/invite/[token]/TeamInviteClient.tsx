"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function TeamInviteClient({
  token,
  valid,
  invitedEmail,
  vendorName,
}: {
  token: string;
  valid: boolean;
  invitedEmail: string | null;
  vendorName: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/team/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof data.error === "string"
            ? data.error
            : "Could not accept this invite."
        );
        return;
      }
      router.replace("/dashboard/vendor");
      router.refresh();
    } catch {
      setError("Could not accept this invite.");
    } finally {
      setBusy(false);
    }
  }

  if (!valid) {
    return (
      <div className="rounded-xl border border-[#E8E2D9] bg-white p-8 shadow-sm">
        <h1 className="font-serif text-2xl text-[#1F1B16]">Invite unavailable</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#5C5346]">
          This invite link is invalid or has expired. Ask the listing owner to send a
          new one.
        </p>
        <Link
          href="/sign-in?intent=vendor"
          className="mt-6 inline-flex text-sm font-semibold text-[#C1440E] hover:underline"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E8E2D9] bg-white p-8 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8A7E6E]">
        Team invite
      </p>
      <h1 className="mt-2 font-serif text-2xl text-[#1F1B16]">
        Join {vendorName ?? "this instructor"} on CarryClass
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#5C5346]">
        You’ll get dashboard access for their listing — schedule, registrations,
        emails, and payments. Sign in with{" "}
        <span className="font-medium text-[#1F1B16]">{invitedEmail}</span>.
      </p>
      {error && (
        <p className="mt-4 rounded-lg bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={accept}
        disabled={busy}
        className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#C1440E] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#A3380C] disabled:opacity-60"
      >
        {busy ? "Joining…" : "Accept invite"}
      </button>
    </div>
  );
}
