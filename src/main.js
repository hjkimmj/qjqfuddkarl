import { LAWS, DEFAULT_LAW } from './config/laws.js';
import { searchLaw, fetchLawDetail, normalizeArticles } from './services/lawApi.js';
import { localHighlights, paintText } from './services/highlight.js';
import {
  supabase, getUser, signIn, signOut, onAuthChange,
  loadHighlights, replaceArticleHighlights, syncLocalHighlights,
  loadArticleNotes, saveArticleNote
} from './services/supabase.js';
import { renderHeader } from './components/Header.js';
import { renderLaw } from './components/LawReader.js';
import { renderToc } from './components/TableOfContents.js';
import { initAudio } from './components/AudioPlayer.js';
import './style.css';

let activeLaw = localStorage.getItem('law-study-law') || DEFAULT_LAW;
let articles = [];
let lawMeta = null;
let cloudHighlights = [];
let currentUser = null;

const $ = selector => document.querySelector(selector);

function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function setActiveTab() {
  renderHeader(activeLaw, loadLaw);
}

function updateAuthUI(user) {
  currentUser = user || null;
  $('#login-btn').textContent = currentUser ? '계정 연결됨' : '로그인';
  $('#sync-status').textContent = currentUser
    ? `동기화 중 · ${currentUser.email || '로그인 계정'}`
    : '로그인하지 않음 · 이 기기에 저장';
  $('#logout-btn').style.display = currentUser ? '' : 'none';
}

async function renderCurrentLaw() {
  let notes = {};
  if (currentUser) {
    try {
      await syncLocalHighlights(activeLaw, localHighlights(activeLaw));
      notes = await loadArticleNotes(activeLaw);
      cloudHighlights = await loadHighlights(activeLaw);
    } catch (error) {
      console.error(error);
      toast('계정 데이터를 불러오지 못했습니다. Supabase 설정과 RLS를 확인해 주세요.');
    }
  } else {
    cloudHighlights = [];
  }

  renderLaw(
    articles,
    readArticle,
    activeLaw,
    notes,
    async (articleId, content) => {
      if (!currentUser) throw new Error('메모 저장은 로그인 후 사용할 수 있습니다.');
      await saveArticleNote(activeLaw, articleId, content);
    },
    async articleId => {
      if (!currentUser) return;
      const rows = localHighlights(activeLaw).filter(row => String(row.article_id) === String(articleId));
      await replaceArticleHighlights(activeLaw, articleId, rows);
      cloudHighlights = await loadHighlights(activeLaw);
      refreshHighlights();
    }
  );
  refreshHighlights();
}

async function loadLaw(key, force = false) {
  activeLaw = key;
  localStorage.setItem('law-study-law', key);
  setActiveTab();

  const config = LAWS.find(law => law.key === key);
  if (!config) {
    toast('법령 설정을 확인해 주세요.');
    return;
  }

  $('#law-title').textContent = config.name;
  $('#law-content').innerHTML = '<div class="loading-state"><div class="loader"></div><p>최신 법령을 확인하고 있습니다.</p></div>';

  try {
    const cached = !force ? sessionStorage.getItem(`law:${key}`) : null;
    let meta;
    let payload;

    if (cached) {
      const parsed = JSON.parse(cached);
      meta = parsed.meta;
      payload = parsed.payload;
    } else {
      meta = await searchLaw(config.query);
      if (!meta.mst) throw new Error('검색 결과에서 법령일련번호(MST)를 확인하지 못했습니다.');
      payload = await fetchLawDetail(meta.mst);
      sessionStorage.setItem(`law:${key}`, JSON.stringify({ meta, payload }));
    }

    lawMeta = meta;
    articles = normalizeArticles(payload);
    if (!articles.length) {
      throw new Error('법령 검색은 응답했지만 조문 본문을 찾지 못했습니다. 법제처 상세 API 응답 구조를 확인해야 합니다.');
    }

    $('#law-meta').textContent = `시행일 ${formatDate(meta.effective)} · 공포일 ${formatDate(meta.promulgation)}`;
    $('#official-link').href = meta.link || `https://www.law.go.kr/법령/${encodeURIComponent(config.name)}`;
    $('#updated-at').textContent = `마지막 확인 ${new Date().toLocaleString('ko-KR')}`;

    await renderCurrentLaw();
    renderToc(articles, jumpToArticle);
  } catch (error) {
    $('#law-content').innerHTML = `
      <div class="empty-state">
        <h3>법령 정보를 불러오지 못했습니다.</h3>
        <p>${escapeText(error.message)}</p>
        <p>API 프록시 주소, Worker의 LAW_OC 및 법제처 등록 도메인을 확인해 주세요.</p>
        <a href="https://www.law.go.kr" target="_blank" rel="noopener">국가법령정보센터에서 직접 확인 ↗</a>
      </div>`;
    $('#law-meta').textContent = '법령 API 연결 설정이 필요합니다.';
    console.error(error);
  }
}

function formatDate(value) {
  if (!value) return '정보 없음';
  const digits = String(value).replace(/\D/g, '');
  return digits.length === 8 ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}` : value;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  })[char]);
}

function refreshHighlights() {
  const container = $('#law-content');
  if (!container) return;
  const rows = [...localHighlights(activeLaw), ...cloudHighlights];
  paintText(container, rows, activeLaw);
  const count = $('#highlight-count');
  if (count) count.textContent = `형광펜 ${rows.length}개`;
}

function jumpToArticle(id) {
  const target = document.querySelector(`#article-${CSS.escape(id)}`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  target.classList.add('focused');
  setTimeout(() => target.classList.remove('focused'), 1500);
}

function readArticle(id) {
  const article = articles.find(item => String(item.id) === String(id));
  if (!article) return;
  window.speechSynthesis?.cancel();
  const rate = localStorage.getItem('law-study-rate') || '1';
  const select = $('#voice-select');
  import('./services/speech.js').then(module => {
    module.speak(`${articleLabelText(article)}. ${article.text}`, rate, select?.value);
  }).catch(error => {
    console.error('음성 재생 오류:', error);
    toast('음성 재생에 실패했습니다.');
  });
  const audioState = $('#audio-state');
  if (audioState) audioState.textContent = `${articleLabelText(article)} 읽는 중`;
}

function articleLabelText(article) {
  const number = String(article.number).replace(/^0+/, '');
  return `제${number}조${article.title ? ` ${article.title}` : ''}`;
}

function currentReadableText() {
  return [...document.querySelectorAll('.article-block')].map(node => {
    const heading = node.querySelector('h2')?.textContent || '';
    const paragraph = node.querySelector('.article-text');
    return `${heading}. ${paragraph?.dataset.raw || paragraph?.textContent || ''}`;
  }).join('\n\n');
}

function initSelectionTools() {
  $('#font-size-up')?.addEventListener('click', () => changeFontSize(1));
  $('#font-size-down')?.addEventListener('click', () => changeFontSize(-1));
  $('#clear-selection')?.addEventListener('click', () => window.getSelection()?.removeAllRanges());
}

function changeFontSize(delta) {
  const current = Number(localStorage.getItem('law-study-font-size') || 17);
  const next = Math.max(14, Math.min(23, current + delta));
  localStorage.setItem('law-study-font-size', next);
  document.documentElement.style.setProperty('--reader-size', `${next}px`);
}

function initSettings() {
  $('#settings-btn')?.addEventListener('click', () => $('#settings-dialog')?.showModal());
  const weight = $('#font-weight');
  if (weight) {
    weight.value = localStorage.getItem('law-study-weight') || '400';
    weight.addEventListener('change', event => {
      localStorage.setItem('law-study-weight', event.target.value);
      document.documentElement.style.setProperty('--reader-weight', event.target.value);
    });
  }
  const autoRefresh = $('#auto-refresh');
  if (autoRefresh) {
    autoRefresh.checked = localStorage.getItem('law-study-auto-refresh') !== 'false';
    autoRefresh.addEventListener('change', event => localStorage.setItem('law-study-auto-refresh', event.target.checked));
  }
  $('#toc-collapse')?.addEventListener('click', () => $('.toc-panel')?.classList.toggle('collapsed'));
  $('#toc-filter')?.addEventListener('input', () => renderToc(articles, jumpToArticle));
  $('#refresh-law')?.addEventListener('click', () => loadLaw(activeLaw, true));
}

function initAuth() {
  $('#login-btn')?.addEventListener('click', () => {
    if (currentUser) {
      toast('이미 로그인되어 있습니다. 로그아웃은 환경 설정에서 할 수 있습니다.');
      return;
    }
    $('#auth-message').textContent = '';
    $('#auth-dialog')?.showModal();
  });

  $('#email-login-btn')?.addEventListener('click', async () => {
    const email = $('#email-input').value.trim();
    const password = $('#password-input').value;
    const message = $('#auth-message');
    if (!email || !password) {
      message.textContent = '이메일과 비밀번호를 입력해 주세요.';
      return;
    }
    const button = $('#email-login-btn');
    button.disabled = true;
    message.textContent = '로그인 중…';
    try {
      await signIn(email, password);
      $('#auth-dialog').close();
      $('#password-input').value = '';
      toast('로그인되었습니다.');
    } catch (error) {
      message.textContent = error.message || '로그인하지 못했습니다.';
    } finally {
      button.disabled = false;
    }
  });

  $('#logout-btn')?.addEventListener('click', async () => {
    try {
      await signOut();
      $('#settings-dialog')?.close();
      toast('로그아웃되었습니다.');
    } catch (error) {
      toast(error.message || '로그아웃하지 못했습니다.');
    }
  });

  if (!supabase) {
    $('#login-btn').disabled = true;
    $('#login-btn').title = 'GitHub Actions에 Supabase 환경변수를 등록해야 합니다.';
    $('#sync-status').textContent = 'Supabase 설정 필요';
    return;
  }

  onAuthChange((_event, session) => {
    // Supabase auth callback 안에서 DB 요청을 직접 실행하지 않도록 다음 작업으로 넘깁니다.
    queueMicrotask(async () => {
      const user = session?.user || null;
      const changed = currentUser?.id !== user?.id;
      updateAuthUI(user);
      if (changed && articles.length) {
        try {
          await renderCurrentLaw();
          toast(user ? '계정 데이터가 동기화되었습니다.' : '로컬 저장 모드로 전환했습니다.');
        } catch (error) {
          console.error(error);
        }
      }
    });
  });
}

async function boot() {
  initSelectionTools();
  initSettings();
  initAuth();
  initAudio(currentReadableText);
  changeFontSize(0);
  try {
    currentUser = await getUser();
    updateAuthUI(currentUser);
  } catch (error) {
    console.error(error);
  }
  await loadLaw(activeLaw, true);

  if ($('#auto-refresh')?.checked) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible' && $('#auto-refresh')?.checked) loadLaw(activeLaw, true);
    }, 6 * 60 * 60 * 1000);
  }
}

boot();
