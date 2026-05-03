import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'

export async function POST(request: NextRequest) {
  const { token, user_id } = await request.json()
  if (!token || !user_id) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const supabase = await createServerSupabaseClient()

  // Validate: must be PENDING and not expired (FIX 4)
  const { data: invite, error: inviteError } = await supabase
    .from('invitations')
    .select('*')
    .eq('token', token)
    .eq('status', 'PENDING')
    .single()

  if (inviteError || !invite) return NextResponse.json({ error: 'Invalid invite' }, { status: 404 })

  // FIX 4: reject if past expiry
  if (new Date(invite.expires_at) < new Date()) {
    await supabase.from('invitations').update({ status: 'EXPIRED' }).eq('id', invite.id)
    return NextResponse.json({ error: 'Invite link has expired' }, { status: 410 })
  }

  // FIX 1: do NOT update users.role — role is set only in family_members
  // Add to family_members as CARER
  const { error: memberError } = await supabase.from('family_members').upsert({
    family_id: invite.family_id,
    user_id,
    role: 'CARER',
  })

  if (memberError) return NextResponse.json({ error: memberError.message }, { status: 500 })

  // Mark invite as accepted (single-use enforced — FIX 4)
  await supabase.from('invitations').update({ status: 'ACCEPTED' }).eq('id', invite.id)

  return NextResponse.json({ success: true })
}
