import { prisma } from '../../db/client'

export async function getTrafficStats(siteId: string, days: number = 7) {
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - days)

  const articles = await prisma.article.findMany({
    where: {
      siteId,
      status: 'published',
      publishedAt: { gte: startDate },
    },
    select: {
      publishedAt: true,
    },
  })

  const dailyData: Record<string, number> = {}

  for (let i = 0; i <= days; i++) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = d.toISOString().split('T')[0]
    dailyData[key] = 0
  }

  articles.forEach((art) => {
    if (art.publishedAt) {
      const key = art.publishedAt.toISOString().split('T')[0]
      if (dailyData[key] !== undefined) {
        dailyData[key] += 1
      }
    }
  })

  return Object.entries(dailyData)
    .map(([date, views]) => ({
      date,
      views,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export async function getTopContent(siteId: string, limit: number = 5) {
  return prisma.article.findMany({
    where: { siteId, status: 'published' },
    orderBy: { publishedAt: 'desc' },
    take: limit,
    select: {
      id: true,
      title: true,
      slug: true,
      category: { select: { name: true } },
    },
  })
}
