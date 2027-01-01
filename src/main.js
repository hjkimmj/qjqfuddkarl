import { LAWS, DEFAULT_LAW } from './config/laws.js';
import { searchLaw, fetchLawDetail, normalizeArticles } from './services/lawApi.js';
import { localHighlights, paintText, setHighlightProfile, mergeHighlights, replaceLocalHighlights } from './services/highlight.js';
import {
  supabase, getUser, signIn, signUp, signOut, onAuthChange,
  loadHighlights, replaceArticleHighlights, loadArticleNotes, saveArticleNote, syncLocalHighlights
} from './services/supabase.js';
import { renderHeader } from './components/Header.js';
import { renderLaw } from './components/LawReader.js';
import { renderToc } from './components/TableOfContents.js';
import { initAudio } from './components/AudioPlayer.js';
import { articleLabel, articleNumberLabel } from './utils/text.js';
import './style.css';

let activeLaw = localStorage.getItem('law-study-law') || DEFAULT_LAW;
let articles = [];
let currentUser = null;
let cloudHighlights = [];
let cloudNotes = {};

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
  $('#login-btn').textContent = currentUser ? '계정: ' + (currentUser.email || '로그인됨') : '로그인';
  $('#sync-status').textContent = currentUser
    ? '클라우드 동기화 · ' + currentUser.email
    : '로그인하지 않음 · 이 기기에 저장';
  $('#logout-btn').style.display = currentUser ? '' : 'none';
}

function notesStorageKey(profileId = currentUser?.id || 'guest') {
  return 'law-study-notes-v1:' + encodeURIComponent(String(profileId).toLocaleLowerCase());
}

function readLocalNotes(profileId = currentUser?.id || 'guest') {
  try {
    return JSON.parse(localStorage.getItem(notesStorageKey(profileId)) || '{}');
  } catch {
    return {};
  }
}

function loadLocalArticleNotes(lawKey, profileId = currentUser?.id || 'guest') {
  return readLocalNotes(profileId)[lawKey] || {};
}

function saveLocalArticleNote(lawKey, articleId, content) {
  const all = readLocalNotes();
  all[lawKey] = all[lawKey] || {};
  all[lawKey][articleId] = {
    article_id: articleId,
    content: String(content ?? ''),
    updated_at: new Date().toISOString()
  };
  localStorage.setItem(notesStorageKey(), JSON.stringify(all));
}

async function syncLocalDataToCloud(user) {
  // 이전 이름 프로필 또는 게스트로 저장된 데이터를 로그인 계정으로 옮깁니다.
  const previousProfile = localStorage.getItem('law-study-profile') || 'guest';
  setHighlightProfile(previousProfile);
  const localNotes = readLocalNotes(previousProfile);
  for (const law of LAWS) {
    const localRows = localHighlights(law.key);
    if (localRows.length) await syncLocalHighlights(law.key, localRows);

    const remoteNotes = await loadArticleNotes(law.key);
    const notes = localNotes[law.key] || {};
    for (const [articleId, note] of Object.entries(notes)) {
      const remote = remoteNotes[articleId];
      if (!remote || new Date(note.updated_at || 0) > new Date(remote.updated_at || 0)) {
        await saveArticleNote(law.key, articleId, note.content || '');
      }
    }
  }
  localStorage.setItem('law-study-profile', user.id);
  setHighlightProfile(user.id);
}

async function loadCloudData(lawKey) {
  if (!currentUser) {
    cloudHighlights = [];
    cloudNotes = {};
    return;
  }
  const [highlights, notes] = await Promise.all([
    loadHighlights(lawKey),
    loadArticleNotes(lawKey)
  ]);
  cloudHighlights = highlights;
  replaceLocalHighlights(lawKey, mergeHighlights(localHighlights(lawKey), highlights));
  cloudNotes = notes;
}

async function renderCurrentLaw() {
  if (currentUser) {
    try {
      await loadCloudData(activeLaw);
    } catch (error) {
      console.error(error);
      toast('클라우드 데이터를 불러오지 못했습니다. Supabase 설정과 RLS를 확인해 주세요.');
    }
  } else {
    cloudHighlights = [];
    cloudNotes = {};
  }

  const localNotes = loadLocalArticleNotes(activeLaw);
  const notes = { ...cloudNotes };
  for (const [articleId, localNote] of Object.entries(localNotes)) {
    const cloudNote = notes[articleId];
    if (!cloudNote || new Date(localNote.updated_at || 0) > new Date(cloudNote.updated_at || 0)) {
      notes[articleId] = localNote;
    }
  }
  renderLaw(
    articles,
    readArticle,
    activeLaw,
    notes,
    async (articleId, content) => {
      saveLocalArticleNote(activeLaw, articleId, content);
      if (currentUser) await saveArticleNote(activeLaw, articleId, content);
    },
    async articleId => {
      if (!currentUser) {
        toast('다른 기기와 동기화하려면 로그인해 주세요.');
        return;
      }
      const rows = localHighlights(activeLaw).filter(row => String(row.article_id) === String(articleId));
      await replaceArticleHighlights(activeLaw, articleId, rows);
      cloudHighlights = await loadHighlights(activeLaw);
      refreshHighlights();
    }
  );
  refreshHighlights();
}

async function handleAuthenticatedUser(user, migrate = false) {
  if (!user) {
    updateAuthUI(null);
    localStorage.removeItem('law-study-profile');
    setHighlightProfile('guest');
    cloudHighlights = [];
    cloudNotes = {};
    if (articles.length) await renderCurrentLaw();
    return;
  }

  updateAuthUI(user);
  if (migrate) {
    await syncLocalDataToCloud(user);
  } else {
    localStorage.setItem('law-study-profile', user.id);
    setHighlightProfile(user.id);
  }
  updateAuthUI(user);
  if (articles.length) await renderCurrentLaw();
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
    const cached = !force ? sessionStorage.getItem('law:' + key) : null;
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
      sessionStorage.setItem('law:' + key, JSON.stringify({ meta, payload }));
    }

    articles = normalizeArticles(payload);
    if (!articles.length) throw new Error('법령 본문을 찾지 못했습니다. 법제처 상세 API 응답 구조를 확인해야 합니다.');

    $('#law-meta').textContent = '시행일 ' + formatDate(meta.effective) + ' · 공포일 ' + formatDate(meta.promulgation);
    $('#official-link').href = meta.link || 'https://www.law.go.kr/법령/' + encodeURIComponent(config.name);
    $('#updated-at').textContent = '마지막 확인 ' + new Date().toLocaleString('ko-KR');
    populateStartArticleSelect();
    await renderCurrentLaw();
    renderToc(articles, jumpToArticle);
  } catch (error) {
    $('#law-content').innerHTML =
      '<div class="empty-state"><h3>법령 정보를 불러오지 못했습니다.</h3><p>' +
      escapeText(error.message) +
      '</p><p>API 프록시 주소, Worker의 LAW_OC 및 법제처 등록 도메인을 확인해 주세요.</p>' +
      '<a href="https://www.law.go.kr" target="_blank" rel="noopener">국가법령정보센터에서 직접 확인 ↗</a></div>';
    $('#law-meta').textContent = '법령 API 연결 설정이 필요합니다.';
    console.error(error);
  }
}

function populateStartArticleSelect() {
  const select = $('#start-article-select');
  if (!select) return;
  const previous = select.value;
  select.replaceChildren();
  articles.forEach(article => {
    const option = document.createElement('option');
    option.value = article.id;
    option.textContent = articleNumberLabel(article);
    select.append(option);
  });
  if (articles.some(article => article.id === previous)) select.value = previous;
  else if (select.options.length) select.selectedIndex = 0;
}

function formatDate(value) {
  if (!value) return '정보 없음';
  const digits = String(value).replace(/\D/g, '');
  return digits.length === 8
    ? digits.slice(0, 4) + '.' + digits.slice(4, 6) + '.' + digits.slice(6, 8)
    : value;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  })[char]);
}

function refreshHighlights() {
  const container = $('#law-content');
  if (!container) return;
  const rows = mergeHighlights(localHighlights(activeLaw), cloudHighlights);
  paintText(container, rows, activeLaw);
  const count = $('#highlight-count');
  if (count) count.textContent = '형광펜 ' + rows.length + '개';
}

function jumpToArticle(id) {
  const target = document.querySelector('#article-' + CSS.escape(id));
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
    module.speak(articleLabel(article) + '. ' + article.text, rate, select?.value);
  }).catch(error => {
    console.error('음성 재생 오류:', error);
    toast('음성 재생에 실패했습니다.');
  });
  const audioState = $('#audio-state');
  if (audioState) audioState.textContent = articleLabel(article) + ' 읽는 중';
}

function currentReadableText(startArticleId) {
  const startIndex = Math.max(0, articles.findIndex(article => String(article.id) === String(startArticleId)));
  return articles.slice(startIndex).map(article => articleLabel(article) + '. ' + article.text).join('\n\n');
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
  document.documentElement.style.setProperty('--reader-size', next + 'px');
}

function initSettings() {
  $('#settings-btn')?.addEventListener('click', () => $('#settings-dialog')?.showModal());
  $('#settings-done')?.addEventListener('click', () => $('#settings-dialog')?.close());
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
  const tocPanel = $('.toc-panel');
  const tocOpenButton = $('#toc-open-btn');
  const setTocOpen = isOpen => {
    tocPanel?.classList.toggle('mobile-open', isOpen);
    tocOpenButton?.setAttribute('aria-expanded', String(isOpen));
    if (tocOpenButton) {
      tocOpenButton.textContent = isOpen ? '| >' : '| <';
      tocOpenButton.setAttribute('aria-label', isOpen ? '목차 닫기' : '목차 열기');
    }
  };
  tocOpenButton?.addEventListener('click', () => {
    setTocOpen(!tocPanel?.classList.contains('mobile-open'));
  });
  document.addEventListener('pointerdown', event => {
    if (!tocPanel?.classList.contains('mobile-open')) return;
    if (tocPanel.contains(event.target) || tocOpenButton?.contains(event.target)) return;
    setTocOpen(false);
  });
  $('#toc-collapse')?.addEventListener('click', () => {
    if (window.matchMedia('(max-width: 1050px)').matches) setTocOpen(false);
    else tocPanel?.classList.toggle('collapsed');
  });
  $('#toc-filter')?.addEventListener('input', () => renderToc(articles, jumpToArticle));
  $('#refresh-law')?.addEventListener('click', () => loadLaw(activeLaw, true));
}

function initAuth() {
  $('#login-btn')?.addEventListener('click', () => {
    if (!supabase) {
      toast('Supabase URL과 anon key 설정이 필요합니다.');
      return;
    }
    $('#auth-message').textContent = supabase
      ? ''
      : '로그인 서비스 설정이 아직 완료되지 않았습니다. 관리자에게 Supabase 환경변수 설정을 요청해 주세요.';
    $('#auth-dialog')?.showModal();
    $('#email-input')?.focus();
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
      const { user } = await signIn(email, password);
      await handleAuthenticatedUser(user, true);
      $('#password-input').value = '';
      $('#auth-dialog').close();
      toast('로그인 및 클라우드 동기화가 완료되었습니다.');
    } catch (error) {
      message.textContent = error.message || '로그인하지 못했습니다.';
    } finally {
      button.disabled = false;
    }
  });

  $('#email-signup-btn')?.addEventListener('click', async () => {
    const email = $('#email-input').value.trim();
    const password = $('#password-input').value;
    const message = $('#auth-message');
    if (!email || !password) {
      message.textContent = '이메일과 비밀번호를 입력해 주세요.';
      return;
    }
    if (password.length < 8) {
      message.textContent = '비밀번호는 8자 이상 입력해 주세요.';
      return;
    }
    const button = $('#email-signup-btn');
    button.disabled = true;
    message.textContent = '회원가입 중…';
    try {
      const { user, session } = await signUp(email, password);
      if (!session || !user) {
        message.textContent = '가입은 처리됐지만 이메일 확인이 필요하도록 설정되어 있습니다. Supabase Authentication 설정에서 Confirm email을 끈 뒤 다시 시도해 주세요.';
        return;
      }
      await handleAuthenticatedUser(user, true);
      $('#password-input').value = '';
      $('#auth-dialog').close();
      toast('회원가입 및 클라우드 동기화가 완료되었습니다.');
    } catch (error) {
      message.textContent = error.message || '회원가입에 실패했습니다.';
    } finally {
      button.disabled = false;
    }
  });

  $('#password-input')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#email-login-btn')?.click();
    }
  });

  $('#logout-btn')?.addEventListener('click', async () => {
    try {
      await signOut();
      $('#settings-dialog')?.close();
      await handleAuthenticatedUser(null);
      toast('로그아웃되었습니다.');
    } catch (error) {
      toast(error.message || '로그아웃하지 못했습니다.');
    }
  });

  if (!supabase) {
    // 인증 설정이 누락되어도 로그인 창은 열리게 하여 사용자가 원인을 확인할 수 있도록 합니다.
    $('#login-btn').disabled = false;
    $('#login-btn').title = '로그인 및 회원가입';
    $('#sync-status').textContent = '계정 동기화 설정 필요';
    return;
  }

  onAuthChange((event, session) => {
    queueMicrotask(async () => {
      const user = session?.user || null;
      if (user?.id === currentUser?.id) return;
      try {
        const shouldMigrate = Boolean(user && localStorage.getItem('law-study-profile') !== user.id);
        await handleAuthenticatedUser(user, shouldMigrate);
      } catch (error) {
        console.error(error);
        toast('계정 데이터 동기화에 실패했습니다: ' + error.message);
      }
    });
  });
}

async function boot() {
  initSelectionTools();
  initSettings();
  initAuth();
  initAudio(startArticleId => currentReadableText(startArticleId));
  setHighlightProfile(localStorage.getItem('law-study-profile') || 'guest');
  updateAuthUI(null);
  changeFontSize(0);
  if (supabase) {
    try {
      const user = await getUser();
      if (user) {
        const shouldMigrate = localStorage.getItem('law-study-profile') !== user.id;
        await handleAuthenticatedUser(user, shouldMigrate);
      }
    } catch (error) {
      console.error('세션 확인 오류:', error);
    }
  }
  await loadLaw(activeLaw);

  if ($('#auto-refresh')?.checked) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible' && $('#auto-refresh')?.checked) loadLaw(activeLaw, true);
    }, 6 * 60 * 60 * 1000);
  }
}

boot();
