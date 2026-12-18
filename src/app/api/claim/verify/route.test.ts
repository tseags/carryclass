import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.fn();
const currentUserMock = vi.fn();
const updateUserMock = vi.fn();
const clerkClientMock = vi.fn();
const getVendorBySlugMock = vi.fn();
const checkClaimCodeMock = vi.fn();
const attachClaimedListingMock = vi.fn();
const markClaimVerifiedMock = vi.fn();
const getVendorProfileMock = vi.fn();
const sendAdminInstructorFunnelEmailMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: authMock,
  currentUser: currentUserMock,
  clerkClient: clerkClientMock,
}));

vi.mock("@/lib/vendors-db", () => ({
  getVendorBySlug: getVendorBySlugMock,
}));

vi.mock("@/lib/claim-db", () => ({
  checkClaimCode: checkClaimCodeMock,
  attachClaimedListing: attachClaimedListingMock,
  markClaimVerified: markClaimVerifiedMock,
}));

vi.mock("@/lib/onboarding-db", () => ({
  getVendorProfile: getVendorProfileMock,
}));

vi.mock("@/lib/admin-instructor-funnel-email", () => ({
  sendAdminInstructorFunnelEmail: sendAdminInstructorFunnelEmailMock,
}));

function postVerify() {
  return new NextRequest("http://localhost/api/claim/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verificationId: "ver_1", code: "123456" }),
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

describe("POST /api/claim/verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ userId: "user_1" });
    currentUserMock.mockResolvedValue({
      firstName: "Jane",
      lastName: "Doe",
      emailAddresses: [{ emailAddress: "jane@example.com" }],
      publicMetadata: { role: "vendor" },
    });
    clerkClientMock.mockResolvedValue({ users: { updateUser: updateUserMock } });
    checkClaimCodeMock.mockResolvedValue({
      ok: true,
      verification: {
        id: "ver_1",
        listing_slug: "paladin-defense-group-5195cb82fd",
        channel: "email",
      },
    });
    getVendorBySlugMock.mockResolvedValue({
      slug: "paladin-defense-group-5195cb82fd",
      name: "Paladin Defense Group",
      email: "paladindefensegroup@gmail.com",
      phone: "661-675-8686",
      county: "los-angeles",
    });
    getVendorProfileMock.mockResolvedValue(null);
    attachClaimedListingMock.mockResolvedValue(undefined);
    markClaimVerifiedMock.mockResolvedValue(undefined);
  });

  it("awaits the admin claimed notification before returning the response", async () => {
    const admin = deferred<boolean>();
    sendAdminInstructorFunnelEmailMock.mockReturnValue(admin.promise);

    const { POST } = await import("./route");

    let settled = false;
    const responsePromise = POST(postVerify()).then((res) => {
      settled = true;
      return res;
    });

    await vi.waitFor(() => {
      expect(sendAdminInstructorFunnelEmailMock).toHaveBeenCalledTimes(1);
    });
    expect(settled).toBe(false);

    admin.resolve(true);
    const res = await responsePromise;
    expect(settled).toBe(true);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      slug: "paladin-defense-group-5195cb82fd",
      redirectTo: "/onboard",
    });
  });

  it("still succeeds when the admin notification fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    sendAdminInstructorFunnelEmailMock.mockRejectedValue(new Error("Resend down"));

    const { POST } = await import("./route");
    const res = await POST(postVerify());

    expect(res.status).toBe(200);
    errorSpy.mockRestore();
  });
});
