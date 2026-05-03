'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

export default function AuthPage() {
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) { setError(authError.message); setLoading(false); return }
    const { data: { user } } = await supabase.auth.getUser()
    // FIX 1: role comes from family_members, not users
    const { data: member } = await supabase
      .from('family_members')
      .select('role')
      .eq('user_id', user!.id)
      .single()
    if (member?.role === 'FAMILY') router.push('/family')
    else router.push('/carer')
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { data, error: authError } = await supabase.auth.signUp({ email, password })
    if (authError) { setError(authError.message); setLoading(false); return }
    if (data.user) {
      // FIX 1: no role column in users
      await supabase.from('users').insert({
        id: data.user.id,
        email,
        full_name: name,
      })
      const { data: family } = await supabase
        .from('families')
        .insert({ owner_user_id: data.user.id, name: `${name}'s Family` })
        .select()
        .single()
      if (family) {
        await supabase.from('family_members').insert({
          family_id: family.id,
          user_id: data.user.id,
          role: 'FAMILY',
        })
      }
      router.push('/family')
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--cream)' }}>
      {/* Header */}
      <div className="pt-16 pb-10 px-6 text-center animate-fade-up">
        <div className="inline-flex items-center gap-2 mb-8">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--sage-500)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </div>
          <span className="text-xl font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>CareAlat</span>
        </div>
        <h1 className="text-3xl font-medium mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
          {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
        </h1>
        <p className="text-sm" style={{ color: 'var(--stone)' }}>
          {mode === 'login' ? 'Sign in to your care workspace' : 'Set up your family care workspace'}
        </p>
      </div>

      {/* Form */}
      <div className="flex-1 px-6 max-w-sm mx-auto w-full animate-fade-up-delay-1">
        <form onSubmit={mode === 'login' ? handleLogin : handleRegister} className="flex flex-col gap-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Your name</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Full name"
                required
                className="w-full px-4 py-3.5 rounded-xl text-sm outline-none transition-all"
                style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}
                onFocus={e => e.target.style.borderColor = 'var(--sage-500)'}
                onBlur={e => e.target.style.borderColor = '#e2ddd6'}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
              className="w-full px-4 py-3.5 rounded-xl text-sm outline-none transition-all"
              style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}
              onFocus={e => e.target.style.borderColor = 'var(--sage-500)'}
              onBlur={e => e.target.style.borderColor = '#e2ddd6'}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full px-4 py-3.5 rounded-xl text-sm outline-none transition-all"
              style={{ background: 'white', border: '1.5px solid #e2ddd6', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}
              onFocus={e => e.target.style.borderColor = 'var(--sage-500)'}
              onBlur={e => e.target.style.borderColor = '#e2ddd6'}
            />
          </div>

          {error && (
            <div className="px-4 py-3 rounded-xl text-sm" style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-xl text-sm font-medium text-white transition-all active:scale-95 mt-2"
            style={{ background: loading ? '#a8c1a8' : 'var(--sage-500)', fontFamily: 'var(--font-body)' }}
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create workspace'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}
            className="text-sm"
            style={{ color: 'var(--sage-600)' }}
          >
            {mode === 'login' ? "Don't have an account? Create workspace" : 'Already have an account? Sign in'}
          </button>
        </div>

        {mode === 'login' && (
          <div className="mt-8 p-4 rounded-xl text-xs" style={{ background: 'var(--sand)', color: 'var(--stone)' }}>
            <p className="font-medium mb-1" style={{ color: 'var(--ink)' }}>Joining as a carer?</p>
            <p>Use the invite link sent to your email to join a family workspace.</p>
          </div>
        )}
      </div>
    </div>
  )
}
