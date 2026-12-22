const API_BASE = (import.meta.env.VITE_LAW_API_PROXY || '').replace(/\/$/, '');

export async function searchLaw(name) {
  if (!API_BASE) throw new Error('법령 API 중계 주소가 설정되지 않았습니다. README의 Cloudflare Worker 설정을 완료해 주세요.');
  const response = await fetch(`${API_BASE}/api/law/search?query=${encodeURIComponent(name)}`);
  if (!response.ok) throw new Error(`법령 검색 실패 (${response.status})`);
  const data = await response.json();
  const list = data?.LawSearch?.law || data?.law || data?.items || [];
  const rows = Array.isArray(list) ? list : [list];
  const exact = rows.find(x => (x.법령명한글 || x.법령명_한글 || x.lawNm || '').replace(/\s/g,'') === name.replace(/\s/g,''));
  const item = exact || rows[0];
  if (!item) throw new Error(`${name} 검색 결과가 없습니다.`);
  return {
    id: item.법령ID || item.법령id || item.lawId || item.MST || item.법령일련번호,
    mst: item.법령일련번호 || item.MST,
    name: item.법령명한글 || item.법령명_한글 || item.lawNm || name,
    promulgation: item.공포일자 || item.공포일,
    effective: item.시행일자 || item.시행일,
    link: item.법령상세링크 || `https://www.law.go.kr/법령/${encodeURIComponent(name)}`
  };
}

export async function fetchLawDetail(id) {
  if (!API_BASE) throw new Error('법령 API 중계 주소가 설정되지 않았습니다.');
  const response = await fetch(`${API_BASE}/api/law/detail?id=${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error(`법령 본문 조회 실패 (${response.status})`);
  return response.json();
}

export function normalizeArticles(payload) {
  const root = payload?.법령 || payload?.Law || payload?.law || payload;
  const raw = root?.조문?.조문단위 || root?.조문단위 || root?.조문 || root?.articles || [];
  const rows = Array.isArray(raw) ? raw : [raw];
  return rows.map((a, i) => {
    const number = a.조문번호 || a.조문키 || a.articleNo || String(i + 1);
    const title = a.조문제목 || a.조문내용?.match?.(/제\s*\d+조[^\\n]*/)?.[0] || a.articleTitle || '';
    const main = a.조문내용 || a.조문내용본문 || a.articleContent || '';
    const paragraphsRaw = a.항 || a.항단위 || a.paragraphs || [];
    const paragraphs = (Array.isArray(paragraphsRaw) ? paragraphsRaw : paragraphsRaw ? [paragraphsRaw] : [])
      .map(p => p.항내용 || p.내용 || p.content || '')
      .filter(Boolean);
    const text = [main, ...paragraphs].filter(Boolean).join('\\n');
    return {
      id: String(number).padStart(6, '0'),
      number: a.조문번호 || number,
      title: title.replace(/^제\\s*\\d+조\\s*/, '').replace(/[()]/g, '').trim(),
      text: text || '조문 내용을 불러오지 못했습니다.',
      changed: a.조문변경여부 === 'Y',
      chapter: extractChapter(a)
    };
  }).filter(a => a.text);
}

function extractChapter(article) {
  const candidates = [
    article.편장절관명, article.장제목, article.장명,
    article.편장절관, article.조문제목
  ].filter(Boolean).join(' ');
  const match = candidates.match(/제\\s*\\d+\\s*장[^제\\n]*/);
  return match ? match[0].trim() : '장 구분 없음';
}