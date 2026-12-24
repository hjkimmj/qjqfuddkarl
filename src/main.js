import { LAWS, DEFAULT_LAW } from './config/laws.js';
import { searchLaw, fetchLawDetail, normalizeArticles } from './services/lawApi.js';
import { localHighlights, paintText, setHighlightProfile } from './services/highlight.js';
import { renderHeader } from './components/Header.js';
import { renderLaw } from './components/LawReader.js';
import { renderToc } from './components/TableOfContents.js';
import { initAudio } from './components/AudioPlayer.js';
import { articleLabel, articleNumberLabel } from './utils/text.js';
import './style.css';

let activeLaw = localStorage.getItem('law-study-law') || DEFAULT_LAW;
let articles = [];
let currentProfile = localStorage.getItem('law-study-profile') || '';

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

function updateAuthUI(profile) {
  currentProfile = String(profile || '').trim();
  $('#login-btn').textContent = currentProfile ? 'ID: ' + currentProfile : '로그인';
  $('#sync-status').textContent = currentProfile
    ? '이 기기에 저장 · ' + currentProfile
    : '로그인하지 않음 · 이 기기에 저장';
  $('#logout-btn').style.display = currentProfile ? '' : 'none';
}

function notesStorageKey() {
  const profile = currentProfile.trim().toLocaleLowerCase();
  return 'law-study-notes-v1:' + (profile ? encodeURIComponent(profile) : 'guest');
}

function migrateGuestDataToProfile(name) {
  if (localStorage.getItem('law-study-profile-initialized')) return;
  const profileKey = String(name).trim().toLocaleLowerCase();
  const encoded = encodeURIComponent(profileKey);
  const guestHighlights = 'law-study-highlights-v2';
  const profileHighlights = guestHighlights + ':' + encoded;
  const guestNotes = 'law-study-notes-v1:guest';
  const profileNotes = 'law-study-notes-v1:' + encoded;

  if (!localStorage.getItem(profileHighlights) && localStorage.getItem(guestHighlights)) {
    localStorage.setItem(profileHighlights, localStorage.getItem(guestHighlights));
  }
  if (!localStorage.getItem(profileNotes) && localStorage.getItem(guestNotes)) {
    localStorage.setItem(profileNotes, localStorage.getItem(guestNotes));
  }
  localStorage.setItem('law-study-profile-initialized', '1');
}

function readLocalNotes() {
  try {
    return JSON.parse(localStorage.getItem(notesStorageKey()) || '{}');
  } catch {
    return {};
  }
}

function loadLocalArticleNotes(lawKey) {
  return readLocalNotes()[lawKey] || {};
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

async function renderCurrentLaw() {
  const notes = loadLocalArticleNotes(activeLaw);
  renderLaw(
    articles,
    readArticle,
    activeLaw,
    notes,
    async (articleId, content) => saveLocalArticleNote(activeLaw, articleId, content),
    async () => refreshHighlights()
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
    if (!articles.length) {
      throw new Error('법령 검색은 응답했지만 조문 본문을 찾지 못했습니다. 법제처 상세 API 응답 구조를 확인해야 합니다.');
    }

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
  const rows = localHighlights(activeLaw);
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
    $('#auth-message').textContent = '';
    $('#profile-input').value = currentProfile;
    $('#auth-dialog')?.showModal();
    $('#profile-input')?.focus();
  });

  $('#profile-login-btn')?.addEventListener('click', async () => {
    const input = $('#profile-input');
    const name = input.value.trim().replace(/\s+/g, ' ');
    const message = $('#auth-message');
    if (!name) {
      message.textContent = '사용할 이름 또는 ID를 입력해 주세요.';
      input.focus();
      return;
    }
    if (name.length > 32) {
      message.textContent = 'ID는 32자 이내로 입력해 주세요.';
      return;
    }
    const button = $('#profile-login-btn');
    button.disabled = true;
    message.textContent = '저장된 데이터를 불러오는 중…';
    try {
      migrateGuestDataToProfile(name);
      localStorage.setItem('law-study-profile', name);
      setHighlightProfile(name);
      updateAuthUI(name);
      await renderCurrentLaw();
      $('#auth-dialog').close();
      toast(name + ' 프로필을 불러왔습니다.');
    } catch (error) {
      message.textContent = error.message || '프로필을 불러오지 못했습니다.';
    } finally {
      button.disabled = false;
    }
  });

  $('#profile-input')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#profile-login-btn')?.click();
    }
  });

  $('#logout-btn')?.addEventListener('click', async () => {
    localStorage.removeItem('law-study-profile');
    setHighlightProfile('');
    updateAuthUI('');
    $('#settings-dialog')?.close();
    await renderCurrentLaw();
    toast('로그아웃되었습니다. 게스트 저장 모드로 전환했습니다.');
  });
}

async function boot() {
  initSelectionTools();
  initSettings();
  initAuth();
  initAudio(startArticleId => currentReadableText(startArticleId));
  currentProfile = localStorage.getItem('law-study-profile') || '';
  setHighlightProfile(currentProfile);
  updateAuthUI(currentProfile);
  changeFontSize(0);
  await loadLaw(activeLaw, true);

  if ($('#auto-refresh')?.checked) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible' && $('#auto-refresh')?.checked) loadLaw(activeLaw, true);
    }, 6 * 60 * 60 * 1000);
  }
}

boot();
