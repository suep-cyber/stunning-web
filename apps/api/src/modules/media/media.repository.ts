import { prisma } from '../../db/client'
import type { Prisma } from '@prisma/client'

export async function createMedia(data: {
  url: string
  thumbUrl?: string | null
  width?: number | null
  height?: number | null
  originalFormat?: string | null
  size?: bigint | number | null
  userId: string
  siteId?: string | null
}) {
  return prisma.media.create({
    data: {
      url: data.url,
      thumbUrl: data.thumbUrl ?? null,
      width: data.width ?? null,
      height: data.height ?? null,
      originalFormat: data.originalFormat ?? null,
      size: data.size != null ? BigInt(data.size) : null,
      userId: data.userId,
      siteId: data.siteId ?? null,
    },
  })
}

export async function findMediaById(id: string) {
  return prisma.media.findUnique({ where: { id } })
}

export async function findMediaBySite(siteId: string, page: number = 1, limit: number = 30) {
  const [items, total] = await Promise.all([
    prisma.media.findMany({
      where: { siteId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.media.count({ where: { siteId } }),
  ])

  return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
}

export async function updateMedia(id: string, data: Prisma.MediaUpdateInput) {
  return prisma.media.update({
    where: { id },
    data,
  })
}

export async function deleteMedia(id: string) {
  return prisma.media.delete({ where: { id } })
}
