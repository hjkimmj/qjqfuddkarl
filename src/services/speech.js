let utterance = null;
export function koreanVoices() {
  return window.speechSynthesis?.getVoices().filter(v => v.lang?.toLowerCase().startsWith('ko')) || [];
}
export function speak(text, rate = 1, voiceURI = '') {
  if (!('speechSynthesis' in window)) throw new Error('이 브라우저는 음성 읽기를 지원하지 않습니다.');
  stop();
  const chunks = String(text).match(/[^.!?。！？\\n]+[.!?。！？]?|\\n/g)?.filter(Boolean) || [text];
  let index = 0;
  const playNext = () => {
    if (index >= chunks.length) { utterance = null; return; }
    utterance = new SpeechSynthesisUtterance(chunks[index++]);
    utterance.lang = 'ko-KR';
    utterance.rate = Number(rate);
    const voice = koreanVoices().find(v => v.voiceURI === voiceURI);
    if (voice) utterance.voice = voice;
    utterance.onend = playNext;
    utterance.onerror = () => { utterance = null; };
    speechSynthesis.speak(utterance);
  };
  playNext();
}
export function stop() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  utterance = null;
}
export function isSpeaking() { return !!utterance || (window.speechSynthesis?.speaking ?? false); }