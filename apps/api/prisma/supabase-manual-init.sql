-- ============================================================
-- BERITAKARYA - Production DB Bootstrap (Supabase PostgreSQL)
-- ============================================================
-- Target:
-- - Supabase Auth native (auth.users)
-- - Multi-tenant per Site
-- - Row Level Security ketat
-- - Index/constraint siap skala produksi
-- - Aman di-run manual via Supabase SQL Editor
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

-- ============================================================
-- ENUMS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE app_role AS ENUM ('owner', 'admin', 'editor', 'author', 'viewer');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'article_status') THEN
    CREATE TYPE article_status AS ENUM ('draft', 'review', 'published', 'archived');
  END IF;
END $$;

-- ============================================================
-- CORE TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS "Site" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "domain" CITEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "site_domain_format_chk" CHECK (position('.' in "domain") > 1)
);

CREATE TABLE IF NOT EXISTS "User" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "authUserId" UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  "email" CITEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "avatarUrl" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "SiteMembership" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "role" app_role NOT NULL DEFAULT 'viewer',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("siteId", "userId")
);

CREATE TABLE IF NOT EXISTS "Category" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("siteId", "slug")
);

CREATE TABLE IF NOT EXISTS "Article" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "categoryId" UUID REFERENCES "Category"("id") ON DELETE SET NULL,
  "authorId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "blocks" JSONB NOT NULL DEFAULT '[]',
  "tags" JSONB NOT NULL DEFAULT '[]',
  "status" article_status NOT NULL DEFAULT 'draft',
  "metaTitle" TEXT,
  "metaDescription" TEXT,
  "publishedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("siteId", "slug")
);

CREATE TABLE IF NOT EXISTS "Advertisement" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "slot" TEXT NOT NULL,
  "code" TEXT,
  "imageUrl" TEXT,
  "linkUrl" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("siteId", "slot")
);

CREATE TABLE IF NOT EXISTS "Media" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID REFERENCES "Site"("id") ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "url" TEXT NOT NULL,
  "thumbUrl" TEXT,
  "width" INTEGER,
  "height" INTEGER,
  "originalFormat" TEXT,
  "size" BIGINT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "RefreshToken" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "AIUsage" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "action" TEXT NOT NULL,
  "inputLength" INTEGER NOT NULL CHECK ("inputLength" >= 0),
  "outputLength" INTEGER NOT NULL CHECK ("outputLength" >= 0),
  "latencyMs" INTEGER NOT NULL CHECK ("latencyMs" >= 0),
  "success" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "siteId" UUID REFERENCES "Site"("id") ON DELETE SET NULL,
  "actorUserId" UUID REFERENCES "User"("id") ON DELETE SET NULL,
  "eventType" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" UUID,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE UNIQUE INDEX IF NOT EXISTS "Site_domain_key" ON "Site"("domain");
CREATE INDEX IF NOT EXISTS "Site_isActive_idx" ON "Site"("isActive");

CREATE INDEX IF NOT EXISTS "User_authUserId_idx" ON "User"("authUserId");
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");

CREATE INDEX IF NOT EXISTS "SiteMembership_siteId_role_idx" ON "SiteMembership"("siteId", "role");
CREATE INDEX IF NOT EXISTS "SiteMembership_userId_idx" ON "SiteMembership"("userId");

CREATE INDEX IF NOT EXISTS "Category_siteId_idx" ON "Category"("siteId");

CREATE INDEX IF NOT EXISTS "Article_siteId_status_idx" ON "Article"("siteId", "status");
CREATE INDEX IF NOT EXISTS "Article_authorId_idx" ON "Article"("authorId");
CREATE INDEX IF NOT EXISTS "Article_categoryId_idx" ON "Article"("categoryId");
CREATE INDEX IF NOT EXISTS "Article_publishedAt_idx" ON "Article"("publishedAt");
CREATE INDEX IF NOT EXISTS "Article_tags_gin_idx" ON "Article" USING GIN ("tags");
CREATE INDEX IF NOT EXISTS "Article_blocks_gin_idx" ON "Article" USING GIN ("blocks");

CREATE INDEX IF NOT EXISTS "Advertisement_siteId_idx" ON "Advertisement"("siteId");
CREATE INDEX IF NOT EXISTS "Media_siteId_idx" ON "Media"("siteId");
CREATE INDEX IF NOT EXISTS "Media_userId_idx" ON "Media"("userId");

CREATE INDEX IF NOT EXISTS "RefreshToken_userId_expires_idx" ON "RefreshToken"("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS "AIUsage_siteId_createdAt_idx" ON "AIUsage"("siteId", "createdAt");
CREATE INDEX IF NOT EXISTS "AIUsage_userId_action_idx" ON "AIUsage"("userId", "action");
CREATE INDEX IF NOT EXISTS "AuditLog_siteId_createdAt_idx" ON "AuditLog"("siteId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_actorUserId_idx" ON "AuditLog"("actorUserId");

-- ============================================================
-- TRIGGERS (updatedAt otomatis)
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_current_timestamp_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW."updatedAt" = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_updated_at ON "Site";
CREATE TRIGGER trg_site_updated_at
BEFORE UPDATE ON "Site"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_user_updated_at ON "User";
CREATE TRIGGER trg_user_updated_at
BEFORE UPDATE ON "User"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_site_membership_updated_at ON "SiteMembership";
CREATE TRIGGER trg_site_membership_updated_at
BEFORE UPDATE ON "SiteMembership"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_category_updated_at ON "Category";
CREATE TRIGGER trg_category_updated_at
BEFORE UPDATE ON "Category"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_article_updated_at ON "Article";
CREATE TRIGGER trg_article_updated_at
BEFORE UPDATE ON "Article"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_advertisement_updated_at ON "Advertisement";
CREATE TRIGGER trg_advertisement_updated_at
BEFORE UPDATE ON "Advertisement"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

DROP TRIGGER IF EXISTS trg_media_updated_at ON "Media";
CREATE TRIGGER trg_media_updated_at
BEFORE UPDATE ON "Media"
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- ============================================================
-- RLS HELPER FUNCTIONS
-- ============================================================

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u."id"
  FROM public."User" u
  WHERE u."authUserId" = auth.uid()
    AND u."isActive" = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_site_member(site_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."SiteMembership" sm
    JOIN public."User" u ON u."id" = sm."userId"
    WHERE sm."siteId" = site_id
      AND u."authUserId" = auth.uid()
      AND u."isActive" = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_site_role(site_id UUID, allowed_roles app_role[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."SiteMembership" sm
    JOIN public."User" u ON u."id" = sm."userId"
    WHERE sm."siteId" = site_id
      AND sm."role" = ANY(allowed_roles)
      AND u."authUserId" = auth.uid()
      AND u."isActive" = true
  );
$$;

REVOKE ALL ON FUNCTION public.current_app_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_site_member(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_site_role(UUID, app_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_site_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_site_role(UUID, app_role[]) TO authenticated;

-- ============================================================
-- ENABLE RLS
-- ============================================================

ALTER TABLE "Site" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SiteMembership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Article" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Advertisement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Media" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RefreshToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AIUsage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- Site
DROP POLICY IF EXISTS site_select_member ON "Site";
CREATE POLICY site_select_member ON "Site"
FOR SELECT TO authenticated
USING (public.is_site_member("id"));

DROP POLICY IF EXISTS site_update_admin ON "Site";
CREATE POLICY site_update_admin ON "Site"
FOR UPDATE TO authenticated
USING (public.has_site_role("id", ARRAY['owner', 'admin']::app_role[]))
WITH CHECK (public.has_site_role("id", ARRAY['owner', 'admin']::app_role[]));

-- User (profile)
DROP POLICY IF EXISTS user_select_self_or_site_member ON "User";
CREATE POLICY user_select_self_or_site_member ON "User"
FOR SELECT TO authenticated
USING (
  "authUserId" = auth.uid()
  OR EXISTS (
    SELECT 1
    FROM "SiteMembership" sm_me
    JOIN "SiteMembership" sm_target ON sm_target."siteId" = sm_me."siteId"
    WHERE sm_me."userId" = public.current_app_user_id()
      AND sm_target."userId" = "User"."id"
  )
);

DROP POLICY IF EXISTS user_update_self ON "User";
CREATE POLICY user_update_self ON "User"
FOR UPDATE TO authenticated
USING ("authUserId" = auth.uid())
WITH CHECK ("authUserId" = auth.uid());

-- SiteMembership
DROP POLICY IF EXISTS site_membership_select_member ON "SiteMembership";
CREATE POLICY site_membership_select_member ON "SiteMembership"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS site_membership_manage_admin ON "SiteMembership";
CREATE POLICY site_membership_manage_admin ON "SiteMembership"
FOR ALL TO authenticated
USING (public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[]))
WITH CHECK (public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[]));

-- Category
DROP POLICY IF EXISTS category_select_member ON "Category";
CREATE POLICY category_select_member ON "Category"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS category_write_editor ON "Category";
CREATE POLICY category_write_editor ON "Category"
FOR ALL TO authenticated
USING (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]))
WITH CHECK (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]));

-- Article
DROP POLICY IF EXISTS article_select_member ON "Article";
CREATE POLICY article_select_member ON "Article"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS article_insert_author ON "Article";
CREATE POLICY article_insert_author ON "Article"
FOR INSERT TO authenticated
WITH CHECK (
  public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor', 'author']::app_role[])
  AND "authorId" = public.current_app_user_id()
);

DROP POLICY IF EXISTS article_update_author_or_editor ON "Article";
CREATE POLICY article_update_author_or_editor ON "Article"
FOR UPDATE TO authenticated
USING (
  public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[])
  OR "authorId" = public.current_app_user_id()
)
WITH CHECK (
  public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[])
  OR "authorId" = public.current_app_user_id()
);

DROP POLICY IF EXISTS article_delete_editor ON "Article";
CREATE POLICY article_delete_editor ON "Article"
FOR DELETE TO authenticated
USING (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]));

-- Advertisement
DROP POLICY IF EXISTS advertisement_select_member ON "Advertisement";
CREATE POLICY advertisement_select_member ON "Advertisement"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS advertisement_write_admin_editor ON "Advertisement";
CREATE POLICY advertisement_write_admin_editor ON "Advertisement"
FOR ALL TO authenticated
USING (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]))
WITH CHECK (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]));

-- Media
DROP POLICY IF EXISTS media_select_member ON "Media";
CREATE POLICY media_select_member ON "Media"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS media_insert_member ON "Media";
CREATE POLICY media_insert_member ON "Media"
FOR INSERT TO authenticated
WITH CHECK (
  public.is_site_member("siteId")
  AND "userId" = public.current_app_user_id()
);

DROP POLICY IF EXISTS media_update_owner_admin ON "Media";
CREATE POLICY media_update_owner_admin ON "Media"
FOR UPDATE TO authenticated
USING (
  "userId" = public.current_app_user_id()
  OR public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[])
)
WITH CHECK (
  "userId" = public.current_app_user_id()
  OR public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[])
);

DROP POLICY IF EXISTS media_delete_owner_admin ON "Media";
CREATE POLICY media_delete_owner_admin ON "Media"
FOR DELETE TO authenticated
USING (
  "userId" = public.current_app_user_id()
  OR public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[])
);

-- RefreshToken
DROP POLICY IF EXISTS refresh_token_select_self ON "RefreshToken";
CREATE POLICY refresh_token_select_self ON "RefreshToken"
FOR SELECT TO authenticated
USING ("userId" = public.current_app_user_id());

DROP POLICY IF EXISTS refresh_token_write_self ON "RefreshToken";
CREATE POLICY refresh_token_write_self ON "RefreshToken"
FOR ALL TO authenticated
USING ("userId" = public.current_app_user_id())
WITH CHECK ("userId" = public.current_app_user_id());

-- AIUsage
DROP POLICY IF EXISTS ai_usage_select_member ON "AIUsage";
CREATE POLICY ai_usage_select_member ON "AIUsage"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS ai_usage_insert_member ON "AIUsage";
CREATE POLICY ai_usage_insert_member ON "AIUsage"
FOR INSERT TO authenticated
WITH CHECK (
  public.is_site_member("siteId")
  AND "userId" = public.current_app_user_id()
);

-- AuditLog
DROP POLICY IF EXISTS audit_log_select_admin ON "AuditLog";
CREATE POLICY audit_log_select_admin ON "AuditLog"
FOR SELECT TO authenticated
USING (
  "siteId" IS NULL
  OR public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[])
);

DROP POLICY IF EXISTS audit_log_insert_system_or_admin ON "AuditLog";
CREATE POLICY audit_log_insert_system_or_admin ON "AuditLog"
FOR INSERT TO authenticated
WITH CHECK (
  (
    "siteId" IS NOT NULL
    AND public.has_site_role("siteId", ARRAY['owner', 'admin']::app_role[])
  )
  OR "actorUserId" = public.current_app_user_id()
);

-- ============================================================
-- GRANTS
-- ============================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON "Site" TO authenticated;
GRANT SELECT, INSERT, UPDATE ON "User" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "SiteMembership" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Category" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Article" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Advertisement" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Media" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "RefreshToken" TO authenticated;
GRANT SELECT, INSERT ON "AIUsage" TO authenticated;
GRANT SELECT, INSERT ON "AuditLog" TO authenticated;

-- ============================================================
-- SEED MINIMUM
-- ============================================================
-- 1) Buat Site default
INSERT INTO "Site" ("name", "domain")
VALUES ('BeritaKarya Production', 'beritakarya.com')
ON CONFLICT ("domain") DO NOTHING;

COMMIT;

-- ============================================================
-- POST-BOOTSTRAP (jalankan setelah user pertama signup)
-- ============================================================
-- Ganti email sesuai akun Supabase Auth pertama Anda:
--
-- INSERT INTO "User" ("authUserId", "email", "name")
-- SELECT au.id, au.email, 'Owner Utama'
-- FROM auth.users au
-- WHERE au.email = 'owner@beritakarya.com'
-- ON CONFLICT ("authUserId") DO NOTHING;
--
-- INSERT INTO "SiteMembership" ("siteId", "userId", "role")
-- SELECT s."id", u."id", 'owner'::app_role
-- FROM "Site" s
-- JOIN "User" u ON u."email" = 'owner@beritakarya.com'
-- WHERE s."domain" = 'beritakarya.com'
-- ON CONFLICT ("siteId", "userId") DO NOTHING;
-- ============================================================
