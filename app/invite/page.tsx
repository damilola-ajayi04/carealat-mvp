'use client'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { Suspense } from 'react'

function InviteContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [step, setStep] = useState<'loading' | 'register' | 'login' | 'error' | 'success'>('loading')
  const [invite, setInvite] = useState<any>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'register' | 'login'>('register')

  useEffect(() => {
    if (!token) { setStep('error'); return }
    fetch(`/api/invite?token=${token}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) { setStep('error'); return }
        setInvite(data)
        setEmail(data.email || '')
        setStep('register')
      })
      .catch(() => setStep('error'))
  }, [token])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()

    if (mode === 'register') {
      const { data, error: authError } = await supabase.auth.signUp({ email, password })
      if (authError) { setError(authError.message); setLoading(false); return }
      if (data.user) {
        // FIX 1: no role column in users
        await supabase.from('users').insert({ id: data.user.id, email, full_name: name })
        await fetch('/api/invite/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, user_id: data.user.id }),
        })
        setStep('success')
        setTimeout(() => router.push('/carer'), 1500)
      }
    } else {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) { setError(authError.message); setLoading(false); return }
      if (data.user) {
        await fetch('/api/invite/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, user_id: data.user.id }),
        })
        setStep('success')
        setTimeout(() => router.push('/carer'), 1500)
      }
    }
    setLoading(false)
  }

  if (step === 'loading') return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--cream)' }}>
      <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#a8c1a8', borderTopColor: 'transparent' }} />
    </div>
  )

  if (step === 'error') return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: 'var(--cream)' }}>
      <div className="text-5xl mb-4">🔗</div>
      <h1 className="text-xl font-medium mb-2" style={{ fontFamily: 'var(--font-display)' }}>Invalid invite link</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--stone)' }}>This link may have expired or already been used.</p>
      <button onClick={() => router.push('/auth')} className="text-sm" style={{ color: 'var(--sage-600)' }}>Go to sign in</button>
    </div>
  )

  if (step === 'success') return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: 'var(--cream)' }}>
      <div className="text-5xl mb-4">✅</div>
      <h1 className="text-xl font-medium mb-2" style={{ fontFamily: 'var(--font-display)' }}>You're in!</h1>
      <p className="text-sm" style={{ color: 'var(--stone)' }}>Taking you to your tasks…</p>
    </div>
  )

  return (
    <div className="min-h-screen" style={{ background: 'var(--cream)' }}>
      <div className="pt-16 pb-8 px-6 text-center animate-fade-up">
        <div className="inline-flex items-center gap-2 mb-8">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--sage-500)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </div>
          <span className="text-xl font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>CareAlat</span>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full mb-4" style={{ background: '#dcfce7', color: '#15803d' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
          <span className="text-xs font-medium">You've been invited to join a family workspace</span>
        </div>
        <h1 className="text-2xl font-medium mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
          {mode === 'register' ? 'Create your carer account' : 'Sign in to accept'}
        </h1>
        <p className="text-sm" style={{ color: 'var(--stone)' }}>Invited as: {invite?.email}</p>
      </div>

      <div className="px-6 max-w-sm mx-auto w-full">
        <div className="flex gap-1 mb-6 p-1 rounded-xl" style={{ background: 'var(--sand)' }}>
          <button onClick={() => setMode('register')} className="flex-1 py-2 rounded-lg text-xs font-medium transition-all"
            style={{ background: mode === 'register' ? 'white' : 'transparent', color: 'var(--ink)', boxShadow: mode === 'register' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}>
            New to CareAlat
          </button>
          <button onClick={() => setMode('login')} className="flex-1 py-2 rounded-lg text-xs font-medium transition-all"
            style={{ background: mode === 'login' ? 'white' : 'transparent', color: 'var(--ink)', boxShadow: mode === 'login' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}>
            Already have account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Your name</label>
              <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Full name" required className="w-full px-4 py-3.5 rounded-xl text-sm outline-none" style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)' }} />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full px-4 py-3.5 rounded-xl text-sm outline-none" style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required className="w-full px-4 py-3.5 rounded-xl text-sm outline-none" style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)' }} />
          </div>

          {error && (
            <div className="px-4 py-3 rounded-xl text-sm" style={{ background: '#fef2f2', color: '#dc2626' }}>{error}</div>
          )}

          <button type="submit" disabled={loading} className="w-full py-4 rounded-xl text-sm font-medium text-white mt-2 active:scale-95 transition-transform"
            style={{ background: loading ? '#a8c1a8' : 'var(--sage-500)' }}>
            {loading ? 'Please wait…' : mode === 'register' ? 'Join workspace' : 'Sign in & join'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function InvitePage() {
  return <Suspense fallback={null}><InviteContent /></Suspense>
}
