import { LAWS } from '../config/laws.js';
export function renderHeader(active, onSelect) {
  const nav = document.querySelector('#law-tabs');
  nav.innerHTML = LAWS.map(l => `<button class="law-tab ${l.key === active ? 'active' : ''}" data-law="${l.key}">${l.name}</button>`).join('');
  nav.querySelectorAll('[data-law]').forEach(btn => btn.addEventListener('click', () => onSelect(btn.dataset.law)));
}