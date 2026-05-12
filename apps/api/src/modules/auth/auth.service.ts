import { createHash } from 'crypto'
import jwt from 'jsonwebtoken'
import type { AppRole, User } from '@prisma/client'
import { prisma } from '../../db/client'
import { env } from '../../lib/env'
import { resolveSiteIdToUuid } from '../../lib/site-resolve'
import {
  supabaseAdminCreateUser,
  supabasePasswordLogin,
} from '../../lib/supabase-auth'
import type { JWTPayload } from '@beritakarya/types'

const ACCESS_SECRET = env.JWT_SECRET
const ACCESS_EXPIRES = env.JWT_ACCESS_EXPIRES
const REFRESH_EXPIRES_DAYS = 7

export function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex')
}

export function validatePassword(password: string): boolean {
  const minLength = 8
  const hasUpperCase = /[A-Z]/.test(password)
  const hasLowerCase = /[a-z]/.test(password)
  const hasNumbers = /\d/.test(password)
  const hasSpecialChar = /[!@#$%^&*]/.test(password)

  return (
    password.length >= minLength &&
    hasUpperCase &&
    hasLowerCase &&
    hasNumbers &&
    hasSpecialChar
  )
}

function mapRegisterRole(role: string): AppRole {
  switch (role) {
    case 'superadmin':
      return 'owner'
    case 'pimred':
      return 'editor'
    case 'journalist':
      return 'author'
    case 'reader':
    default:
      return 'viewer'
  }
}

async function pickMembership(
  userId: string,
  preferredSiteUuid?: string | null
): Promise<{ siteId: string; role: AppRole } | null> {
  const list = await prisma.siteMembership.findMany({
    where: { userId },
  })
  if (!list.length) return null

  const rank: Record<AppRole, number> = {
    owner: 5,
    admin: 4,
    editor: 3,
    author: 2,
    viewer: 1,
  }

  if (preferredSiteUuid) {
    const hit = list.find((m) => m.siteId === preferredSiteUuid)
    if (hit) return hit
  }

  return [...list].sort((a, b) => rank[b.role] - rank[a.role])[0]
}

async function resolveJwtContext(
  userId: string,
  preferredSiteUuid?: string | null
): Promise<{ siteId: string | null; role: AppRole }> {
  const membership = await pickMembership(userId, preferredSiteUuid)
  if (!membership) {
    return { siteId: null, role: 'viewer' }
  }
  return { siteId: membership.siteId, role: membership.role }
}

async function generateTokenPair(user: User, ctx: { siteId: string | null; role: AppRole }) {
  const payload: Omit<JWTPayload, 'iat' | 'exp'> = {
    userId: user.id,
    role: ctx.role,
    siteId: ctx.siteId,
  }
  const accessToken = jwt.sign(payload, ACCESS_SECRET, {
    expiresIn: ACCESS_EXPIRES,
  } as jwt.SignOptions)

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + REFRESH_EXPIRES_DAYS)

  const { randomUUID } = await import('crypto')
  const refreshRaw = randomUUID()
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashRefreshToken(refreshRaw),
      userId: user.id,
      expiresAt,
    },
  })

  return {
    accessToken,
    refreshToken: refreshRaw,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: ctx.role,
      siteId: ctx.siteId,
    },
  }
}

export async function loginUser(email: string, password: string) {
  const { user: supaUser } = await supabasePasswordLogin(email, password)

  let user = await prisma.user.findUnique({
    where: { authUserId: supaUser.id },
  })

  if (!user) {
    user = await prisma.user.create({
      data: {
        authUserId: supaUser.id,
        email: email.trim().toLowerCase(),
        name: supaUser.email?.split('@')[0] ?? email.split('@')[0],
      },
    })
  }

  const ctx = await resolveJwtContext(user.id)
  return generateTokenPair(user, ctx)
}

export async function registerUser(
  email: string,
  password: string,
  name: string,
  role: string,
  siteKey: string | null
) {
  const normalizedEmail = email.trim().toLowerCase()
  const exists = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  })
  if (exists) throw new Error('Email sudah terdaftar')

  if (!validatePassword(password)) {
    throw new Error(
      'Password harus minimal 8 karakter, mengandung huruf besar, huruf kecil, angka, dan karakter khusus (!@#$%^&*)'
    )
  }

  const supa = await supabaseAdminCreateUser({
    email: normalizedEmail,
    password,
    name,
  })

  const user = await prisma.user.create({
    data: {
      authUserId: supa.id,
      email: normalizedEmail,
      name,
    },
  })

  const siteUuid = siteKey ? await resolveSiteIdToUuid(siteKey) : null
  if (siteKey && !siteUuid) {
    throw new Error('Site tidak ditemukan')
  }

  if (siteUuid) {
    await prisma.siteMembership.create({
      data: {
        siteId: siteUuid,
        userId: user.id,
        role: mapRegisterRole(role),
      },
    })
  }

  const ctx = await resolveJwtContext(user.id, siteUuid)
  return generateTokenPair(user, ctx)
}

export async function refreshAccessToken(refreshToken: string) {
  const tokenHash = hashRefreshToken(refreshToken)

  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash },
  })
  if (
    !record ||
    record.revokedAt ||
    record.expiresAt < new Date()
  ) {
    throw new Error('Refresh token tidak valid atau sudah expired')
  }

  const user = await prisma.user.findUnique({ where: { id: record.userId } })
  if (!user) {
    throw new Error('Refresh token tidak valid atau sudah expired')
  }

  await prisma.refreshToken.deleteMany({ where: { tokenHash } })

  const ctx = await resolveJwtContext(user.id)
  return generateTokenPair(user, ctx)
}

export async function logoutUser(userId: string, refreshToken: string) {
  const tokenHash = hashRefreshToken(refreshToken)
  await prisma.refreshToken.deleteMany({
    where: { userId, tokenHash },
  })
}
