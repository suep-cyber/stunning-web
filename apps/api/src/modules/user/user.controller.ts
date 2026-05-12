import { Router, Request, Response } from 'express'
import { z } from 'zod'
import type { AppRole } from '@prisma/client'
import { prisma } from '../../db/client'
import { requireAuth, requireRole } from '../../middleware/auth.middleware'
import { siteMiddleware } from '../../middleware/site.middleware'
import { asyncHandler } from '../../utils/asyncHandler'
import * as repo from './user.repository'
import { resolveSiteIdToUuid } from '../../lib/site-resolve'
import { supabaseAdminCreateUser } from '../../lib/supabase-auth'
import { validatePassword } from '../auth/auth.service'

export const userRouter: Router = Router()

function mapInviteRole(role: string): AppRole {
  switch (role) {
    case 'superadmin':
      return 'owner'
    case 'pimred':
      return 'editor'
    case 'journalist':
      return 'author'
    case 'reader':
      return 'viewer'
    default:
      return role as AppRole
  }
}

userRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        memberships: {
          select: { siteId: true, role: true },
        },
      },
    })
    if (!user) return res.status(404).json({ success: false, error: { message: 'User tidak ditemukan' } })
    res.json({ success: true, data: user })
  })
)

userRouter.get(
  '/',
  requireAuth,
  requireRole('superadmin', 'pimred'),
  siteMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 30

    const siteId = req.site!

    const where = {
      memberships: {
        some: { siteId },
      },
    }

    const select = {
      id: true,
      email: true,
      name: true,
      createdAt: true,
      memberships: {
        where: { siteId },
        select: { role: true },
      },
    }

    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.user.count({ where }),
    ])

    const items = rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      createdAt: u.createdAt,
      role: u.memberships[0]?.role ?? null,
      siteId,
    }))

    const result = { items, total, page, limit, totalPages: Math.ceil(total / limit) }
    res.json({ success: true, data: result })
  })
)

userRouter.get(
  '/stats',
  requireAuth,
  requireRole('superadmin', 'pimred'),
  siteMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const stats = await repo.getTeamStats(req.site!)
    res.json({ success: true, data: stats })
  })
)

userRouter.post(
  '/',
  requireAuth,
  requireRole('superadmin', 'pimred'),
  siteMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(8),
      name: z.string().min(2),
      role: z.enum(['reader', 'journalist', 'pimred', 'superadmin', 'viewer', 'author', 'editor', 'admin', 'owner']),
      siteId: z.string().nullable().optional(),
    })
    const input = schema.parse(req.body)

    const targetRole = mapInviteRole(input.role)

    if (req.user!.role === 'editor') {
      if (!['viewer', 'author'].includes(targetRole)) {
        return res.status(403).json({
          success: false,
          error: { message: 'Editor hanya boleh menambahkan viewer atau author' },
        })
      }
    }

    let membershipSiteId = req.site!
    if (['owner', 'admin'].includes(req.user!.role) && input.siteId) {
      const resolved = await resolveSiteIdToUuid(input.siteId)
      if (!resolved) {
        return res.status(400).json({ success: false, error: { message: 'Site tidak ditemukan' } })
      }
      membershipSiteId = resolved
    }

    if (!['owner', 'admin'].includes(req.user!.role) && input.siteId) {
      return res.status(403).json({
        success: false,
        error: { message: 'Hanya owner/admin yang boleh menyetel siteId eksplisit' },
      })
    }

    if (!validatePassword(input.password)) {
      return res.status(400).json({
        success: false,
        error: {
          message:
            'Password harus minimal 8 karakter, huruf besar/kecil, angka, dan karakter khusus (!@#$%^&*)',
        },
      })
    }

    const normalizedEmail = input.email.trim().toLowerCase()
    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } })
    if (exists) {
      return res.status(409).json({ success: false, error: { message: 'Email sudah terdaftar' } })
    }

    const supa = await supabaseAdminCreateUser({
      email: normalizedEmail,
      password: input.password,
      name: input.name,
    })

    const user = await prisma.user.create({
      data: {
        authUserId: supa.id,
        email: normalizedEmail,
        name: input.name,
      },
    })

    await prisma.siteMembership.create({
      data: {
        siteId: membershipSiteId,
        userId: user.id,
        role: targetRole,
      },
    })

    res.status(201).json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: targetRole,
        siteId: membershipSiteId,
      },
    })
  })
)

userRouter.put(
  '/:id/role',
  requireAuth,
  requireRole('superadmin', 'pimred'),
  siteMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params
    const schema = z.object({
      role: z.enum(['reader', 'journalist', 'pimred', 'superadmin', 'viewer', 'author', 'editor', 'admin', 'owner']),
    })
    const { role } = schema.parse(req.body)
    const targetRole = mapInviteRole(role)

    if (req.user!.role === 'editor') {
      if (!['viewer', 'author'].includes(targetRole)) {
        return res.status(403).json({
          success: false,
          error: { message: 'Editor hanya boleh mengatur viewer atau author' },
        })
      }
    }

    const siteId = req.site!
    await prisma.siteMembership.updateMany({
      where: { userId: id, siteId },
      data: { role: targetRole },
    })

    const updated = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        memberships: { where: { siteId }, select: { role: true, siteId: true } },
      },
    })

    res.json({
      success: true,
      data: {
        id: updated?.id,
        email: updated?.email,
        name: updated?.name,
        role: updated?.memberships[0]?.role ?? targetRole,
        siteId,
      },
    })
  })
)
