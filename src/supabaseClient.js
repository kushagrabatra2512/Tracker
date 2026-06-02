import { createClient } from '@supabase/supabase-js';

// ── Credential resolution (checked in priority order) ────────────────────────
//
// 1. VITE_* env vars  (Vercel env named VITE_SUPABASE_URL etc.)
// 2. NEXT_PUBLIC_* env vars  (your current Vercel config)
// 3. Hard-coded values below — always works, no config needed on any device
//
// Supabase URL and publishable/anon keys are public credentials by design.
// Security is enforced by Supabase Row Level Security, not by hiding these values.

const HARD_URL = 'https://wzfwlaxmnsaqllrijyhl.supabase.co';
const HARD_KEY = 'sb_publishable_8EeAIqzQ8dYkSBtWY7Fkdw_JTikvNj0';

const resolvedUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  HARD_URL
).trim();

const resolvedKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  HARD_KEY
).trim();

export const supabase = createClient(resolvedUrl, resolvedKey);

// Always true now — credentials are always available
export const isSupabaseConfigured = () => true;

// Never misconfigured — kept for compatibility with any existing imports
export const isProductionMisconfigured = false;

// No-ops in production (localStorage config was dev-only anyway)
export const saveSupabaseConfig  = () => {};
export const clearSupabaseConfig = () => {};
