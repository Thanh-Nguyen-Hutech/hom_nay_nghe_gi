-- ============================================================================
-- Hôm Nay Nghe Gì? — Production PostgreSQL / Supabase Database Schema
-- Compatible with Supabase Auth (auth.users) and CloudStorageAdapter
-- ============================================================================

-- Enable UUID generation if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS PROFILE & SYNC STATE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name    TEXT,
    avatar_url      TEXT,
    pity_count      SMALLINT NOT NULL DEFAULT 0 CHECK (pity_count >= 0 AND pity_count <= 9),
    streak_current  INTEGER NOT NULL DEFAULT 0 CHECK (streak_current >= 0),
    streak_best     INTEGER NOT NULL DEFAULT 0 CHECK (streak_best >= 0),
    last_spin_date  DATE,
    settings        JSONB NOT NULL DEFAULT '{"soundEnabled": true, "noDuplicate": false, "inventoryCollapsed": false}'::jsonb,
    state_snapshot  JSONB, -- Full offline-first v2 state snapshot for CloudStorageAdapter fast sync
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_streak_best_gte_current CHECK (streak_best >= streak_current)
);

CREATE INDEX IF NOT EXISTS idx_users_last_spin_date ON public.users (last_spin_date);
CREATE INDEX IF NOT EXISTS idx_users_updated_at ON public.users (updated_at DESC);

-- ============================================================================
-- 2. SPIN HISTORY (Audit log & Analytics)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.spin_history (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    song_id     VARCHAR(64) NOT NULL,
    case_id     VARCHAR(40) NOT NULL,
    title       VARCHAR(150) NOT NULL,
    artist      VARCHAR(120) NOT NULL DEFAULT '',
    youtube_id  CHAR(11) NOT NULL CHECK (youtube_id ~ '^[a-zA-Z0-9_-]{11}$'),
    rarity      VARCHAR(10) NOT NULL CHECK (rarity IN ('GOLD', 'RED', 'PINK', 'PURPLE')),
    is_pity     BOOLEAN NOT NULL DEFAULT FALSE,
    spun_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spin_history_user_spun_at
    ON public.spin_history (user_id, spun_at DESC);
CREATE INDEX IF NOT EXISTS idx_spin_history_case_id
    ON public.spin_history (case_id);
CREATE INDEX IF NOT EXISTS idx_spin_history_rarity
    ON public.spin_history (user_id, rarity);

-- ============================================================================
-- 3. COLLECTIONS (Unlocked Built-in Songs per User)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.collections (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    song_id     VARCHAR(64) NOT NULL,
    case_id     VARCHAR(40) NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_collections_user_song UNIQUE (user_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_collections_user_case
    ON public.collections (user_id, case_id);

-- ============================================================================
-- 4. CUSTOM CASES (Shareable User-Created Cases)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.custom_cases (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
    share_slug  VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(50) NOT NULL,
    songs       JSONB NOT NULL CHECK (jsonb_typeof(songs) = 'array' AND jsonb_array_length(songs) BETWEEN 1 AND 50),
    is_public   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_cases_user_id
    ON public.custom_cases (user_id);
CREATE INDEX IF NOT EXISTS idx_custom_cases_share_slug
    ON public.custom_cases (share_slug);
CREATE INDEX IF NOT EXISTS idx_custom_cases_public_recent
    ON public.custom_cases (created_at DESC)
    WHERE is_public = TRUE;

-- ============================================================================
-- 5. AUTO-UPDATE `updated_at` TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_custom_cases_updated_at ON public.custom_cases;
CREATE TRIGGER trg_custom_cases_updated_at
    BEFORE UPDATE ON public.custom_cases
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. ROW-LEVEL SECURITY (RLS) POLICIES (Supabase Standard)
-- ============================================================================
ALTER TABLE public.users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spin_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_cases ENABLE ROW LEVEL SECURITY;

-- Users: each authenticated user can read/insert/update only their own row
CREATE POLICY "users_select_own"
    ON public.users FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "users_insert_own"
    ON public.users FOR INSERT
    WITH CHECK (auth.uid() = id);

CREATE POLICY "users_update_own"
    ON public.users FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Spin History: users can read, insert, and clear only their own history
CREATE POLICY "spin_history_select_own"
    ON public.spin_history FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "spin_history_insert_own"
    ON public.spin_history FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "spin_history_delete_own"
    ON public.spin_history FOR DELETE
    USING (auth.uid() = user_id);

-- Collections: users can read and unlock only their own songs
CREATE POLICY "collections_select_own"
    ON public.collections FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "collections_insert_own"
    ON public.collections FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "collections_delete_own"
    ON public.collections FOR DELETE
    USING (auth.uid() = user_id);

-- Custom Cases: public cases readable by anyone; private cases & writes restricted to owner
CREATE POLICY "custom_cases_select_public_or_own"
    ON public.custom_cases FOR SELECT
    USING (is_public = TRUE OR auth.uid() = user_id);

CREATE POLICY "custom_cases_insert_own"
    ON public.custom_cases FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "custom_cases_update_own"
    ON public.custom_cases FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "custom_cases_delete_own"
    ON public.custom_cases FOR DELETE
    USING (auth.uid() = user_id);
