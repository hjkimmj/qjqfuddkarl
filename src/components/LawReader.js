import { escapeHtml } from '../services/highlight.js';
import { articleLabel } from '../utils/text.js';
export function renderLaw(articles, onPlay) {
  const root = document.querySelector('#law-content');
  if (!articles.length) {
    root.innerHTML = '<div class="empty-state"><h3>법령 본문을 표시할 수 없습니다.</h3><p>API 설정과 응답 형식을 확인해 주세요.</p></div>';
    return;
  }
  root.innerHTML = articles.map(a => `
    <section class="article-block" id="article-${a.id}" data-article-id="${a.id}">
      <div class="article-heading">
        <h2>${escapeHtml(articleLabel(a))}</h2>
        <button class="read-article" data-read="${a.id}" title="이 조문 읽기">▶</button>
      </div>
      <p class="article-text">${escapeHtml(a.text)}</p>
    </section>`).join('');
  root.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', () => onPlay(b.dataset.read)));
}