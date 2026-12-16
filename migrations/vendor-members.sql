-- ============================================================
-- Instructor team members (business partners on one listing)
-- Lives on the onboarding Supabase project (vendors FK).
-- Unlimited seats: no max-member constraint.
-- Owner remains vendors.clerk_user_id; partners are rows here.
-- ============================================================

CREATE TABLE IF NOT EXISTS vendor_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  -- Null until the invite is accepted.
  clerk_user_id text,
  -- Normalized lowercase email the invite was sent to.
  email text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
  invite_token_hash text NOT NULL,
  invited_by_clerk_user_id text NOT NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One open invite (pending) or seat (active) per email on a listing.
CREATE UNIQUE INDEX IF NOT EXISTS vendor_members_vendor_email_open_uidx
  ON vendor_members (vendor_id, email)
  WHERE status IN ('pending', 'active');

-- A Clerk user can hold at most one active team seat (v1: one dashboard).
CREATE UNIQUE INDEX IF NOT EXISTS vendor_members_clerk_active_uidx
  ON vendor_members (clerk_user_id)
  WHERE clerk_user_id IS NOT NULL AND status = 'active';

CREATE INDEX IF NOT EXISTS vendor_members_vendor_status_idx
  ON vendor_members (vendor_id, status);

CREATE INDEX IF NOT EXISTS vendor_members_token_hash_idx
  ON vendor_members (invite_token_hash)
  WHERE status = 'pending';

ALTER TABLE vendor_members ENABLE ROW LEVEL SECURITY;

-- App uses service role; policy mirrors owner-or-self for any future user-JWT reads.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'vendor_members' AND policyname = 'vendor_members_own'
  ) THEN
    CREATE POLICY vendor_members_own ON vendor_members
      USING (
        clerk_user_id = current_setting('request.jwt.claims', true)::json->>'sub'
        OR vendor_id IN (
          SELECT id FROM vendors
          WHERE clerk_user_id = current_setting('request.jwt.claims', true)::json->>'sub'
        )
      )
      WITH CHECK (
        vendor_id IN (
          SELECT id FROM vendors
          WHERE clerk_user_id = current_setting('request.jwt.claims', true)::json->>'sub'
        )
      );
  END IF;
END$$;

NOTIFY pgrst, 'reload schema';
