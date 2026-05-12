-- ============================================================
-- Tambahan: NewsletterSubscriber + Notification (production)
-- Jalankan di Supabase SQL Editor SETELAH bootstrap utama.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS "NewsletterSubscriber" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" CITEXT NOT NULL,
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("siteId", "email")
);

CREATE INDEX IF NOT EXISTS "NewsletterSubscriber_siteId_idx" ON "NewsletterSubscriber"("siteId");

CREATE TABLE IF NOT EXISTS "Notification" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "siteId" UUID NOT NULL REFERENCES "Site"("id") ON DELETE CASCADE,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "link" TEXT,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "Notification_userId_siteId_idx" ON "Notification"("userId", "siteId");
CREATE INDEX IF NOT EXISTS "Notification_siteId_idx" ON "Notification"("siteId");

ALTER TABLE "NewsletterSubscriber" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS newsletter_select_member ON "NewsletterSubscriber";
CREATE POLICY newsletter_select_member ON "NewsletterSubscriber"
FOR SELECT TO authenticated
USING (public.is_site_member("siteId"));

DROP POLICY IF EXISTS newsletter_insert_public ON "NewsletterSubscriber";
CREATE POLICY newsletter_insert_public ON "NewsletterSubscriber"
FOR INSERT TO anon
WITH CHECK (
  EXISTS (SELECT 1 FROM "Site" s WHERE s."id" = "NewsletterSubscriber"."siteId")
);

DROP POLICY IF EXISTS newsletter_manage_editor ON "NewsletterSubscriber";
CREATE POLICY newsletter_manage_editor ON "NewsletterSubscriber"
FOR ALL TO authenticated
USING (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]))
WITH CHECK (public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[]));

DROP POLICY IF EXISTS notification_select_self ON "Notification";
CREATE POLICY notification_select_self ON "Notification"
FOR SELECT TO authenticated
USING (
  "userId" = public.current_app_user_id()
  AND public.is_site_member("siteId")
);

DROP POLICY IF EXISTS notification_insert_editor ON "Notification";
CREATE POLICY notification_insert_editor ON "Notification"
FOR INSERT TO authenticated
WITH CHECK (
  public.has_site_role("siteId", ARRAY['owner', 'admin', 'editor']::app_role[])
);

DROP POLICY IF EXISTS notification_update_self ON "Notification";
CREATE POLICY notification_update_self ON "Notification"
FOR UPDATE TO authenticated
USING ("userId" = public.current_app_user_id())
WITH CHECK ("userId" = public.current_app_user_id());

DROP POLICY IF EXISTS notification_delete_self ON "Notification";
CREATE POLICY notification_delete_self ON "Notification"
FOR DELETE TO authenticated
USING ("userId" = public.current_app_user_id());

GRANT SELECT, INSERT ON "NewsletterSubscriber" TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON "NewsletterSubscriber" TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON "Notification" TO authenticated;

COMMIT;
