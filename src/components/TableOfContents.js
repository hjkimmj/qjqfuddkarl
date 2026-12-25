import { articleLabel } from '../utils/text.js';

export function renderToc(articles, onSelect) {
  const list = document.querySelector('#toc-list');
  const filterInput = document.querySelector('#toc-filter');
  if (!list || !filterInput) return;

  const filter = filterInput.value.trim();
  const filtered = articles.filter(a =>
    [a.chapterTitle, a.chapter, a.sectionTitle, a.subsectionTitle, articleLabel(a), a.text]
      .filter(Boolean).join(' ').includes(filter)
  );

  const chapterGroups = [];
  filtered.forEach(article => {
    const chapterTitle = article.chapterTitle || article.chapter || '장 구분 없음';
    let chapter = chapterGroups[chapterGroups.length - 1];
    if (!chapter || chapter.title !== chapterTitle) {
      chapter = { title: chapterTitle, articles: [], sections: [] };
      chapterGroups.push(chapter);
    }
    if (article.sectionTitle) {
      let section = chapter.sections[chapter.sections.length - 1];
      if (!section || section.title !== article.sectionTitle) {
        section = { title: article.sectionTitle, articles: [] };
        chapter.sections.push(section);
      }
      section.articles.push(article);
    } else {
      chapter.articles.push(article);
    }
  });

  let groupIndex = 0;
  list.innerHTML = chapterGroups.map(chapter => {
    const chapterId = 'toc-chapter-' + groupIndex++;
    const total = chapter.articles.length + chapter.sections.reduce((sum, section) => sum + section.articles.length, 0);
    const sectionMarkup = chapter.sections.map(section => {
      const sectionId = 'toc-section-' + groupIndex++;
      return '<div class="toc-section-group">' +
        '<button type="button" class="toc-group-toggle toc-section-toggle" data-toc-toggle="' + sectionId + '" aria-expanded="false">' +
        '<span class="toc-toggle-icon" aria-hidden="true">▾</span>' +
        '<span class="toc-group-title">' + escapeText(section.title) + '</span>' +
        '<span class="toc-group-count">' + escapeText(articleRange(section.articles)) + '</span></button>' +
        '<div class="toc-section-articles" id="' + sectionId + '" hidden>' +
        renderArticles(section.articles) + '</div></div>';
    }).join('');

    return '<section class="toc-chapter-group">' +
      '<button type="button" class="toc-group-toggle toc-chapter-toggle" data-toc-toggle="' + chapterId + '" aria-expanded="true">' +
      '<span class="toc-toggle-icon" aria-hidden="true">▾</span>' +
      '<span class="toc-group-title">' + escapeText(chapter.title) + '</span>' +
      '<span class="toc-group-count">' + escapeText(articleRange(chapter.articles.concat(...chapter.sections.map(section => section.articles)))) + '</span></button>' +
      '<div class="toc-chapter-content" id="' + chapterId + '">' +
      (chapter.articles.length ? (function () {
        const directId = 'toc-section-' + groupIndex++;
        return '<div class="toc-section-group">' +
          '<button type="button" class="toc-group-toggle toc-section-toggle" data-toc-toggle="' + directId + '" aria-expanded="false">' +
          '<span class="toc-toggle-icon" aria-hidden="true">▾</span>' +
          '<span class="toc-group-title">그 밖의 조문</span>' +
          '<span class="toc-group-count">' + escapeText(articleRange(chapter.articles)) + '</span></button>' +
          '<div class="toc-section-articles" id="' + directId + '" hidden>' + renderArticles(chapter.articles) + '</div></div>';
      })() : '') + sectionMarkup + '</div></section>';
  }).join('') || '<p class="muted small">검색 결과가 없습니다.</p>';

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

function articleRange(items) {
  const numbers = items.map(article => {
    const label = articleLabel(article);
    const match = String(label).match(/제\s*(\d+)\s*조/);
    return match ? Number(match[1]) : null;
  }).filter(Number.isFinite).sort((a, b) => a - b);

  if (!numbers.length) return '조문 범위 미상';
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  return first === last ? '제' + first + '조' : '제' + first + '조~제' + last + '조';
}

function renderArticles(items) {
  return items.map(article =>
    '<button class="toc-item" data-article="' + escapeAttr(article.id) + '">' +
    '<span class="toc-number">' + escapeText(articleLabel(article)) + '</span>' +
    '<span class="toc-preview">' +
    escapeText(article.text.slice(0, 48).replace(/\\s+/g, ' ')) +
    (article.text.length > 48 ? '…' : '') +
    '</span></button>'
  ).join('');
}

function escapeText(s) {
  return String(s ?? '').replace(/[&<>"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  }[c]));
}

function escapeAttr(s) {
  return escapeText(s).replace(/'/g, '&#39;');
}
