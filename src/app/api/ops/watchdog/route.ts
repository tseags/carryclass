import { NextRequest, NextResponse } from "next/server";
import { sendAdminErrorAlertEmail } from "@/lib/admin-error-alert-email";
import { runOpsFunnelWatchdog } from "@/lib/ops-funnel-watchdog";

export const runtime = "nodejs";

/**
 * Authenticated ops watchdog endpoint.
 * Auth: Bearer CRON_SECRET (same pattern as /api/sync-calendars).
 * Optional query param: `?dryRun=1` skips sending the alert email.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";

  try {
    const result = await runOpsFunnelWatchdog({ sendAlert: !dryRun });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[ops/watchdog] failed:", error);
    if (!dryRun) {
      await sendAdminErrorAlertEmail({
        area: "ops/watchdog",
        title: "Ops funnel watchdog crashed",
        error,
      });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Watchdog failed" },
      { status: 500 }
    );
  }
}
