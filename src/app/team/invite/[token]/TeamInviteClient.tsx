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
      <div className="rounded-2xl border border-neutral-300/70 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="onboard-step-title claim-page-title">
            Invite unavailable
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            This invite link is invalid or has expired. Ask the listing owner to
            send a new one from their dashboard.
          </p>
        </div>
        <div className="buttons-row center flex flex-wrap items-center justify-center gap-3">
          <Link href="/dashboard" className="btn-primary w-button">
            Go to dashboard
          </Link>
          <Link href="/" className="btn-secondary w-button">
            Go home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-neutral-300/70 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 text-center">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
          Team invite
        </p>
        <h1 className="onboard-step-title claim-page-title">
          Join {vendorName ?? "this instructor"} on CarryClass
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          You’ll get dashboard access for their listing — schedule, registrations,
          emails, and payments.
        </p>
        {invitedEmail && (
          <p className="mt-3 text-sm text-[#141413]">
            Sign in with{" "}
            <span className="font-semibold">{invitedEmail}</span> to accept.
          </p>
        )}
      </div>

      {error && (
        <div
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="buttons-row center flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={accept}
          disabled={busy}
          className="btn-primary w-button disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Joining…" : "Accept invite"}
        </button>
        <Link href="/dashboard" className="btn-secondary w-button">
          Not now
        </Link>
      </div>
    </div>
  );
}
