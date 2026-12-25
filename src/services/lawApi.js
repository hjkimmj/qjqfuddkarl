const API_BASE = (import.meta.env.VITE_LAW_API_PROXY || '').trim().replace(/\/+$/, '');

const toArray = value => (Array.isArray(value) ? value : value ? [value] : []);

export async function searchLaw(name) {
  if (!API_BASE) throw new Error('법령 API 중계 주소가 설정되지 않았습니다. README의 Cloudflare Worker 설정을 완료해 주세요.');
  const response = await fetch(API_BASE + '/api/law/search?query=' + encodeURIComponent(name));
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.upstream || data?.error || data?.message || data?.preview;
    throw new Error('법령 검색 실패 (' + response.status + ')' + (detail ? ': ' + detail : '') + (data?.upstreamStatus ? ' [법제처 응답 ' + data.upstreamStatus + ']' : '') + (data?.contentType ? ' [응답 형식 ' + data.contentType + ']' : ''));
  }
  if (!data) throw new Error('법령 검색 응답이 JSON 형식이 아닙니다.');
  const rows = toArray(data?.LawSearch?.law || data?.law || data?.items);
  const normalize = value => String(value || '').replace(/\s/g, '');
  const exact = rows.find(row => normalize(row.법령명한글 || row.법령명_한글 || row.lawNm) === normalize(name));
  if (!exact) throw new Error(name + ' 검색 결과가 없습니다.');
  return {
    id: exact.법령ID || exact.법령id || exact.lawId,
    mst: exact.법령일련번호 || exact.MST,
    name: exact.법령명한글 || exact.법령명_한글 || exact.lawNm || name,
    promulgation: exact.공포일자 || exact.공포일,
    effective: exact.시행일자 || exact.시행일,
    link: 'https://www.law.go.kr/법령/' + encodeURIComponent(name)
  };
}

export async function fetchLawDetail(mst) {
  if (!API_BASE) throw new Error('법령 API 중계 주소가 설정되지 않았습니다.');
  const response = await fetch(API_BASE + '/api/law/detail?id=' + encodeURIComponent(mst));
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data?.upstream || data?.error || data?.message;
    throw new Error('법령 본문 조회 실패 (' + response.status + ')' + (detail ? ': ' + detail : '') + (data?.upstreamStatus ? ' [법제처 응답 ' + data.upstreamStatus + ']' : '') + (data?.contentType ? ' [응답 형식 ' + data.contentType + ']' : ''));
  }
  if (!data) throw new Error('법령 본문 응답이 JSON 형식이 아닙니다.');
  return data;
}

function collect(node, keys) {
  return toArray(node).flatMap(item => {
    const own = [item.항내용, item.호내용, item.목내용, item.내용, item.content]
      .flat(Infinity)
      .filter(Boolean)
      .map(value => String(value).trim());
    const children = keys.flatMap(key => collect(item[key], keys));
    return [...own, ...children];
  });
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
}

export function normalizeArticles(payload) {
  const root = payload?.법령 || payload?.Law || payload?.law || payload;
  const raw = root?.조문?.조문단위 || root?.조문단위 || root?.조문 || root?.articles;
  let chapter = '장 구분 없음';
  let chapterTitle = '';
  let sectionTitle = '';
  let subsectionTitle = '';
  const articles = [];

  toArray(raw).forEach((article, index) => {
    const main = [article.조문내용 || article.articleContent || ''].flat(Infinity).join('\n').trim();

    if (article.조문여부 === '전문') {
      const headingText = main
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const heading = headingText.match(/제\s*\d+\s*(?:편|장|절|관)\s*[^\n]*/);
      if (heading) {
        const value = heading[0].trim();
        if (/제\s*\d+\s*편/.test(value)) {
          chapterTitle = value;
          chapter = value;
          sectionTitle = '';
          subsectionTitle = '';
        } else if (/제\s*\d+\s*장/.test(value)) {
          chapterTitle = value;
          chapter = value;
          sectionTitle = '';
          subsectionTitle = '';
        } else if (/제\s*\d+\s*절/.test(value)) {
          sectionTitle = value;
          subsectionTitle = '';
        } else if (/제\s*\d+\s*관/.test(value)) {
          subsectionTitle = value;
        }
      }
      return;
    }

    const number = String(article.조문번호 || article.articleNo || index + 1);
    const branch = String(article.조문가지번호 || '').trim();
    const title = String(article.조문제목 || article.articleTitle || '').trim();
    const sub = collect(article.항 || article.paragraphs, ['호', '목']);

    const headingPattern = new RegExp(
      '^\\s*(?:<[^>]+>\\s*)*제\\s*' + escapeRegExp(number) + '\\s*조' +
      (branch ? '(?:\\s*의\\s*' + escapeRegExp(branch) + ')?' : '') +
      '\\s*(?:\\([^)]*\\))?\\s*'
    );
    const body = main.replace(headingPattern, '');

    articles.push({
      id: number.padStart(6, '0') + (branch ? '-' + branch : ''),
      number,
      branch,
      title,
      text: [body, ...sub].filter(Boolean).join('\n') || '조문 내용을 불러오지 못했습니다.',
      changed: article.조문변경여부 === 'Y',
      chapter,
      chapterTitle,
      sectionTitle,
      subsectionTitle
    });
  });

  return articles;
}
