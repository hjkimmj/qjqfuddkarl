let utterance = null;

export function koreanVoices() {
  return window.speechSynthesis?.getVoices().filter(v => v.lang?.toLowerCase().startsWith('ko')) || [];
}

// 화면에 표시되는 원문은 유지하고, 음성 합성에 전달할 문자열에서만 주석성 표기를 제거합니다.
export function prepareSpeechText(value) {
  return String(value ?? '')
    // 법령의 <개정 ...> 표기 제거
    .replace(/<\s*(?:개정|신설)[^>]*>/giu, ' ')
    // 동그라미 숫자는 숫자만 남겨 조문 내 항·호의 순서를 보존
    .replace(/[①-⑳]/gu, char => String('①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'.indexOf(char) + 1))
    // 아래아 및 장식·목록 기호는 음성 읽기에서 제외
    .replace(/[ㆍ·•※○●◯◎□■▢◆◇★☆▶▷►◀◁→←↑↓⇒⇐]/gu, ' ')
    // 인용·괄호 기호는 내용만 읽도록 기호 자체를 제거
    .replace(/[「」『』〈〉《》〔〕［］【】{}()]/gu, ' ')
    // 괄호 안에 한자(확장 한자 포함)가 하나라도 있으면 괄호 구간 전체 제거
    .replace(/\([^()]*[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF][^()]*\)/gu, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function speak(text, rate = 1, voiceURI = '') {
  if (!('speechSynthesis' in window)) throw new Error('이 브라우저는 음성 읽기를 지원하지 않습니다.');
  stop();
  const cleanedText = prepareSpeechText(text);
  if (!cleanedText) return;
  const chunks = cleanedText.match(/[^.!?。！？\n]+[.!?。！？]?|\n/g)?.filter(Boolean) || [cleanedText];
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

export function isSpeaking() {
  return !!utterance || (window.speechSynthesis?.speaking ?? false);
}
