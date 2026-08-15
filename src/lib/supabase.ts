import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.PUBLIC_SUPABASE_URL as string;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string;

// Safe for the browser: publishable/anon key, guarded by row-level security.
export const supabase = createClient(url, key, {
  auth: { persistSession: false },
});
