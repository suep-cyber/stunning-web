import type { SiteRole } from '@beritakarya/types'

/** Pemetaan token lama (persisted) → role tenant saat ini */
const LEGACY_TO_SITE: Record<string, SiteRole> = {
  superadmin: 'owner',
  pimred: 'editor',
  journalist: 'author',
  reader: 'viewer',
}

export function normalizeRole(role: string | undefined): SiteRole | undefined {
  if (!role) return undefined
  if (['owner', 'admin', 'editor', 'author', 'viewer'].includes(role)) {
    return role as SiteRole
  }
  return LEGACY_TO_SITE[role]
}

export function hasAnyRole(userRole: string | undefined, allowed: readonly SiteRole[]): boolean {
  const r = normalizeRole(userRole)
  return r ? allowed.includes(r) : false
}

export const ROLES_DASHBOARD: SiteRole[] = ['owner', 'admin', 'editor', 'author']
export const ROLES_EDITORIAL: SiteRole[] = ['owner', 'admin', 'editor']

export function canAccessDashboard(role: string | undefined): boolean {
  return hasAnyRole(role, ROLES_DASHBOARD)
}

export function isEditorial(role: string | undefined): boolean {
  return hasAnyRole(role, ROLES_EDITORIAL)
}

export function roleLabel(role: string | undefined): string {
  const r = normalizeRole(role) ?? role ?? ''
  const labels: Record<string, string> = {
    owner: 'Pemilik portal',
    admin: 'Administrator',
    editor: 'Pimpinan redaksi',
    author: 'Jurnalis',
    viewer: 'Pembaca',
    superadmin: 'Superadmin',
    pimred: 'Pimpinan redaksi',
    journalist: 'Jurnalis',
    reader: 'Pembaca',
  }
  return labels[r] || labels[role || ''] || role || ''
}
