# CareAlat MVP — System Reference

## What this system is

A 2-sided care coordination tool. Family creates tasks. Carer completes them. Family reads the log. Nothing else.

---

## Roles

| Role | What they can do |
|---|---|
| **FAMILY** | Create workspace, invite carers, create tasks, read timeline |
| **CARER** | Accept invite, view assigned tasks, mark complete, add note |

No agency. No manager. No org layer. Two roles, period.

---

## Folder Structure

```
carealat-mvp/
│
├── app/
│   ├── page.tsx                    # Root redirect (checks session → /family or /carer)
│   ├── layout.tsx                  # Root layout, fonts, global meta
│   ├── globals.css                 # Tailwind + design tokens
│   │
│   ├── auth/
│   │   └── page.tsx                # Login + Register (FAMILY self-registers)
│   │
│   ├── invite/
│   │   └── page.tsx                # Carer accepts invite link, creates account
│   │
│   ├── family/
│   │   └── page.tsx                # Family dashboard: timeline / tasks / carers
│   │
│   ├── carer/
│   │   └── page.tsx                # Carer dashboard: assigned tasks + complete flow
│   │
│   └── api/
│       └── invite/
│           ├── route.ts            # GET /api/invite?token=  →  validate token
│           │                       # POST /api/invite        →  create invite link
│           └── accept/
│               └── route.ts        # POST /api/invite/accept →  accept invite, join workspace
│
├── lib/
│   ├── supabase.ts                 # Browser client (createBrowserClient)
│   └── supabase-server.ts          # Server client (createServerClient) + getUser()
│
├── types/
│   └── index.ts                    # Shared TypeScript types
│
├── middleware.ts                   # Redirects unauthenticated users to /auth
│
├── supabase/
│   └── schema.sql                  # Run once in Supabase SQL Editor
│
├── .env.local.example
├── next.config.js
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

**Total files: 15.** No more.

---

## Database Schema

5 tables. Every column exists because the UI uses it.

```sql
-- 1. USERS
-- Mirrors auth.users. Stores display name + role.
users (
  id          UUID  PK → auth.users
  email       TEXT  UNIQUE NOT NULL
  full_name   TEXT  NOT NULL
  role        TEXT  CHECK IN ('FAMILY','CARER')
  created_at  TIMESTAMPTZ
)

-- 2. FAMILIES
-- One row per family owner. Created on registration.
families (
  id              UUID  PK
  owner_user_id   UUID  → users
  name            TEXT  NOT NULL
  created_at      TIMESTAMPTZ
)

-- 3. FAMILY_MEMBERS
-- Who belongs to a workspace. Carer rows created on invite acceptance.
family_members (
  id          UUID  PK
  family_id   UUID  → families
  user_id     UUID  → users
  role        TEXT  CHECK IN ('FAMILY','CARER')
  joined_at   TIMESTAMPTZ
  UNIQUE (family_id, user_id)
)

-- 4. TASKS
-- Created by FAMILY. Optionally assigned to one CARER.
tasks (
  id                    UUID  PK
  family_id             UUID  → families
  title                 TEXT  NOT NULL
  description           TEXT
  assigned_to           UUID  → users  (nullable)
  care_recipient_name   TEXT           (nullable — plain name field)
  created_at            TIMESTAMPTZ
)

-- 5. TASK_LOGS  ← the core of the product
-- Immutable. One row per completion. No UPDATE or DELETE.
task_logs (
  id          UUID  PK
  task_id     UUID  → tasks
  carer_id    UUID  → users
  note        TEXT  CHECK char_length <= 300  (nullable)
  created_at  TIMESTAMPTZ
)

-- 6. INVITATIONS
-- Token-based. Single-use. Status locked to ACCEPTED on first use.
invitations (
  id          UUID  PK
  email       TEXT  NOT NULL
  family_id   UUID  → families
  token       TEXT  UNIQUE NOT NULL
  status      TEXT  CHECK IN ('PENDING','ACCEPTED','EXPIRED')
  created_at  TIMESTAMPTZ
)
```

**What is NOT in the schema:**

- ~~agencies~~ — removed
- ~~agency_members~~ — removed
- ~~managers~~ — removed
- ~~notifications~~ — removed (timeline IS the notification)
- ~~messages~~ — removed
- ~~documents~~ — removed
- ~~reviews~~ — removed
- ~~care_recipients table~~ — `care_recipient_name` is a plain text field on tasks, not a table

---

## API Endpoints

Only 3 routes exist. All other data operations go directly through Supabase client-side queries with RLS.

```
GET  /api/invite?token={token}
  → Validates a pending invite token
  → Returns: { id, email, family_id, status, family: { name } }
  → 404 if token invalid or already used

POST /api/invite
  Body: { email: string, family_id: string }
  → Creates invitation row, generates secure random token
  → Returns: { link: string, token: string }
  → Only callable by authenticated FAMILY owner

POST /api/invite/accept
  Body: { token: string, user_id: string }
  → Validates token is PENDING
  → Sets user.role = 'CARER'
  → Creates family_members row
  → Marks invitation status = 'ACCEPTED'
  → Returns: { success: true }
```

**Why only 3 server routes?**

All other operations (create task, complete task, read timeline, list carers) are direct Supabase queries from the client. RLS policies enforce access control at the database level — no server route needed to protect them.

---

## Client-Side Data Operations (Supabase direct)

These run in-browser, protected by RLS:

```
FAMILY dashboard:
  SELECT tasks WHERE family_id = $family_id
  SELECT task_logs WHERE task_id IN [$task_ids]  ← the timeline
  SELECT family_members WHERE family_id = $family_id AND role = 'CARER'
  INSERT tasks (title, description, assigned_to, care_recipient_name)

CARER dashboard:
  SELECT tasks WHERE assigned_to = $user_id
  SELECT task_logs WHERE carer_id = $user_id  ← own history only
  INSERT task_logs (task_id, carer_id, note)  ← the completion action

AUTH:
  supabase.auth.signInWithPassword({ email, password })
  supabase.auth.signUp({ email, password })
  supabase.auth.signOut()
  supabase.auth.getSession()
```

---

## RLS Rules (what each role can touch)

| Table | FAMILY can | CARER can |
|---|---|---|
| users | Read own + workspace members | Read own only |
| families | Full access to own family | Read own family |
| family_members | Full access | Read workspace members |
| tasks | Create, update, read all | Read assigned only |
| task_logs | Read all in workspace | Insert own, read own |
| invitations | Create, update | — |

**task_logs has no UPDATE or DELETE policy** — logs are write-once by design.

---

## Auth Flow

```
FAMILY registers:
  /auth → signUp() → insert users row (role=FAMILY)
        → insert families row
        → insert family_members row (role=FAMILY)
        → redirect /family

CARER joins via invite:
  /invite?token=xxx → GET /api/invite (validate)
                    → signUp() or signInWithPassword()
                    → POST /api/invite/accept
                    → insert users row (role=CARER)
                    → insert family_members row (role=CARER)
                    → redirect /carer

Session routing (middleware + page.tsx):
  Authenticated + role=FAMILY → /family
  Authenticated + role=CARER  → /carer
  Unauthenticated             → /auth
```

---

## What was cut and why

| Cut | Reason |
|---|---|
| Notifications table + trigger | The timeline IS the visibility. No extra table needed. |
| Care recipients table | A plain `care_recipient_name` text field is sufficient for MVP. |
| Task status field (pending/done) | Presence of a log = done. No status enum needed. |
| Task deletion | Logs reference tasks. Deletion would orphan history. |
| Log editing | Logs are immutable. Trust depends on this. |
| Admin portal | No super-admin in MVP. Supabase dashboard covers it. |
| Analytics | Not asked for. Not built. |
| Chat/messaging | Not asked for. Not built. |
| Payroll/scheduling | Not asked for. Not built. |

---

## Environment Variables

```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
NEXT_PUBLIC_APP_URL=https://carealat.co.uk
```

---

## Deploy Checklist

1. Run `supabase/schema.sql` in Supabase SQL Editor
2. Set the 3 environment variables in Vercel
3. `npm install && npm run build` — verify no type errors
4. Deploy
5. Test full flow: register as Family → invite Carer → create task → complete task → see log in timeline
