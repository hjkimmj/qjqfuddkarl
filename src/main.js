import { LAWS, DEFAULT_LAW } from './config/laws.js';
import { searchLaw, fetchLawDetail, normalizeArticles } from './services/lawApi.js';
import { supabase, getUser, signIn, signUp, signOut, loadHighlights, saveHighlight } from './services/supabase.js';
import { localHighlights, storeLocalHighlight, paintText, mergeHighlights } from './services/highlight.js';
import { renderHeader } from './components/Header.js';
import { renderLaw } from './components/LawReader.js';
import { renderToc } from './components/TableOfContents.js';
import { initAudio } from './components/AudioPlayer.js';
import { plainText } from './utils/text.js';
import './style.css';

let activeLaw = localStorage.getItem('law-study-law') || DEFAULT_LAW;
let articles = [];
let currentHighlights = [];
let lawMeta = null;
let selectionColor = 'yellow';
let user = null;
const $ = s => document.querySelector(s);
const toast = message => {
  const el = $('#toast'); el.textContent = message; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
};
function setSyncStatus() { $('#sync-status').textContent = user ? '☁ 동기화 사용 중' : '로컬 모드'; }
function setActiveTab() { renderHeader(activeLaw, loadLaw); }

async function loadLaw(key, force = false) {
  activeLaw = key; localStorage.setItem('law-study-law', key); setActiveTab();
  const config = LAWS.find(l => l.key === key);
  $('#law-title').textContent = config.name;
  $('#law-content').innerHTML = '<div class="loading-state"><div class="loader"></div><p>최신 법령을 확인하고 있습니다.</p></div>';
  try {
    const cached = !force ? sessionStorage.getItem(`law:${key}`) : null;
    let meta, payload;
    if (cached) {
      const parsed = JSON.parse(cached); meta = parsed.meta; payload = parsed.payload;
    } else {
      meta = await searchLaw(config.query);
      if (!meta.id) throw new Error('법령 식별번호를 확인하지 못했습니다.');
      payload = await fetchLawDetail(meta.id);
      sessionStorage.setItem(`law:${key}`, JSON.stringify({ meta, payload }));
    }
    lawMeta = meta;
    articles = normalizeArticles(payload);
    $('#law-meta').textContent = `시행일 ${formatDate(meta.effective)} · 공포일 ${formatDate(meta.promulgation)}`;
    $('#official-link').href = meta.link || `https://www.law.go.kr/법령/${encodeURIComponent(config.name)}`;
    $('#updated-at').textContent = `마지막 확인 ${new Date().toLocaleString('ko-KR')}`;
    renderLaw(articles, readArticle);
    renderToc(articles, jumpToArticle);
    await refreshHighlights();
  } catch (error) {
    $('#law-content').innerHTML = `<div class="empty-state"><h3>법령 정보를 불러오지 못했습니다.</h3><p>${escapeText(error.message)}</p><p>README의 API 인증키와 Worker 배포 설정을 확인해 주세요.</p><a href="https://www.law.go.kr" target="_blank" rel="noopener">국가법령정보센터에서 직접 확인 ↗</a></div>`;
    $('#law-meta').textContent = '법령 API 연결 설정이 필요합니다.';
    console.error(error);
  }
}
function formatDate(v) {
  if (!v) return '정보 없음';
  const s = String(v).replace(/\\D/g,'');
  return s.length === 8 ? `${s.slice(0,4)}.${s.slice(4,6)}.${s.slice(6,8)}` : v;
}
function escapeText(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
async function refreshHighlights() {
  const local = localHighlights(activeLaw);
  try {
    const cloud = await loadHighlights(activeLaw);
    currentHighlights = mergeHighlights(local, cloud || []);
  } catch (e) { currentHighlights = local; console.warn(e); }
  paintText($('#law-content'), currentHighlights, activeLaw);
  $('#highlight-count').textContent = `형광펜 ${currentHighlights.length}개`;
}
function jumpToArticle(id) {
  const target = $(`#article-${CSS.escape(id)}`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  target.classList.add('focused'); setTimeout(() => target.classList.remove('focused'), 1500);
}
function readArticle(id) {
  const article = articles.find(a => a.id === id);
  if (!article) return;
  window.speechSynthesis?.cancel();
  const rate = localStorage.getItem('law-study-rate') || '1';
  const select = $('#voice-select');
  const { speak } = window.__lawSpeech || {};
  import('./services/speech.js').then(m => m.speak(`${articleLabelText(article)}. ${article.text}`, rate, select.value));
  $('#audio-state').textContent = `${articleLabelText(article)} 읽는 중`;
}
function articleLabelText(a) {
  const n = String(a.number).replace(/^0+/, '');
  return `제${n}조${a.title ? ` ${a.title}` : ''}`;
}
function currentReadableText() {
  const articleNodes = [...document.querySelectorAll('.article-block')];
  return articleNodes.map(n => `${n.querySelector('h2')?.textContent || ''}. ${n.querySelector('.article-text')?.dataset.raw || n.querySelector('.article-text')?.textContent || ''}`).join('\\n\\n');
}
function applyHighlight() {
  const selection = window.getSelection();
  const quote = selection?.toString().trim();
  if (!quote) { toast('먼저 법령 문장을 드래그해 선택해 주세요.'); return; }
  const node = selection.anchorNode?.parentElement?.closest('[data-article-id]');
  const endNode = selection.focusNode?.parentElement?.closest('[data-article-id]');
  if (!node || node !== endNode) { toast('형광펜은 하나의 조문 안에서 선택해 주세요.'); return; }
  const record = { law_key: activeLaw, article_id: node.dataset.articleId, quote, color: selectionColor };
  currentHighlights = storeLocalHighlight(activeLaw, record);
  paintText($('#law-content'), currentHighlights, activeLaw);
  saveHighlight(record).then(() => {
    if (user) toast('형광펜이 저장되고 동기화되었습니다.');
    else toast('이 기기에 저장했습니다. 로그인하면 기기 간 동기화됩니다.');
  }).catch(e => { console.error(e); toast('클라우드 저장에 실패했습니다. 로컬에는 저장되어 있습니다.'); });
  selection.removeAllRanges();
  $('#highlight-count').textContent = `형광펜 ${currentHighlights.length}개`;
}
function initSelectionTools() {
  document.querySelectorAll('.swatch').forEach(b => b.addEventListener('click', () => {
    selectionColor = b.dataset.color;
    document.querySelectorAll('.swatch').forEach(x => x.classList.toggle('active', x === b));
    applyHighlight();
  }));
  $('#clear-selection').addEventListener('click', () => window.getSelection()?.removeAllRanges());
  $('#font-size-up').addEventListener('click', () => changeFontSize(1));
  $('#font-size-down').addEventListener('click', () => changeFontSize(-1));
}
function changeFontSize(delta) {
  const current = Number(localStorage.getItem('law-study-font-size') || 17);
  const next = Math.max(14, Math.min(23, current + delta));
  localStorage.setItem('law-study-font-size', next);
  document.documentElement.style.setProperty('--reader-size', `${next}px`);
}
function initSettings() {
  $('#settings-btn').addEventListener('click', () => $('#settings-dialog').showModal());
  $('#font-weight').value = localStorage.getItem('law-study-weight') || '400';
  $('#font-weight').addEventListener('change', e => {
    localStorage.setItem('law-study-weight', e.target.value);
    document.documentElement.style.setProperty('--reader-weight', e.target.value);
  });
  $('#auto-refresh').checked = localStorage.getItem('law-study-auto-refresh') !== 'false';
  $('#auto-refresh').addEventListener('change', e => localStorage.setItem('law-study-auto-refresh', e.target.checked));
  $('#toc-collapse').addEventListener('click', () => $('.toc-panel').classList.toggle('collapsed'));
  $('#toc-filter').addEventListener('input', () => renderToc(articles, jumpToArticle));
  $('#refresh-law').addEventListener('click', () => loadLaw(activeLaw, true));
}
function initAuth() {
  $('#login-btn').addEventListener('click', () => $('#auth-dialog').showModal());
  $('#email-login-btn').addEventListener('click', async () => {
    try {
      const { error } = await signIn($('#email-input').value, $('#password-input').value);
      if (error) throw error;
      user = await getUser(); $('#auth-dialog').close(); setSyncStatus(); await refreshHighlights(); toast('로그인되었습니다.');
    } catch (e) { $('#auth-message').textContent = e.message; }
  });
  $('#signup-btn').addEventListener('click', async () => {
    try {
      const { error } = await signUp($('#email-input').value, $('#password-input').value);
      if (error) throw error;
      $('#auth-message').textContent = '가입 요청을 보냈습니다. 이메일 인증을 확인해 주세요.';
    } catch (e) { $('#auth-message').textContent = e.message; }
  });
  $('#logout-btn').addEventListener('click', async () => {
    await signOut(); user = null; setSyncStatus(); $('#settings-dialog').close(); await refreshHighlights(); toast('로그아웃되었습니다.');
  });
}
async function boot() {
  initSelectionTools(); initSettings(); initAuth();
  initAudio(currentReadableText);
  changeFontSize(0);
  user = await getUser(); setSyncStatus();
  if (supabase) supabase.auth.onAuthStateChange(async (_event, session) => {
    user = session?.user || null; setSyncStatus(); await refreshHighlights();
  });
  // 앱을 열 때마다 현행 법령을 다시 조회합니다.
  await loadLaw(activeLaw, true);
  if ($('#auto-refresh').checked) {
    // 열린 화면에서도 6시간마다 최신 시행 법령을 확인합니다.
    window.setInterval(() => {
      if (document.visibilityState === 'visible' && $('#auto-refresh').checked) {
        loadLaw(activeLaw, true);
      }
    }, 6 * 60 * 60 * 1000);
  }
}
boot();
