
import { LAWS, DEFAULT_LAW } from './config/laws.js';

import {
  searchLaw,
  fetchLawDetail,
  normalizeArticles
} from './services/lawApi.js';

import {
  localHighlights,
  paintText
} from './services/highlight.js';

import { renderHeader } from './components/Header.js';
import { renderLaw } from './components/LawReader.js';
import { renderToc } from './components/TableOfContents.js';
import { initAudio } from './components/AudioPlayer.js';

import './style.css';

let activeLaw = localStorage.getItem('law-study-law') || DEFAULT_LAW;
let articles = [];
let lawMeta = null;

const $ = selector => document.querySelector(selector);

function toast(message) {
  const el = $('#toast');
  if (!el) return;

  el.textContent = message;
  el.classList.add('show');

  setTimeout(() => {
    el.classList.remove('show');
  }, 2600);
}

function setActiveTab() {
  renderHeader(activeLaw, loadLaw);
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

  $('#law-content').innerHTML = `
    <div class="loading-state">
      <div class="loader"></div>
      <p>최신 법령을 확인하고 있습니다.</p>
    </div>
  `;

  try {
    const cached = !force
      ? sessionStorage.getItem(`law:${key}`)
      : null;

    let meta;
    let payload;

    if (cached) {
      const parsed = JSON.parse(cached);
      meta = parsed.meta;
      payload = parsed.payload;
    } else {
      meta = await searchLaw(config.query);

      if (!meta.id) {
        throw new Error('법령 식별번호를 확인하지 못했습니다.');
      }

      payload = await fetchLawDetail(meta.id);

      sessionStorage.setItem(
        `law:${key}`,
        JSON.stringify({ meta, payload })
      );
    }

    lawMeta = meta;
    articles = normalizeArticles(payload);

    $('#law-meta').textContent =
      `시행일 ${formatDate(meta.effective)} · 공포일 ${formatDate(meta.promulgation)}`;

    $('#official-link').href =
      meta.link ||
      `https://www.law.go.kr/법령/${encodeURIComponent(config.name)}`;

    $('#updated-at').textContent =
      `마지막 확인 ${new Date().toLocaleString('ko-KR')}`;

    renderLaw(articles, readArticle, activeLaw);

    renderToc(articles, jumpToArticle);

    refreshHighlights();

  } catch (error) {
    $('#law-content').innerHTML = `
      <div class="empty-state">
        <h3>법령 정보를 불러오지 못했습니다.</h3>
        <p>${escapeText(error.message)}</p>
        <p>README의 API 인증키와 Worker 배포 설정을 확인해 주세요.</p>
        <a
          href="https://www.law.go.kr"
          target="_blank"
          rel="noopener"
        >
          국가법령정보센터에서 직접 확인 ↗
        </a>
      </div>
    `;

    $('#law-meta').textContent =
      '법령 API 연결 설정이 필요합니다.';

    console.error(error);
  }
}

function formatDate(value) {
  if (!value) return '정보 없음';

  const digits = String(value).replace(/\D/g, '');

  return digits.length === 8
    ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`
    : value;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
  })[char]);
}

function refreshHighlights() {
  const container = $('#law-content');

  if (!container) return;

  const rows = localHighlights(activeLaw);

  paintText(container, rows, activeLaw);

  const count = $('#highlight-count');

  if (count) {
    count.textContent = `형광펜 ${rows.length}개`;
  }
}

function jumpToArticle(id) {
  const target = $(`#article-${CSS.escape(id)}`);

  if (!target) return;

  target.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });

  target.classList.add('focused');

  setTimeout(() => {
    target.classList.remove('focused');
  }, 1500);
}

function readArticle(id) {
  const article = articles.find(item =>
    String(item.id) === String(id)
  );

  if (!article) return;

  window.speechSynthesis?.cancel();

  const rate = localStorage.getItem('law-study-rate') || '1';
  const select = $('#voice-select');

  import('./services/speech.js').then(module => {
    module.speak(
      `${articleLabelText(article)}. ${article.text}`,
      rate,
      select?.value
    );
  }).catch(error => {
    console.error('음성 재생 오류:', error);
    toast('음성 재생에 실패했습니다.');
  });

  const audioState = $('#audio-state');

  if (audioState) {
    audioState.textContent =
      `${articleLabelText(article)} 읽는 중`;
  }
}

function articleLabelText(article) {
  const number = String(article.number).replace(/^0+/, '');

  return `제${number}조${article.title ? ` ${article.title}` : ''}`;
}

function currentReadableText() {
  const articleNodes = [
    ...document.querySelectorAll('.article-block')
  ];

  return articleNodes.map(node => {
    const heading =
      node.querySelector('h2')?.textContent || '';

    const paragraph = node.querySelector('.article-text');

    const text =
      paragraph?.dataset.raw ||
      paragraph?.textContent ||
      '';

    return `${heading}. ${text}`;
  }).join('\n\n');
}

function initSelectionTools() {
  $('#font-size-up')?.addEventListener('click', () => {
    changeFontSize(1);
  });

  $('#font-size-down')?.addEventListener('click', () => {
    changeFontSize(-1);
  });
}

function changeFontSize(delta) {
  const current = Number(
    localStorage.getItem('law-study-font-size') || 17
  );

  const next = Math.max(
    14,
    Math.min(23, current + delta)
  );

  localStorage.setItem('law-study-font-size', next);

  document.documentElement.style.setProperty(
    '--reader-size',
    `${next}px`
  );
}

function initSettings() {
  $('#settings-btn')?.addEventListener('click', () => {
    $('#settings-dialog')?.showModal();
  });

  const weight = $('#font-weight');

  if (weight) {
    weight.value =
      localStorage.getItem('law-study-weight') || '400';

    weight.addEventListener('change', event => {
      localStorage.setItem(
        'law-study-weight',
        event.target.value
      );

      document.documentElement.style.setProperty(
        '--reader-weight',
        event.target.value
      );
    });
  }

  const autoRefresh = $('#auto-refresh');

  if (autoRefresh) {
    autoRefresh.checked =
      localStorage.getItem('law-study-auto-refresh') !== 'false';

    autoRefresh.addEventListener('change', event => {
      localStorage.setItem(
        'law-study-auto-refresh',
        event.target.checked
      );
    });
  }

  $('#toc-collapse')?.addEventListener('click', () => {
    $('.toc-panel')?.classList.toggle('collapsed');
  });

  $('#toc-filter')?.addEventListener('input', () => {
    renderToc(articles, jumpToArticle);
  });

  $('#refresh-law')?.addEventListener('click', () => {
    loadLaw(activeLaw, true);
  });
}

async function boot() {
  initSelectionTools();
  initSettings();

  initAudio(currentReadableText);

  changeFontSize(0);

  // 현행 법령 조회
  await loadLaw(activeLaw, true);

  // 6시간마다 최신 법령 확인
  if ($('#auto-refresh')?.checked) {
    window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        $('#auto-refresh')?.checked
      ) {
        loadLaw(activeLaw, true);
      }
    }, 6 * 60 * 60 * 1000);
  }
}

boot();
