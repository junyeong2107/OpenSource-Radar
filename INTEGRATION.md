# OpenSource Radar 연동 및 복구

## 저장과 접근

사이트 주소와 프로젝트·보고서의 고유 주소는 같은 Site에서 유지합니다. 배포 파일과 Cloudflare D1 데이터베이스는 분리되어 있습니다. 사이트를 계속 갱신할 때 기존 Site와 D1 바인딩 DB를 사용합니다. GitHub 저장소를 수집하거나 감시하는 예약 작업은 별도로 연결합니다.

일반 사용자 요청은 ChatGPT Sites의 소유자 전용 접근 정책을 사용합니다. 이후 Work 자동화에서는 이 Site가 제공하는 설치·연결된 비공개 앱의 radar_write와 radar_status를 사용합니다. 독립 서비스는 이 Site의 지원되는 서비스 접근 자격을 발급·보관할 수 있는 환경에서 POST /api/write를 호출할 수 있습니다. 이 서비스 토큰은 HTTP 데이터 API에 사용합니다. MCP의 /mcp는 연결된 비공개 앱의 OAuth 인증을 사용합니다. Sites에서 서비스 토큰을 제공한 경우 이 Site로만 OAI-Sites-Authorization: Bearer 헤더를 보냅니다. 비밀값은 보고서·소스·채팅 알림·예약 지시문에 포함하지 않습니다.

## 쓰기 요청

- POST /api/write에 Content-Type: application/json으로 전송하거나 radar_write에 같은 JSON 객체를 전달합니다.
- schemaVersion은 1입니다. requestId는 최대 100자의 영문·숫자·점·밑줄·하이픈·콜론입니다. 같은 요청을 다시 시도할 때 완전히 같은 입력과 requestId를 전달합니다. 같은 ID에 다른 입력은 409입니다.
- 한 요청에 프로젝트는 20개, 보고서는 10개, 아이디어·관계·실행 기록은 각 25개까지 받습니다. 요청 전체는 1MB 이하이며, 내부 쓰기 문이 많은 요청은 분할합니다. 관련 프로젝트는 먼저 저장하거나 같은 요청의 projects에 둡니다. 유효성 검사 또는 제약 오류가 생기면 요청 전체가 적용되지 않습니다.
- 초기 HTML 화면에서 GitHub 프로젝트와 보고서, 연구 아이디어를 직접 등록할 수 있습니다. 한국 시각을 입력합니다. API 날짜는 ISO 8601의 Z 또는 시간대 오프셋을 포함합니다.
- 4xx는 입력을 바로잡고, 네트워크 오류나 5xx는 같은 요청으로 재시도합니다. 저장 응답의 counts를 확인한 뒤 radar_status 또는 GET /api/status에서 갱신 상태를 확인합니다. 프로젝트·보고서 직접 주소의 식별자는 GET /api/state 또는 상세 결과에서 확인할 수 있습니다.

| 배열 | 필드 |
| --- | --- |
| projects | 필수 repo. 기존 프로젝트 직접 편집 시에만 선택적으로 projectId를 사용합니다. 기타 선택 githubId, category, language, license, summary, firstPublicAt, discoveredAt, observedAt, stars, forks, score, applicationScore, monetizationScore, difficulty, verification, priority, underrated, watched, sources |
| 프로젝트 기술 분석 | technicalValue, coreTechnologies, codeStructure, algorithms, modules, libraries, performance, security, scoreReason |
| 프로젝트 연구 | applications, combinations, monetization, competition, developmentPlan, marketDemand, differentiation, developmentCost, operatingCost, revenueModel, soloFit, businessRisk, crossDomain, algorithmReuse, featureExpansion, optimization, serviceImprovement, productRedesign, koreanMarket |
| reports | 필수 id, type, publishedAt, title. 선택 summary, body, projects, sources |
| ideas | 필수 id와 새 항목의 title. 선택 type, status, body, projects. 동일 id로 상태나 내용을 수정하면 변경 이력이 남습니다. |
| relations | 필수 from, to, title. 선택 body. 두 저장소를 서로 연결하며 같은 쌍의 수정 이력을 남깁니다. |
| runs | 필수 id, status, at. 선택 nextAt, gapStart, gapEnd, newCount, message, dataStatus |

- repo, from, to 및 관련 projects 배열은 owner/repository 문자열입니다. repo는 대소문자를 구분하지 않습니다. githubId는 GitHub가 반환한 숫자 ID의 문자열 표현입니다. 이전·이름 변경에도 같은 상세 주소를 유지하려면 첫 등록부터 이 값을 제공하세요.
- 프로젝트는 보내지 않은 필드를 유지합니다. firstPublicAt은 검증된 최초 공개 시각입니다. 확인되지 않은 날짜·수치에는 null을 쓰거나 필드를 생략합니다. 평가 점수와 응용·수익화 점수는 0~100입니다. stars 및 forks는 음이 아닌 정수이며 수집 시각 observedAt을 같이 전달합니다. 동일 시각의 동일 값은 중복되지 않습니다.
- sources는 { "url": "https://…", "label": "출처 이름" } 객체 배열입니다. 연구와 본문은 일반 텍스트입니다.
- 보고서 종류는 daily, weekly, monthly, urgent, deep입니다. 보고서 ID와 본문은 보존되므로 보완 보고서는 새 ID로 올립니다.
- 아이디어 종류는 application, combination, monetization, development입니다. 검토 상태는 pending, review, candidate, building, hold, excluded입니다.
- 실행 상태는 success, error, missed, paused, resumed, waiting입니다. 수집 상태와 장애·누락은 실제 근거를 확인한 뒤 실행 기록으로 남깁니다.

연동용 형식 예시입니다. 실제 사이트에 전송할 데이터는 검증한 조사 결과로 바꾸세요.

```json
{
  "schemaVersion": 1,
  "requestId": "write-YYYYMMDD-run-01",
  "reports": [
    {
      "id": "daily-YYYYMMDD",
      "type": "daily",
      "publishedAt": "2026-12-07T09:00:00+09:00",
      "title": "일간 오픈소스 보고서",
      "summary": "검증한 조사 결과 요약",
      "body": "검증한 상세 분석",
      "projects": [],
      "sources": []
    }
  ],
  "runs": [
    {
      "id": "run-YYYYMMDD-01",
      "status": "success",
      "at": "2026-12-07T09:00:00+09:00",
      "newCount": 0,
      "dataStatus": "갱신 완료"
    }
  ]
}
```

## 채팅 알림 형식

보고서가 저장되거나 저장 실패 상태가 결정된 후 상세 내용을 사이트에서 확인할 수 있도록 아래 필드만 전달합니다.

- 작성 시각 (한국 시각)
- 신규 발견 · 급상승 · 최우선 검토 · 신규 응용 아이디어 수
- 사이트 주소와 보고서 직접 주소 (/reports/보고서-ID)
- 오류 발생 여부

보고서 상세 주소는 보고서 저장과 접근 확인 뒤 넣습니다. 성공 응답에 급상승·최우선 검토 건수가 포함되지 않으므로 자동화가 해당 실행에서 검증한 값을 사용합니다.

## 백업과 복구

운영 현황의 데이터 백업은 프로젝트, 별칭, 변경·평가·성장 이력, 보고서, 아이디어, 관계, 실행 이력과 재시도 식별자를 JSON으로 내보냅니다. 백업을 안전한 장소에 보관합니다. 사이트의 초기 저장소 복구는 쓰기 이력이 없는 빈 데이터베이스에서만 동작하며 한 번에 8MB 이하의 백업을 받습니다. 복구 전 데이터가 있거나 백업이 한도를 초과하면 복구 환경에서 검토 후 운영 저장소에 반영합니다. 최신 운영 데이터를 덮어쓰는 버튼은 없습니다. 배포 실패 시 기존 배포를 유지하거나 이전 코드를 다시 배포하며 새 마이그레이션으로 문제를 수정합니다. 코드의 이전 버전으로 돌아가도 데이터베이스 스키마 변경이 되돌아가지는 않습니다.

## Phase 05 선택 입력

기존 schemaVersion 1 요청과 데이터는 그대로 읽을 수 있습니다.

- 프로젝트 `evaluationItems`는 기술 `technical` 15점, 성장 `growth` 15점, 응용 `application` 15점, 수익화 `monetization` 20점, 1인 개발 `soloFit` 15점, 차별화 `differentiation` 10점, 라이선스·유지보수 `licenseMaintenance` 10점을 받습니다. 각 항목은 `{status, score, reason}` 형식이며 상태는 `verified`, `estimated`, `unverified`입니다. 확인·추정 점수에는 근거를 적고 미확인 점수는 생략하거나 null로 둡니다. 7개 항목 모두 확인 상태일 때만 총점과 등급(S 90, A 80, B 70, C 60, D 그 미만)이 생성됩니다. 기존 총점은 새 평가가 들어올 때까지 유지합니다.
- 일간·주간·월간 보고서는 기존 고정 ID를 재사용합니다. 판본 관리가 필요한 새 보고서는 같은 주제에 고정 `logicalKey`를 쓰고 다음 판본에는 최신 보고서 ID를 `revisionOf`로 지정합니다. 아이디어는 확인된 기존 ID를 재사용하고 새 항목에서 선택적으로 `logicalKey`를 보냅니다. 결합은 같은 저장소 쌍에서 제목별로 최신 방안과 이전 판본을 보관합니다.
- 실행 기록은 `trigger`, `schedulerRunId`, `scheduledFor`, `startedAt`, `completedAt`, `publication`, `reportIds`를 선택적으로 받습니다. 예약 시스템에서 제공된 시각과 ID만 적습니다. 실행 기록의 `publication`은 `posted`, `no_update`, `failed`, `unknown`을 구분합니다. 종료 시각이 쓰기 시점에 아직 제공되지 않으면 예약 실행 기록과 사후 대조합니다.
