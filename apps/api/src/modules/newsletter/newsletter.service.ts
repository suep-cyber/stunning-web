import { prisma } from '../../db/client'

export async function subscribe(email: string, siteId: string) {
  const normalized = email.trim().toLowerCase()
  return prisma.newsletterSubscriber.upsert({
    where: {
      siteId_email: { siteId, email: normalized },
    },
    update: { isActive: true },
    create: {
      email: normalized,
      siteId,
    },
  })
}

export async function getSubscribers(siteId: string) {
  return prisma.newsletterSubscriber.findMany({
    where: { siteId, isActive: true },
    orderBy: { createdAt: 'desc' },
  })
}
