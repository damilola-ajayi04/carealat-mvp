import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import crypto from 'crypto'

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400 })

  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('invitations')
    .select('*, family:families(id,name)')
    .eq('token', token)
    .eq('status', 'PENDING')
    .single()

  if (error || !data) return NextResponse.json({ error: 'Invalid or expired invite' }, { status: 404 })

  // FIX 4: reject if past expiry
  if (new Date(data.expires_at) < new Date()) {
    await supabase.from('invitations').update({ status: 'EXPIRED' }).eq('id', data.id)
    return NextResponse.json({ error: 'Invite link has expired' }, { status: 410 })
  }

  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const { email, family_id } = await request.json()
  if (!email || !family_id) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const supabase = await createServerSupabaseClient()
  const token = crypto.randomBytes(32).toString('hex')

  // FIX 4: expires_at set to 72 hours (matches DB default, explicit here for clarity)
  const expires_at = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()

  const { error } = await supabase.from('invitations').insert({
    email,
    family_id,
    token,
    status: 'PENDING',
    expires_at,
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
  const link = `${baseUrl}/invite?token=${token}`

  return NextResponse.json({ link, token })
}
