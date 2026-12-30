import {
  escapeHtml,
  localHighlights,
  storeLocalHighlight,
  removeLocalHighlightsInRange,
  paintText
} from '../services/highlight.js';

import { articleLabel } from '../utils/text.js';

let toolbarController = null;

export function renderLaw(articles, onPlay, lawKey = 'default', notes = {}, onSaveNote = async () => {}, onHighlightChange = async () => {}) {
  const root = document.querySelector('#law-content');
  if (!root) return;

  if (!articles.length) {
    root.innerHTML = '<div class="empty-state"><h3>법령 본문을 표시할 수 없습니다.</h3><p>API 설정과 응답 형식을 확인해 주세요.</p></div>';
    return;
  }

  let previousChapterTitle = '';
  let previousSectionTitle = '';
  let previousSubsectionTitle = '';
  const articleMarkup = articles.map(a => {
      const note = notes[a.id]?.content || '';
      let structureMarkup = '';
      if (a.chapterTitle && a.chapterTitle !== previousChapterTitle) {
        structureMarkup += `<div class="law-structure-heading law-chapter-heading">${escapeHtml(a.chapterTitle)}</div>`;
      }
      if (a.sectionTitle && a.sectionTitle !== previousSectionTitle) {
        structureMarkup += `<div class="law-structure-heading law-section-heading">${escapeHtml(a.sectionTitle)}</div>`;
      }
      if (a.subsectionTitle && a.subsectionTitle !== previousSubsectionTitle) {
        structureMarkup += `<div class="law-structure-heading law-subsection-heading">${escapeHtml(a.subsectionTitle)}</div>`;
      }
      previousChapterTitle = a.chapterTitle || '';
      previousSectionTitle = a.sectionTitle || '';
      previousSubsectionTitle = a.subsectionTitle || '';
      return structureMarkup + `
        <section class="article-block" id="article-${escapeHtml(a.id)}" data-article-id="${escapeHtml(a.id)}">
          <div class="article-heading">
            <h2>${escapeHtml(articleLabel(a))}</h2>
            <button class="read-article" data-read="${escapeHtml(a.id)}" title="이 조문 읽기">▶</button>
          </div>
          <p class="article-text">${escapeHtml(a.text)}</p>
          <details class="article-note">
            <summary>내 메모 <span class="note-saved-indicator${note.trim() ? ' is-visible' : ''}" aria-label="저장된 메모 있음" title="저장된 메모 있음"></span></summary>
            <textarea class="article-note-input" data-note-input spellcheck="false" placeholder="이 조문에 대한 개인 메모를 작성하세요.">${escapeHtml(note)}</textarea>
            <div class="article-note-actions">
              <span class="article-note-status"></span>
              <button type="button" class="quiet-button" data-save-note="${escapeHtml(a.id)}">메모 저장</button>
            </div>
          </details>
        </section>`;
    });
  root.innerHTML = articleMarkup.join('');

  // 메모 입력창은 내용 길이에 맞춰 확장합니다. 저장 데이터에는 접근하거나 변경하지 않습니다.
  root.querySelectorAll('.article-note').forEach(details => {
    const textarea = details.querySelector('[data-note-input]');
    if (!textarea) return;
    const fitNoteHeight = () => {
      if (!details.open) return;
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight}px`;
    };
    textarea.addEventListener('input', fitNoteHeight);
    details.addEventListener('toggle', fitNoteHeight);
    if (details.open) fitNoteHeight();
  });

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
        if (summary) summary.classList.toggle('is-visible', !!textarea.value.trim());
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

  // 법령을 다시 렌더링할 때 이전 도구 이벤트를 제거해 중복 실행을 방지합니다.
  toolbarController?.abort();
  toolbarController = new AbortController();
  const toolbarSignal = { signal: toolbarController.signal };
  let pendingSelection = null;

  // iPad Safari may clear the live Selection when the toolbar is touched.
  // Cache the latest valid article selection before that happens.
  document.addEventListener('selectionchange', () => {
    const selected = getSelectionInfo();
    if (selected) pendingSelection = selected;
  }, toolbarSignal);

  document.querySelectorAll('.reader-toolbar [data-color]').forEach(button => {
    button.addEventListener('pointerdown', () => {
      const selected = getSelectionInfo();
      if (selected) pendingSelection = selected;
    }, toolbarSignal);
    button.addEventListener('click', async () => {
      const selected = getSelectionInfo() || pendingSelection;
      pendingSelection = null;
      if (!selected) {
        alert('먼저 법령 본문에서 글자를 드래그해 선택해 주세요.');
        return;
      }
      storeLocalHighlight(lawKey, { ...selected, color: button.dataset.color });
      refreshHighlights();
      try { await onHighlightChange(selected.article_id); } catch (error) { console.error(error); }
      window.getSelection()?.removeAllRanges();
    }, toolbarSignal);
  });

  const eraseButton = document.querySelector('.reader-toolbar [data-erase]');
  if (eraseButton) {
    eraseButton.addEventListener('pointerdown', () => {
      const selected = getSelectionInfo();
      if (selected) pendingSelection = selected;
    }, toolbarSignal);
    eraseButton.addEventListener('click', async () => {
      const selected = getSelectionInfo() || pendingSelection;
      pendingSelection = null;
      if (!selected) {
        alert('삭제할 형광펜 영역의 글자를 드래그해 선택해 주세요.');
        return;
      }
      const article = root.querySelector(`[data-article-id="${CSS.escape(String(selected.article_id))}"]`);
      const textNode = article?.querySelector('.article-text');
      const sourceText = textNode?.dataset.raw ?? textNode?.textContent ?? '';
      removeLocalHighlightsInRange(
        lawKey,
        selected.article_id,
        selected.start,
        selected.end,
        sourceText
      );
      refreshHighlights();
      try { await onHighlightChange(selected.article_id); } catch (error) { console.error(error); }
      window.getSelection()?.removeAllRanges();
    }, toolbarSignal);
  }
}
