const KEY = 'law-study-highlights-v1';
export function localHighlights(lawKey) {
  const all = JSON.parse(localStorage.getItem(KEY) || '{}');
  return all[lawKey] || [];
}
export function storeLocalHighlight(lawKey, item) {
  const all = JSON.parse(localStorage.getItem(KEY) || '{}');
  const rows = all[lawKey] || [];
  const exists = rows.some(x => x.article_id === item.article_id && x.quote === item.quote && x.color === item.color);
  if (!exists) rows.push({ ...item, created_at: new Date().toISOString() });
  all[lawKey] = rows;
  localStorage.setItem(KEY, JSON.stringify(all));
  return rows;
}
export function removeLocalHighlight(lawKey, item) {
  const all = JSON.parse(localStorage.getItem(KEY) || '{}');
  all[lawKey] = (all[lawKey] || []).filter(x =>
    !(x.article_id === item.article_id && x.quote === item.quote && x.color === item.color));
  localStorage.setItem(KEY, JSON.stringify(all));
  return all[lawKey];
}
export function mergeHighlights(localRows, cloudRows) {
  const map = new Map();
  [...(localRows || []), ...(cloudRows || [])].forEach(x => map.set(`${x.article_id}|${x.quote}|${x.color}`, x));
  return [...map.values()];
}
export function paintText(container, highlights, lawKey) {
  container.querySelectorAll('[data-article-id]').forEach(article => {
    const id = article.dataset.articleId;
    const textNode = article.querySelector('.article-text');
    if (!textNode) return;
    const source = textNode.dataset.raw || textNode.textContent;
    textNode.dataset.raw = source;
    let html = escapeHtml(source);
    (highlights || []).filter(h => h.law_key === lawKey && h.article_id === id)
      .sort((a,b) => b.quote.length - a.quote.length)
      .forEach(h => {
        const escaped = escapeHtml(h.quote);
        if (!escaped || !html.includes(escaped)) return;
        html = html.replace(escaped, `<mark class="hl-${h.color}" data-highlight="true" title="형광펜 표시">${escaped}</mark>`);
      });
    textNode.innerHTML = html;
  });
}
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}