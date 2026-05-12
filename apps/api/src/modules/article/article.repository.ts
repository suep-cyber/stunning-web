import { prisma } from '../../db/client'
import type { ArticleStatus, Prisma } from '@prisma/client'

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue
}

export async function findArticlesBySite(
  siteId: string,
  opts: { status?: string; search?: string; category?: string; page?: number; limit?: number } = {}
) {
  const { status, search, category, page = 1, limit = 20 } = opts
  const statusFilter =
    status && ['draft', 'review', 'published', 'archived'].includes(status)
      ? (status as ArticleStatus)
      : undefined

  const where: Prisma.ArticleWhereInput = {
    siteId,
    ...(statusFilter && { status: statusFilter }),
    ...(category && { category: { name: { equals: category, mode: 'insensitive' } } }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { blocks: { path: ['$'], string_contains: search } },
      ],
    }),
  }
  const [items, total] = await Promise.all([
    prisma.article.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        siteId: true,
        authorId: true,
        publishedAt: true,
        createdAt: true,
        category: { select: { name: true } },
        author: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.article.count({ where }),
  ])
  return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
}

export async function findArticleById(id: string, siteId: string) {
  return prisma.article.findFirst({
    where: { id, siteId },
    include: {
      author: { select: { id: true, name: true, email: true } },
      category: { select: { name: true } },
    },
  })
}

export async function findArticleBySlug(slug: string, siteId: string) {
  return prisma.article.findUnique({
    where: { siteId_slug: { siteId, slug } },
    include: {
      author: { select: { id: true, name: true, email: true } },
      category: { select: { name: true } },
    },
  })
}

export async function findPublishedArticleBySlug(slug: string, siteId: string) {
  return prisma.article.findFirst({
    where: { siteId, slug, status: 'published' },
    include: {
      author: { select: { id: true, name: true, email: true } },
      category: { select: { name: true } },
    },
  })
}

export async function createArticle(data: {
  title: string
  slug: string
  siteId: string
  authorId: string
  categoryId?: string | null
  tags?: unknown
  blocks?: unknown[]
}) {
  return prisma.article.create({
    data: {
      title: data.title,
      slug: data.slug,
      siteId: data.siteId,
      authorId: data.authorId,
      categoryId: data.categoryId ?? undefined,
      tags: asJson(data.tags ?? []),
      blocks: asJson(data.blocks ?? []),
    },
  })
}

export async function updateArticle(
  id: string,
  siteId: string,
  data: Prisma.ArticleUpdateInput
) {
  const existing = await prisma.article.findFirst({
    where: { id, siteId },
    select: { id: true },
  })
  if (!existing) return null
  return prisma.article.update({
    where: { id },
    data,
  })
}

export async function deleteArticle(id: string) {
  return prisma.article.delete({ where: { id } })
}

export async function slugExists(slug: string, siteId: string, excludeId?: string) {
  const article = await prisma.article.findFirst({
    where: { slug, siteId, ...(excludeId && { id: { not: excludeId } }) },
  })
  return !!article
}

/** Versi artikel dinonaktifkan di skema production — kembalikan kosong untuk kompatibilitas API */
export async function findVersions(_articleId: string) {
  return [] as { id: string; title: string; version: number; createdAt: Date; authorId: string }[]
}

export async function findVersionById(_id: string) {
  return null
}

export async function getNextVersionNumber(_articleId: string) {
  return 1
}

export async function createVersion(_data: {
  articleId: string
  title: string
  blocks: unknown[]
  version: number
  authorId: string
}) {
  return null
}
