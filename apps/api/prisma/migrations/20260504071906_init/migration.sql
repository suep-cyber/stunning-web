-- Legacy init migration switched to no-op.
-- Schema bootstrap is handled by:
-- apps/api/prisma/supabase-manual-init.sql

DO $$
BEGIN
  RAISE NOTICE 'Skipping legacy init migration; bootstrap handled manually.';
END $$;
