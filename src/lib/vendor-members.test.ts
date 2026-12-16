import { describe, expect, it } from "vitest";
import {
  generateVendorInviteToken,
  hashVendorInviteToken,
  normalizeInviteEmail,
} from "@/lib/vendor-members";

describe("normalizeInviteEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeInviteEmail("  Partner@Gym.COM ")).toEqual({
      ok: true,
      email: "partner@gym.com",
    });
  });

  it("rejects empty and invalid", () => {
    expect(normalizeInviteEmail("")).toMatchObject({ ok: false });
    expect(normalizeInviteEmail("not-an-email")).toMatchObject({ ok: false });
    expect(normalizeInviteEmail(null)).toMatchObject({ ok: false });
  });
});

describe("vendor invite tokens", () => {
  it("hashes stably for the same raw token", () => {
    const raw = generateVendorInviteToken();
    expect(raw.length).toBeGreaterThan(20);
    expect(hashVendorInviteToken(raw)).toBe(hashVendorInviteToken(` ${raw} `));
    expect(hashVendorInviteToken(raw)).not.toBe(hashVendorInviteToken(raw + "x"));
  });
});
