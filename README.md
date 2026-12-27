# OpenSource Radar

> **AI를 적극 활용해 개발한 포트폴리오입니다.** ChatGPT로 요구사항을 구체화하고 Codex로 설계·코드 작성·테스트·배포·문서 작업을 진행했습니다. 서비스 목표와 공개 범위는 프로젝트 소유자가 정했습니다. [AI 활용 기록](AI_USAGE.md)

GitHub에서 발견한 오픈소스, 기술 분석, 프로젝트 간 결합 가능성, 조사 보고서를 한곳에 모아 검색하고 비교하는 기술 연구 보관함입니다. 공개 연구 자료와 소유자 전용 관리 기능을 분리합니다.

[OpenSource Radar 운영 사이트](https://opensource-radar.fantasticdogwood33.chatgpt.site) · 공개 연구 자료는 로그인 없이 열람할 수 있으며, 관리·저장·백업은 인증된 소유자만 사용할 수 있습니다.

## 현재 개발 상태

| 구분 | 상태 |
| --- | --- |
| 운영 | Sites 버전 13 · 이번 병합 전 GitHub 기준 [`0a5ed49`](https://github.com/junyeong2107/OpenSource-Radar/commit/0a5ed49aecedccecb5a2167438ed1c11e4a3d917) |
| 개발 | Phase 07.5 후보 [`b2b881d`](https://github.com/junyeong2107/OpenSource-Radar/commit/b2b881dfa6dc005d14f5f46ffaaebae628a343ad)의 통합 검수 완료 |
| 검증 | Node 회귀 테스트 24/24, Chrome 검수 16/16, [GitHub Actions Test·Review·Preview 통과](https://github.com/junyeong2107/OpenSource-Radar/actions/runs/52057610814) |
| 운영 반영 | 최신 운영 전체 백업의 격리 복원 검증 완료. 실제 Sites 배포와 사후 검증은 Work 07에서 진행합니다. [운영 반영 준비](docs/testing/phase-07.6-release-readiness.md) |

[공개 개발 Preview](https://phase-06-4-review-opensource-radar-design-review.junyeong2107-radar-review.workers.dev/)는 운영과 분리된 예시 자료 환경입니다. 개발 기능은 운영에 반영된 기능과 구분합니다. [상세 변경 이력](CHANGELOG.md)

## 개발 계기

GitHub Trending과 기술 뉴스는 주목받는 프로젝트를 찾는 데 유용했습니다. 조사한 기술을 어떤 분야에 적용할 수 있는지, 기존 도구와 결합하면 무엇을 만들 수 있는지까지 정리하려면 다시 저장소와 문서를 찾아 비교해야 했습니다. AI를 활용해 조사 범위를 넓히고, 판단의 근거와 검증 수준을 함께 저장할 수 있는 구조를 기획했습니다.

처음에는 조사 결과를 채팅으로 받았습니다. 대화가 쌓일수록 이전 보고서나 평가 기준을 다시 찾기 어려워졌습니다. 보고서에 고유 주소를 부여하고 프로젝트·관찰 수치·평가 이력을 연결해 이후에도 검색하고 비교할 수 있도록 웹사이트를 구축했습니다.

주요 사용자는 오픈소스를 학습하거나 프로토타입에 활용할 기술을 검토하는 개발자입니다. 프로젝트를 발견한 뒤 핵심 기술과 근거를 비교하고, 응용 아이디어와 보고서를 저장해 다음 조사에서 다시 찾는 흐름을 지원합니다. 포트폴리오에서는 이 흐름을 실제로 사용할 수 있는 상용화 이전 단계의 결과물로 제시합니다. [서비스 기획과 개발 마감](docs/project-closeout.md)

## 주요 화면과 사용 흐름

![예시 데이터로 확인한 OpenSource Radar 통합 대시보드](docs/images/dashboard-example.jpg)

위 이미지는 Phase 05까지 사용한 통계 화면의 예시로, 현재 화면과 다릅니다. Phase 06 시작 화면의 구성은 [홈 설계](docs/design/phase-06-ui-design.md)에서 확인할 수 있습니다. 최신 개발 화면은 위 Preview에서 확인할 수 있습니다.

| 화면 | 사용 예시 |
| --- | --- |
| 인터랙티브 홈 | 해안의 데이터 조각을 선택하거나 탐색·기술 연구·보고서 보관함으로 바로 이동합니다. |
| 기술 탐색 | 신규 발견, 우선 검토 프로젝트, 저평가 프로젝트를 살펴보고 저장된 평가 근거를 확인합니다. |
| 연결 연구 | 프로젝트 간 연결을 다이어그램·보드·목록으로 탐색합니다. 개발 Preview에서는 전체 보기, 100% 중앙 정렬, 이동 모드, 선택 해제 및 분석 유형별 설명을 제공합니다. |
| 연구 보관함 | 개발 Preview에서는 전체 저장 자료를 서버에서 검색하며 보고서 본문, 프로젝트, 기간, 상태 필터와 페이지 이동을 지원합니다. |
| 검색과 기술 분석 | 저장소 이름과 기술 분야·언어·라이선스를 함께 선택하고 프로젝트 상세를 엽니다. |
| 프로젝트 상세 | Star·Fork 관측 이력, 평가 변경 이유, 관련 보고서와 결합 관계를 확인합니다. |
| 보고서 보관함 | 기간과 유형으로 보고서를 찾고 고유 주소로 다시 엽니다. 선택한 자료는 CSV·Excel로 내보내거나 인쇄 화면에서 PDF로 저장합니다. |
| 자동화 운영 현황 | 마지막 실행과 데이터 상태를 확인하고, 운영 권한이 있는 사용자가 백업을 내려받습니다. |

화면은 한국어로 제공하며 모바일에 대응합니다. 탐색 홈은 영역별 고유 색상을 사용하고 관리·상세 화면에서 자동·밝게·어둡게 테마를 선택할 수 있습니다.

## 기술 구성

| 구간 | 기술과 선택 이유 |
| --- | --- |
| 화면 | HTML·CSS·JavaScript. 브라우저 기본 기능으로 화면 전환, 필터, 내보내기를 구현해 별도 프런트엔드 패키지 설치가 필요하지 않습니다. |
| 서버와 배포 | JavaScript Worker, ChatGPT Sites 및 Cloudflare Workers. 기존 Sites 주소에서 화면·HTTP API·MCP를 제공하고 접근 정책을 적용합니다. |
| 데이터 | Cloudflare D1과 SQL 마이그레이션. 고유 키와 외래 키로 식별 관계를 보존하고 변경이 잦은 분석 필드는 JSON으로 저장합니다. |
| 검증 | Node.js 24, 기본 테스트 실행기와 SQLite. 빈 데이터베이스에서 마이그레이션과 요청 흐름을 재현합니다. |

~~~mermaid
flowchart TB
  Browser["소유자 브라우저"] --> Sites["ChatGPT Sites 접근 관리"]
  Work["ChatGPT Work 조사 작업"] -->|MCP| Sites
  Sites --> Worker["Worker · HTML과 JSON API"]
  Worker --> D1[("Cloudflare D1")]
~~~

편집과 Work 조사 결과에 같은 저장 로직을 적용합니다. 같은 요청 ID와 입력을 재전송해도 이력이 중복으로 생기지 않습니다. 저장소 이름이 바뀌면 GitHub 숫자 ID와 별칭으로 기존 프로젝트를 찾아 갱신합니다. 보고서는 고유 ID로 원문을 보존하고 프로젝트·아이디어·결합 관계는 변경 이력을 남깁니다.

## 수집과 분석

별도 Work 작업은 GitHub 자료를 조사하고, 확인한 출처·관측 시각·분석을 MCP에 전달하도록 설계했습니다. 사이트는 입력 검증, 저장, 변경 이력과 검색을 담당합니다. 운영 연결에서 초기 자료 등록과 읽기 응답을 확인했으며, 예약은 사용자의 지시에 따라 일시 중지 상태입니다. [자동화 운영](docs/automation/README.md)

## 빌드와 실행 검증

Node.js 24와 npm이 필요합니다. esbuild는 개발 환경에서 단일 Worker 파일을 만드는 데 사용합니다. 로컬 빌드와 테스트에 운영 자격 증명이 필요하지 않습니다.

~~~bash
npm ci
npm run check
~~~

`src/frontend`와 `src/backend`는 프로젝트, 보고서, 연구 등 기능별로 구성합니다. 화면 셸과 이미지는 `public/`에 있으며 스타일은 프런트엔드의 공통·기능 폴더에 둡니다. Worker와 프런트엔드 자산을 단일 `dist/server/index.js`로 빌드합니다. `npm run dev`는 로컬 D1을 초기화하고 Wrangler를 실행합니다. 테스트는 임시 SQLite에 [마이그레이션](drizzle/0000_radar.sql)을 적용하고 Worker에 요청을 보냅니다. 별도 환경에 배포하려면 자신의 Sites 프로젝트, D1 바인딩 및 비공개 접근 정책이 필요합니다. [.openai/hosting.json](.openai/hosting.json)의 프로젝트 값은 새 환경에서 교체할 자리입니다.

격리 DB에서 검색 도중 자료를 추가하고, 보고서와 아이디어 각각 29건의 ID를 12·12·5건의 페이지로 대조했습니다. 정렬 시각과 고유 ID를 사용하는 커서로 중복과 누락을 해결했습니다. 기존 아이디어가 수정되면 검색 갱신을 안내합니다. 브라우저 화면 전환, 검색 복원, 공개 정보 보호도 테스트합니다. [테스트 범위](docs/testing/README.md)

## 문제 해결과 현재 상태

소유자는 **DB 관리**에서 테이블별 행 수와 마지막 저장 시각을 확인하고 전체 백업을 내려받을 수 있습니다.

백업 파일은 비공개로 보관하세요. 프로젝트에서 `npm run build`를 실행한 뒤 `npm run verify:backup -- "백업 파일 경로"`로 검증할 수 있습니다. 도구는 메모리 내 SQLite에만 복구하고 SHA-256, SQLite 무결성과 외래 키, 테이블별 복구 건수와 원본 일치 여부를 출력합니다.

### 소유자 로컬 백업 이력

- `npm run backup:history -- "백업 파일 경로"`로 검증 결과를 기록합니다. 같은 파일을 반복 실행해도 파일 SHA-256별로 한 건을 유지합니다.
- `npm run backup:history -- --register "백업 파일 경로"`는 파일을 검증 전 상태로 등록합니다. `npm run backup:history`는 기록을 조회합니다.
- 이력에는 파일 크기, 파일 SHA-256, 백업 내부 체크섬, 생성·검사 시각, 검증 시 테이블별 건수가 포함됩니다. 상태는 검증 완료(`verified`), 검증 전(`unverified`), 무결성 실패(`invalid`), 실행 실패(`failed`)로 구분합니다.

이력 SQLite는 Windows의 사용자별 `%LOCALAPPDATA%/OpenSourceRadar/backup-history`에 저장됩니다. 그 외 환경에서는 `~/.local/state/OpenSourceRadar/backup-history`를 사용합니다. 원본 JSON은 이력 DB에 복사되지 않으므로, 소유자만 접근할 수 있는 폴더에 별도로 보관하세요.

현재 공개 Sites의 백업 API는 로그인한 소유자의 방문자 신원을 요구합니다. Sites 서비스 접근 토큰에는 방문자 신원이 없으며, 운영 사이트에는 백업 파일을 보관할 전용 저장소가 연결되어 있지 않습니다. 이번 단계에서는 소유자 다운로드와 로컬 이력 관리를 사용합니다.

| 문제 | 구현과 확인 사항 |
| --- | --- |
| 재시도나 동시 갱신 시 중복 저장 | 요청 ID와 본문 해시, D1 일괄 실행, 저장 버전 확인으로 보호합니다. 충돌이 발생하면 제한된 횟수로 다시 검사합니다. |
| 이름 변경과 늦게 도착한 수집값 | GitHub 숫자 ID, 별칭, 관측 시각을 사용합니다. 뒤늦은 관측값은 성장 이력에 남기고 현재값은 최신 시각을 유지합니다. |
| 변경 이력과 보고서 보존 | 현재 상태와 이력을 동시에 저장합니다. 게시된 보고서는 같은 ID로 덮어쓸 수 없습니다. |
| 개인 운영 자료 보호 | 공개 연구 자료와 관리 기능을 분리하고 관리자 API의 비로그인 접근을 차단합니다. 검토 대상 기존 보고서는 원본 JSON의 SHA-256과 공개 범위를 검증하며, 신규 보고서에는 운영 정보 및 자격 증명 검사 규칙을 적용합니다. |
| 목록 응답 크기 | 보고서 본문을 상세 요청으로 옮기고, 화면이 한 번 읽은 상태를 메모리에 보관합니다. 개선율과 처리량의 실측값은 아직 없습니다. |

운영 환경은 Sites 버전 13과 기존 D1에 연결되어 있습니다. 최신 운영 백업의 13개 테이블을 격리 복원해 체크섬과 원본 일치를 확인했습니다. 운영 반영 후 데이터 보존 여부를 대조합니다.

| 개발 문서 | 내용 |
| --- | --- |
| [아키텍처](docs/architecture/README.md) · [데이터베이스](docs/database/README.md) | 구조도, 처리 흐름, ERD |
| [API](docs/api/README.md) · [연동 계약](INTEGRATION.md) · [자동화](docs/automation/README.md) | 요청 형식, 저장 계약, 운영 방식 |
| [문제 해결](docs/troubleshooting/README.md) · [성능](docs/performance/README.md) · [테스트](docs/testing/README.md) | 설계 변경 이유, 검증 근거, 한계 |
| [AI 활용](AI_USAGE.md) · [AI 개발 기록](docs/ai-development/README.md) | 작업 지시, 검토, 결정과 결과 |
| [변경 이력](CHANGELOG.md) · [보안](SECURITY.md) | 버전과 운영 정책 |

프로젝트 라이선스는 소유자 승인 후 추가합니다.

## Phase 05 최적화

대시보드와 각 목록을 별도로 조회하며 검색·필터·페이지 나누기는 서버에서 처리합니다. 성장 증감에는 비교 시각과 실제 간격을 표시합니다. 항목별 평가, 결합 방안의 판본, 자동화 실행 출처 기록을 지원합니다.

- [Phase 05 통합 검증과 후속 과제](docs/testing/phase-05-optimization.md)
- [전후 성능 재현과 측정값](docs/performance/phase-05.md)
- Node 24에서 `npm run check`로 빌드, 문법 검사, 회귀 테스트를 실행합니다.
