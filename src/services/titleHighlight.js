// 조문 제목 전용 형광펜 저장소.
// 본문 형광펜(law-study-highlights-v2)과 완전히 분리된 localStorage 키를 사용합니다.
const BASE_KEY = 'law-study-title-highlights-v1';

function storageKey() {
  const profile = localStorage.getItem('law-study-profile') || 'guest';
  return profile === 'guest'
    ? BASE_KEY
    : BASE_KEY + ':' + encodeURIComponent(profile.trim().toLocaleLowerCase());
}

function readAll() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey()) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeAll(value) {
  localStorage.setItem(storageKey(), JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export function localTitleHighlights(lawKey) {
  return readAll()[lawKey] || [];
}

export function storeTitleHighlight(lawKey, item) {
  const all = readAll();
  const rows = all[lawKey] || [];
  const duplicate = rows.some(row =>
    String(row.article_id) === String(item.article_id) &&
    row.start === item.start && row.end === item.end && row.color === item.color
  );
  if (!duplicate) rows.push({
    article_id: String(item.article_id),
    start: Number(item.start),
    end: Number(item.end),
    quote: String(item.quote || ''),
    color: ['yellow', 'pink', 'blue', 'green'].includes(item.color) ? item.color : 'yellow',
    law_key: lawKey,
    created_at: new Date().toISOString()
  });
  all[lawKey] = rows;
  writeAll(all);
  return rows;
}

export function removeTitleHighlightsInRange(lawKey, articleId, start, end, sourceText = '') {
  const all = readAll();
  const next = [];
  (all[lawKey] || []).forEach(row => {
    if (String(row.article_id) !== String(articleId)) { next.push(row); return; }
    const a = Number(row.start), b = Number(row.end);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a || !(a < end && b > start)) {
      next.push(row); return;
    }
    const leftEnd = Math.min(start, b);
    const rightStart = Math.max(end, a);
    if (a < leftEnd) {
      const quote = String(sourceText).slice(a, leftEnd);
      if (quote) next.push({ ...row, end: leftEnd, quote });
    }
    if (rightStart < b) {
      const quote = String(sourceText).slice(rightStart, b);
      if (quote) next.push({ ...row, start: rightStart, quote });
    }
  });
  all[lawKey] = next;
  writeAll(all);
  return next;
}

export function paintTitleHighlights(root, highlights, lawKey) {
  root.querySelectorAll('.article-block[data-article-id] .article-heading h2').forEach(heading => {
    const article = heading.closest('[data-article-id]');
    const articleId = article?.dataset.articleId;
    if (!articleId) return;
    const source = heading.dataset.raw ?? heading.textContent ?? '';
    heading.dataset.raw = source;
    const rows = (highlights || [])
      .filter(row => row.law_key === lawKey && String(row.article_id) === String(articleId))
      .map(row => ({ ...row, start: Number(row.start), end: Number(row.end) }))
      .filter(row => Number.isFinite(row.start) && Number.isFinite(row.end) &&
        row.start >= 0 && row.end > row.start && row.end <= source.length)
      .sort((a, b) => a.start - b.start);
    let html = '', cursor = 0;
    rows.forEach(row => {
      if (row.start < cursor) return;
      html += escapeHtml(source.slice(cursor, row.start));
      const color = ['yellow', 'pink', 'blue', 'green'].includes(row.color) ? row.color : 'yellow';
      html += '<mark class="title-hl title-hl-' + color + '" data-title-highlight="true">' +
        escapeHtml(source.slice(row.start, row.end)) + '</mark>';
      cursor = row.end;
    });
    html += escapeHtml(source.slice(cursor));
    heading.innerHTML = html;
  });
}
