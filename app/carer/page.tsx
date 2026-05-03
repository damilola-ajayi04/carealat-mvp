'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import type { Task, TaskLog, User } from '@/types'

export default function CarerDashboard() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [myLogs, setMyLogs] = useState<TaskLog[]>([])
  const [view, setView] = useState<'tasks' | 'history'>('tasks')
  const [loading, setLoading] = useState(true)
  const [completing, setCompleting] = useState<string | null>(null)
  const [note, setNote] = useState('')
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
      .select('role')
      .eq('user_id', authUser.id)
      .single()
    if (!member || member.role !== 'CARER') { router.replace('/auth'); return }

    const { data: profile } = await supabase.from('users').select('*').eq('id', authUser.id).single()
    setUser(profile)

    // FIX 10: only active tasks
    const { data: taskData } = await supabase
      .from('tasks')
      .select('*')
      .eq('assigned_to', authUser.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
    setTasks(taskData || [])

    // FIX 9: carers read only their own logs
    const { data: logData } = await supabase
      .from('task_logs')
      .select('*, task:tasks!task_logs_task_id_fkey(id,title,care_recipient_name)')
      .eq('carer_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(30)
    setMyLogs(logData || [])

    setLoading(false)
  }, [router])

  useEffect(() => { load() }, [load])

  async function completeTask(taskId: string) {
    const supabase = createClient()
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) return

    const { error } = await supabase.from('task_logs').insert({
      task_id: taskId,
      carer_id: authUser.id,
      note: note.trim() || null,
    })

    if (!error) {
      setCompleting(null)
      setNote('')
      notify('Task completed ✓')
      load()
    }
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
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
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
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest mb-0.5" style={{ color: 'var(--stone)' }}>Carer view</p>
            <h1 className="text-xl font-medium" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
              Hello, {user?.full_name?.split(' ')[0]}
            </h1>
          </div>
          <button onClick={logout} className="text-xs px-3 py-1.5 rounded-lg" style={{ color: 'var(--stone)', background: 'var(--sand)' }}>
            Sign out
          </button>
        </div>
        <div className="flex items-center gap-1.5 mt-3">
          <div className="w-2 h-2 rounded-full" style={{ background: tasks.length > 0 ? '#facc15' : '#4ade80' }} />
          <span className="text-xs" style={{ color: 'var(--stone)' }}>
            {tasks.length} task{tasks.length !== 1 ? 's' : ''} assigned to you
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-5 py-4 flex gap-1">
        {(['tasks', 'history'] as const).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            className="flex-1 py-2 rounded-xl text-xs font-medium capitalize transition-all"
            style={{
              background: view === v ? 'var(--sage-500)' : 'transparent',
              color: view === v ? 'white' : 'var(--stone)',
            }}
          >
            {v === 'tasks' ? 'My Tasks' : 'History'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="px-5 pb-24">

        {/* TASKS */}
        {view === 'tasks' && (
          <div className="flex flex-col gap-3">
            {tasks.length === 0 ? (
              <div className="py-16 flex flex-col items-center text-center">
                <div className="text-4xl mb-4">🌿</div>
                <p className="text-base font-medium mb-1" style={{ color: 'var(--ink)' }}>All clear</p>
                <p className="text-sm" style={{ color: 'var(--stone)' }}>No tasks assigned to you yet</p>
              </div>
            ) : tasks.map((task, i) => (
              <div key={task.id}
                className="rounded-2xl overflow-hidden animate-fade-up"
                style={{ background: 'white', border: '1px solid #e8e2d9', animationDelay: `${i * 0.05}s` }}>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{task.title}</p>
                    {task.care_recipient_name && (
                      <span className="text-xs px-2 py-0.5 rounded-full shrink-0" style={{ background: 'var(--sand)', color: 'var(--stone)' }}>
                        {task.care_recipient_name}
                      </span>
                    )}
                  </div>
                  {task.description && (
                    <p className="text-xs mt-1" style={{ color: 'var(--stone)' }}>{task.description}</p>
                  )}
                </div>

                {completing === task.id ? (
                  <div className="px-4 pb-4 pt-2 border-t" style={{ borderColor: '#e8e2d9' }}>
                    <textarea
                      value={note}
                      onChange={e => setNote(e.target.value.slice(0, 300))}
                      placeholder="Add a note (optional)…"
                      rows={3}
                      className="w-full px-3 py-2.5 rounded-xl text-sm outline-none resize-none mb-3"
                      style={{ background: 'var(--cream)', border: '1.5px solid #e2ddd6', color: 'var(--ink)', fontFamily: 'var(--font-body)' }}
                      onFocus={e => e.target.style.borderColor = 'var(--sage-500)'}
                      onBlur={e => e.target.style.borderColor = '#e2ddd6'}
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => completeTask(task.id)}
                        className="flex-1 py-3 rounded-xl text-sm font-medium text-white active:scale-95 transition-transform"
                        style={{ background: 'var(--sage-500)' }}
                      >
                        Submit
                      </button>
                      <button
                        onClick={() => { setCompleting(null); setNote('') }}
                        className="px-4 py-3 rounded-xl text-sm"
                        style={{ background: 'var(--sand)', color: 'var(--stone)' }}
                      >
                        Cancel
                      </button>
                    </div>
                    <p className="text-xs mt-2 text-right" style={{ color: note.length > 250 ? '#dc2626' : 'var(--stone)' }}>
                      {note.length}/300
                    </p>
                  </div>
                ) : (
                  <div className="px-4 pb-4">
                    <button
                      onClick={() => setCompleting(task.id)}
                      className="w-full py-3 rounded-xl text-sm font-medium active:scale-95 transition-transform flex items-center justify-center gap-2"
                      style={{ background: '#dcfce7', color: '#15803d' }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                      Mark Complete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* HISTORY */}
        {view === 'history' && (
          <div className="flex flex-col gap-3">
            {myLogs.length === 0 ? (
              <div className="py-16 flex flex-col items-center text-center">
                <div className="text-4xl mb-4">📋</div>
                <p className="text-base font-medium mb-1" style={{ color: 'var(--ink)' }}>No history yet</p>
                <p className="text-sm" style={{ color: 'var(--stone)' }}>Completed tasks will appear here</p>
              </div>
            ) : myLogs.map((log, i) => (
              <div key={log.id}
                className="p-4 rounded-2xl animate-fade-up"
                style={{ background: 'white', border: '1px solid #e8e2d9', animationDelay: `${i * 0.04}s` }}>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{log.task?.title}</p>
                  <span className="text-xs shrink-0" style={{ color: 'var(--stone)' }}>{formatTime(log.created_at)}</span>
                </div>
                {log.task?.care_recipient_name && (
                  <p className="text-xs mb-1" style={{ color: 'var(--stone)' }}>for {log.task.care_recipient_name}</p>
                )}
                {log.note && (
                  <p className="text-xs italic mt-2 pt-2" style={{ color: 'var(--stone)', borderTop: '1px solid #e8e2d9' }}>
                    "{log.note}"
                  </p>
                )}
                <span className="inline-flex items-center gap-1 text-xs mt-2 px-2 py-0.5 rounded-full" style={{ background: '#dcfce7', color: '#16a34a' }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                  Completed
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
