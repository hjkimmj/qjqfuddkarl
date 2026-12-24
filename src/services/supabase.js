import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && anon
  ? createClient(url, anon, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export async function getUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user || null;
}

export async function signIn(email, password) {
  if (!supabase) throw new Error('Supabase 환경변수가 설정되지 않았습니다.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUp(email, password) {
  if (!supabase) throw new Error('Supabase 환경변수가 설정되지 않았습니다.');
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function onAuthChange(callback) {
  if (!supabase) return { data: { subscription: { unsubscribe() {} } } };
  return supabase.auth.onAuthStateChange(callback);
}

export async function loadHighlights(lawKey) {
  if (!supabase) return [];
  const user = await getUser();
  if (!user) return [];
  const { data, error } = await supabase.from('highlights')
    .select('*').eq('user_id', user.id).eq('law_key', lawKey);
  if (error) throw error;
  return data || [];
}

export async function syncLocalHighlights(lawKey, rows) {
  if (!supabase || !rows?.length) return;
  const user = await getUser();
  if (!user) return;
  const records = rows.map(row => ({
    user_id: user.id,
    law_key: lawKey,
    article_id: row.article_id,
    quote: row.quote,
    start: row.start,
    end: row.end,
    color: row.color
  }));
  const { error } = await supabase.from('highlights').upsert(records, {
    onConflict: 'user_id,law_key,article_id,quote,color'
  });
  if (error) throw error;
}

export async function replaceArticleHighlights(lawKey, articleId, rows) {
  if (!supabase) return;
  const user = await getUser();
  if (!user) return;
  const { error: deleteError } = await supabase.from('highlights')
    .delete().eq('user_id', user.id).eq('law_key', lawKey).eq('article_id', articleId);
  if (deleteError) throw deleteError;

  const records = (rows || []).map(row => ({
    user_id: user.id,
    law_key: lawKey,
    article_id: row.article_id,
    quote: row.quote,
    start: row.start,
    end: row.end,
    color: row.color
  }));
  if (records.length) {
    const { error } = await supabase.from('highlights').insert(records);
    if (error) throw error;
  }
}

export async function loadArticleNotes(lawKey) {
  if (!supabase) return {};
  const user = await getUser();
  if (!user) return {};
  const { data, error } = await supabase.from('article_notes')
    .select('article_id, content, updated_at')
    .eq('user_id', user.id).eq('law_key', lawKey);
  if (error) throw error;
  return Object.fromEntries((data || []).map(row => [row.article_id, row]));
}

export async function saveArticleNote(lawKey, articleId, content) {
  if (!supabase) throw new Error('로그인 설정을 확인해 주세요.');
  const user = await getUser();
  if (!user) throw new Error('로그인이 필요합니다.');
  const { error } = await supabase.from('article_notes').upsert({
    user_id: user.id,
    law_key: lawKey,
    article_id: articleId,
    content,
    updated_at: new Date().toISOString()
  }, { onConflict: 'user_id,law_key,article_id' });
  if (error) throw error;
}
