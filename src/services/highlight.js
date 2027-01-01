
const KEY = 'law-study-highlights-v2';
let activeProfile = localStorage.getItem('law-study-profile') || 'guest';

export function setHighlightProfile(name) {
  activeProfile = String(name || '').trim() || 'guest';
}

function storageKey() {
  return activeProfile === 'guest' ? KEY : KEY + ':' + encodeURIComponent(activeProfile.toLocaleLowerCase());
}

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(storageKey()) || '{}');
  } catch {
    return {};
  }
}

export function localHighlights(lawKey) {
  return readAll()[lawKey] || [];
}

export function replaceLocalHighlights(lawKey, rows) {
  const all = readAll();
  all[lawKey] = Array.isArray(rows) ? rows : [];
  localStorage.setItem(storageKey(), JSON.stringify(all));
  return all[lawKey];
}

export function storeLocalHighlight(lawKey, item) {
  const all = readAll();
  const rows = all[lawKey] || [];

  const exists = rows.some(x =>
    x.article_id === item.article_id &&
    x.start === item.start &&
    x.end === item.end &&
    x.color === item.color
  );

  if (!exists) {
    rows.push({
      ...item,
      law_key: lawKey,
      created_at: new Date().toISOString()
    });
  }

  all[lawKey] = rows;
  localStorage.setItem(storageKey(), JSON.stringify(all));
  return rows;
}

export function removeLocalHighlight(lawKey, item) {
  const all = readAll();

  all[lawKey] = (all[lawKey] || []).filter(x =>
    !(
      x.article_id === item.article_id &&
      x.start === item.start &&
      x.end === item.end &&
      x.color === item.color
    )
  );

  localStorage.setItem(storageKey(), JSON.stringify(all));
  return all[lawKey];
}

export function removeLocalHighlightsInRange(
  lawKey,
  articleId,
  start,
  end,
  sourceText = ''
) {
  const all = readAll();
  const nextRows = [];

  (all[lawKey] || []).forEach(x => {
    if (String(x.article_id) !== String(articleId)) {
      nextRows.push(x);
      return;
    }

    const xStart = Number(x.start);
    const xEnd = Number(x.end);
    if (!Number.isFinite(xStart) || !Number.isFinite(xEnd) || xEnd <= xStart) {
      // 위치 정보가 없는 구버전 데이터는 안전하게 보존합니다.
      nextRows.push(x);
      return;
    }

    // 선택 범위와 겹치지 않는 형광펜은 그대로 둡니다.
    if (!(xStart < end && xEnd > start)) {
      nextRows.push(x);
      return;
    }

    const text = String(sourceText || '');
    const quote = String(x.quote || '');
    const leftEnd = Math.min(start, xEnd);
    const rightStart = Math.max(end, xStart);

    // 선택 범위 왼쪽에 남는 부분
    if (xStart < leftEnd) {
      const leftQuote = text
        ? text.slice(xStart, leftEnd)
        : quote.slice(0, leftEnd - xStart);
      if (leftQuote) nextRows.push({ ...x, end: leftEnd, quote: leftQuote });
    }

    // 선택 범위 오른쪽에 남는 부분
    if (rightStart < xEnd) {
      const rightQuote = text
        ? text.slice(rightStart, xEnd)
        : quote.slice(rightStart - xStart, xEnd - xStart);
      if (rightQuote) nextRows.push({ ...x, start: rightStart, quote: rightQuote });
    }
  });

  all[lawKey] = nextRows;
  localStorage.setItem(storageKey(), JSON.stringify(all));
  return all[lawKey];
}

export function mergeHighlights(localRows, cloudRows) {
  const map = new Map();

  [...(localRows || []), ...(cloudRows || [])].forEach(x => {
    const key = [
      x.article_id,
      x.start,
      x.end,
      x.color
    ].join('|');

    map.set(key, x);
  });

  return [...map.values()];
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

export function paintText(container, highlights, lawKey) {
  container.querySelectorAll('[data-article-id]').forEach(article => {
    const id = article.dataset.articleId;
    const textNode = article.querySelector('.article-text');

    if (!textNode) return;

    const source = textNode.dataset.raw ?? textNode.textContent;
    textNode.dataset.raw = source;

    const rows = (highlights || [])
      .filter(h =>
        h.law_key === lawKey &&
        String(h.article_id) === String(id)
      )
      .map(h => {
        let start = Number(h.start);
        let end = Number(h.end);

        // 구버전 데이터 호환
        if (!Number.isFinite(start) ||
            !Number.isFinite(end) ||
            end <= start) {
          start = source.indexOf(h.quote);
          end = start < 0 ? -1 : start + h.quote.length;
        }

        return { ...h, start, end };
      })
      .filter(h =>
        h.start >= 0 &&
        h.end > h.start &&
        h.end <= source.length
      )
      .sort((a, b) => a.start - b.start);

    let html = '';
    let cursor = 0;

    rows.forEach(h => {
      // 겹치는 표시 영역은 중복 적용하지 않음
      if (h.start < cursor) return;

      html += escapeHtml(source.slice(cursor, h.start));

      const color = ['yellow', 'green', 'pink', 'blue', 'gray'].includes(h.color)
        ? h.color
        : 'yellow';

      html += `<mark class="hl-${color}" data-highlight="true">${escapeHtml(
        source.slice(h.start, h.end)
      )}</mark>`;

      cursor = h.end;
    });

    html += escapeHtml(source.slice(cursor));
    textNode.innerHTML = html;
  });
}
