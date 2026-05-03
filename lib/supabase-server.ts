import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createServerSupabaseClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {}
        },
      },
    }
  )
}

export async function getUser() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single()
  return profile
}

// FIX 1: role is on family_members, not users
export async function getUserRole(userId: string): Promise<'FAMILY' | 'CARER' | null> {
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase
    .from('family_members')
    .select('role')
    .eq('user_id', userId)
    .single()
  return (data?.role as 'FAMILY' | 'CARER') ?? null
}
