import { prisma } from '../../db/client'

export async function getTeamStats(siteId: string) {
  const users = await prisma.user.findMany({
    where: {
      memberships: {
        some: { siteId, role: 'author' },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      _count: {
        select: {
          articles: { where: { siteId, status: 'published' } },
        },
      },
    },
  })

  return users
    .map((u) => ({
      ...u,
      publishedCount: u._count.articles,
      totalViews: 0,
      avgWords: 0,
      isOnline: false,
    }))
    .sort((a, b) => b.publishedCount - a.publishedCount)
}
