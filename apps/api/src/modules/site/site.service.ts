import { SITE_MAP } from '@beritakarya/config'
import { prisma } from '../../db/client'
import { resolveSiteIdToUuid } from '../../lib/site-resolve'

export async function getSiteSettings(siteKeyOrUuid: string) {
  const resolved = await resolveSiteIdToUuid(siteKeyOrUuid)
  if (!resolved) {
    throw new Error(`Site tidak dikenal: ${siteKeyOrUuid}`)
  }

  let site = await prisma.site.findUnique({
    where: { id: resolved },
  })

  if (!site) {
    const legacy =
      SITE_MAP[siteKeyOrUuid] ??
      Object.values(SITE_MAP).find((s) => s.domain.includes(siteKeyOrUuid))

    const domain = legacy?.domain ?? `${siteKeyOrUuid}.beritakarya.co`
    const name = legacy?.name ?? siteKeyOrUuid

    try {
      site = await prisma.site.create({
        data: {
          name,
          domain,
        },
      })
    } catch {
      site = await prisma.site.findFirst({
        where: { domain },
      })
    }
  }

  if (!site) throw new Error('Gagal memuat atau membuat site')
  return site
}

export async function updateSiteSettings(siteId: string, data: Record<string, unknown>) {
  return prisma.site.update({
    where: { id: siteId },
    data: {
      ...(typeof data.name === 'string' && { name: data.name }),
      ...(typeof data.domain === 'string' && { domain: data.domain }),
    },
  })
}
