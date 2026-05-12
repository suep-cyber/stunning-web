import { Request, Response, NextFunction } from 'express'
import { prisma } from '../db/client'

import { logger } from '../lib/logger'
import { isUuid, resolveSiteIdToUuid } from '../lib/site-resolve'

// Cache UUID site yang pernah resolve sukses
const validSiteCache = new Set<string>()
let lastCacheUpdate = 0
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

async function refreshCache() {
  try {
    const sites = await prisma.site.findMany({ select: { id: true } })
    sites.forEach((s: { id: string }) => validSiteCache.add(s.id))
    lastCacheUpdate = Date.now()
  } catch (e) {
    logger.error('Failed to refresh site cache', e)
  }
}

export async function siteMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const siteKey =
    (req.query.site as string) ||
    (req.headers['x-site-id'] as string)

  if (!siteKey) {
    return res.status(400).json({
      success: false,
      error: { code: 'SITE_REQUIRED', message: 'Parameter site diperlukan' }
    })
  }

  if (Date.now() - lastCacheUpdate > CACHE_TTL) {
    await refreshCache()
  }

  const resolved = await resolveSiteIdToUuid(siteKey)
  if (!resolved) {
    return res.status(400).json({
      success: false,
      error: { code: 'SITE_UNKNOWN', message: `Site "${siteKey}" tidak dikenal` }
    })
  }

  validSiteCache.add(resolved)

  req.site = resolved
  next()
}

async function requireSiteAccessImpl(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.user) return next()

  if (!['author', 'viewer'].includes(req.user.role)) {
    return next()
  }

  const jwtSite = req.user.siteId
  if (!jwtSite) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'SITE_FORBIDDEN',
        message: 'Akun tidak terikat ke site manapun',
      },
    })
  }

  let jwtResolved = jwtSite
  if (!isUuid(jwtSite)) {
    const u = await resolveSiteIdToUuid(jwtSite)
    if (u) jwtResolved = u
  }

  if (jwtResolved !== req.site) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'SITE_FORBIDDEN',
        message: 'Anda hanya bisa mengakses site Anda sendiri',
      },
    })
  }
  next()
}

export function requireSiteAccess(req: Request, res: Response, next: NextFunction) {
  requireSiteAccessImpl(req, res, next).catch(next)
}