import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.fn();
const currentUserMock = vi.fn();
const getVendorProfileMock = vi.fn();
const getClassTypesMock = vi.fn();
const getCalendarClassesMock = vi.fn();
const updateVendorProfileMock = vi.fn();
const syncPublishedVendorToLiveMock = vi.fn();
const revalidatePublishedVendorPathsMock = vi.fn();
const sendAdminInstructorFunnelEmailMock = vi.fn();
const sendInstructorWelcomeEmailMock = vi.fn();
const sendAdminErrorAlertEmailMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
  currentUser: currentUserMock,
}));

vi.mock("@/lib/onboarding-db", () => ({
  getVendorProfile: getVendorProfileMock,
  getClassTypes: getClassTypesMock,
  getCalendarClasses: getCalendarClassesMock,
  updateVendorProfile: updateVendorProfileMock,
}));

vi.mock("@/lib/publish-vendor-live", () => ({
  syncPublishedVendorToLive: syncPublishedVendorToLiveMock,
}));

vi.mock("@/lib/publish-vendor-revalidate", () => ({
  revalidatePublishedVendorPaths: revalidatePublishedVendorPathsMock,
}));

vi.mock("@/lib/admin-instructor-funnel-email", () => ({
  sendAdminInstructorFunnelEmail: sendAdminInstructorFunnelEmailMock,
}));

vi.mock("@/lib/instructor-welcome-email", () => ({
  sendInstructorWelcomeEmail: sendInstructorWelcomeEmailMock,
}));

vi.mock("@/lib/admin-error-alert-email", () => ({
  sendAdminErrorAlertEmail: sendAdminErrorAlertEmailMock,
}));

function postPublish() {
  return new NextRequest("http://localhost/api/onboarding/step/6", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ publish: true }),
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("POST /api/onboarding/step/6", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "user_1" });
    currentUserMock.mockResolvedValue({ firstName: "Tom" });
    getVendorProfileMock.mockResolvedValue({
      id: "vendor_1",
      slug: "paladin-defense-group-5195cb82fd",
      name: "Paladin Defense Group",
      canonical_name: "Paladin Defense Group",
      email: "paladindefensegroup@gmail.com",
      phone: "661-675-8686",
      county: "Los Angeles",
      stripe_account_id: "acct_123",
      is_published: false,
    });
    getClassTypesMock.mockResolvedValue([
      { is_active: true, scheduling_mode: "instructor_contacts" },
    ]);
    getCalendarClassesMock.mockResolvedValue([]);
    syncPublishedVendorToLiveMock.mockResolvedValue({
      slug: "paladin-defense-group-5195cb82fd",
      skipped: false,
      vanitySlug: "paladin",
    });
    updateVendorProfileMock.mockResolvedValue(undefined);
  });

  it("awaits both admin and welcome emails before returning the response on first publish", async () => {
    const admin = deferred<boolean>();
    const welcome = deferred<boolean>();
    sendAdminInstructorFunnelEmailMock.mockReturnValue(admin.promise);
    sendInstructorWelcomeEmailMock.mockReturnValue(welcome.promise);

    const { POST } = await import("./route");

    let settled = false;
    const responsePromise = POST(postPublish()).then((res) => {
      settled = true;
      return res;
    });

    await vi.waitFor(() => {
      expect(sendAdminInstructorFunnelEmailMock).toHaveBeenCalledTimes(1);
      expect(sendInstructorWelcomeEmailMock).toHaveBeenCalledTimes(1);
    });
    expect(settled).toBe(false);

    admin.resolve(true);
    await Promise.resolve();
    expect(settled).toBe(false);

    welcome.resolve(true);
    const res = await responsePromise;
    expect(settled).toBe(true);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(sendInstructorWelcomeEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        vendorId: "vendor_1",
        instructorName: "Tom",
        instructorEmail: "paladindefensegroup@gmail.com",
        listingName: "Paladin Defense Group",
        vanitySlug: "paladin",
        hasScheduleLaterClasses: true,
      })
    );
  });

  it("passes null instructorName when Clerk user has no firstName instead of the business name", async () => {
    currentUserMock.mockResolvedValue({ firstName: null });
    sendAdminInstructorFunnelEmailMock.mockResolvedValue(true);
    sendInstructorWelcomeEmailMock.mockResolvedValue(true);

    const { POST } = await import("./route");
    const res = await POST(postPublish());

    expect(res.status).toBe(200);
    expect(sendInstructorWelcomeEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instructorName: null,
        listingName: "Paladin Defense Group",
      })
    );
  });

  it("still succeeds when notification email sends fail and alerts ops on welcome failure", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    sendAdminInstructorFunnelEmailMock.mockRejectedValue(new Error("Resend down"));
    sendInstructorWelcomeEmailMock.mockRejectedValue(new Error("Resend down"));
    sendAdminErrorAlertEmailMock.mockResolvedValue(true);

    const { POST } = await import("./route");
    const res = await POST(postPublish());

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
    expect(sendAdminErrorAlertEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "onboarding/step/6",
        title: expect.stringContaining("Instructor welcome email"),
      })
    );
    errorSpy.mockRestore();
  });

  it("alerts ops before returning 500 when publish sync throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    syncPublishedVendorToLiveMock.mockRejectedValue(new Error("DB write failed"));
    sendAdminErrorAlertEmailMock.mockResolvedValue(true);

    const { POST } = await import("./route");
    const res = await POST(postPublish());

    expect(res.status).toBe(500);
    expect(sendAdminErrorAlertEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "onboarding/step/6",
        title: "Publish sync failed: Paladin Defense Group",
      })
    );
    errorSpy.mockRestore();
  });
});
