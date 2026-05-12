/** Role per tenant (matches Postgres enum app_role / Prisma AppRole) */
export type SiteRole = 'owner' | 'admin' | 'editor' | 'author' | 'viewer'

/** Legacy alias untuk kompatibilitas UI / dokumen */
export type UserRole = SiteRole | 'reader' | 'journalist' | 'pimred' | 'superadmin'

export interface User {
  id: string
  email: string
  name: string
  role: SiteRole
  siteId: string | null
  createdAt: Date
  updatedAt: Date
}

export interface AuthUser {
  id: string
  email: string
  name: string
  role: SiteRole
  siteId: string | null
}

export interface JWTPayload {
  userId: string
  role: SiteRole
  siteId: string | null
  iat: number
  exp: number
}