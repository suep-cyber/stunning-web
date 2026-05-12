import type { Prisma } from '@prisma/client'
import { prisma } from '../../db/client'

export async function createAuditLog(data: {
  actorUserId: string
  siteId: string
  eventType: string
  entityType: string
  entityId: string
  metadata?: Record<string, unknown>
}) {
  return prisma.auditLog.create({
    data: {
      actorUserId: data.actorUserId,
      siteId: data.siteId,
      eventType: data.eventType,
      entityType: data.entityType,
      entityId: data.entityId,
      metadata: (data.metadata ?? {}) as Prisma.InputJsonValue,
    },
  })
}

export async function findAuditLogs(
  siteId: string,
  opts: {
    action?: string
    entityType?: string
    userId?: string
    page?: number
    limit?: number
  } = {}
) {
  const { action, entityType, userId, page = 1, limit = 30 } = opts

  const where = {
    siteId,
    ...(action && {
      eventType: { contains: action, mode: 'insensitive' as const },
    }),
    ...(entityType && { entityType }),
    ...(userId && { actorUserId: userId }),
  }

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ])

  const userIds = [...new Set(items.map((i) => i.actorUserId).filter(Boolean) as string[])]
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, email: true },
  })
  const userMap = Object.fromEntries(users.map((u) => [u.id, u]))

  const enriched = items.map((log) => ({
    ...log,
    user:
      log.actorUserId && userMap[log.actorUserId]
        ? userMap[log.actorUserId]
        : {
            id: log.actorUserId,
            name: 'Pengguna',
            email: '',
          },
  }))

  return { items: enriched, total, page, limit, totalPages: Math.ceil(total / limit) }
}

export async function getAuditStats(siteId: string) {
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [total, last7d, byAction] = await Promise.all([
    prisma.auditLog.count({ where: { siteId } }),
    prisma.auditLog.count({ where: { siteId, createdAt: { gte: since7d } } }),
    prisma.auditLog.groupBy({
      by: ['eventType'],
      where: { siteId },
      _count: { eventType: true },
      orderBy: { _count: { eventType: 'desc' } },
      take: 10,
    }),
  ])

  return {
    total,
    last7d,
    byAction: byAction.map((a) => ({
      action: a.eventType,
      count: a._count.eventType,
    })),
  }
}
