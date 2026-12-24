import { koreanVoices, speak, stop } from '../services/speech.js';

export function initAudio(getText) {
  const voiceSelect = document.querySelector('#voice-select');
  const startSelect = document.querySelector('#start-article-select');
  const rate = document.querySelector('#rate-range');
  const rateValue = document.querySelector('#rate-value');
  const saved = localStorage.getItem('law-study-rate') || '1';

  rate.value = saved;
  rateValue.textContent = Number(saved).toFixed(2).replace(/0$/, '') + '×';

  rate.addEventListener('input', () => {
    localStorage.setItem('law-study-rate', rate.value);
    rateValue.textContent = Number(rate.value).toFixed(2).replace(/0$/, '') + '×';
  });

  const loadVoices = () => {
    const current = voiceSelect.value;
    voiceSelect.innerHTML = '<option value="">기본 한국어 음성</option>' +
      koreanVoices().map(voice =>
        '<option value="' + escapeAttribute(voice.voiceURI) + '">' +
        escapeHtml(voice.name) + ' (' + escapeHtml(voice.lang) + ')</option>'
      ).join('');
    voiceSelect.value = current;
  };

  loadVoices();
  if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = loadVoices;

  document.querySelector('#play-btn').addEventListener('click', () => {
    try {
      const text = getText(startSelect?.value || '');
      if (!text) return;
      speak(text, rate.value, voiceSelect.value);
      document.querySelector('#audio-state').textContent = '선택한 조문부터 읽는 중';
      document.querySelector('#audio-detail').textContent = '선택한 조문부터 마지막 조문까지 순서대로 낭독합니다.';
    } catch (error) {
      alert(error.message);
    }
  });

  document.querySelector('#stop-btn').addEventListener('click', () => {
    stop();
    document.querySelector('#audio-state').textContent = '낭독 정지';
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
