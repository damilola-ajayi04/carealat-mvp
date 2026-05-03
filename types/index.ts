// Role lives only in family_members.role (FIX 1)
export type Role = 'FAMILY' | 'CARER'

export interface User {
  id: string
  email: string
  full_name: string
  // no role field — use FamilyMember.role
  created_at: string
}

export interface Family {
  id: string
  owner_user_id: string
  name: string
  created_at: string
}

export interface FamilyMember {
  id: string
  family_id: string
  user_id: string
  role: Role          // authoritative role source (FIX 1)
  joined_at: string
}

export interface Task {
  id: string
  family_id: string
  created_by: string  // FIX 8
  title: string
  description: string | null
  assigned_to: string | null
  care_recipient_name: string | null
  is_active: boolean  // FIX 10
  created_at: string
  assigned_user?: User
}

// FIX 7: created_at is the completion timestamp.
// Queries alias it as completed_at — no extra column.
export interface TaskLog {
  id: string
  task_id: string
  carer_id: string
  note: string | null
  created_at: string   // = completed_at
  task?: Task
  carer?: User
}

export interface Invitation {
  id: string
  email: string
  family_id: string
  token: string
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED'
  expires_at: string  // FIX 4
  created_at: string
  family?: Family
}
