export function plainText(value) {
  const div = document.createElement('div');
  div.innerHTML = value || '';
  return (div.textContent || div.innerText || '').replace(/\\s+/g, ' ').trim();
}
export function articleLabel(article) {
  const n = String(article.number || '').replace(/^0+/, '');
  return `제${n}조${article.title ? `(${article.title})` : ''}`;
}