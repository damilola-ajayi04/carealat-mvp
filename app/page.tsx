'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

export default function Home() {
  const router = useRouter()

  useEffect(() => {
    async function checkSession() {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        router.replace('/auth')
        return
      }
      // FIX 1: role lives in family_members, not users
      const { data: member } = await supabase
        .from('family_members')
        .select('role')
        .eq('user_id', session.user.id)
        .single()
      if (member?.role === 'FAMILY') router.replace('/family')
      else if (member?.role === 'CARER') router.replace('/carer')
      else router.replace('/auth')
    }
    checkSession()
  }, [router])

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--cream)' }}>
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-sage-400 border-t-transparent animate-spin" style={{ borderColor: '#a8c1a8', borderTopColor: 'transparent' }} />
        <p className="text-sm" style={{ color: 'var(--stone)' }}>Loading…</p>
      </div>
    </div>
  )
}
