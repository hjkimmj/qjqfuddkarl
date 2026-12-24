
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
  end
) {
  const all = readAll();

  all[lawKey] = (all[lawKey] || []).filter(x => {
    if (String(x.article_id) !== String(articleId)) return true;

    const xStart = Number(x.start);
    const xEnd = Number(x.end);

    // 기존 형광펜 데이터는 quote 기준으로 처리
    if (!Number.isFinite(xStart) || !Number.isFinite(xEnd)) {
      return true;
    }

    // 선택한 범위와 겹치는 형광펜을 제거
    return !(xStart < end && xEnd > start);
  });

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

      const color = ['yellow', 'green', 'pink', 'blue'].includes(h.color)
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
