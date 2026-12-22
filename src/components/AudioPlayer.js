import { koreanVoices, speak, stop } from '../services/speech.js';
export function initAudio(getText) {
  const select = document.querySelector('#voice-select');
  const rate = document.querySelector('#rate-range');
  const rateValue = document.querySelector('#rate-value');
  const saved = localStorage.getItem('law-study-rate') || '1';
  rate.value = saved; rateValue.textContent = `${Number(saved).toFixed(2).replace(/0$/,'')}×`;
  rate.addEventListener('input', () => {
    localStorage.setItem('law-study-rate', rate.value);
    rateValue.textContent = `${Number(rate.value).toFixed(2).replace(/0$/,'')}×`;
  });
  const load = () => {
    const current = select.value;
    select.innerHTML = '<option value="">기본 한국어 음성</option>' +
      koreanVoices().map(v => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`).join('');
    select.value = current;
  };
  load(); if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = load;
  document.querySelector('#play-btn').addEventListener('click', () => {
    try {
      const text = getText();
      if (!text) return;
      speak(text, rate.value, select.value);
      document.querySelector('#audio-state').textContent = '읽는 중';
      document.querySelector('#audio-detail').textContent = '브라우저 음성 엔진으로 낭독합니다.';
    } catch (e) { alert(e.message); }
  });
  document.querySelector('#stop-btn').addEventListener('click', () => {
    stop(); document.querySelector('#audio-state').textContent = '낭독 정지';
  });
}