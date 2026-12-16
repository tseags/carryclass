/**
 * Team seats for a claimed instructor listing.
 * Owner = vendors.clerk_user_id; partners = vendor_members (unlimited).
 */
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  getVendorProfile,
  getVendorProfileById,
  type VendorProfile,
} from "@/lib/onboarding-db";

export const VENDOR_INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type VendorAccessRole = "owner" | "member";

export type VendorAccess = {
  vendor: VendorProfile;
  role: VendorAccessRole;
  /** Present when role is member. */
  memberId?: string;
};

export type VendorMemberRow = {
  id: string;
  vendor_id: string;
  clerk_user_id: string | null;
  email: string;
  role: "member";
  status: "pending" | "active" | "revoked";
  invite_token_hash: string;
  invited_by_clerk_user_id: string;
  invited_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
};

export type VendorMemberPublic = {
  id: string;
  email: string;
  status: "pending" | "active" | "revoked";
  role: "member";
  invitedAt: string;
  acceptedAt: string | null;
  expiresAt: string;
  isExpired: boolean;
};

function tokenPepper(): string {
  return (
    process.env.VENDOR_INVITE_TOKEN_PEPPER?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    "carryclass-vendor-invite-dev"
  );
}

export function hashVendorInviteToken(rawToken: string): string {
  return createHash("sha256")
    .update(`${tokenPepper()}:${rawToken.trim()}`)
    .digest("hex");
}

export function generateVendorInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function normalizeInviteEmail(
  raw: unknown
): { ok: true; email: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter an email address." };
  }
  const email = raw.trim().toLowerCase();
  if (!email) return { ok: false, error: "Enter an email address." };
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: `Invalid email address: ${raw.trim()}` };
  }
  return { ok: true, email };
}

function mapMember(row: VendorMemberRow, now = new Date()): VendorMemberPublic {
  const expiresAt = row.expires_at;
  const isExpired =
    row.status === "pending" && new Date(expiresAt).getTime() <= now.getTime();
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    role: row.role,
    invitedAt: row.invited_at,
    acceptedAt: row.accepted_at,
    expiresAt,
    isExpired,
  };
}

/** Owner profile or accepted team membership → shared dashboard vendor. */
export async function resolveVendorAccess(
  clerkUserId: string
): Promise<VendorAccess | null> {
  const owned = await getVendorProfile(clerkUserId);
  if (owned) {
    return { vendor: owned, role: "owner" };
  }

  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .select("*")
    .eq("clerk_user_id", clerkUserId)
    .eq("status", "active")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to resolve vendor membership: ${error.message}`);
  }
  if (!data) return null;

  const member = data as VendorMemberRow;
  const vendor = await getVendorProfileById(member.vendor_id);
  if (!vendor) return null;

  return { vendor, role: "member", memberId: member.id };
}

/** True when the user owns a listing or holds an active team seat. */
export async function userHasVendorDashboardAccess(
  clerkUserId: string
): Promise<boolean> {
  const access = await resolveVendorAccess(clerkUserId);
  return Boolean(access);
}

export async function listVendorMembers(
  vendorId: string
): Promise<VendorMemberPublic[]> {
  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .select("*")
    .eq("vendor_id", vendorId)
    .in("status", ["pending", "active"])
    .order("invited_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to list vendor members: ${error.message}`);
  }

  const now = new Date();
  return ((data ?? []) as VendorMemberRow[]).map((row) => mapMember(row, now));
}

export async function createVendorInvite(input: {
  vendorId: string;
  invitedByClerkUserId: string;
  email: string;
  /** Owner profile email — block inviting yourself. */
  ownerEmail?: string | null;
}): Promise<
  | { ok: true; member: VendorMemberPublic; rawToken: string }
  | { ok: false; error: string; status: number }
> {
  const normalized = normalizeInviteEmail(input.email);
  if (!normalized.ok) {
    return { ok: false, error: normalized.error, status: 400 };
  }
  const email = normalized.email;

  const ownerEmail = input.ownerEmail?.trim().toLowerCase() || null;
  if (ownerEmail && ownerEmail === email) {
    return {
      ok: false,
      error: "You’re already the listing owner — invite a partner’s email instead.",
      status: 400,
    };
  }

  const rawToken = generateVendorInviteToken();
  const invite_token_hash = hashVendorInviteToken(rawToken);
  const expires_at = new Date(Date.now() + VENDOR_INVITE_TTL_MS).toISOString();
  const now = new Date().toISOString();

  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .insert({
      vendor_id: input.vendorId,
      email,
      role: "member",
      status: "pending",
      invite_token_hash,
      invited_by_clerk_user_id: input.invitedByClerkUserId,
      invited_at: now,
      expires_at,
      updated_at: now,
    })
    .select("*")
    .single();

  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return {
        ok: false,
        error: "That email already has a pending invite or active seat on this listing.",
        status: 409,
      };
    }
    throw new Error(`Failed to create vendor invite: ${error.message}`);
  }

  return {
    ok: true,
    member: mapMember(data as VendorMemberRow),
    rawToken,
  };
}

export async function getPendingInviteByToken(
  rawToken: string
): Promise<(VendorMemberRow & { vendor: VendorProfile }) | null> {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;

  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .select("*")
    .eq("invite_token_hash", hashVendorInviteToken(trimmed))
    .eq("status", "pending")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load invite: ${error.message}`);
  }
  if (!data) return null;

  const member = data as VendorMemberRow;
  if (new Date(member.expires_at).getTime() <= Date.now()) {
    return null;
  }

  const vendor = await getVendorProfileById(member.vendor_id);
  if (!vendor) return null;

  return { ...member, vendor };
}

export async function acceptVendorInvite(input: {
  rawToken: string;
  clerkUserId: string;
  /** Clerk primary emails (lowercased) — invite email must match one. */
  userEmails: string[];
}): Promise<
  | { ok: true; vendor: VendorProfile }
  | { ok: false; error: string; status: number }
> {
  const pending = await getPendingInviteByToken(input.rawToken);
  if (!pending) {
    return {
      ok: false,
      error: "This invite is invalid or has expired.",
      status: 404,
    };
  }

  const emails = new Set(
    input.userEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
  );
  if (!emails.has(pending.email)) {
    return {
      ok: false,
      error: `Sign in with ${pending.email} to accept this invite.`,
      status: 403,
    };
  }

  const existingOwned = await getVendorProfile(input.clerkUserId);
  if (existingOwned) {
    return {
      ok: false,
      error:
        "This account already manages a listing. Accept the invite from a different account.",
      status: 409,
    };
  }

  const existingAccess = await resolveVendorAccess(input.clerkUserId);
  if (existingAccess) {
    return {
      ok: false,
      error:
        "This account already has dashboard access to a listing. Use a different account.",
      status: 409,
    };
  }

  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .update({
      clerk_user_id: input.clerkUserId,
      status: "active",
      accepted_at: now,
      updated_at: now,
    })
    .eq("id", pending.id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return {
        ok: false,
        error:
          "This account already has dashboard access to a listing. Use a different account.",
        status: 409,
      };
    }
    throw new Error(`Failed to accept invite: ${error.message}`);
  }
  if (!data) {
    return {
      ok: false,
      error: "This invite is invalid or has expired.",
      status: 404,
    };
  }

  return { ok: true, vendor: pending.vendor };
}

export async function revokeVendorMember(input: {
  vendorId: string;
  memberId: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin()
    .from("vendor_members")
    .update({
      status: "revoked",
      revoked_at: now,
      updated_at: now,
    })
    .eq("id", input.memberId)
    .eq("vendor_id", input.vendorId)
    .in("status", ["pending", "active"])
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to revoke member: ${error.message}`);
  }
  if (!data) {
    return { ok: false, error: "Team member not found.", status: 404 };
  }
  return { ok: true };
}
