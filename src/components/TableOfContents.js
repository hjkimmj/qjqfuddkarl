import { articleLabel } from '../utils/text.js';
export function renderToc(articles, onSelect) {
  const list = document.querySelector('#toc-list');
  const filter = document.querySelector('#toc-filter').value.trim();
  const filtered = articles.filter(a => `${a.chapter || ''} ${articleLabel(a)} ${a.text}`.includes(filter));
  let previousChapter = null;
  list.innerHTML = filtered.map(a => {
    const chapter = a.chapter || '장 구분 없음';
    const heading = chapter !== previousChapter
      ? `<div class="toc-chapter">${escapeText(chapter)}</div>` : '';
    previousChapter = chapter;
    return `${heading}<button class="toc-item" data-article="${escapeAttr(a.id)}">
      <span class="toc-number">${escapeText(articleLabel(a))}</span>
      <span class="toc-preview">${escapeText(a.text.slice(0, 48).replace(/\\s+/g,' '))}${a.text.length > 48 ? '…' : ''}</span>
    </button>`;
  }).join('') || '<p class="muted small">검색 결과가 없습니다.</p>';
  list.querySelectorAll('[data-article]').forEach(b => b.addEventListener('click', () => onSelect(b.dataset.article)));
}
function escapeText(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function escapeAttr(s) { return escapeText(s).replace(/'/g, '&#39;'); }
