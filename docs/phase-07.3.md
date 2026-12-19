# Phase 07.3 표준 프로젝트 구조 정립

기존 프로젝트 루트와 Worktree 한 개를 사용했다. 이 보고서의 개발 기준은 `phase-06.4-frontend-rebuild`의 `f51f9c8`이다. Phase 07.4의 추가 검토와 GitHub 검증 기록은 [Work 07 인수 문서](automation/work-07-handoff.md)에 있다.

## 1. 전체 디렉터리 트리

제품 소스·설정·문서·빌드 산출물 전체를 표시한다. Git 객체, IDE 내부 설정, 설치 패키지, 로컬 DB, 참고 자료는 최상위 폴더만 표시한다.

```text
OpenSource-Radar/
├── .git/
├── .github/
│   └── workflows/
│       └── check.yml
├── .idea/
├── .openai/
│   └── hosting.json
├── .wrangler/
├── dist/
│   ├── review-worker/
│   │   ├── drizzle/
│   │   │   ├── meta/
│   │   │   │   └── _journal.json
│   │   │   └── 0000_radar.sql
│   │   ├── preview-fixture.mjs
│   │   ├── radar-build.mjs
│   │   ├── worker.mjs
│   │   └── wrangler.local.json
│   └── server/
│       └── index.js
├── docs/
│   ├── ai-development/
│   │   └── README.md
│   ├── api/
│   │   └── README.md
│   ├── architecture/
│   │   └── README.md
│   ├── automation/
│   │   ├── README.md
│   │   └── work-07-handoff.md
│   ├── database/
│   │   └── README.md
│   ├── design/
│   │   ├── phase-06-ui-design.md
│   │   └── phase-06.1-ui.md
│   ├── images/
│   │   └── dashboard-example.jpg
│   ├── performance/
│   │   ├── baseline.md
│   │   ├── phase-05.md
│   │   ├── phase-06-ui-performance.md
│   │   └── README.md
│   ├── testing/
│   │   ├── phase-04-integration-test.md
│   │   ├── phase-05-optimization.md
│   │   ├── phase-06-ui-test.md
│   │   ├── README.md
│   │   └── requirements-traceability.md
│   ├── troubleshooting/
│   │   ├── phase-04-issues.md
│   │   └── README.md
│   ├── design-preview.md
│   ├── phase-06.4.md
│   ├── phase-0644-review.md
│   ├── phase-0645-review.md
│   ├── phase-0646-functions.md
│   ├── phase-0646-review.md
│   ├── phase-0649-admin.md
│   └── phase-07.3.md
├── drizzle/
│   ├── meta/
│   │   └── _journal.json
│   └── 0000_radar.sql
├── node_modules/
├── public/
│   ├── assets/
│   │   ├── foam.svg
│   │   ├── folder.svg
│   │   ├── icon.svg
│   │   └── shore.webp
│   ├── legacy/
│   │   ├── assembly.js
│   │   ├── home.css
│   │   ├── home.js
│   │   └── research.js
│   ├── index.html
│   └── workspace-rail.html
├── references/
├── scripts/
│   ├── preview/
│   │   ├── archive-fixture.mjs
│   │   ├── archive-review.mjs
│   │   ├── audit-functions.mjs
│   │   ├── compare.mjs
│   │   ├── design-review.mjs
│   │   ├── diagram-layout-review.mjs
│   │   ├── heap-review.mjs
│   │   ├── package-lock.json
│   │   ├── package.json
│   │   ├── prepare.mjs
│   │   ├── review.mjs
│   │   ├── serve-ci.mjs
│   │   ├── soak.mjs
│   │   ├── usability-review.mjs
│   │   ├── ux-review.mjs
│   │   ├── verify-public.mjs
│   │   └── worker.mjs
│   ├── backup-history.mjs
│   ├── benchmark.mjs
│   ├── generate-shore.py
│   ├── local-fixture.mjs
│   ├── local-worker.mjs
│   └── verify-backup.mjs
├── src/
│   ├── backend/
│   │   ├── automation/
│   │   │   ├── mcp.js
│   │   │   └── runs.js
│   │   ├── core/
│   │   │   ├── access.js
│   │   │   ├── http.js
│   │   │   ├── router.js
│   │   │   ├── serialization.js
│   │   │   └── validation.js
│   │   ├── database/
│   │   │   ├── archive.js
│   │   │   ├── backup.js
│   │   │   ├── query.js
│   │   │   └── write.js
│   │   ├── projects/
│   │   │   ├── filters.js
│   │   │   ├── projects.js
│   │   │   └── validation.js
│   │   ├── reports/
│   │   │   ├── publication.js
│   │   │   └── reports.js
│   │   ├── research/
│   │   │   ├── records.js
│   │   │   └── research.js
│   │   └── worker.js
│   └── frontend/
│       ├── admin/
│       │   ├── dashboard.js
│       │   └── editor.js
│       ├── archive/
│       │   ├── filters.js
│       │   ├── workspace.css
│       │   └── workspace.js
│       ├── common/
│       │   ├── chart.js
│       │   ├── fields.js
│       │   ├── format.js
│       │   ├── pages.css
│       │   ├── radar.css
│       │   ├── theme.css
│       │   ├── ui.js
│       │   └── workspace.css
│       ├── core/
│       │   ├── api.js
│       │   ├── entry.js
│       │   ├── navigation.js
│       │   ├── radar.js
│       │   ├── scenes.css
│       │   ├── scenes.js
│       │   ├── shell.js
│       │   ├── state.js
│       │   └── theme.js
│       ├── home/
│       │   └── home.js
│       ├── intro/
│       │   ├── intro.css
│       │   └── intro.js
│       ├── projects/
│       │   ├── catalog.js
│       │   ├── detail.js
│       │   ├── discovery.css
│       │   └── discovery.js
│       ├── reports/
│       │   ├── documents.js
│       │   ├── export-dialog.js
│       │   ├── export.js
│       │   └── reports.js
│       └── research/
│           ├── graph-data.js
│           ├── graph.css
│           ├── graph.js
│           ├── ideas.js
│           ├── workspace.css
│           └── workspace.js
├── test/
│   ├── export.test.js
│   ├── radar.test.js
│   └── research-data.test.js
├── .env.example
├── .gitignore
├── AI_USAGE.md
├── build.mjs
├── CHANGELOG.md
├── INTEGRATION.md
├── package-lock.json
├── package.json
├── README.md
├── SECURITY.md
└── wrangler.local.jsonc
```

## 2. 구조와 역할

| 이전 | 최종 | 역할 |
| --- | --- | --- |
| `frontend/src/` | `src/frontend/` | UI, 화면 전환, 프로젝트·연구·보관함·관리자 기능 |
| `frontend/styles/` | `src/frontend/`의 공통·기능 폴더 및 `public/legacy/` | 공통 테마와 레이아웃은 `common/`, 화면 전환은 `core/`, 기능 CSS는 각 JS 옆에 배치 |
| `frontend/public/` | `public/` | HTML, 이미지와 기존 호환 자원 |
| `backend/src/` | `src/backend/` | Worker, 인증, DB, 업무별 API와 자동화 |
| `backend/drizzle/` | `drizzle/` | 기존 마이그레이션 SQL 및 저널 |

`src/frontend/home/home.js`는 공개 홈 장면을 초기화하고 `core/entry.js`와 `core/radar.js`는 초기 진입 상태와 내부 화면을 담당한다. `src/backend/worker.js`는 백엔드 진입점이다. 독립 모듈 초기화, 그래프 지연 로딩, 권한 검증·보고서 보호·쓰기 트랜잭션은 역할과 변경 범위가 분명하므로 유지했다. 추가 계층이나 하위 패키지를 만들지 않았다.

## 3. 변경·이동·정리 내역

- 경로와 패키징 참조를 수정한 파일은 `build.mjs`, `wrangler.local.jsonc`, `scripts/benchmark.mjs`, `scripts/preview/audit-functions.mjs`, `scripts/preview/prepare.mjs`, `scripts/preview/serve-ci.mjs`, `scripts/verify-backup.mjs`, `test/export.test.js`, `test/radar.test.js`, `test/research-data.test.js`다. 현재 경로를 설명하는 `README.md`, `docs/architecture/README.md`, `docs/database/README.md`도 갱신했다.
- `src/frontend/admin/editor.js`와 `research/ideas.js`의 중복 import, `core/state.js`의 분산 export를 합쳤다. `core/radar.js`에서 프로젝트 이름 맵을 만드는 중간 배열을 없앴다. `src/backend/research/research.js`에서는 보관함 요청에서 쓰지 않는 일반 조회 SQL과 인자 배열을 생성하지 않는다.
- 활성 화면에서 `/home.js`와 `/home.css`를 직접 참조하지 않지만 두 URL은 기존 배포에서 제공한다. `/home.js`가 동적으로 가져오는 `/assembly.js`, `/research.js`도 함께 보존했다. 자원 삭제는 0개다.
- `build.mjs`에 기존 공개 이름을 별칭으로 뒀다. CSS 연결 순서와 브라우저가 사용하는 JS import URL을 유지했다. Sites와 Preview가 사용하는 출력은 기존 단일 `dist/server/index.js`다.

### 이동한 파일 전체

| Before | After |
| --- | --- |
| `backend/drizzle/0000_radar.sql` | `drizzle/0000_radar.sql` |
| `backend/drizzle/meta/_journal.json` | `drizzle/meta/_journal.json` |
| `backend/src/automation/mcp.js` | `src/backend/automation/mcp.js` |
| `backend/src/automation/runs.js` | `src/backend/automation/runs.js` |
| `backend/src/core/access.js` | `src/backend/core/access.js` |
| `backend/src/core/http.js` | `src/backend/core/http.js` |
| `backend/src/core/router.js` | `src/backend/core/router.js` |
| `backend/src/core/serialization.js` | `src/backend/core/serialization.js` |
| `backend/src/core/validation.js` | `src/backend/core/validation.js` |
| `backend/src/database/archive.js` | `src/backend/database/archive.js` |
| `backend/src/database/backup.js` | `src/backend/database/backup.js` |
| `backend/src/database/query.js` | `src/backend/database/query.js` |
| `backend/src/database/write.js` | `src/backend/database/write.js` |
| `backend/src/projects/filters.js` | `src/backend/projects/filters.js` |
| `backend/src/projects/projects.js` | `src/backend/projects/projects.js` |
| `backend/src/projects/validation.js` | `src/backend/projects/validation.js` |
| `backend/src/reports/publication.js` | `src/backend/reports/publication.js` |
| `backend/src/reports/reports.js` | `src/backend/reports/reports.js` |
| `backend/src/research/records.js` | `src/backend/research/records.js` |
| `backend/src/research/research.js` | `src/backend/research/research.js` |
| `backend/src/worker.js` | `src/backend/worker.js` |
| `frontend/public/assets/foam.svg` | `public/assets/foam.svg` |
| `frontend/public/assets/folder.svg` | `public/assets/folder.svg` |
| `frontend/public/assets/icon.svg` | `public/assets/icon.svg` |
| `frontend/public/assets/shore.webp` | `public/assets/shore.webp` |
| `frontend/public/index.html` | `public/index.html` |
| `frontend/public/legacy/assembly.js` | `public/legacy/assembly.js` |
| `frontend/public/legacy/home.js` | `public/legacy/home.js` |
| `frontend/public/legacy/research.js` | `public/legacy/research.js` |
| `frontend/public/workspace-rail.html` | `public/workspace-rail.html` |
| `frontend/src/admin/dashboard.js` | `src/frontend/admin/dashboard.js` |
| `frontend/src/admin/editor.js` | `src/frontend/admin/editor.js` |
| `frontend/src/archive/filters.js` | `src/frontend/archive/filters.js` |
| `frontend/src/archive/phase64-archive.js` | `src/frontend/archive/workspace.js` |
| `frontend/src/common/chart.js` | `src/frontend/common/chart.js` |
| `frontend/src/common/fields.js` | `src/frontend/common/fields.js` |
| `frontend/src/common/format.js` | `src/frontend/common/format.js` |
| `frontend/src/common/ui.js` | `src/frontend/common/ui.js` |
| `frontend/src/core/api.js` | `src/frontend/core/api.js` |
| `frontend/src/core/phase64-entry.js` | `src/frontend/core/entry.js` |
| `frontend/src/core/phase64-navigation.js` | `src/frontend/core/navigation.js` |
| `frontend/src/core/phase64-scenes.js` | `src/frontend/core/scenes.js` |
| `frontend/src/core/radar.js` | `src/frontend/core/radar.js` |
| `frontend/src/core/shell.js` | `src/frontend/core/shell.js` |
| `frontend/src/core/state.js` | `src/frontend/core/state.js` |
| `frontend/src/core/theme.js` | `src/frontend/core/theme.js` |
| `frontend/src/home/phase64-home.js` | `src/frontend/home/home.js` |
| `frontend/src/intro/phase64-intro.js` | `src/frontend/intro/intro.js` |
| `frontend/src/projects/catalog.js` | `src/frontend/projects/catalog.js` |
| `frontend/src/projects/detail.js` | `src/frontend/projects/detail.js` |
| `frontend/src/projects/phase64-lab.js` | `src/frontend/projects/discovery.js` |
| `frontend/src/reports/export-dialog.js` | `src/frontend/reports/export-dialog.js` |
| `frontend/src/reports/export.js` | `src/frontend/reports/export.js` |
| `frontend/src/reports/phase64-documents.js` | `src/frontend/reports/documents.js` |
| `frontend/src/reports/reports.js` | `src/frontend/reports/reports.js` |
| `frontend/src/research/ideas.js` | `src/frontend/research/ideas.js` |
| `frontend/src/research/phase64-graph.js` | `src/frontend/research/graph.js` |
| `frontend/src/research/phase64-research-data.js` | `src/frontend/research/graph-data.js` |
| `frontend/src/research/phase64-research.js` | `src/frontend/research/workspace.js` |
| `frontend/styles/common/phase64-pages.css` | `src/frontend/common/pages.css` |
| `frontend/styles/common/phase64-scenes.css` | `src/frontend/core/scenes.css` |
| `frontend/styles/common/phase64.css` | `src/frontend/common/theme.css` |
| `frontend/styles/common/radar.css` | `src/frontend/common/radar.css` |
| `frontend/styles/common/workspace.css` | `src/frontend/common/workspace.css` |
| `frontend/styles/features/home.css` | `public/legacy/home.css` |
| `frontend/styles/features/phase64-archive.css` | `src/frontend/archive/workspace.css` |
| `frontend/styles/features/phase64-graph.css` | `src/frontend/research/graph.css` |
| `frontend/styles/features/phase64-intro.css` | `src/frontend/intro/intro.css` |
| `frontend/styles/features/phase64-lab.css` | `src/frontend/projects/discovery.css` |
| `frontend/styles/features/phase64-research.css` | `src/frontend/research/workspace.css` |

## 4. 의존성과 잠금 파일

- 루트의 직접 개발 의존성 **esbuild 0.28.1**은 프런트엔드 모듈과 Worker를 번들하고 개별 공개 JS의 구문을 확인한다. 런타임 의존성은 없다. Wrangler는 로컬 스크립트가 호출하는 고정 버전 도구이며 Playwright는 기존 `scripts/preview` 검증 패키지에 있다.
- Git HEAD 대비 `package-lock.json`의 **488줄 추가·1줄 삭제**는 이전 리팩터링에서 잠근 esbuild와 운영체제·CPU별 선택 바이너리 26개에서 생겼다. 현재 로컬 잠금 파일과 패키지 명세는 이번 단계에서 변경하지 않았다. Windows는 해당 플랫폼의 선택 바이너리만 설치한다.
- `.github/workflows/check.yml`의 `npm ci`, `npm run check`, Preview 패키징 명령 및 `.openai/hosting.json`은 변경 없이 새 배치와 호환된다. 로컬 Preview 패키징을 실행했으며 원격 Actions·Sites 배포는 수행하지 않았다.
- JS 51개와 정적·문자열 동적 import 연결 136개를 검사했다. 경로 누락과 순환은 0개다. 프런트엔드·백엔드 간 직접 소스 import는 없고, 내부 소스 48개 파일에서 미사용 import 바인딩은 발견되지 않았다.

선택 바이너리

- `@esbuild/aix-ppc64`
- `@esbuild/android-arm`
- `@esbuild/android-arm64`
- `@esbuild/android-x64`
- `@esbuild/darwin-arm64`
- `@esbuild/darwin-x64`
- `@esbuild/freebsd-arm64`
- `@esbuild/freebsd-x64`
- `@esbuild/linux-arm`
- `@esbuild/linux-arm64`
- `@esbuild/linux-ia32`
- `@esbuild/linux-loong64`
- `@esbuild/linux-mips64el`
- `@esbuild/linux-ppc64`
- `@esbuild/linux-riscv64`
- `@esbuild/linux-s390x`
- `@esbuild/linux-x64`
- `@esbuild/netbsd-arm64`
- `@esbuild/netbsd-x64`
- `@esbuild/openbsd-arm64`
- `@esbuild/openbsd-x64`
- `@esbuild/openharmony-arm64`
- `@esbuild/sunos-x64`
- `@esbuild/win32-arm64`
- `@esbuild/win32-ia32`
- `@esbuild/win32-x64`

## 5. 코드량과 빌드 용량

제품 파일에는 JS·CSS·HTML·이미지와 마이그레이션 SQL·저널을 포함한다. gzip은 동일 Node zlib에서 비교했다.

| 지표 | Git HEAD | 07.3 이전 로컬 | 07.3 최종 |
| --- | ---: | ---: | ---: |
| 제품 파일 | 39 | 70 | 70 |
| JavaScript 파일 / 줄 | 19 / 5,357 | 51 / 5,684 | 51 / 5,682 |
| CSS 파일 / 줄 | 11 / 1,670 | 11 / 1,670 | 11 / 1,670 |
| 프런트엔드 진입점 줄 | 808 | 286 | 289 |
| Worker 진입점 줄 | 681 | 27 | 27 |
| Worker 원본 바이트 | 534,716 | 534,236 | 534,285 |
| Worker gzip 바이트 | 195,981 | 192,493 | 193,723 |
| 프런트엔드 공개 응답 원본 바이트 합 | — | 412,279 | 412,357 |
| 프런트엔드 공개 응답 개별 gzip 합 | — | 173,449 | 173,456 |

HEAD와의 차이는 이전 리팩터링을 포함한다. 이번 단계에서 JS가 2줄 줄었다. Worker 원본은 49바이트, gzip은 1,230바이트 늘었다. 생성 번들의 소스 경로 주석, 소스 내용과 자원 포함 순서가 달라졌다. 공개 응답 본문 변화는 `/radar.js`에 한정됐다. 프런트엔드 응답 합은 연동 문서를 제외한 자원 카탈로그 전체이며 최초 접속 전송량과는 다르다.

## 6. 주요 API 성능

같은 Windows Node 24.22.1 프로세스에서 합성 프로젝트·보고서 각 500건의 SQLite를 공유했다. 시각을 고정하고 두 버전의 실행 순서를 교대로 바꿨다. 버전별 워밍업 10회, 측정 40회이며 단위는 ms다. 아이디어 조회는 빈 결과 조건이다.

| 요청 | 이전 중앙값 / p95 | 최종 중앙값 / p95 | SQL 문장 수 전후 |
| --- | ---: | ---: | ---: |
| 대시보드 | 18.948 / 20.734 | 18.946 / 20.658 | 5 / 5 |
| 프로젝트 필터 | 4.697 / 5.842 | 4.735 / 5.845 | 2 / 2 |
| 보고서 목록 | 2.596 / 3.167 | 2.556 / 3.277 | 2 / 2 |
| 프로젝트 상세 | 2.855 / 3.429 | 2.843 / 3.500 | 8 / 8 |
| 아이디어 목록 | 0.122 / 0.279 | 0.116 / 0.276 | 1 / 1 |

응답 크기와 SQL 실행 수가 같았다. 이 표본의 p95 차이는 0.110ms 이내다. 운영 D1과 네트워크 지연은 측정하지 않았다.

## 7. 기능 검증과 미해결 항목

- 루트 `npm run check`의 Worker 빌드·구문 검사·기존 테스트 **18개 모두 통과**. 보고서 공개 보호, 소유자 권한, 경쟁 저장과 중복 재시도, MCP, 격리 DB 백업·복원 회귀를 포함한다.
- 이전 Worker와 공개 경로 34개의 HTTP 상태와 헤더가 같았고, 새 번들이 적용된 `/radar.js`를 제외한 33개 본문도 일치했다. SQL과 저널 파일은 이전과 바이트 단위로 일치했다.
- Chrome 159에서 인트로와 탐색, 한국어 검색·언어 필터와 프로젝트 비교, 그래프 4종과 선택·확대, 보관함·보고서 상세와 뒤로 가기, PDF·CSV·XLSX, 관리자 수정·DB 관리, 모바일 검색·그래프를 검증했다. 관리자 수정은 저장 후 상세 조회 1회로 화면에 반영됐고 URL과 방문 기록을 유지했다. 집중 검증에서 페이지 JS 오류는 0건이었다.
- 루트 `npm run dev`에서 로컬 D1의 기존 적용 이력을 확인했다. 새 검증용 D1에도 이동한 SQL을 적용했다. 로컬 홈·조회 API·DB 관리 HTTP 200, 잘못된 숫자 필터 400, 없는 프로젝트 404와 MCP `radar_status`를 확인했다. 합성 백업의 13개 테이블을 메모리 SQLite에 복구해 체크섬·무결성·외래 키·원본 일치를 확인했다. 빌드 전후 `src/` 파일 해시는 같았으며 검증 서버는 종료했다.
- 기존 종합 브라우저 감사의 장기 성능과 원격 CI는 이번 집중 검증 범위 밖이다. 운영 DB 및 자동화는 유지했다.

## 8. Git과 보존 상태

Phase 07.3은 기존 Worktree 1개에서 로컬 미커밋 상태로 검증했다. 이전 `phase-06.1-ui` 브랜치, 로컬 stash와 외부 백업을 유지했다. 당시에는 스테이징·Commit·Push·main 병합·배포를 수행하지 않았다.
