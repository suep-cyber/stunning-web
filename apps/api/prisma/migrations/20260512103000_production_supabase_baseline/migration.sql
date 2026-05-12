-- Production Supabase baseline migration
-- ------------------------------------------------------------
-- Tujuan:
-- 1) Menandai baseline migration Prisma untuk skema production.
-- 2) Menghindari drift ketika `prisma migrate deploy` dijalankan di CI/CD.
--
-- Catatan penting:
-- - DDL utama dijalankan manual melalui:
--   apps/api/prisma/supabase-manual-init.sql
-- - Migration ini sengaja no-op agar aman untuk environment
--   yang sudah bootstrap via Supabase SQL Editor.
-- ------------------------------------------------------------

DO $$
BEGIN
  RAISE NOTICE 'Baseline migration applied. Ensure supabase-manual-init.sql already executed.';
END $$;
