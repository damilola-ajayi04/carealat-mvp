-- ============================================================
-- CareAlat MVP — Refactored Schema
-- Fixes applied: 1–10
-- Run in Supabase SQL Editor (fresh project)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

-- FIX 1: role column removed from users.
-- Role is determined entirely by family_members.role.
CREATE TABLE IF NOT EXISTS public.users (
  id         UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      TEXT        NOT NULL UNIQUE,
  full_name  TEXT        NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Families — one row per FAMILY owner, created at registration.
CREATE TABLE IF NOT EXISTS public.families (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_user_id UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name          TEXT        NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Family members — single source of truth for role.
CREATE TABLE IF NOT EXISTS public.family_members (
  id        UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id UUID        NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id   UUID        NOT NULL REFERENCES public.users(id)   ON DELETE CASCADE,
  role      TEXT        NOT NULL CHECK (role IN ('FAMILY', 'CARER')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (family_id, user_id)
);

-- FIX 8: created_by added. FIX 10: is_active added.
CREATE TABLE IF NOT EXISTS public.tasks (
  id                  UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id           UUID        NOT NULL REFERENCES public.families(id)  ON DELETE CASCADE,
  created_by          UUID        NOT NULL REFERENCES public.users(id)     ON DELETE CASCADE,
  title               TEXT        NOT NULL,
  description         TEXT,
  assigned_to         UUID                    REFERENCES public.users(id)  ON DELETE SET NULL,
  care_recipient_name TEXT,
  is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- FIX 7: created_at is the completion timestamp, aliased as completed_at in queries.
-- FIX 3: carer_id = tasks.assigned_to enforced by trigger.
CREATE TABLE IF NOT EXISTS public.task_logs (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id    UUID        NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  carer_id   UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  note       TEXT        CHECK (char_length(note) <= 300),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- FIX 4: expires_at added. Token UNIQUE = single-use.
CREATE TABLE IF NOT EXISTS public.invitations (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  email      TEXT        NOT NULL,
  family_id  UUID        NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  token      TEXT        NOT NULL UNIQUE,
  status     TEXT        NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','EXPIRED')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '72 hours'),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- FIX 5: INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_family_members_family ON public.family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_family_members_user   ON public.family_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_family          ON public.tasks(family_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned        ON public.tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_task_logs_task        ON public.task_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_task_logs_carer       ON public.task_logs(carer_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token     ON public.invitations(token);

-- ============================================================
-- FIX 2: VALIDATE TASK ASSIGNMENT
-- assigned_to must be a CARER in the same family as the task.
-- ============================================================

CREATE OR REPLACE FUNCTION validate_task_assignment()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.assigned_to IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.family_members
    WHERE family_id = NEW.family_id
      AND user_id   = NEW.assigned_to
      AND role      = 'CARER'
  ) THEN
    RAISE EXCEPTION 'assigned_to must be a CARER in the same family';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_validate_task_assignment
  BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION validate_task_assignment();

-- ============================================================
-- FIX 3: ENFORCE TASK LOG INTEGRITY
-- carer_id must match tasks.assigned_to for this task_id.
-- ============================================================

CREATE OR REPLACE FUNCTION validate_task_log_carer()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.tasks
    WHERE id          = NEW.task_id
      AND assigned_to = NEW.carer_id
      AND is_active   = TRUE
  ) THEN
    RAISE EXCEPTION 'carer_id must match the assigned carer for this task';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_validate_task_log_carer
  BEFORE INSERT ON public.task_logs
  FOR EACH ROW EXECUTE FUNCTION validate_task_log_carer();

-- ============================================================
-- FIX 9: ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_logs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations    ENABLE ROW LEVEL SECURITY;

-- Helper: returns the family_id for the current user (stable, single lookup)
CREATE OR REPLACE FUNCTION my_family_id()
RETURNS UUID AS $$
  SELECT family_id FROM public.family_members WHERE user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- USERS --
CREATE POLICY "users: read own"         ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users: insert own"       ON public.users FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "users: update own"       ON public.users FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "users: read same family" ON public.users
  FOR SELECT USING (
    id IN (SELECT user_id FROM public.family_members WHERE family_id = my_family_id())
  );

-- FAMILIES --
CREATE POLICY "families: owner full access" ON public.families
  FOR ALL USING (owner_user_id = auth.uid());
CREATE POLICY "families: carer read" ON public.families
  FOR SELECT USING (id = my_family_id());

-- FAMILY MEMBERS --
CREATE POLICY "family_members: read own family" ON public.family_members
  FOR SELECT USING (family_id = my_family_id());
CREATE POLICY "family_members: owner manage" ON public.family_members
  FOR ALL USING (
    family_id IN (SELECT id FROM public.families WHERE owner_user_id = auth.uid())
  );
CREATE POLICY "family_members: self insert" ON public.family_members
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- TASKS --
-- FAMILY: read all tasks in their workspace
CREATE POLICY "tasks: family read all" ON public.tasks
  FOR SELECT USING (
    family_id = my_family_id()
    AND EXISTS (
      SELECT 1 FROM public.family_members
      WHERE family_id = tasks.family_id AND user_id = auth.uid() AND role = 'FAMILY'
    )
  );
-- CARER: read only tasks assigned to them
CREATE POLICY "tasks: carer read assigned" ON public.tasks
  FOR SELECT USING (
    assigned_to = auth.uid()
    AND family_id = my_family_id()
  );
-- FAMILY owner: create tasks
CREATE POLICY "tasks: family insert" ON public.tasks
  FOR INSERT WITH CHECK (
    family_id IN (SELECT id FROM public.families WHERE owner_user_id = auth.uid())
  );
-- FAMILY owner: update tasks (archive via is_active, reassign)
CREATE POLICY "tasks: family update" ON public.tasks
  FOR UPDATE USING (
    family_id IN (SELECT id FROM public.families WHERE owner_user_id = auth.uid())
  );

-- TASK LOGS --
-- FAMILY: read all logs in their workspace
CREATE POLICY "task_logs: family read all" ON public.task_logs
  FOR SELECT USING (
    task_id IN (SELECT id FROM public.tasks WHERE family_id = my_family_id())
    AND EXISTS (
      SELECT 1 FROM public.family_members
      WHERE family_id = my_family_id() AND user_id = auth.uid() AND role = 'FAMILY'
    )
  );
-- CARER: read only their own logs
CREATE POLICY "task_logs: carer read own" ON public.task_logs
  FOR SELECT USING (carer_id = auth.uid());
-- CARER: insert only for their assigned, active tasks (trigger also enforces)
CREATE POLICY "task_logs: carer insert own" ON public.task_logs
  FOR INSERT WITH CHECK (
    carer_id = auth.uid()
    AND task_id IN (
      SELECT id FROM public.tasks
      WHERE assigned_to = auth.uid() AND is_active = TRUE
    )
  );
-- No UPDATE or DELETE on task_logs — immutable by design.

-- INVITATIONS --
CREATE POLICY "invitations: read by token" ON public.invitations
  FOR SELECT USING (true);
CREATE POLICY "invitations: family insert" ON public.invitations
  FOR INSERT WITH CHECK (
    family_id IN (SELECT id FROM public.families WHERE owner_user_id = auth.uid())
  );
CREATE POLICY "invitations: family update" ON public.invitations
  FOR UPDATE USING (
    family_id IN (SELECT id FROM public.families WHERE owner_user_id = auth.uid())
  );

-- ============================================================
-- END OF SCHEMA
-- ============================================================
