# OpenSource Radar 연동 및 복구

## 저장과 접근

사이트 주소와 프로젝트·보고서의 고유 주소는 같은 Site에서 유지합니다. 배포 파일과 Cloudflare D1 데이터베이스는 분리되어 있습니다. 사이트를 계속 갱신할 때 기존 Site와 D1 바인딩 DB를 사용합니다. GitHub 저장소를 수집하거나 감시하는 예약 작업은 별도로 연결합니다.

공개 방문자는 프로젝트와 게시된 보고서를 읽을 수 있습니다. 관리자와 자동화는 사이트 소유자의 ChatGPT 인증으로 권한을 확인합니다. Work 자동화에서는 기존 Site 앱의 `radar_write`와 `radar_status`를 사용합니다. HTTP 관리 API는 소유자로 인증된 세션이 필요합니다. 소유자 식별에 쓰이는 RADAR_OWNER_EMAIL은 Sites 비밀값에 보관합니다.

Work 02번은 소유자 인증으로 운영 사이트의 `/integration.md`를 읽고, 실제 배포된 계약으로 저장합니다. GitHub 개발 브랜치는 다음 릴리스의 계약을 검증하는 곳입니다. `main`에 반영됐더라도 배포 버전이 일치하는지 확인한 뒤 적용합니다. [운영과 개발 상태](https://github.com/junyeong2107/OpenSource-Radar/blob/phase-06.4-frontend-rebuild/docs/automation/README.md)

## 쓰기 요청

- POST /api/write에 Content-Type: application/json으로 전송하거나 radar_write에 같은 JSON 객체를 전달합니다.
- `schemaVersion`은 1입니다. 모든 식별자는 처음에 영문 또는 숫자가 오며 뒤에 영문·숫자·점·밑줄·하이픈·콜론을 사용할 수 있습니다. 최대 길이는 100입니다. 전송 결과가 불확실할 때 최초 입력과 같은 `requestId`를 재사용합니다. 이미 저장된 요청 ID에 다른 입력을 보내면 409가 발생합니다.
- 한 요청에 프로젝트는 20개, 보고서는 10개, 아이디어·관계·실행 기록은 각 25개까지 받습니다. HTTP 전송은 UTF-8 기준 최대 1,000,000바이트이고, MCP의 경우 JSON-RPC 외피도 이 한도에 포함됩니다. 서버의 SQL 일괄 처리 한도를 넘으면 413이 발생합니다. 관련 프로젝트는 먼저 저장하거나 같은 요청의 `projects`에 둡니다. 유효성 검사 또는 제약 오류가 생기면 해당 요청 전체가 적용되지 않습니다.
- 초기 HTML 화면에서 GitHub 프로젝트와 보고서, 연구 아이디어를 직접 등록할 수 있습니다. 한국 시각을 입력합니다. API 날짜는 ISO 8601의 Z 또는 시간대 오프셋을 포함합니다.
- MCP 응답의 `result.isError`와 오류 본문의 `status`를 확인합니다. MCP는 입력 오류에도 HTTP 200을 반환할 수 있습니다. 성공 응답에는 `counts`가 있으며, 이미 처리한 요청의 응답은 `repeated: true`로 돌아오므로 저장 대상 ID를 재조회합니다.

| 배열 | 필드 |
| --- | --- |
| projects | 필수 repo. 기존 프로젝트 직접 편집 시에만 선택적으로 projectId를 사용합니다. 기타 선택 githubId, category, language, license, summary, firstPublicAt, discoveredAt, observedAt, stars, forks, score, applicationScore, monetizationScore, difficulty, verification, priority, underrated, watched, sources |
| 프로젝트 기술 분석 | technicalValue, coreTechnologies, codeStructure, algorithms, modules, libraries, performance, security, scoreReason |
| 프로젝트 연구 | applications, combinations, monetization, competition, developmentPlan, marketDemand, differentiation, developmentCost, operatingCost, revenueModel, soloFit, businessRisk, crossDomain, algorithmReuse, featureExpansion, optimization, serviceImprovement, productRedesign, koreanMarket |
| reports | 필수 id, type, publishedAt, title. 선택 summary, body, projects, sources, logicalKey, revisionOf |
| ideas | 필수 id와 새 항목의 title. 선택 type, status, body, projects. 동일 id로 상태나 내용을 수정하면 변경 이력이 남습니다. |
| relations | 필수 from, to, title. 선택 body. 두 저장소를 서로 연결하며 같은 쌍의 수정 이력을 남깁니다. |
| runs | 필수 id, status, at. 선택 nextAt, gapStart, gapEnd, newCount, message, dataStatus, trigger, schedulerRunId, scheduledFor, startedAt, completedAt, publication, reportIds |

- repo, from, to 및 관련 projects 배열은 owner/repository 문자열입니다. repo는 대소문자를 구분하지 않습니다. githubId는 GitHub가 반환한 숫자 ID의 문자열 표현입니다. 이전·이름 변경에도 같은 상세 주소를 유지하려면 첫 등록부터 이 값을 제공하세요.
- 프로젝트는 보내지 않은 필드를 유지합니다. firstPublicAt은 검증된 최초 공개 시각입니다. 확인되지 않은 날짜·수치에는 null을 쓰거나 필드를 생략합니다. 평가 점수와 응용·수익화 점수는 0~100입니다. stars 및 forks는 음이 아닌 정수이며 수집 시각 observedAt을 같이 전달합니다. 동일 시각의 동일 값은 중복되지 않습니다.
- `sources`는 최대 25개의 출처 객체 배열입니다. HTTP(S) URL은 최대 2,000, 라벨은 최대 300입니다. URL에 사용자명이나 비밀번호를 넣을 수 없습니다. 관련 프로젝트 배열은 자료당 최대 50개입니다.
- 문자열 길이는 공백을 제거하기 전 JavaScript `String.length`(UTF-16 코드 단위)입니다. 프로젝트 기술·연구 문자열과 실행 기록 `message`는 필드당 6,000, 보고서 제목·아이디어 제목·관계 제목은 250입니다. 보고서 요약은 10,000, 본문은 75,000, 아이디어와 관계 본문은 30,000입니다. 실행 기록 **`dataStatus`는 200**입니다.
- 보고서 종류는 daily, weekly, monthly, urgent, deep입니다. 보고서 ID와 본문은 보존되므로 보완 보고서는 새 ID로 올립니다.
- 아이디어 종류는 application, combination, monetization, development입니다. 검토 상태는 pending, review, candidate, building, hold, excluded입니다.
- 실행 상태는 success, error, missed, paused, resumed, waiting입니다. 수집 상태와 장애·누락은 실제 근거를 확인한 뒤 실행 기록으로 남깁니다.

## MCP 조회와 저장 확인

`tools/list`에 `radar_read`가 표시되는 배포에서 소유자 인증으로 사용합니다. 기존 `radar_status`와 `radar_write`의 입력과 응답은 그대로입니다.

| `resource` | 선택 입력 | 반환 범위 |
| --- | --- | --- |
| `projects` | `q`, `page`, `limit` 또는 `id` | 프로젝트 검색 결과 또는 안정 ID 기준 상세 |
| `reports` | `q`, `page`, `limit` 또는 `id` | 보고서 요약 목록 또는 기존 공개 정책을 통과한 상세 |
| `ideas` | `q`, `page`, `limit` | 제목·본문·연결 저장소 검색 |
| `relations` | `id`, `page`, `limit` | 결합 관계 목록. `id`를 주면 해당 프로젝트의 연결만 조회 |
| `runs` | `page`, `limit` 또는 `id` | 최신 실행 기록 목록 또는 정확한 실행 기록 ID 조회 |
| `receipt` | `requestId` 필수, `runIds` 최대 25개, `reportIds` 최대 10개 | 요청 저장 시각, 대상 행 존재 여부, 실행 기록에 연결된 보고서 ID |

목록은 기본 5개, 최대 10개입니다. 다음 페이지는 `hasNext`로 판단합니다. 보고서 상세나 관련 연구는 비교에 필요한 대상만 추가 조회합니다.

저장 후 `result.isError`가 false인지 확인하고, `receipt`를 같은 `requestId`와 예상 ID로 호출합니다. `committedAt`이 있고 예상 실행 기록·보고서의 `found`가 모두 true이며 해당 실행 기록의 `reportIds`가 예상 링크를 포함하는지 확인합니다. 이미 존재했던 행도 `found: true`일 수 있습니다. 요청 처리 여부는 `committedAt`, 기록과 보고서의 연결은 `reportIds`, 공개 여부는 보고서 상세 응답으로 확인합니다. 게시 보류 또는 정상 무변경 회차는 실제로 저장한 실행 기록만 대조합니다.

이 조회는 쓰기 요청 ID와 대상 행을 각각 확인합니다. 이미 있던 실행 기록과 보고서 ID를 다른 성공 요청 ID와 함께 전달해도 모두 존재한다고 응답할 수 있습니다. `runs[].reportIds`는 실행 기록에 저장된 링크이고 `reports[].found`는 원본 행의 존재 여부입니다. 특정 요청이 그 행을 만들었다는 사실이나 보고서의 공개 여부를 이 응답으로 확정할 수 없습니다. 생성 근거가 필요하면 실제 쓰기 입력과 결과, 새 요청에 사용한 고유 ID, 공개 상세 조회를 함께 대조합니다.

## 저장 실패와 부분 성공 복구

1. 전송 전 운영 계약의 입력 제한과 공개 범위를 검증합니다. 가능하면 한 요청에 공개 연구 자료와 실행 기록을 함께 저장합니다. 짧은 상태는 `dataStatus`, 필요한 실행 설명은 소유자 전용 `message`에 둡니다.
2. 유효성 오류(400), 접근 차단(403), 용량 오류(413), 관계 검증 오류(422)는 원인을 확인하고 수정합니다. 같은 선택적 필드의 값을 추측하거나 저장을 성공으로 표시하지 않습니다. 409가 명시적으로 동시 쓰기 충돌이면 동일 요청으로 제한적으로 재시도할 수 있습니다. ID 충돌이면 먼저 기존 데이터를 확인합니다.
3. 전송 단절이나 5xx로 커밋 여부를 알 수 없으면 같은 요청 ID와 같은 입력으로 제한적으로 재시도합니다. 저장 성공은 응답과 재조회로 확인합니다. `radar_read`가 없는 배포에서는 소유자 HTTP 조회와 보고서 고유 주소로 대조합니다. 공개 범위·인증·저장 문제가 해결되지 않으면 자동 게시를 중단하고 원인을 보고합니다.
4. 이미 저장된 보고서의 공개 응답과 출처를 확인한 뒤, 실행 근거와 원래 회차 ID가 있는 경우에만 누락된 `runs`를 새 요청으로 보완합니다. 저장된 보고서와 아이디어는 이 복구 요청에 포함하지 않습니다. 보고서와 실행 기록은 기존 ID에 다른 내용을 덮어쓸 수 없습니다. `reportIds`는 최대 10개이며 서버는 ID 형식을 확인합니다. 존재 여부와 해당 회차와의 관계는 보완 전에 검증합니다.
5. `radar_status.updatedAt`은 전체 쓰기의 마지막 시각입니다. `lastRun`은 `runs.at`이 가장 큰 기록이므로 과거 회차 보완은 소유자 전용 `/api/runs`에서 해당 기록을 대조합니다. 신규 자료가 0건이어도 실제로 정상 조사를 마친 회차만 0건으로 기록합니다.

## 수집 구간과 공개 범위

기존 매시 정각 예약을 유지합니다. 최신 탐색을 먼저 수행하고, 확인된 마지막 수집 경계 직후부터 기존 정책에 따라 회차당 최대 6시간의 누락 구간을 보완합니다. 예약 시스템이 제공한 시각과 실제 검증한 구간만 기록합니다. 검증할 수 없는 구간은 경계를 갱신하지 않고 미확인으로 남깁니다.

게시물 제목·요약·본문·출처에는 공개 가능한 연구 내용만 포함합니다. 실행 로그, 저장 상태, 예약·재시도 식별자, 비공개 전략과 인증 정보는 공개 자료에 넣지 않습니다. 필요한 운영 기록은 소유자 전용 `runs`에 저장하며 인증 정보는 기록에도 남기지 않습니다. 기존 보호 대상 보고서는 해시 검증을 거친 공개 범위로만 반환됩니다.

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

운영 현황의 데이터 백업은 프로젝트, 별칭, 변경·평가·성장 이력, 보고서, 아이디어, 관계, 실행 이력과 재시도 식별자를 JSON으로 내보냅니다. 다운로드한 원본을 안전한 장소에 보관하세요.

웹 복구는 쓰기 이력이 없는 초기 DB에 한해 원본 JSON을 받습니다. 업로드 한도는 8 MB(8,000,000바이트)입니다. 이 한도 안에서도 테이블별 최대 50,000행, SQL용으로 직렬화한 개별 행 크기, 전송 배치당 최대 94개 SQL 문 조건이 추가로 적용됩니다. 개별 행에는 750,000바이트 크기 검사가 적용되며 복구 요청에는 체크섬 검증이 포함됩니다.

파일이 크거나 웹 복구가 용량 오류를 반환하면 원본 파일을 수정하거나 나누지 말고 관리자 검토용으로 보관하세요. 운영 DB에 복구가 필요하면 별도의 복구 환경에서 먼저 검증하고 검토 후 반영합니다. 복구 대상 DB에 데이터가 있으면 웹 복구 요청이 거부됩니다. 코드 버전을 되돌려도 DB 스키마 변경은 되돌아가지 않습니다.

## Phase 05 선택 입력

기존 schemaVersion 1 요청과 데이터는 그대로 읽을 수 있습니다.

- 프로젝트 `evaluationItems`는 기술 `technical` 15점, 성장 `growth` 15점, 응용 `application` 15점, 수익화 `monetization` 20점, 1인 개발 `soloFit` 15점, 차별화 `differentiation` 10점, 라이선스·유지보수 `licenseMaintenance` 10점을 받습니다. 각 항목은 `{status, score, reason}` 형식이며 상태는 `verified`, `estimated`, `unverified`입니다. 확인·추정 점수에는 근거를 적고 미확인 점수는 생략하거나 null로 둡니다. 7개 항목 모두 확인 상태일 때만 총점과 등급(S 90, A 80, B 70, C 60, D 그 미만)이 생성됩니다. 기존 총점은 새 평가가 들어올 때까지 유지합니다.
- 일간·주간·월간 보고서는 기존 고정 ID를 재사용합니다. 판본 관리가 필요한 새 보고서는 같은 주제에 고정 `logicalKey`를 쓰고 다음 판본에는 최신 보고서 ID를 `revisionOf`로 지정합니다. 아이디어는 확인된 기존 ID를 재사용하고 새 항목에서 선택적으로 `logicalKey`를 보냅니다. 결합은 같은 저장소 쌍에서 제목별로 최신 방안과 이전 판본을 보관합니다.
- 실행 기록은 `trigger`, `schedulerRunId`, `scheduledFor`, `startedAt`, `completedAt`, `publication`, `reportIds`를 선택적으로 받습니다. 예약 시스템에서 제공된 시각과 ID만 적습니다. 실행 기록의 `publication`은 `posted`, `no_update`, `failed`, `unknown`을 구분합니다. 종료 시각이 쓰기 시점에 아직 제공되지 않으면 예약 실행 기록과 사후 대조합니다.
