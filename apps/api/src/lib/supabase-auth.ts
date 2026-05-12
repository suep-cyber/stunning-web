import { env } from './env'

export function assertSupabaseConfigured(): void {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error(
      'Supabase Auth belum dikonfigurasi: set SUPABASE_URL dan SUPABASE_ANON_KEY'
    )
  }
}

export function assertSupabaseAdminConfigured(): void {
  assertSupabaseConfigured()
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'Operasi admin memerlukan SUPABASE_SERVICE_ROLE_KEY'
    )
  }
}

export async function supabasePasswordLogin(email: string, password: string) {
  assertSupabaseConfigured()
  const url = `${env.SUPABASE_URL!.replace(/\/$/, '')}/auth/v1/token?grant_type=password`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  })
  const json = (await res.json()) as Record<string, unknown>
  if (!res.ok) {
    throw new Error('Email atau password salah')
  }
  const user = json.user as { id: string; email?: string } | undefined
  if (!user?.id) throw new Error('Email atau password salah')
  return { user }
}

export async function supabaseAdminCreateUser(params: {
  email: string
  password: string
  name: string
}) {
  assertSupabaseAdminConfigured()
  const url = `${env.SUPABASE_URL!.replace(/\/$/, '')}/auth/v1/admin/users`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      email_confirm: true,
      user_metadata: { name: params.name },
    }),
  })
  const json = (await res.json()) as { id?: string; msg?: string; message?: string }
  if (!res.ok || !json.id) {
    const msg = json.msg ?? json.message ?? 'Gagal membuat akun auth'
    throw new Error(typeof msg === 'string' ? msg : 'Gagal membuat akun auth')
  }
  return { id: json.id }
}
