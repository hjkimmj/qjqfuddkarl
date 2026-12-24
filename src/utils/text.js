export function plainText(value) {
  const div = document.createElement('div');
  div.innerHTML = value || '';
  return (div.textContent || div.innerText || '').replace(/\s+/g, ' ').trim();
}

export function articleNumberLabel(article) {
  const number = String(article.number || '').replace(/^0+/, '');
  const branch = article.branch ? '의' + article.branch : '';
  return '제' + number + '조' + branch;
}

export function articleLabel(article) {
  const number = articleNumberLabel(article);
  return number + (article.title ? ' (' + article.title + ')' : '');
}
