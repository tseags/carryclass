import { beforeEach, describe, expect, it, vi } from "vitest";

const fromMock = vi.fn();
const findManyVendorsMock = vi.fn();
const findManyBookingsMock = vi.fn();
const queryRawUnsafeMock = vi.fn();
const sendAdminErrorAlertEmailMock = vi.fn();

vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({
    from: (...args: unknown[]) => fromMock(...args),
  }),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    vendor: { findMany: (...args: unknown[]) => findManyVendorsMock(...args) },
    booking: { findMany: (...args: unknown[]) => findManyBookingsMock(...args) },
    $queryRawUnsafe: (...args: unknown[]) => queryRawUnsafeMock(...args),
  },
}));

vi.mock("@/lib/admin-error-alert-email", () => ({
  sendAdminErrorAlertEmail: (...args: unknown[]) =>
    sendAdminErrorAlertEmailMock(...args),
}));

function makeSupabaseQuery(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "in", "gte", "order", "limit"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = (resolve: (val: unknown) => unknown) => resolve(result);
  return chain;
}

describe("runOpsFunnelWatchdog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendAdminErrorAlertEmailMock.mockResolvedValue(true);
  });

  it("stays quiet when all published vendors and paid bookings are healthy", async () => {
    fromMock
      .mockReturnValueOnce(
        makeSupabaseQuery({
          data: [
            {
              id: "v1",
              name: "Paladin Defense Group",
              canonical_name: "Paladin Defense Group",
              slug: "paladin-defense-group-5195cb82fd",
              email: "paladindefensegroup@gmail.com",
              stripe_account_id: "acct_123",
              created_at: "2026-12-17T20:00:00Z",
              updated_at: "2026-12-17T21:30:00Z",
            },
            // Demo & internal vendors should be ignored even without welcome email
            {
              id: "demo",
              name: "CarryClass Product Demo",
              canonical_name: "CarryClass Product Demo",
              slug: "carryclass-product-demo-5f7acc7ddf",
              email: "product-demo@getcarryclass.com",
              stripe_account_id: null,
              created_at: "2026-12-16T04:55:57Z",
              updated_at: "2026-12-16T18:18:48Z",
            },
          ],
          error: null,
        })
      )
      .mockReturnValueOnce(
        makeSupabaseQuery({
          data: [{ vendor_id: "v1", status: "sent" }],
          error: null,
        })
      )
      .mockReturnValueOnce(makeSupabaseQuery({ data: [], error: null }));

    findManyVendorsMock.mockResolvedValue([
      {
        slug: "paladin-defense-group-5195cb82fd",
        acceptsBookings: true,
        stripeConnectAccountId: "acct_123",
      },
    ]);
    queryRawUnsafeMock.mockResolvedValue([
      { profile_slug: "paladin-defense-group-5195cb82fd", vanity_slug: "paladin" },
    ]);
    findManyBookingsMock.mockResolvedValue([]);

    const { runOpsFunnelWatchdog } = await import("./ops-funnel-watchdog");
    const result = await runOpsFunnelWatchdog({
      now: new Date("2026-12-18T00:00:00Z"),
    });

    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.alertSent).toBe(false);
    expect(sendAdminErrorAlertEmailMock).not.toHaveBeenCalled();
  });

  it("flags missing welcome emails, broken syncs, failed sends, and unsent booking confirmations", async () => {
    fromMock
      .mockReturnValueOnce(
        makeSupabaseQuery({
          data: [
            {
              id: "v_broken",
              name: "Broken Firearms Training",
              canonical_name: "Broken Firearms Training",
              slug: "broken-firearms-1234567890",
              email: "broken@example.com",
              stripe_account_id: "acct_999",
              created_at: "2026-12-17T20:00:00Z",
              updated_at: "2026-12-17T21:00:00Z",
            },
          ],
          error: null,
        })
      )
      .mockReturnValueOnce(makeSupabaseQuery({ data: [], error: null }))
      .mockReturnValueOnce(
        makeSupabaseQuery({
          data: [
            {
              id: "ev_1",
              vendor_id: "v_broken",
              template_type: "instructor_welcome",
              recipient: "broken@example.com",
              status: "failed",
              is_test: false,
              created_at: "2026-12-17T21:01:00Z",
            },
          ],
          error: null,
        })
      );

    findManyVendorsMock.mockResolvedValue([
      {
        slug: "broken-firearms-1234567890",
        acceptsBookings: false,
        stripeConnectAccountId: null,
      },
    ]);
    queryRawUnsafeMock.mockResolvedValue([
      { profile_slug: "broken-firearms-1234567890", vanity_slug: null },
    ]);
    findManyBookingsMock.mockResolvedValue([
      {
        id: "b_1",
        confirmationCode: "CC-123456",
        customerEmail: "student@example.com",
        paidAt: new Date("2026-12-17T22:00:00Z"),
        vendor: { name: "Broken Firearms Training", slug: "broken-firearms-1234567890" },
      },
    ]);

    const { runOpsFunnelWatchdog } = await import("./ops-funnel-watchdog");
    const result = await runOpsFunnelWatchdog({
      now: new Date("2026-12-18T00:00:00Z"),
    });

    expect(result.ok).toBe(false);
    expect(result.alertSent).toBe(true);
    expect(result.issues.map((i) => i.code)).toEqual([
      "missing_welcome_email",
      "stripe_bookings_mismatch",
      "missing_vanity_slug",
      "failed_email_event",
      "booking_missing_emails",
    ]);
    expect(sendAdminErrorAlertEmailMock).toHaveBeenCalledTimes(1);
    expect(sendAdminErrorAlertEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "ops/watchdog",
        title: "Funnel watchdog found 5 issues",
      })
    );
  });
});
