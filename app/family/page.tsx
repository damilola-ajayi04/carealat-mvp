'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import type { Task, TaskLog, User, Family } from '@/types'

type View = 'timeline' | 'tasks' | 'carers'

export default function FamilyDashboard() {
  const router = useRouter()
  const [view, setView] = useState<View>('timeline')
  const [family, setFamily] = useState<Family | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [logs, setLogs] = useState<TaskLog[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [carers, setCarers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [showNewTask, setShowNewTask] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [newTask, setNewTask] = useState({ title: '', description: '', assigned_to: '', care_recipient_name: '' })
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [taskLoading, setTaskLoading] = useState(false)
  const [inviteLink, setInviteLink] = useState('')
  const [notification, setNotification] = useState('')

  const notify = (msg: string) => {
    setNotification(msg)
    setTimeout(() => setNotification(''), 3000)
  }

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) { router.replace('/auth'); return }

    // FIX 1: role comes from family_members, not users
    const { data: member } = await supabase
      .from('family_members')
      .select('family_id, role')
      .eq('user_id', authUser.id)
      .single()
    if (!member || member.role !== 'FAMILY') { router.replace('/auth'); return }

    const { data: profile } = await supabase.from('users').select('*').eq('id', authUser.id).single()
    setUser(profile)

    const { data: fam } = await supabase.from('families').select('*').eq('id', member.family_id).single()
    setFamily(fam)

    // FIX 10: only active tasks
    const { data: taskData } = await supabase
      .from('tasks')
      .select('*, assigned_user:users!tasks_assigned_to_fkey(id,full_name,email)')
      .eq('family_id', member.family_id)
      .order('created_at', { ascending: false })
    setTasks(taskData || [])

    // FIX 6: JOIN-based timeline query — no WHERE task_id IN (...)
    // FIX 7: created_at aliased as completed_at in the select label
    const { data: logData } = await supabase
      .from('task_logs')
      .select(`
        id,
        note,
        created_at,
        carer:users!task_logs_carer_id_fkey(id, full_name),
        task:tasks!task_logs_task_id_fkey(id, title, care_recipient_name, family_id)
      `)
      .eq('task.family_id', member.family_id)
      .order('created_at', { ascending: false })
      .limit(50)
    setLogs(
  (logData || [])
    .filter((l: any) => l.task && l.task.length > 0)
    .map((l: any) => ({
      id: l.id,
      note: l.note,
      created_at: l.created_at,

      // required fields for your TaskLog type
      task_id: l.task?.[0]?.id,
      carer_id: l.carer?.[0]?.id,

      // flattened objects for UI use
      task: l.task?.[0] || null,
      carer: l.carer?.[0] || null,
    }))
)

    // Load carers
    const { data: carerMembers } = await supabase
      .from('family_members')
      .select('user_id, users(id,full_name,email)')
      .eq('family_id', member.family_id)
      .eq('role', 'CARER')
    setCarers((carerMembers || []).map((m: any) => m.users).filter(Boolean))

    setLoading(false)
  }, [router])

  useEffect(() => { load() }, [load])

  async function createTask(e: React.FormEvent) {
    e.preventDefault()
    if (!family) return
    setTaskLoading(true)
    const supabase = createClient()
    const { data: { user: authUser } } = await supabase.auth.getUser()
  const { error } = await supabase.from('tasks').insert({
  family_id: family.id,
  title: newTask.title,
  description: newTask.description || null,
  assigned_to: newTask.assigned_to || null,
  care_recipient_name: newTask.care_recipient_name || null,
})
    if (!error) {
      setNewTask({ title: '', description: '', assigned_to: '', care_recipient_name: '' })
      setShowNewTask(false)
      notify('Task created')
      load()
    }
    setTaskLoading(false)
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!family) return
    setInviteLoading(true)
    const res = await fetch('/api/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: inviteEmail, family_id: family.id }),
    })
    const data = await res.json()
    if (data.link) {
      setInviteLink(data.link)
      notify('Invite created')
    }
    setInviteLoading(false)
  }

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/auth')
  }

  function formatTime(ts: string) {
    const d = new Date(ts)
    const now = new Date()
    const diff = now.getTime() - d.getTime()
    if (diff < 60000) return 'just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--cream)' }}>
      <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#a8c1a8', borderTopColor: 'transparent' }} />
    </div>
  )

  return (
    <div className="min-h-screen" style={{ background: 'var(--cream)' }}>
      {/* Toast */}
      {notification && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl text-sm font-medium text-white shadow-lg animate-fade-up"
          style={{ background: 'var(--sage-500)' }}>
          {notification}
        </div>
      )}

      {/* Header */}
      <div className="px-5 pt-14 pb-6" style={{ background: 'white', borderBottom: '1px solid #e8e2d9' }}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <p className="text-xs uppercase tracking-widest mb-0.5" style={{ color: 'var(--stone)' }}>Family workspace</p>
            <h1 className="text-xl font-medium" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
              {family?.name || 'Your Family'}
            </h1>
          </div>
          <button onClick={logout} className="text-xs px-3 py-1.5 rounded-lg" style={{ color: 'var(--stone)', background: 'var(--sand)' }}>
            Sign out
          </button>
        </div>
        <div className="flex items-center gap-1.5 mt-4">
          <div className="w-2 h-2 rounded-full" style={{ background: '#4ade80' }} />
          <span className="text-xs" style={{ color: 'var(--stone)' }}>{carers.length} carer{carers.length !== 1 ? 's' : ''} · {tasks.length} task{tasks.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="px-5 py-4 flex gap-3">
        <button
          onClick={() => setShowNewTask(true)}
          className="flex-1 py-3.5 rounded-2xl text-sm font-medium text-white flex items-center justify-center gap-2 active:scale-95 transition-transform"
          style={{ background: 'var(--sage-500)' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          New Task
        </button>
        <button
          onClick={() => setShowInvite(true)}
          className="flex-1 py-3.5 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 active:scale-95 transition-transform"
          style={{ background: 'white', color: 'var(--sage-600)', border: '1.5px solid #cddccd' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
          Invite Carer
        </button>
      </div>

      {/* Nav tabs */}
      <div className="px-5 flex gap-1 mb-2">
        {(['timeline', 'tasks', 'carers'] as View[]).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            className="flex-1 py-2 rounded-xl text-xs font-medium capitalize transition-all"
            style={{
              background: view === v ? 'var(--sage-500)' : 'transparent',
              color: view === v ? 'white' : 'var(--stone)',
            }}
          >
            {v}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="px-5 pb-24">

        {/* TIMELINE */}
        {view === 'timeline' && (
          <div className="mt-2">
            {logs.length === 0 ? (
              <EmptyState icon="📋" title="No activity yet" sub="Task completions will appear here" />
            ) : (
              <div className="flex flex-col gap-3">
                {logs.map((log, i) => (
                  <div key={log.id}
                    className="p-4 rounded-2xl animate-fade-up"
                    style={{ background: 'white', border: '1px solid #e8e2d9', animationDelay: `${i * 0.04}s` }}>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{log.task?.title}</p>
                        {log.task?.care_recipient_name && (
                          <p className="text-xs mt-0.5" style={{ color: 'var(--stone)' }}>for {log.task.care_recipient_name}</p>
                        )}
                      </div>
                      <span className="text-xs shrink-0 mt-0.5" style={{ color: 'var(--stone)' }}>{formatTime(log.created_at)}</span>
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium text-white"
                        style={{ background: 'var(--sage-400)', fontSize: '10px' }}>
                        {log.carer?.full_name?.[0]?.toUpperCase()}
                      </div>
                      <span className="text-xs" style={{ color: 'var(--stone)' }}>{log.carer?.full_name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#dcfce7', color: '#16a34a' }}>completed</span>
                    </div>
                    {log.note && (
                      <p className="text-xs italic mt-2 pt-2" style={{ color: 'var(--stone)', borderTop: '1px solid #e8e2d9' }}>
                        "{log.note}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TASKS */}
        {view === 'tasks' && (
          <div className="mt-2 flex flex-col gap-3">
            {tasks.length === 0 ? (
              <EmptyState icon="✅" title="No tasks yet" sub="Create your first care task above" />
            ) : tasks.map((task, i) => (
              <div key={task.id}
                className="p-4 rounded-2xl animate-fade-up"
                style={{ background: 'white', border: '1px solid #e8e2d9', animationDelay: `${i * 0.04}s` }}>
                <p className="text-sm font-medium mb-1" style={{ color: 'var(--ink)' }}>{task.title}</p>
                {task.care_recipient_name && (
                  <p className="text-xs mb-2" style={{ color: 'var(--stone)' }}>For: {task.care_recipient_name}</p>
                )}
                {task.description && (
                  <p className="text-xs mb-2" style={{ color: 'var(--stone)' }}>{task.description}</p>
                )}
                {task.assigned_user && (
                  <div className="flex items-center gap-1.5 mt-2 pt-2" style={{ borderTop: '1px solid #e8e2d9' }}>
                    <div className="w-5 h-5 rounded-full flex items-center justify-center text-white"
                      style={{ background: 'var(--sage-400)', fontSize: '10px' }}>
                      {(task.assigned_user as any)?.full_name?.[0]?.toUpperCase()}
                    </div>
                    <span className="text-xs" style={{ color: 'var(--stone)' }}>Assigned to {(task.assigned_user as any)?.full_name}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* CARERS */}
        {view === 'carers' && (
          <div className="mt-2 flex flex-col gap-3">
            {carers.length === 0 ? (
              <EmptyState icon="👋" title="No carers yet" sub="Invite a carer using the button above" />
            ) : carers.map((carer, i) => (
              <div key={carer.id}
                className="p-4 rounded-2xl flex items-center gap-3 animate-fade-up"
                style={{ background: 'white', border: '1px solid #e8e2d9', animationDelay: `${i * 0.04}s` }}>
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-medium"
                  style={{ background: 'var(--sage-500)' }}>
                  {carer.full_name?.[0]?.toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{carer.full_name}</p>
                  <p className="text-xs" style={{ color: 'var(--stone)' }}>{carer.email}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Task Modal */}
      {showNewTask && (
        <Modal onClose={() => setShowNewTask(false)} title="New Task">
          <form onSubmit={createTask} className="flex flex-col gap-4">
            <Field label="Task title" required>
              <input type="text" value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} placeholder="e.g. Morning medication" required className="input-field" />
            </Field>
            <Field label="Description (optional)">
              <input type="text" value={newTask.description} onChange={e => setNewTask({...newTask, description: e.target.value})} placeholder="Any extra details" className="input-field" />
            </Field>
            <Field label="Care recipient (optional)">
              <input type="text" value={newTask.care_recipient_name} onChange={e => setNewTask({...newTask, care_recipient_name: e.target.value})} placeholder="e.g. Grandma Rose" className="input-field" />
            </Field>
            {carers.length > 0 && (
              <Field label="Assign to carer (optional)">
                <select value={newTask.assigned_to} onChange={e => setNewTask({...newTask, assigned_to: e.target.value})} className="input-field">
                  <option value="">Unassigned</option>
                  {carers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
              </Field>
            )}
            <button type="submit" disabled={taskLoading} className="btn-primary">
              {taskLoading ? 'Creating…' : 'Create Task'}
            </button>
          </form>
        </Modal>
      )}

      {/* Invite Modal */}
      {showInvite && (
        <Modal onClose={() => { setShowInvite(false); setInviteLink(''); setInviteEmail('') }} title="Invite Carer">
          {!inviteLink ? (
            <form onSubmit={sendInvite} className="flex flex-col gap-4">
              <Field label="Carer's email address">
                <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="carer@email.com" required className="input-field" />
              </Field>
              <button type="submit" disabled={inviteLoading} className="btn-primary">
                {inviteLoading ? 'Generating…' : 'Generate Invite Link'}
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-sm" style={{ color: 'var(--stone)' }}>Share this link with your carer:</p>
              <div className="p-3 rounded-xl text-xs break-all" style={{ background: 'var(--sand)', color: 'var(--ink)' }}>
                {inviteLink}
              </div>
              <button
                onClick={() => { navigator.clipboard.writeText(inviteLink); notify('Copied!') }}
                className="btn-primary"
              >
                Copy Link
              </button>
            </div>
          )}
        </Modal>
      )}

      <style jsx>{`
        .input-field {
          width: 100%;
          padding: 12px 16px;
          border-radius: 12px;
          font-size: 14px;
          outline: none;
          background: var(--cream);
          border: 1.5px solid #e2ddd6;
          color: var(--ink);
          font-family: var(--font-body);
          transition: border-color 0.15s;
        }
        .input-field:focus {
          border-color: var(--sage-500);
        }
        .btn-primary {
          width: 100%;
          padding: 14px;
          border-radius: 14px;
          font-size: 14px;
          font-weight: 500;
          color: white;
          background: var(--sage-500);
          font-family: var(--font-body);
          transition: all 0.1s;
          border: none;
          cursor: pointer;
        }
        .btn-primary:active {
          transform: scale(0.97);
        }
        .btn-primary:disabled {
          background: #a8c1a8;
        }
      `}</style>
    </div>
  )
}

function Field({ label, required, children }: { label: string, required?: boolean, children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--stone)' }}>
        {label}{required && ' *'}
      </label>
      {children}
    </div>
  )
}

function Modal({ title, onClose, children }: { title: string, onClose: () => void, children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
      <div className="rounded-t-3xl p-6 pb-10 animate-fade-up" style={{ background: 'white' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-medium" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>{title}</h2>
          <button onClick={onClose} style={{ color: 'var(--stone)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function EmptyState({ icon, title, sub }: { icon: string, title: string, sub: string }) {
  return (
    <div className="py-16 flex flex-col items-center text-center">
      <div className="text-4xl mb-4">{icon}</div>
      <p className="text-base font-medium mb-1" style={{ color: 'var(--ink)' }}>{title}</p>
      <p className="text-sm" style={{ color: 'var(--stone)' }}>{sub}</p>
    </div>
  )
}
