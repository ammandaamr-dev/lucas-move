import { createClient } from '@supabase/supabase-js';

// Chave publicável: feita para ficar no navegador. O acesso aos dados é limitado por RLS.
// A chave da IA e a service role ficam só na Edge Function.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://sjanuubwcsykthgwcggf.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_ZKugPoYBezq8d4GtcfQkFA_Q-eAJPv3';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lucas-move-auth' },
});

export async function callGenerator(action) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/lm-generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}`, apikey: SUPABASE_KEY },
    body: JSON.stringify({ action }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Erro ${res.status}`);
  return body;
}
