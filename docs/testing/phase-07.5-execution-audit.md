# Phase 07.5 전체 실행 경로 검증 및 결함 보완

## 기준과 범위

Windows, Node.js 24.15.0, npm 11.12.1, Chrome 159.0.8154.113에서 검증했다. 시작 시 로컬 작업 트리는 깨끗했고 개발 브랜치 `phase-06.4-frontend-rebuild`와 원격 개발 SHA는 `42c3b27ebedeb1393eef44f478a45372b80f78dd`로 일치했다. 원격 main은 `0a5ed49aecedccecb5a2167438ed1c11e4a3d917`였다. 비교용 Worker는 결함 테스트 추가 전에 빌드하여 보존했다. 모든 쓰기는 합성 자료를 넣은 격리 SQLite에서 실행했다.

## 실행 진입점과 검증 범위

아래는 실제 실행 흐름과 검증 조건이다. 부록 A는 제품 원본 JavaScript 파일별 정적 의존 관계를, 부록 B는 원본 백엔드의 미실행 행과 분기 수치를 보여 준다.

| 영역 및 진입점 | 호출과 역할 | 정상 경로 및 기존 검증 | 실패·경계·경쟁 상태 |
| --- | --- | --- | --- |
| `public/index.html`, `workspace-rail.html`, `core/entry.js`, `home/home.js` | 셸 → 장면 모듈 → 화면 로더. 공개 자원은 Worker의 정적 응답에 내장 | 직접 진입, 새로고침, 공개·소유자 프레임, 사이드바, 정적 응답 51개 | HTML 권한 표식과 리다이렉트, 모듈·API 실패를 구분. 네트워크 순서 역전은 아래 검색 경로에서 별도 확인 |
| `core/scenes.js`, `navigation.js`, `radar.js`, `api.js` | 메뉴·히스토리·휠 → 전환·스크롤 복원 → 요청 → 현재 경로에 렌더. `shell.js`, `state.js`, `theme.js`가 공통 프레임·권한 표식·테마 담당 | 경로 이동·복원, 본문과 사이드바 입력 분리 | 없는 상세, 503·재시도, 느린 검색 응답이 최신 결과를 덮지 않음. 오래 걸리는 공통 페이지 요청은 결과를 버리는 경로를 확인했으며, 모든 화면 이탈에서 물리적으로 fetch를 취소한다는 보장은 확인하지 않음 |
| `intro/intro.js`, `intro.css` | Canvas 렌더, 조각 포인터·키보드, Resize/IntersectionObserver, 애니메이션 프레임 | 조립·재시작·출항·건너뛰기 | 진행 중 숨기고 재진입해 조립 상태와 단일 Canvas 확인. 모든 DPR·OS에서의 포인터 캡처 중단 조합은 미검증 |
| `home/overview.js`, `projects/{discovery,catalog,detail}.js`, `common/{chart,fields,format,ui}.js` | `/api/overview`와 검색·상세 → 집계·표·카드·차트·비교 | 저장 자료 집계, 필터·정렬·비교·변경 이력, 모바일·태블릿 | 빈 자료, 오래된 성장 관측, 페이지 경계, 기존 요청을 취소하는 새 탐색 검색 검증 |
| `archive/{workspace,filters}.js`, `reports/{reports,documents}.js`, `research/ideas.js` | 검색·필터 → 보기별 API → 목록·문서·칸반. 보관함 API는 스냅샷과 커서 사용 | 본문·프로젝트 검색, 작성일, 보고서 상세 및 아이디어 상태·이력 | 페이지 중복·누락, 스냅샷 이후 추가·수정, 브라우저 오류, 공개 보호. 모든 종류의 브라우저 전환과 동시 입력 교차는 미검증 |
| `research/{workspace,graph-data,graph}.js` | 첫 관계 페이지 → 추가 관계·프로젝트·근거 요청 → 네 종류 그래프. 선택·확대·이동 구현은 `graph.js` | 흐름·관계·결합·응용, 보드·목록, 키보드·확대 | 둘째 페이지 503에서 첫 페이지 유지 및 전체 목록 재시도 확인. 그래프 교체 시 `dispose()`의 이벤트 신호 중단과 Observer 해제는 소스 확인. 개별 이벤트의 동등 등록·해제 횟수는 계측하지 않음 |
| `admin/{dashboard,editor}.js`, `reports/{export-dialog,export}.js` | 관리·수정 폼 → HTTP 쓰기. 내보내기 → 검색·상세 → UTF-8 CSV, XLSX, 인쇄 DOM | 소유자 등록·수정·DB 관리, CSV·XLSX 실제 바이트에서 한글 본문 확인, Chrome PDF 생성 및 PDF 뷰어 열람 | 공개·비소유자 차단, 날짜 범위와 0건. Microsoft Excel 앱과 실제 프린터의 동작은 미검증 |
| `backend/worker.js`, `core/{access,http,router,serialization,validation}.js` | `fetch` → 사이트 신원·권한 → GET/HEAD 정적/API 또는 POST → JSON·오류 계약 | 프로젝트·보고서·아이디어·관계·대시보드·운영·DB 관리·백업·상세·이력 및 상태 읽기, 로컬 인증 합성 헤더 | 403, 로그인 리다이렉트, 404, 잘못된 미디어 415, 빈/손상 입력 400, 선언·실제 용량 413, 다른 출처 차단. 실제 Sites 인증 제공자와 모든 경로×메서드 조합은 미재검증 |
| `automation/{mcp,read,runs}.js`, `research/records.js` | MCP JSON-RPC → 도구 선택·소유자 검증 → 상태·저장·페이지 조회·저장 확인 | 목록·상태·읽기·중복 재전송, 저장 확인 | 미존재 ID, 입력 범위 초과, 비소유자, `runs.dataStatus` 200/201 UTF-16 코드 단위, 별도 요청의 존재 확인 한계 |
| `database/{write,query,archive}.js`, `projects/{projects,filters,validation}.js`, `research/research.js` | D1 호출·페이지 → 요청 ID·기존 상태 확인 → 현재·이력·요청의 한 batch → 충돌 재확인 | 검색·성장·프로젝트 별칭·연결·정렬·건수, 동시 동일 쓰기 | 늦은 SQL 실패를 SQLite 트리거로 주입해 현재 상태·이력·버전·요청이 롤백되고 동일 입력으로 재시도 가능함을 확인. D1 다중 인스턴스 경쟁 고갈은 미검증 |
| `reports/{publication,reports}.js`, `database/backup.js`, `drizzle/` | 공개 보고서 검증·목록·상세·결합; 소유자 백업 → 체크섬·형식·빈 DB 확인 → 격리 복원 | 보고서 본문·연결 자료, 마이그레이션, 백업과 복원 | 손상 JSON, 기본형·ID 불일치, 검토 자료 해시 불일치, 손상 백업 및 빈 DB가 아닌 복원 실패 |
| `build.mjs`, `package.json`, `wrangler.local.jsonc`, `scripts/local-{worker,fixture}.mjs` | esbuild → Worker/자산; Wrangler는 로컬 D1; 실행 도구와 fixture는 합성 자료 사용 | 실제 빌드·문법·내장 테스트, 격리 Chrome이 fixture 사용 | 이번에는 별도 Wrangler 네트워크 실행 없이 Node SQLite 어댑터로 동일 Worker를 호출 |
| `scripts/{verify-backup,backup-history,benchmark}.mjs`, `scripts/generate-shore.py` | 격리 복원·이력·벤치마크·해안 자원 제작 | 회귀 테스트의 임시 복원·백업 이력, 기존 벤치마크 fixture 재사용 | 원본 운영 파일에 접근하지 않음. 해안 자원 생성기는 변경 없는 오프라인 도구이며 이번에 실행하지 않음 |
| `scripts/preview/`, `.github/workflows/check.yml`, `.openai/hosting.json` | `prepare/worker/serve-ci`가 검수 Worker와 SQLite 구성. `audit-functions/review/archive-review/usability-review/design-review/diagram-layout-review/ux-review`가 경로·반응형·시각 검수. `compare/heap-review/soak/verify-public`가 측정·배포본 확인 | 로컬 `audit-functions` 전체와 격리 측정. 기준 커밋의 이전 CI 기록과 실행 분기 확인 | 이번 변경의 원격 Actions·Cloudflare Preview는 미실행. 개발 브랜치 Push가 조건에 따라 기존 Preview 배포를 유발하므로 원격 반영에는 승인 필요 |
| `public/legacy/`, `public/assets/`, 기존 URL 카탈로그 | 기존 별칭과 자산을 Worker가 제공. 현재 셸은 해당 레거시 스크립트를 직접 참조하지 않음 | GET·HEAD 51경로 × 익명·소유자, 총 204개. 상태와 헤더가 동일하며 연동 문서의 본문 변경만 허용 | 레거시 자산의 현재 셸 경로는 도달 불가. 직접 차용하는 외부 소비자가 존재할 가능성은 남아 있어 별칭은 유지 |

CSS는 `common/{radar,theme,pages,workspace}.css`의 공통 테마와 레이아웃 및 `core/scenes.css`, `intro/intro.css`, `projects/discovery.css`, `archive/workspace.css`, `research/{workspace,graph}.css`의 기능별 스타일로 구성된다. 브라우저 검수는 스타일을 적용한 결과를 확인하며 CSS 규칙 전체의 사용률은 측정하지 않았다.

## 결함과 재현

| 항목 | 기준 빌드 재현 | 수정 및 결과 |
| --- | --- | --- |
| OSR-001 | 공개 제외된 검토 대상 보고서만 연결된 합성 프로젝트가 날짜 검색에 노출 | `projectConditions()`가 `public_reports`의 연결 ID와 기존 저장소 이름을 사용한다. `projectsPage()` 일반·성장·보관함 조회와 `ideasPageData()` 일반·보관함 조회에 같은 CTE를 적용했다. 복합 필터, KST 날짜, 이전 자료, 두 번째 페이지, 건수·권한을 검증했다. 보고서 자체 날짜 필터는 기존 공개 집합과 조건을 유지했다. |
| OSR-002 | `application/jsonp`가 HTTP 200으로 수락됨 | `readJson()`에서 세미콜론 앞 미디어 유형을 공백·대소문자 정규화 후 정확히 비교한다. 정상 JSON·charset, 잘못된 접미사·다른 미디어, 빈 본문·손상 JSON, 길이 헤더·실제 초과 및 MCP 계약을 확인했다. |
| OSR-003 | 손상 JSON·null을 포함한 보고서 목록이 500 응답 | `publicReport()`가 파싱 실패와 ID 불일치를 제외한다. SQL은 `CASE`로 `json_valid()` 확인 후 내부 ID를 읽는다. 정상만 목록·상세·프로젝트 연결·공개 대시보드에 남는다. 소유자 상태·대시보드는 형식이 손상된 행을 요약에서 건너뛰며 기존 소유자 조회 범위를 유지한다. 백업 원본 행은 그대로 보존한다. |
| OSR-004 | 다른 정상 요청 ID와 이미 저장된 실행·보고서 ID를 함께 조회해도 각각 존재로 반환됨 | 인과관계의 증거가 아님을 연동 계약에 명시하고 테스트로 대조했다. `readReceipt()` 응답·저장 계약·D1 스키마는 변경하지 않았다. |

수정 전 재현은 처음 실패한 단언 기준 3개가 모두 실패했다. 최종 합성 회귀에서는 세 결함과 늦은 SQL 실패 테스트를 포함해 24개가 통과했다. Chrome 검수는 기준·수정 Worker에 공통 14개, 최종 Worker에 응답 역전·취소·인트로 중단·그래프 부분 실패를 보강한 16개를 실행했다.

## 커버리지

| 계측 범위 | 수정 전 라인 / 함수 / 분기 | 수정 후 라인 / 함수 / 분기 |
| --- | --- | --- |
| Worker 번들 `dist/server/index.js` | 98.57% / 95.36% / 82.58% | 98.91% / 95.90% / 84.70% |
| 원본 백엔드 20개 모듈 | 98.38% / 95.36% / 82.85% | 98.72% / 95.90% / 84.92% |
| Node 내장 테스트에서 직접 가져온 원본 `reports/export.js` | 98.72% / 95.00% / 85.00% | 98.72% / 95.00% / 85.00% |
| Node 내장 테스트에서 직접 가져온 원본 `research/graph-data.js` | 95.71% / 87.50% / 76.51% | 95.71% / 87.50% / 76.51% |

번들은 `node --test --experimental-test-coverage "test/*.test.js"`로 측정했다. 원본 백엔드는 같은 통합 테스트와 빌드에서 추출한 동일 자산 매니페스트를 사용하되 원본 `createWorker`에 직접 연결해 측정했다. 브라우저는 주 소유자 탭에서 Chrome V8의 중첩 실행 범위를 수집했다. 자원 13개의 실행 문자 범위는 공통 14개 시나리오에서 수정 전 85.45%, 수정 후 85.43%였고, 최종 확장 검수 16개에서는 85.18%였다. 관찰한 화면 순서와 비동기 경로가 다른 실행은 동일 표본으로 합산하지 않았다. 이 수치는 Node 라인·함수·분기와 별개다. 모바일·태블릿은 동작 검증에 포함되며 다른 탭의 범위는 이 수치에서 제외했다. 개별 주소별 결과와 원본 범위는 `dist/phase-07.5/chrome-*/coverage-modules.json` 및 `v8-coverage.json`에 있다.

Node에서 직접 실행한 프런트엔드 미실행 행은 `reports/export.js` 42행과 `research/graph-data.js` 50, 63–68, 160–164행이다. 현재 셸의 레거시 자원 미실행과 실제 미검증 분기는 구분했다. 100% 라인으로 표시된 모듈에도 권한·오류·토큰·페이지 조합의 미실행 분기가 남는다.

## 성능과 자원 비교

같은 SQLite 연결과 합성 프로젝트·보고서 각 200건으로 API를 번갈아 측정했다. 준비 실행 6회 뒤 버전별 30회의 중앙값이다. 행 수는 SQLite 어댑터가 애플리케이션으로 반환한 행 수이며 Cloudflare D1의 과금용 `rows_read`와 다르다.

| API | 수정 전 → 후 중앙값 | SQL 구문 전 → 후 | 반환 행 전 → 후 |
| --- | ---: | ---: | ---: |
| 프로젝트 언어 필터 | 2.327 → 2.155ms | 2 → 2 | 27 → 27 |
| 프로젝트 보고서 날짜 필터 | 199.743 → 9.259ms | 2 → 3 | 27 → 27 |
| 성장률과 보고서 날짜 필터 | 85.010 → 13.450ms | 1 → 2 | 26 → 26 |
| 보고서 | 1.464 → 1.578ms | 2 → 2 | 26 → 26 |
| 공개 대시보드 | 10.340 → 10.678ms | 9 → 9 | 23 → 23 |
| 관계 목록, 빈 결과 | 0.337 → 0.338ms | 1 → 1 | 0 → 0 |

날짜가 있을 때만 검토 대상 보고서를 한 번 가져와 공개 투영을 재사용한다. 날짜가 없는 요청은 이 검증 쿼리를 추가하지 않는다. 첫 수정 시 날짜 조회가 느려져 프로젝트별 상관 조회를 두 개의 집합 조회로 바꾼 뒤 다시 측정했다. Worker 원본은 562,233 → 563,656바이트, gzip은 199,430 → 199,866바이트였다.

Chrome 1440×900에서 같은 합성 자료와 동작 감소 설정으로 각 화면 최초 기준 요소까지 준비 1회 뒤 5회씩 측정했다. 중앙값은 탐색 68.9 → 61.6ms, 보고서 57.7 → 68.8ms, 연결 연구 91.8 → 100.0ms였다. API 요청은 각각 1, 1, 5개로 같았고 같은 URL의 중복 요청은 없었다. 소표본 로컬 수치이며 운영 지연이나 회귀의 원인으로 해석하지 않는다.

30초 동안 탐색 → 보고서 → 연구를 각각 152회와 150회 반복했다. 주소·활성 메뉴·화면 기준 요소의 일치를 확인했다. 강제 GC 후 JS 힙은 기준 2,125,364 → 2,490,216바이트, 수정 2,126,080 → 2,490,764바이트였다. DOM 노드는 두 실행 모두 1,650 → 1,415, JS 이벤트 리스너는 시작·종료 모두 56개였다. 최초 로딩과 반복 종료 시점에는 열린 장면 구성이 다르다. 장시간 지속 증가 여부를 입증하는 측정은 별도 미완료다.

## 남은 검증과 반영

- 운영 D1의 `rows_read`, 실제 Sites 인증, 운영 백업 및 실기기 브라우저는 이번에 재검증하지 않았다. 장시간 작업·저사양 기기와 다중 인스턴스 동시성도 별도 검증이 필요하다.
- 원본 백엔드 미실행 경로 중 검토 보고서의 승인된 원문 투영 성공 분기는 합성 데이터로 검증할 수 없으므로 이전 승인 증거가 필요하다. 해시 불일치는 직접 검증했다. D1 메타데이터, 드라이버 오류, 반복 충돌 고갈은 현재 SQLite 성공 표본과 구분한다.
- 제품 변경은 `src/backend/core/http.js`, `database/{archive,backup}.js`, `projects/{filters,projects}.js`, `reports/{publication,reports}.js`, `research/research.js`에 한정했다. `INTEGRATION.md`, `test/radar.test.js`, `scripts/preview/audit-functions.mjs`, 이 보고서를 갱신했다. 작업 종료 시 수정 11개와 신규 보고서 1개가 스테이징되지 않은 상태다. 성능·커버리지 원자료는 Git 제외 로컬 `dist/phase-07.5/`에 보관한다.
- 운영 DB와 자동화에 접근하거나 변경하지 않았다. 예약·게시 중지는 사용자 지시를 따른다. 커밋·Push·main 병합·운영 배포를 수행하지 않았다. 원격 CI와 기존 Preview 반영은 승인 후 대상이다.

## 원격 반영 전 최종 검수

### 변경 및 호출 경로

`git status`, `git diff --stat`, `git diff --check`, `git diff`, `git diff --cached` 및 비추적 목록을 확인했다. 스테이징된 변경은 없다. 이번 최종 검수는 제품 코드를 수정하지 않았으며 보고서와 임시 검토 자료만 보완했다.

| 변경 | 검토 결과 | 회귀 근거 |
| --- | --- | --- |
| OSR-001 | `projectConditions`가 공개 투영을 참조하고 `projectsPage`가 목록·건수·성장 CTE에 같은 조건을 전달한다. `ideasPageData`는 연결 조건에 적용하고 보관함에서는 CTE 인수를 커서 인수보다 먼저 전달한다. `reportsPageData`는 기존 방식대로 공개 보고서에 직접 날짜 조건을 걸고 연결 프로젝트의 다른 조건을 결합한다. `projectDetail`은 이미 공개 투영을 사용한다. | 신규 테스트의 공개/소유자, 일반/성장/보관함, 결과 ID·건수·두 번째 페이지 및 기존 저장소 이름 연결. 기존 동시 갱신 보관함 테스트 유지 |
| OSR-002 | HTTP 쓰기·복원과 MCP의 공통 `readJson`이 미디어 기본 유형을 정확히 비교한다. 기존 메서드·권한 검사 및 JSON-RPC 도구 오류 흐름을 유지한다. | 신규 테스트의 charset·대소문자·잘못된 접미사·본문/용량·다른 출처·MCP 단언 |
| OSR-003 | `publicReport`와 `publicReportsCte`가 저장 ID·JSON을 확인하고 기존 검토 대상의 공개 정책을 유지한다. 보고서 목록·상세·검색·보관함, 공개 대시보드, 프로젝트 연결을 대조했다. 소유자 요약은 손상 행을 건너뛰고 백업은 원본을 유지한다. | 신규 테스트에서 정상 행과 손상 행을 섞어 목록·상세·건수·연결 및 원본 백업 건수 확인 |
| 원자성 및 OSR-004 | 마지막 `writes` INSERT에 실패를 주입했을 때 같은 batch의 자료와 버전이 같이 롤백된다. 쓰기 성공과 대상 행 존재는 각각 검증할 수 있고 `receipt`가 생성 주체 요청을 특정하지는 못한다. | 신규 롤백 테스트와 기존 MCP 테스트에 추가한 독립 요청 대조 단언 |

### 날짜 필터 계획 재측정

이전 결과의 중앙값 199.743 → 9.259ms, p95 231.066 → 11.173ms는 요약 파일에 남아 있다. 당시의 개별 샘플과 최대값은 보관되지 않아 아래 새 측정으로 보완했다.

수정 전 목록·건수 SQL은 보고서 날짜 인덱스를 사용하지만 프로젝트별 보고서와의 매칭에서 `CORRELATED SCALAR SUBQUERY`로 `report_projects` 인덱스와 기존 `json_each(..., '$.projects')`를 다시 읽는다. 수정 후 두 SQL 모두 `MATERIALIZE public_reports`, 연결 ID·저장소 이름의 두 `LIST SUBQUERY`, `MULTI-INDEX OR`를 사용한다. 프로젝트 ID 및 저장소 이름 인덱스로 후보를 찾고, 나머지 검색·정렬 조건은 그대로 적용된다. 계획 본문·바인딩·`Once` 명령 개수를 원자료에 포함했다. 공개 투영 확인 쿼리는 날짜 요청당 한 번 추가되며 목록·건수가 같은 검토 결과를 사용한다.

SQLite 3.51.3, 같은 인메모리 DB, `cache_size=-2000`에서 측정했다. 계획 수집용 실행 후 각 버전을 6회 준비 실행하고 30회씩 교차 측정했다. 쌍마다 실행 순서를 뒤집었으며 표본 사이 캐시를 비우지 않았다. p95는 정렬된 30개 중 29번째, 최대는 마지막 값이다. 원자료에는 모든 표본을 남겼다.

| 요청 | 페이지 표시 / 전체 전후 동일 | 중앙값 전 → 후 | p95 전 → 후 | 최대 전 → 후 | SQL 전 → 후 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 날짜 없는 언어 검색 | 25 / 200 | 2.538 → 2.671ms | 4.007 → 4.405ms | 4.730 → 4.414ms | 2 → 2 |
| 보고서 시작일과 언어 | 25 / 200 | 217.122 → 10.532ms | 242.123 → 12.351ms | 267.989 → 12.719ms | 2 → 3 |
| 날짜와 성장률 | 25 / 200 | 92.089 → 14.854ms | 99.852 → 17.126ms | 103.394 → 17.328ms | 1 → 2 |
| 시작·종료일, 두 번째 페이지 | 7 / 96 | 129.961 → 7.008ms | 151.920 → 9.932ms | 180.048 → 13.687ms | 2 → 3 |

이 표본은 모두 공개 가능한 합성 보고서였으며, 응답 페이지의 정렬된 ID, 페이지 번호·크기, 전체 건수와 다음 페이지 여부를 매 회 비교했다. 공개 제외 데이터의 차이는 별도 회귀 테스트에서 확인했다. 결과 감소를 성능 개선의 전제로 삼지 않았으며 날짜·언어·두 종류의 프로젝트 연결 조건을 보존했다. 수치는 로컬의 웜 캐시 결과다. 운영 D1 실행 계획과 지연은 측정 범위 밖이다.

### Worker 미실행 분기의 분류

동일 테스트를 V8 원시 계측으로 다시 실행했다. Node 공식 분기 수치는 84.70%이고, 별첨은 이와 별도로 Worker 번들의 미실행 V8 범위 154개를 소스 모듈 주석과 함수 이름으로 연결한다. V8 범위의 개수는 공식 분기의 분모로 해석하지 않는다. 부록 B의 원본 모듈 커버리지로 직접 호출 경로를 교차 확인했다.

| 분류 | 원본과 후속 검증 범위 |
| --- | --- |
| 추가 정상 경로 | `projects/projects.js`의 신규 날짜 범위, 요청 ID 배열, 순위 기본값과 정렬 분기. `automation/mcp.js`의 discover·알림·ping. `automation/read.js`의 선택 ID 배열을 생략한 저장 확인 |
| 실패·예외 | `core/router.js`의 잘못 인코딩된 주소. `automation/mcp.js`의 JSON-RPC 잘못된 메서드·도구 및 저장소 예외. `database/write.js`의 GitHub ID 충돌, 동일 관측 시각의 다른 수치, 보고서 판본 날짜 역전, 결합 중복 |
| 보안·권한 | `core/access.js`의 익명 관리 페이지 HEAD 리다이렉트. 이 경로는 별도 호환 대조의 실행 대상이었다. `reports/publication.js`의 일부 비공개 주소 분류 조건은 Node 표본에서 남아 있으며 보안 회귀 후보로 유지한다. |
| 실행 환경 제약 | `core/http.js`의 D1 `rows_read` 메타데이터 분기, D1의 다중 인스턴스 버전 충돌 고갈, `reports/publication.js`의 실제 검토 원문에 대한 승인 투영 성공. 원문과 운영 자격 증명은 검토 묶음에 포함하지 않는다. |
| 호출 구조상 불가능 | 정상 Worker 진입점에서 POST가 `readRoute/staticResponse`로, GET·HEAD가 `writeRoute`로 들어가는 조합은 `worker.js`의 메서드 분기로 배제된다. 이 조합은 검증 목록에서 제외한다. 나머지 미실행 V8 범위는 실행되지 않았다는 이유만으로 불가능하다고 분류하지 않았다. |

프런트엔드의 85.45% → 85.43%는 동일 14개 시나리오에서 주 소유자 탭이 실행한 JavaScript 문자 범위다. 탐색·검색 취소 등의 확장 시나리오 16개 수치는 85.18%이며 별도 표본이다. 진입 스크립트, 브라우저용 번들·별칭, 원본 백엔드 보고서의 지표를 혼합하지 않았다. 첨부하는 브라우저 상세는 별칭별 비율과 실행 범위이며, 운영 데이터나 브라우저 세션은 담지 않았다.

### 전달 범위

프로젝트 외부 임시 ZIP에는 기준 HEAD 대비 적용 가능한 전체 패치, 현재 보고서, 변경 이유와 비추적 목록, 실행 결과, Node·Chrome 커버리지, 합성 성능 표본 및 실행 계획만 담는다. 보고서를 제외한 신규 제품 소스나 독립 회귀 파일은 없다. 테스트는 기존 `test/radar.test.js`와 `scripts/preview/audit-functions.mjs`에 반영됐다. 추가 제품 결함은 이번 검수에서 확인하지 않았다. 커밋과 원격 반영은 승인 대기다.

## 부록 A. 원본 JavaScript 모듈의 정적 의존 관계

원본 모듈 50개와 정적 간선 149개에서 순환 의존성 및 프런트엔드·백엔드 간 소스 직접 참조가 없음을 확인했다. 경로는 `src/` 기준이다. 정적 import, 재내보내기, 리터럴 동적 import를 포함한다. HTTP 호출과 DOM 콜백은 본문 실행 경로 표에 기록했다.

| 모듈 | 직접 의존 모듈 |
| --- | --- |
| `backend/automation/mcp.js` | `backend/core/http.js`, `backend/core/serialization.js`, `backend/automation/read.js`, `backend/automation/runs.js`, `backend/database/write.js` |
| `backend/automation/read.js` | `backend/core/http.js`, `backend/core/validation.js`, `backend/database/query.js`, `backend/projects/projects.js`, `backend/reports/reports.js`, `backend/research/research.js`, `backend/automation/runs.js` |
| `backend/automation/runs.js` | `backend/database/query.js` |
| `backend/core/access.js` | `backend/core/http.js` |
| `backend/core/http.js` | — |
| `backend/core/router.js` | `backend/core/http.js`, `backend/core/validation.js`, `backend/projects/projects.js`, `backend/reports/reports.js`, `backend/research/research.js`, `backend/automation/runs.js`, `backend/database/backup.js`, `backend/core/access.js`, `backend/automation/mcp.js`, `backend/database/write.js` |
| `backend/core/serialization.js` | — |
| `backend/core/validation.js` | `backend/core/http.js`, `backend/core/serialization.js` |
| `backend/database/archive.js` | `backend/core/http.js`, `backend/database/query.js`, `backend/core/validation.js`, `backend/core/serialization.js` |
| `backend/database/backup.js` | `backend/core/serialization.js`, `backend/core/http.js`, `backend/core/validation.js`, `backend/database/query.js`, `backend/reports/publication.js` |
| `backend/database/query.js` | `backend/core/http.js`, `backend/core/validation.js` |
| `backend/database/write.js` | `backend/core/validation.js`, `backend/core/http.js`, `backend/projects/validation.js`, `backend/core/serialization.js`, `backend/database/query.js`, `backend/research/records.js`, `backend/reports/publication.js` |
| `backend/projects/filters.js` | `backend/database/query.js`, `backend/core/http.js` |
| `backend/projects/projects.js` | `backend/database/query.js`, `backend/projects/filters.js`, `backend/core/validation.js`, `backend/reports/publication.js`, `backend/reports/reports.js`, `backend/research/research.js`, `backend/core/http.js` |
| `backend/projects/validation.js` | `backend/core/validation.js`, `backend/core/http.js` |
| `backend/reports/publication.js` | `backend/database/query.js`, `backend/core/serialization.js`, `backend/core/http.js` |
| `backend/reports/reports.js` | `backend/database/query.js`, `backend/projects/filters.js`, `backend/reports/publication.js`, `backend/database/archive.js`, `backend/core/validation.js`, `backend/core/http.js` |
| `backend/research/records.js` | `backend/core/validation.js` |
| `backend/research/research.js` | `backend/database/query.js`, `backend/database/archive.js`, `backend/core/validation.js`, `backend/projects/filters.js`, `backend/core/http.js`, `backend/reports/publication.js` |
| `backend/worker.js` | `backend/core/access.js`, `backend/core/router.js`, `backend/core/http.js` |
| `frontend/admin/dashboard.js` | `frontend/common/format.js`, `frontend/common/chart.js`, `frontend/common/ui.js`, `frontend/common/fields.js` |
| `frontend/admin/editor.js` | `frontend/common/format.js`, `frontend/common/fields.js`, `frontend/common/ui.js` |
| `frontend/archive/filters.js` | `frontend/core/state.js`, `frontend/common/ui.js`, `frontend/common/format.js` |
| `frontend/archive/workspace.js` | `frontend/reports/documents.js` |
| `frontend/common/chart.js` | `frontend/common/format.js`, `frontend/common/ui.js` |
| `frontend/common/fields.js` | — |
| `frontend/common/format.js` | — |
| `frontend/common/ui.js` | `frontend/common/format.js`, `frontend/core/state.js` |
| `frontend/core/api.js` | `frontend/core/state.js` |
| `frontend/core/entry.js` | — |
| `frontend/core/navigation.js` | — |
| `frontend/core/radar.js` | `frontend/common/format.js`, `frontend/core/navigation.js`, `frontend/core/shell.js`, `frontend/core/state.js`, `frontend/core/api.js`, `frontend/projects/detail.js`, `frontend/admin/dashboard.js`, `frontend/research/ideas.js`, `frontend/reports/reports.js`, `frontend/projects/catalog.js`, `frontend/admin/editor.js`, `frontend/common/ui.js`, `frontend/common/fields.js`, `frontend/reports/export-dialog.js`, `frontend/core/theme.js`, `frontend/home/overview.js` |
| `frontend/core/scenes.js` | `frontend/core/navigation.js` |
| `frontend/core/shell.js` | `frontend/common/format.js`, `frontend/core/state.js` |
| `frontend/core/state.js` | — |
| `frontend/core/theme.js` | `frontend/common/format.js` |
| `frontend/home/home.js` | `frontend/intro/intro.js`, `frontend/archive/workspace.js`, `frontend/core/scenes.js`, `frontend/core/radar.js`, `frontend/projects/discovery.js`, `frontend/research/workspace.js` |
| `frontend/home/overview.js` | `frontend/common/chart.js`, `frontend/common/fields.js`, `frontend/common/format.js`, `frontend/common/ui.js` |
| `frontend/intro/intro.js` | — |
| `frontend/projects/catalog.js` | `frontend/core/state.js`, `frontend/common/ui.js`, `frontend/common/format.js`, `frontend/common/chart.js`, `frontend/core/shell.js`, `frontend/research/ideas.js`, `frontend/archive/filters.js` |
| `frontend/projects/detail.js` | `frontend/common/ui.js`, `frontend/common/format.js`, `frontend/common/fields.js`, `frontend/common/chart.js`, `frontend/core/state.js` |
| `frontend/projects/discovery.js` | — |
| `frontend/reports/documents.js` | — |
| `frontend/reports/export-dialog.js` | `frontend/common/ui.js`, `frontend/common/format.js`, `frontend/common/fields.js`, `frontend/core/api.js`, `frontend/core/state.js`, `frontend/reports/export.js` |
| `frontend/reports/export.js` | — |
| `frontend/reports/reports.js` | `frontend/common/ui.js`, `frontend/common/format.js`, `frontend/reports/documents.js`, `frontend/core/state.js`, `frontend/common/fields.js` |
| `frontend/research/graph-data.js` | — |
| `frontend/research/graph.js` | — |
| `frontend/research/ideas.js` | `frontend/common/ui.js`, `frontend/common/format.js`, `frontend/common/fields.js`, `frontend/core/state.js` |
| `frontend/research/workspace.js` | `frontend/research/graph-data.js`, `frontend/research/graph.js` |

## 부록 B. 파일별 실행 범위

| 백엔드 원본 | 라인 % | 함수 % | 분기 % | 미실행 행 |
| --- | ---: | ---: | ---: | --- |
| `backend/automation/mcp.js` | 100.00 | 83.33 | 71.05 | — |
| `backend/automation/read.js` | 97.62 | 100.00 | 85.42 | 70-71 |
| `backend/automation/runs.js` | 100.00 | 100.00 | 85.71 | — |
| `backend/core/access.js` | 100.00 | 100.00 | 96.00 | — |
| `backend/core/http.js` | 96.97 | 100.00 | 91.67 | 46-47 |
| `backend/core/router.js` | 100.00 | 100.00 | 96.00 | — |
| `backend/core/serialization.js` | 100.00 | 100.00 | 100.00 | — |
| `backend/core/validation.js` | 100.00 | 100.00 | 66.67 | — |
| `backend/database/archive.js` | 100.00 | 100.00 | 81.82 | — |
| `backend/database/backup.js` | 98.20 | 100.00 | 76.74 | 71-72 |
| `backend/database/query.js` | 100.00 | 100.00 | 96.67 | — |
| `backend/database/write.js` | 97.16 | 86.96 | 78.82 | 93-94 183-185 208 |
| `backend/projects/filters.js` | 100.00 | 100.00 | 88.00 | — |
| `backend/projects/projects.js` | 98.31 | 90.32 | 87.90 | 72-74 79 |
| `backend/projects/validation.js` | 100.00 | 100.00 | 80.85 | — |
| `backend/reports/publication.js` | 96.84 | 92.31 | 82.93 | 28-30 |
| `backend/reports/reports.js` | 100.00 | 100.00 | 96.67 | — |
| `backend/research/records.js` | 100.00 | 100.00 | 87.88 | — |
| `backend/research/research.js` | 100.00 | 100.00 | 94.29 | — |
| `backend/worker.js` | 100.00 | 100.00 | 100.00 | — |

| 브라우저 제공 JavaScript | 기준 14개 % | 수정 14개 % | 최종 16개 % |
| --- | ---: | ---: | ---: |
| `/export.js` | 92.3 | 92.3 | 92.3 |
| `/phase64-archive.js` | 76.25 | 76.25 | 76.25 |
| `/phase64-documents.js` | 92.7 | 92.7 | 92.7 |
| `/phase64-entry.js` | 100 | 100 | 100 |
| `/phase64-graph.js` | 81.23 | 81.1 | 80.52 |
| `/phase64-home.js` | 78.44 | 78.44 | 78.44 |
| `/phase64-intro.js` | 88.02 | 88.02 | 88.02 |
| `/phase64-lab.js` | 87.96 | 87.96 | 88.43 |
| `/phase64-navigation.js` | 79.55 | 79.55 | 79.55 |
| `/phase64-research-data.js` | 83.58 | 83.58 | 81.31 |
| `/phase64-research.js` | 86.83 | 86.83 | 86.5 |
| `/phase64-scenes.js` | 84.54 | 84.54 | 84.54 |
| `/radar.js` | 88.02 | 88.02 | 88.02 |
