import { PrismaClient } from '@prisma/client'
import { SITE_MAP } from '@beritakarya/config'

const prisma = new PrismaClient()

async function main() {
  console.log('Starting demo seed (sites + categories only)...')

  const siteIdMap: Record<string, string> = {}

  for (const [key, cfg] of Object.entries(SITE_MAP)) {
    const row = await prisma.site.upsert({
      where: { domain: cfg.domain },
      update: { name: cfg.name },
      create: { name: cfg.name, domain: cfg.domain },
    })
    siteIdMap[key] = row.id
  }

  const PUSAT_ID = siteIdMap['pusat']
  if (!PUSAT_ID) {
    console.warn('Site pusat tidak ditemukan di SITE_MAP')
    return
  }

  const categories = ['Nasional', 'Daerah', 'Politik', 'Ekonomi', 'Teknologi', 'Hukum', 'Saved']
  for (const cat of categories) {
    const slug = cat.toLowerCase().replace(' ', '-')
    await prisma.category.upsert({
      where: { siteId_slug: { siteId: PUSAT_ID, slug } },
      update: {},
      create: { name: cat, slug, siteId: PUSAT_ID },
    })
  }

  console.log(
    'Demo seed selesai (kategori). Untuk artikel demo, set user author lalu jalankan skrip terpisah atau API.'
  )
}

main().catch(console.error).finally(() => prisma.$disconnect())
