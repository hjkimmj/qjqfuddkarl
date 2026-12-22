import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && anon ? createClient(url, anon) : null;

export async function getUser() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user || null;
}
export async function signIn(email, password) {
  if (!supabase) throw new Error('Supabase 환경변수가 설정되지 않았습니다.');
  return supabase.auth.signInWithPassword({ email, password });
}
export async function signUp(email, password) {
  if (!supabase) throw new Error('Supabase 환경변수가 설정되지 않았습니다.');
  return supabase.auth.signUp({ email, password });
}
export async function signOut() { if (supabase) await supabase.auth.signOut(); }

export async function loadHighlights(lawKey) {
  if (!supabase) return null;
  const user = await getUser();
  if (!user) return null;
  const { data, error } = await supabase.from('highlights')
    .select('*').eq('user_id', user.id).eq('law_key', lawKey);
  if (error) throw error;
  return data || [];
}
export async function saveHighlight(record) {
  if (!supabase) return;
  const user = await getUser();
  if (!user) return;
  const { error } = await supabase.from('highlights').upsert({
    ...record, user_id: user.id, updated_at: new Date().toISOString()
  }, { onConflict: 'user_id,law_key,article_id,quote,color' });
  if (error) throw error;
}
export async function deleteHighlight(record) {
  if (!supabase) return;
  const user = await getUser();
  if (!user) return;
  const { error } = await supabase.from('highlights').delete()
    .eq('user_id', user.id).eq('law_key', record.law_key)
    .eq('article_id', record.article_id).eq('quote', record.quote)
    .eq('color', record.color);
  if (error) throw error;
}