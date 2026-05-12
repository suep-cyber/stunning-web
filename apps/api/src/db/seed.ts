import { PrismaClient } from '@prisma/client'
import { SITE_MAP } from '@beritakarya/config'

const prisma = new PrismaClient()

async function main() {
  for (const cfg of Object.values(SITE_MAP)) {
    await prisma.site.upsert({
      where: { domain: cfg.domain },
      update: { name: cfg.name },
      create: { name: cfg.name, domain: cfg.domain },
    })
  }

  console.log(
    'Seed site selesai. User dibuat lewat Supabase Auth + tautkan ke public."User" + "SiteMembership" (lihat supabase-manual-init.sql).'
  )
}

main().catch(console.error).finally(() => prisma.$disconnect())
