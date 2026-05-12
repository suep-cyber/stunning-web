import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/site-resolve', () => ({
  resolveSiteIdToUuid: vi.fn(() => Promise.resolve('resolved-uuid')),
  isUuid: vi.fn((s: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  ),
}))

vi.mock('../../lib/supabase-auth', () => ({
  supabasePasswordLogin: vi.fn(),
  supabaseAdminCreateUser: vi.fn(),
}))

vi.mock('../../db/client', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
    siteMembership: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}))

import { prisma } from '../../db/client'
import {
  hashRefreshToken,
  loginUser,
  registerUser,
  refreshAccessToken,
  logoutUser,
} from './auth.service'
import {
  supabasePasswordLogin,
  supabaseAdminCreateUser,
} from '../../lib/supabase-auth'

const mockUser = (overrides = {}) => ({
  id: 'u-1',
  authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'test@bandung.com',
  name: 'Test User',
  isActive: true,
  avatarUrl: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

describe('loginUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('berhasil dengan kredensial valid', async () => {
    vi.mocked(supabasePasswordLogin).mockResolvedValue({
      user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    })
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser() as any)
    vi.mocked(prisma.siteMembership.findMany).mockResolvedValue([
      { siteId: 'site-uuid', role: 'author', userId: 'u-1', id: 'm1', createdAt: new Date(), updatedAt: new Date() },
    ] as any)
    vi.mocked(prisma.refreshToken.create).mockResolvedValue({} as any)

    const result = await loginUser('test@bandung.com', 'password123')
    expect(result.accessToken).toBeDefined()
    expect(result.refreshToken).toBeDefined()
    expect(result.user.email).toBe('test@bandung.com')
    expect(result.user).not.toHaveProperty('passwordHash')
  })

  it('gagal jika membership kosong masih dapat token viewer', async () => {
    vi.mocked(supabasePasswordLogin).mockResolvedValue({
      user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    })
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser() as any)
    vi.mocked(prisma.siteMembership.findMany).mockResolvedValue([])
    vi.mocked(prisma.refreshToken.create).mockResolvedValue({} as any)

    const result = await loginUser('test@bandung.com', 'password123')
    expect(result.user.role).toBe('viewer')
    expect(result.user.siteId).toBeNull()
  })
})

describe('registerUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('gagal jika email sudah terdaftar', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser() as any)
    await expect(
      registerUser('test@bandung.com', 'Pass123!', 'User', 'journalist', 'bandung')
    ).rejects.toThrow('Email sudah terdaftar')
  })

  it('berhasil register user baru dengan membership', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null)
    vi.mocked(supabaseAdminCreateUser).mockResolvedValue({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })
    vi.mocked(prisma.user.create).mockResolvedValue(mockUser({ authUserId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }) as any)
    vi.mocked(prisma.siteMembership.create).mockResolvedValue({} as any)
    vi.mocked(prisma.siteMembership.findMany).mockResolvedValue([
      { siteId: 'resolved-uuid', role: 'author', userId: 'u-1', id: 'm1', createdAt: new Date(), updatedAt: new Date() },
    ] as any)
    vi.mocked(prisma.refreshToken.create).mockResolvedValue({} as any)

    const result = await registerUser('baru@bandung.com', 'Pass123!', 'Baru', 'journalist', 'bandung')
    expect(result.accessToken).toBeDefined()
    expect(prisma.siteMembership.create).toHaveBeenCalled()
  })
})

describe('refreshAccessToken', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('gagal jika token tidak ada di DB', async () => {
    vi.mocked(prisma.refreshToken.findUnique).mockResolvedValue(null)
    await expect(refreshAccessToken('invalid-token')).rejects.toThrow(
      'Refresh token tidak valid atau sudah expired'
    )
  })

  it('gagal jika token sudah expired', async () => {
    vi.mocked(prisma.refreshToken.findUnique).mockResolvedValue({
      id: 'rt1',
      tokenHash: hashRefreshToken('old'),
      userId: 'u-1',
      expiresAt: new Date(Date.now() - 1000),
      revokedAt: null,
      createdAt: new Date(),
    } as any)
    await expect(refreshAccessToken('old')).rejects.toThrow(
      'Refresh token tidak valid atau sudah expired'
    )
  })
})

describe('logoutUser', () => {
  it('menghapus refresh token dari DB', async () => {
    vi.mocked(prisma.refreshToken.deleteMany).mockResolvedValue({ count: 1 })
    await logoutUser('u-1', 'some-refresh-token')
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u-1', tokenHash: hashRefreshToken('some-refresh-token') },
    })
  })
})
