import type { ArticleStatus } from '@prisma/client'
import * as repo from './article.repository'
import { createAuditLog } from '../audit/audit.repository'
import { generateSlug } from '@beritakarya/utils'
import type { JWTPayload } from '@beritakarya/types'
import { sendNotification } from '../notification/notification.controller'
import { prisma } from '../../db/client'

function canManageEditorial(role: string) {
  return ['owner', 'admin', 'editor'].includes(role)
}

export async function getArticles(
  siteId: string,
  query: { status?: string; search?: string; category?: string; page?: number; limit?: number }
) {
  return repo.findArticlesBySite(siteId, query)
}

export async function getArticleById(id: string, siteId: string) {
  const article = await repo.findArticleById(id, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })
  return article
}

export async function getArticleBySlug(slug: string, siteId: string) {
  const article = await repo.findArticleBySlug(slug, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })
  return article
}

export async function getPublishedArticleBySlug(slug: string, siteId: string) {
  const article = await repo.findPublishedArticleBySlug(slug, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })
  return article
}

export async function createArticle(
  input: { title: string; blocks?: unknown[]; categoryId?: string | null; tags?: string[] },
  user: JWTPayload,
  siteId: string
) {
  let slug = generateSlug(input.title)
  let counter = 2
  while (await repo.slugExists(slug, siteId)) {
    slug = `${generateSlug(input.title)}-${counter++}`
  }
  const article = await repo.createArticle({
    title: input.title,
    slug,
    siteId,
    authorId: user.userId,
    categoryId: input.categoryId,
    tags: input.tags ?? [],
    blocks: input.blocks ?? [],
  })

  await createAuditLog({
    actorUserId: user.userId,
    siteId,
    eventType: 'article.create',
    entityType: 'article',
    entityId: article.id,
    metadata: { snapshot: article },
  })

  return article
}

export async function updateArticle(
  id: string,
  siteId: string,
  input: Partial<{
    title: string
    blocks: unknown[]
    metaTitle: string
    metaDescription: string
    categoryId: string | null
    tags: string[]
    status: ArticleStatus | string
    publishedAt: Date
  }>,
  user: JWTPayload
) {
  const article = await repo.findArticleById(id, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })

  const editorial = canManageEditorial(user.role)
  const isAuthor = article.authorId === user.userId
  if (!editorial && !isAuthor) {
    throw Object.assign(new Error('Anda tidak punya akses ke artikel ini'), { statusCode: 403 })
  }

  const nextStatus = input.status as ArticleStatus | undefined
  if (
    user.role === 'author' &&
    nextStatus &&
    !['draft', 'review'].includes(nextStatus)
  ) {
    throw Object.assign(
      new Error('Penulis hanya boleh mengatur status draft atau review'),
      { statusCode: 403 }
    )
  }

  let slug = article.slug
  if (input.title && input.title !== article.title) {
    slug = generateSlug(input.title)
    let counter = 2
    while (await repo.slugExists(slug, siteId, id)) {
      slug = `${generateSlug(input.title)}-${counter++}`
    }
  }

  const data: Record<string, unknown> = {}
  if (input.title !== undefined) data.title = input.title
  if (input.blocks !== undefined) data.blocks = input.blocks
  if (input.metaTitle !== undefined) data.metaTitle = input.metaTitle
  if (input.metaDescription !== undefined) data.metaDescription = input.metaDescription
  if (input.categoryId !== undefined) data.categoryId = input.categoryId
  if (input.tags !== undefined) data.tags = input.tags
  if (nextStatus !== undefined) data.status = nextStatus
  if (input.publishedAt !== undefined) data.publishedAt = input.publishedAt
  if (slug !== article.slug) data.slug = slug

  const updated = await repo.updateArticle(id, siteId, data as any)
  if (!updated) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })

  if (nextStatus === 'review') {
    const userData = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { name: true },
    })
    const userName = userData?.name ?? 'User'

    const editors = await prisma.siteMembership.findMany({
      where: {
        siteId,
        role: { in: ['owner', 'admin', 'editor'] },
      },
      select: { userId: true },
    })

    for (const editor of editors) {
      await sendNotification({
        userId: editor.userId,
        siteId,
        type: 'article_submitted',
        title: 'Artikel masuk antrian review',
        message: `${userName} mengirim "${updated.title}" untuk ditinjau.`,
        link: `/dashboard/review`,
      })
    }
  }

  await createAuditLog({
    actorUserId: user.userId,
    siteId,
    eventType: 'article.update',
    entityType: 'article',
    entityId: id,
    metadata: { before: article, after: updated },
  })

  return updated
}

export async function publishArticle(id: string, siteId: string, user: JWTPayload) {
  const article = await repo.findArticleById(id, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })

  if (!canManageEditorial(user.role)) {
    throw Object.assign(
      new Error('Hanya owner/admin/editor yang dapat mempublikasi'),
      { statusCode: 403 }
    )
  }

  const updated = await repo.updateArticle(id, siteId, {
    status: 'published',
    publishedAt: new Date(),
  })

  if (!updated) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })

  await sendNotification({
    userId: updated.authorId,
    siteId,
    type: 'article_reviewed',
    title: 'Artikel dipublikasi',
    message: `"${updated.title}" sekarang berstatus published.`,
    link: `/artikel/${updated.slug}`,
  })

  await createAuditLog({
    actorUserId: user.userId,
    siteId,
    eventType: 'article.publish',
    entityType: 'article',
    entityId: id,
    metadata: { before: article, after: updated },
  })

  return updated
}

export async function deleteArticle(id: string, siteId: string, user: JWTPayload) {
  const article = await repo.findArticleById(id, siteId)
  if (!article) throw Object.assign(new Error('Artikel tidak ditemukan'), { statusCode: 404 })

  if (!canManageEditorial(user.role) && article.authorId !== user.userId) {
    throw Object.assign(new Error('Akses ditolak'), { statusCode: 403 })
  }

  await createAuditLog({
    actorUserId: user.userId,
    siteId,
    eventType: 'article.delete',
    entityType: 'article',
    entityId: id,
    metadata: { before: article },
  })

  return repo.deleteArticle(id)
}

export async function getArticleVersions(articleId: string) {
  return repo.findVersions(articleId)
}

export async function saveArticleVersion(
  _articleId: string,
  _authorId: string,
  _siteId: string
) {
  return null
}

export async function restoreArticleVersion(_versionId: string, _siteId: string, _user: JWTPayload) {
  throw Object.assign(new Error('Pulihkan versi tidak didukung di skema ini'), { statusCode: 501 })
}
