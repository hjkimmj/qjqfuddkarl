import { articleLabel } from '../utils/text.js';

export function renderToc(articles, onSelect) {
  const list = document.querySelector('#toc-list');
  const filterInput = document.querySelector('#toc-filter');
  if (!list || !filterInput) return;

  const rawStructure = readRawStructureMap();
  const filter = filterInput.value.trim().toLocaleLowerCase();
  const filtered = articles.filter(article =>
    [article.partTitle, article.chapterTitle, article.chapter, article.sectionTitle, article.subsectionTitle, articleLabel(article), article.title, article.articleTitle, article.text]
      .filter(Boolean).join(' ').toLocaleLowerCase().includes(filter)
  );

  const tree = buildTocTree(filtered, rawStructure);
  let groupIndex = 0;
  list.innerHTML = renderNodes(tree.children, () => groupIndex++, Boolean(filter)) ||
    '<p class="muted small">검색 결과가 없습니다.</p>';

  list.querySelectorAll('[data-article]').forEach(button => {
    button.addEventListener('click', () => onSelect(button.dataset.article));
  });

  list.querySelectorAll('[data-toc-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      const target = document.getElementById(button.dataset.tocToggle);
      if (!target) return;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));
      target.hidden = expanded;
    });
  });
}

/*
 * 법령 상세 원문은 이미 세션 캐시에 저장되어 있습니다.
 * lawApi.js의 정규화 결과에서는 편 제목이 장 제목으로 덮일 수 있으므로,
 * API 모듈은 수정하지 않고 캐시된 원문에서 목차용 편·장·절 경로만 다시 읽습니다.
 */
function readRawStructureMap() {
  try {
    const lawKey = localStorage.getItem('law-study-law');
    if (!lawKey) return new Map();
    const cached = sessionStorage.getItem('law:' + lawKey);
    if (!cached) return new Map();

    const payload = JSON.parse(cached).payload;
    const root = payload?.법령 || payload?.Law || payload?.law || payload;
    const raw = root?.조문?.조문단위 || root?.조문단위 || root?.조문 || root?.articles;
    const structure = new Map();
    const current = { partTitle: '', chapterTitle: '', sectionTitle: '' };

    toArray(raw).forEach(item => {
      if (item?.조문여부 === '전문') {
        const headingText = [item.조문내용 || item.articleContent || ''].flat(Infinity).join('\n')
          .replace(/<[^>]*>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const match = headingText.match(/제\s*\d+\s*(편|장|절)\s*[^\n]*/);
        if (!match) return;
        const title = match[0].trim();
        if (match[1] === '편') {
          current.partTitle = title;
          current.chapterTitle = '';
          current.sectionTitle = '';
        } else if (match[1] === '장') {
          current.chapterTitle = title;
          current.sectionTitle = '';
        } else if (match[1] === '절') {
          current.sectionTitle = title;
        }
        return;
      }

      const number = String(item?.조문번호 || item?.articleNo || '').trim();
      if (!number) return;
      const branch = String(item?.조문가지번호 || '').trim();
      const key = number + (branch ? '-' + branch : '');
      structure.set(key, { ...current });
    });
    return structure;
  } catch (error) {
    console.warn('목차 원문 구조를 읽지 못했습니다. 정규화된 목차 정보로 표시합니다.', error);
    return new Map();
  }
}

function toArray(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function buildTocTree(articles, rawStructure) {
  const root = { type: 'root', children: [] };
  let activePart = null;
  let activeChapter = null;
  let activeSection = null;

  articles.forEach(article => {
    const key = String(article.number || '').trim() +
      (article.branch ? '-' + String(article.branch).trim() : '');
    const raw = rawStructure.get(key) || {};
    const fallbackTitle = String(article.chapterTitle || article.chapter || '').trim();
    const partTitle = raw.partTitle || (/^제\s*\d+\s*편/.test(fallbackTitle) ? fallbackTitle : '');
    const chapterTitle = raw.chapterTitle || (/^제\s*\d+\s*장/.test(fallbackTitle) ? fallbackTitle : '');
    const sectionTitle = raw.sectionTitle || article.sectionTitle || '';

    let parent = root;
    if (partTitle) {
      if (!activePart || activePart.title !== partTitle) {
        activePart = addGroup(root, 'part', partTitle);
      }
      parent = activePart;
    } else {
      activePart = null;
    }

    if (chapterTitle) {
      if (!activeChapter || activeChapter.title !== chapterTitle || activeChapter.parent !== parent) {
        activeChapter = addGroup(parent, 'chapter', chapterTitle);
        activeChapter.parent = parent;
      }
      parent = activeChapter;
    } else {
      activeChapter = null;
    }

    if (sectionTitle) {
      if (!activeSection || activeSection.title !== sectionTitle || activeSection.parent !== parent) {
        activeSection = addGroup(parent, 'section', sectionTitle);
        activeSection.parent = parent;
      }
      parent = activeSection;
    } else {
      activeSection = null;
    }

    parent.children.push({ type: 'article', article });
  });

  return root;
}

function addGroup(parent, type, title) {
  const group = { type, title, children: [], parent };
  parent.children.push(group);
  return group;
}

function renderNodes(nodes, nextId, expandGroups = false) {
  return nodes.map(node => {
    if (node.type === 'article') return renderArticles([node.article]);
    const id = 'toc-' + node.type + '-' + nextId();
    const className = 'toc-' + node.type + '-group';
    const toggleClass = 'toc-group-toggle toc-' + node.type + '-toggle';
    const articles = collectArticles(node);
    return '<section class="' + className + '">' +
      '<button type="button" class="' + toggleClass + '" data-toc-toggle="' + id + '" aria-expanded="' + String(expandGroups) + '">' +
      '<span class="toc-toggle-icon" aria-hidden="true">▾</span>' +
      '<span class="toc-group-title">' + escapeText(node.title) + '</span>' +
      '<span class="toc-group-count">' + escapeText(articleRange(articles)) + '</span></button>' +
      '<div class="toc-group-content toc-' + node.type + '-content" id="' + id + '"' + (expandGroups ? '' : ' hidden') + '>' +
      renderNodes(node.children, nextId, expandGroups) + '</div></section>';
  }).join('');
}

function collectArticles(node) {
  return node.children.flatMap(child =>
    child.type === 'article' ? [child.article] : collectArticles(child)
  );
}

function articleRange(items) {
  const numbers = items.map(article => {
    const match = String(articleLabel(article)).match(/제\s*(\d+)\s*조/);
    return match ? Number(match[1]) : null;
  }).filter(Number.isFinite).sort((a, b) => a - b);

  if (!numbers.length) return '조문 범위 미상';
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  return first === last ? '제' + first + '조' : '제' + first + '조~제' + last + '조';
}

function articleDisplayLabel(article) {
  const number = articleLabel(article).split(' (')[0];
  const title = String(article.title || article.articleTitle || article.조문제목 || article.titleText || '').trim();
  return number + (title ? ' (' + title + ')' : '');
}

function renderArticles(items) {
  return items.map(article =>
    '<button class="toc-item" data-article="' + escapeAttr(article.id) + '">' +
    '<span class="toc-number">' + escapeText(articleDisplayLabel(article)) + '</span></button>'
  ).join('');
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  }[char]));
}

function escapeAttr(value) {
  return escapeText(value).replace(/'/g, '&#39;');
}
