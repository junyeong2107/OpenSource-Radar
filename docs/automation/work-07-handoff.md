# OpenSource Radar Work 07 개발 인수

Phase 07.1 인수 문서를 2026-12-20 KST 기준으로 갱신했다.

## 운영과 개발 기준

| 대상 | 확인한 상태 |
| --- | --- |
| 저장소 | [junyeong2107/OpenSource-Radar](https://github.com/junyeong2107/OpenSource-Radar) |
| 개발 | [phase-06.4-frontend-rebuild](https://github.com/junyeong2107/OpenSource-Radar/tree/phase-06.4-frontend-rebuild). [최신 개발 커밋](https://github.com/junyeong2107/OpenSource-Radar/commits/phase-06.4-frontend-rebuild/) |
| 운영 | [OpenSource Radar](https://opensource-radar.fantasticdogwood33.chatgpt.site/)의 공개 Sites 버전 11과 배포 소스 커밋 `bf4d3bb`를 Sites에서 확인했다. GitHub main의 확인 기준은 [5b1cc27](https://github.com/junyeong2107/OpenSource-Radar/commit/5b1cc27)이다. |
| 운영과 개발의 차이 | 개발 브랜치는 Phase 07의 소스 배치·번들·검수 코드와 로컬 백업 도구를 포함한다. 운영 배포는 별도이며, 예약 작업은 현재 운영에 배포된 계약을 기준으로 검토한다. |
| Work 02 | 2026-12-20 KST 읽기 전용 조회에서 **예약 일시 중지**, 최근 회차는 스케줄러상 완료로 표시됐다. 매시 정각은 이전에 확인한 설정이다. 게시 중단 사유, 과거 쓰기 성공 여부, 예약 환경의 MCP 인증은 미확인이다. |
| 운영 DB | 이전 단계에서 연결된 환경의 `radar_status` 읽기는 성공했다. 당시 실행 기록 누락 관찰은 역사적 근거다. 이번 단계에서는 운영 DB를 재조회하거나 변경하지 않았다. |

## 프로젝트 구조와 개발 명령

```text
OpenSource-Radar/
├── src/
│   ├── frontend/   브라우저 부트스트랩·전환, 공통 UI, 프로젝트·보고서·연구
│   └── backend/    Worker, 권한·HTTP, D1, 업무별 API, MCP·실행 기록
├── public/         HTML, 자산, 기존 공개 경로 호환 파일
├── drizzle/        기존 D1 마이그레이션과 저널
├── scripts/        로컬 Worker, 검수, Preview·백업 도구
├── test/           기능·계약 회귀 테스트
├── docs/           아키텍처, 운영, 검증 기록
├── dist/           빌드 산출물
├── .github/        Actions
└── .openai/        Sites 배포 형식
```

[상세 파일 트리와 파일 이동 목록](../phase-07.3.md), [시스템 설계](../architecture/README.md), [DB 관리](../database/README.md), [API 문서](../api/README.md)를 함께 참조한다.

- 브라우저는 `src/frontend/home/home.js`와 `src/frontend/core/radar.js`에서 화면을 시작한다. 기능 모듈은 HTTP API를 사용하고 브라우저에서 백엔드 소스를 직접 가져오지 않는다.
- `src/backend/worker.js`에서 `core/`의 요청·권한 처리를 거쳐 D1과 업무별 API를 제공한다. MCP는 `automation/mcp.js`가 처리한다. HTTP와 MCP 쓰기는 `database/write.js`를 공유한다. 공개 보고서 정책은 `reports/publication.js`에 있다.
- `npm ci`로 개발 의존성을 설치한다. `npm run build`는 esbuild로 단일 `dist/server/index.js`를 생성한다. `npm run check`는 빌드·구문·회귀 테스트를 실행한다. `npm run dev`는 로컬 D1을 사용한다.
- GitHub Actions는 테스트 후 개발 브랜치에서 격리 Chrome 검수를 실행한다. 설정이 활성화돼 있으면 검수용 Cloudflare Preview와 합성 DB를 사용한다. 운영 Sites 배포는 별도다.
- 공개 보고서에는 연구 내용과 공개 출처를 담는다. 상세 운영 실행 기록·백업·자격 증명은 공개 자료에서 분리한다. MCP 입력 및 예외는 [연동 계약](../../INTEGRATION.md)을 따른다.

## Phase 07 검증 기록

- **07.1** 아키텍처 경계와 배포 계약을 분석했다. 격리 테스트에서 `runs.dataStatus`가 앞뒤 공백 제거 전 UTF-16 코드 단위 200을 초과하면 MCP HTTP 200에 포함된 도구 오류로 반환됨을 확인했다. 같은 요청이면 연구 자료와 실행 기록이 함께 거부됐다. 별도 요청이면 먼저 저장된 보고서가 남을 수 있었다. 운영 과거 누락의 실제 원인은 미확인이다.
- **07.2** 기능 모듈을 분리하고 한 개의 IntelliJ 프로젝트 루트로 개발 경로를 정리했다. 기존 브랜치와 로컬 복구 자료를 보존했다.
- **07.3** `src/frontend`, `src/backend`, `public`, `drizzle`를 정리하고 공개 URL 34개 호환, 로컬 테스트 18개, Chrome과 격리 SQLite 복구를 검증했다.
- **07.4 사전 검토** `package-lock.json`에 나타나는 488줄 추가·1줄 삭제는 이전 단계의 esbuild와 선택 바이너리 26개이며 이번 단계에 새 패키지는 없다. Worker gzip 1,230바이트 증가 중 1,217바이트는 이전 자원 순서를 복원한 격리 비교에서 사라졌다. 빌드 자원 순서를 복원했다.
- `scripts/preview/audit-functions.mjs`의 625줄은 파일 규모다. `f51f9c8` 대비 추가 11줄·삭제 2줄은 관리자 프로젝트 수정 후 조회·화면 갱신·URL 및 방문 기록을 검증하는 기존 시나리오 보강이다. 여러 검수 도구는 범위가 다르며 종합 감사 전체를 CI에 중복 등록하지 않았다.
- `scripts/paint-shore.mjs`는 예전 로컬 작업에 남아 있던 비추적 보조 스크립트다. 개발 기준과 운영 기준의 추적 트리 및 빌드에 해당 스크립트가 없다. 기존 해안 정적 자산을 보존했다.

### GitHub 반영 증거

`npm run build`와 `npm run check`를 재실행했다. 회귀 테스트 18개, 공개 경로 34개와 순환 의존성 0개를 확인했다. 공개 경로 33개의 응답 본문과 34개의 응답 헤더가 Phase 07.3 변경 전과 일치했고 D1 마이그레이션과 저널도 바이트 단위로 일치했다. 순서 복원 후 Worker는 원본 534,285바이트, gzip 192,506바이트다. GitHub 실행은 [개발 브랜치 Actions](https://github.com/junyeong2107/OpenSource-Radar/actions?query=branch%3Aphase-06.4-frontend-rebuild)에서 대상 커밋으로 대조한다.

- [구조 통합 커밋 b34736b](https://github.com/junyeong2107/OpenSource-Radar/commit/b34736b067234908a373e002486a11ba0184ab67)의 원격 파일 경로 137개가 로컬 커밋과 일치했다. [Actions 실행 54](https://github.com/junyeong2107/OpenSource-Radar/actions/runs/50514379837)의 `test` 및 격리 Chrome `review`가 통과했다. [검수 자료](https://github.com/junyeong2107/OpenSource-Radar/actions/runs/50514379837/artifacts/17320990311)는 워크플로 보관 기간 동안 내려받을 수 있다.
- 같은 실행의 `preview`가 통과했다. 공개 응답의 커밋, 합성 데이터 조회, 관리자·백업·MCP 접근과 쓰기 차단을 검증했다. [공개 개발 Preview](https://phase-06-4-review-opensource-radar-design-review.junyeong2107-radar-review.workers.dev/)
- 실행 결과를 기록하는 문서 전용 커밋도 개발 브랜치 Actions에서 별도로 조회할 수 있다. [개발 브랜치의 최근 실행](https://github.com/junyeong2107/OpenSource-Radar/actions?query=branch%3Aphase-06.4-frontend-rebuild)

## Work 07 다음 작업

1. Work 01~06의 사이트·연구·공개 저장소·연동·성능·UI에 관한 기존 결과와 미해결 요구사항을 [운영 문서](README.md) 및 원본 실행 근거에 연결한다.
2. 개발 커밋과 Sites 운영 버전의 차이를 검토한다. 운영 반영 전 Preview, 격리 복원, 공개 검색·보고서 및 MCP 호환을 통합 검증한다.
3. 기존 Work 02의 실제 실패 회차에서 요청 시간, 도구 오류와 필드 길이, 공개 가능한 식별자, 저장 응답을 수집한다. OAuth와 예약 회차 성공, 게시 성공, DB 실행 기록 여부를 각각 대조한다. 보고서 원문, 상세 운영 로그와 자격 증명은 공개 저장소에 기록하지 않는다.
4. 미수집 구간과 누락 실행 기록 복구는 확인 가능한 근거까지만 확정한다. 이미 게시한 자료는 재게시 없이 대조한다. 동일 요청의 재시도는 동일 `requestId`와 동일 입력을 사용한다. 별도 기록 보완은 실제 ID와 저장 근거를 확인한 후 검토한다.
5. MCP 입력 경계와 오류 분류, 보고서·실행 기록의 원자성 및 예약 회차 정합성을 격리 환경에서 재현한다. 그 뒤 백업 주기·복구 절차와 장기 운영·성능 점검을 정리한다. 운영 데이터 보완, 배포와 기존 게시 재개에는 별도 승인이 필요하다.
