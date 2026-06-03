import { createClient } from '@supabase/supabase-js';

// ── Replace these two values with your own from supabase.com ──────────────────
// Dashboard → Project Settings → API
const SUPABASE_URL  = 'https://qxyfnzbmmaedqukpujfg.supabase.co/rest/v1/';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4eWZuemJtbWFlZHF1a3B1amZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0NTA0NDMsImV4cCI6MjA5NjAyNjQ0M30.su5cijhsbI_jHZjcnczq80x_J8KQU7D_Ht2HBnq0Gns';
// ─────────────────────────────────────────────────────────────────────────────

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);
