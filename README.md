# LAW STUDY

법령 원문을 읽고, 음성으로 듣고, 형광펜으로 표시하는 개인 학습용 웹앱입니다.

## 기능

- 민사소송법 / 특허법 / 상표법 / 디자인보호법 탭
- 법령 API에서 현행 법령 검색 및 본문 조회
- 장·조 목차 및 조문으로 이동
- 브라우저 한국어 TTS, 음성 선택, 기기별 읽기 속도 저장
- 형광펜 4색 및 선택 텍스트 저장
- Supabase 로그인 기반 기기 간 형광펜 동기화
- NanumSquare 300 / 400 / 700 / 800
- GitHub Pages 자동 배포

## 1. 로컬 실행

```bash
npm install
npm run dev
```

## 2. 법령 API 설정

1. [국가법령정보 공동활용](https://open.law.go.kr/)에서 Open API 인증키(OC)를 신청합니다.
2. Cloudflare 계정을 만들고 Wrangler를 설치합니다.
3. `worker/` 디렉터리에서 Worker를 배포합니다.

```bash
npm install -g wrangler
cd worker
wrangler login
wrangler secret put LAW_OC
wrangler deploy
```

`LAW_OC` 입력창에 발급받은 인증키를 입력합니다. 인증키를 GitHub 코드에 직접 넣지 마세요.

배포된 Worker 주소는 `https://law-study-api.<계정>.workers.dev` 형태입니다.

## 3. Supabase 설정 (기기 간 동기화)

1. [Supabase](https://supabase.com/)에서 프로젝트를 생성합니다.
2. SQL Editor에서 `supabase/schema.sql`을 실행합니다.
3. Project Settings → API에서 Project URL과 anon/public key를 확인합니다.
4. GitHub 저장소 Settings → Secrets and variables → Actions에 아래 Repository secrets를 추가합니다.

| Secret 이름 | 값 |
|---|---|
| `VITE_SUPABASE_URL` | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `VITE_LAW_API_PROXY` | Cloudflare Worker URL |

anon/public key는 공개 클라이언트 키입니다. 데이터 접근은 반드시 SQL의 RLS 정책으로 통제합니다. `service_role` 키는 절대 프런트엔드나 GitHub에 넣지 마세요.

Supabase Authentication → URL Configuration에서 사이트 URL과 Redirect URLs에 GitHub Pages 주소를 추가하세요.

## 4. GitHub Pages 배포

1. GitHub에서 `law-study` 저장소를 생성합니다.
2. 이 프로젝트 전체를 저장소에 업로드하고 기본 브랜치 이름을 `main`으로 둡니다.
3. Settings → Pages → Build and deployment → Source에서 `GitHub Actions`를 선택합니다.
4. 위 Repository secrets를 등록합니다.
5. `main`에 push하면 Actions가 빌드 및 배포합니다.
6. 주소는 `https://<GitHub사용자명>.github.io/law-study/`입니다.

저장소 이름을 `law-study`가 아닌 다른 이름으로 만들면 `vite.config.js`의 base 경로를 저장소 이름에 맞게 수정해야 합니다.

## 5. 데이터 저장 정책

- 로그인하지 않은 상태: 형광펜은 해당 브라우저의 LocalStorage에 저장됩니다.
- 로그인한 상태: Supabase에 저장되어 동일 계정으로 로그인한 다른 기기에서 불러옵니다.
- 음성 속도, 글자 크기, 글꼴 굵기는 각 기기의 LocalStorage에 저장됩니다.
- 선택한 형광펜 문구가 개정 법령에서 사라지거나 조문 이동·분할·병합이 발생하면 자동으로 정확한 위치를 보장할 수 없습니다. 개정 후 표시를 재검토해야 합니다.

## 6. 음성 품질

현재 버전은 Web Speech API를 사용합니다. 실제 음성 및 자연스러움은 OS와 브라우저가 제공하는 한국어 음성에 따라 달라집니다. 기기 간 동일한 고품질 음성이 필요하면 인증키를 서버에 보관하는 Neural TTS 공급자 연동을 추가해야 합니다.

## 7. 법령 개정 반영

- 사이트의 `최신 법령 확인`을 누르면 API에서 현행 법령을 다시 조회합니다.
- 현재 브라우저 세션에는 API 응답 캐시가 사용됩니다. 강제 갱신 버튼은 캐시를 무시합니다.
- 자동 개정 알림·정기 동기화가 필요하면 Worker Cron Trigger 또는 GitHub Actions schedule을 추가할 수 있습니다.
- 법령 API의 응답 구조나 호출 정책이 변경될 수 있으므로 운영 전 네 법령의 실제 JSON 응답을 확인하고 `normalizeArticles()`를 검증해야 합니다.

## 주의

이 서비스는 학습 편의를 위한 법령 열람 도구입니다. 법적 판단이나 제출용 문서 작성 전에는 국가법령정보센터의 현행 원문, 시행일, 부칙 및 개정 이력을 반드시 확인하세요.
