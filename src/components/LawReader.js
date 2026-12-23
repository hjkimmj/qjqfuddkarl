import {
  escapeHtml,
  localHighlights,
  storeLocalHighlight,
  removeLocalHighlightsInRange,
  paintText
} from '../services/highlight.js';

import { articleLabel } from '../utils/text.js';

export function renderLaw(articles, onPlay, lawKey = 'default', notes = {}, onSaveNote = async () => {}, onHighlightChange = async () => {}) {
  const root = document.querySelector('#law-content');
  if (!root) return;

  if (!articles.length) {
    root.innerHTML = '<div class="empty-state"><h3>법령 본문을 표시할 수 없습니다.</h3><p>API 설정과 응답 형식을 확인해 주세요.</p></div>';
    return;
  }

  root.innerHTML = `
    <div class="highlight-toolbar">
      <span>드래그한 글자에 표시</span>
      <button type="button" class="highlight-color yellow" data-color="yellow" title="노란색" aria-label="노란색"></button>
      <button type="button" class="highlight-color green" data-color="green" title="초록색" aria-label="초록색"></button>
      <button type="button" class="highlight-color pink" data-color="pink" title="분홍색" aria-label="분홍색"></button>
      <button type="button" class="highlight-color blue" data-color="blue" title="파란색" aria-label="파란색"></button>
      <button type="button" data-erase title="선택 영역 지우기">지우개</button>
    </div>
    ${articles.map(a => {
      const note = notes[a.id]?.content || '';
      return `
        <section class="article-block" id="article-${escapeHtml(a.id)}" data-article-id="${escapeHtml(a.id)}">
          <div class="article-heading">
            <h2>${escapeHtml(articleLabel(a))}</h2>
            <button class="read-article" data-read="${escapeHtml(a.id)}" title="이 조문 읽기">▶</button>
          </div>
          <p class="article-text">${escapeHtml(a.text)}</p>
          <details class="article-note">
            <summary>내 메모 <span>${note.trim() ? '· 저장된 메모 있음' : ''}</span></summary>
            <textarea class="article-note-input" data-note-input placeholder="이 조문에 대한 개인 메모를 작성하세요.">${escapeHtml(note)}</textarea>
            <div class="article-note-actions">
              <span class="article-note-status"></span>
              <button type="button" class="quiet-button" data-save-note="${escapeHtml(a.id)}">메모 저장</button>
            </div>
          </details>
        </section>`;
    }).join('')}
  `;

  root.querySelectorAll('[data-read]').forEach(button => {
    button.addEventListener('click', () => onPlay(button.dataset.read));
  });

  root.querySelectorAll('[data-save-note]').forEach(button => {
    button.addEventListener('click', async () => {
      const block = button.closest('.article-block');
      const textarea = block.querySelector('[data-note-input]');
      const status = block.querySelector('.article-note-status');
      button.disabled = true;
      status.textContent = '저장 중…';
      try {
        await onSaveNote(button.dataset.saveNote, textarea.value);
        status.textContent = '저장되었습니다.';
        const summary = block.querySelector('.article-note summary span');
        if (summary) summary.textContent = textarea.value.trim() ? '· 저장된 메모 있음' : '';
      } catch (error) {
        status.textContent = error.message || '저장하지 못했습니다.';
      } finally {
        button.disabled = false;
      }
    });
  });

  function refreshHighlights() {
    paintText(root, localHighlights(lawKey), lawKey);
  }
  refreshHighlights();

  function getSelectionInfo() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    const article = range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer.closest('[data-article-id]')
      : range.commonAncestorContainer.parentElement?.closest('[data-article-id]');
    if (!article || !root.contains(article)) return null;
    const paragraph = article.querySelector('.article-text');
    if (!paragraph || !paragraph.contains(range.startContainer) || !paragraph.contains(range.endContainer)) return null;

    const beforeStart = range.cloneRange();
    beforeStart.selectNodeContents(paragraph);
    beforeStart.setEnd(range.startContainer, range.startOffset);
    const beforeEnd = range.cloneRange();
    beforeEnd.selectNodeContents(paragraph);
    beforeEnd.setEnd(range.endContainer, range.endOffset);
    const start = beforeStart.toString().length;
    const end = beforeEnd.toString().length;
    const quote = range.toString();
    if (!quote.trim() || end <= start) return null;
    return { article_id: article.dataset.articleId, start, end, quote };
  }

  root.querySelectorAll('[data-color]').forEach(button => {
    button.addEventListener('pointerdown', event => event.preventDefault());
    button.addEventListener('click', async () => {
      const selected = getSelectionInfo();
      if (!selected) {
        alert('먼저 법령 본문에서 글자를 드래그해 선택해 주세요.');
        return;
      }
      storeLocalHighlight(lawKey, { ...selected, color: button.dataset.color });
      refreshHighlights();
      try { await onHighlightChange(selected.article_id); } catch (error) { console.error(error); }
      window.getSelection()?.removeAllRanges();
    });
  });

  const eraseButton = root.querySelector('[data-erase]');
  eraseButton.addEventListener('pointerdown', event => event.preventDefault());
  eraseButton.addEventListener('click', async () => {
    const selected = getSelectionInfo();
    if (!selected) {
      alert('삭제할 형광펜 영역의 글자를 드래그해 선택해 주세요.');
      return;
    }
    removeLocalHighlightsInRange(lawKey, selected.article_id, selected.start, selected.end);
    refreshHighlights();
    try { await onHighlightChange(selected.article_id); } catch (error) { console.error(error); }
    window.getSelection()?.removeAllRanges();
  });
}
