import { SITE_MAP } from '@beritakarya/config'
import { prisma } from '../db/client'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}

/** Resolve header/query site key (UUID or legacy slug like pusat) to Site.id UUID */
export async function resolveSiteIdToUuid(siteKey: string): Promise<string | null> {
  if (isUuid(siteKey)) {
    const row = await prisma.site.findUnique({
      where: { id: siteKey },
      select: { id: true },
    })
    return row?.id ?? null
  }

  const cfg = SITE_MAP[siteKey]
  if (!cfg) return null

  let row = await prisma.site.findFirst({
    where: { domain: cfg.domain },
    select: { id: true },
  })
  if (!row) {
    const created = await prisma.site.create({
      data: { name: cfg.name, domain: cfg.domain },
      select: { id: true },
    })
    row = created
  }
  return row.id
}
