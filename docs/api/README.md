# HTTP API와 MCP

웹 화면과 자동화는 운영 환경의 Sites 접근 정책을 사용합니다. 상세 입력 항목과 예시는 [연동 계약](../../INTEGRATION.md)을 참고하세요.

| 메서드와 경로 | 결과 |
| --- | --- |
| GET /api/status | 프로젝트·보고서·아이디어 건수, 최근 실행 상태 및 마지막 갱신 시각 |
| GET /api/state | 대시보드와 검색용 상태, 보고서 요약, 기간별 Star·Fork 비교값 |
| GET /api/projects/{id} | 프로젝트 상세, 성장·평가·변경 이력 및 연결 보고서 |
| GET /api/reports/{id} | 보고서 본문과 연결 프로젝트 |
| GET /api/ideas/{id}/history | 아이디어 수정 이력 |
| GET /api/backup | 백업 JSON 내려받기 |
| POST /api/write | 프로젝트·보고서·아이디어·관계·실행 기록을 검증 후 저장 |
| POST /api/restore | 해시가 일치하는 백업을 초기 빈 DB에 복구 |
| POST /mcp | 연결된 클라이언트에 JSON-RPC, `radar_status`와 `radar_write` 제공 |

저장에는 `schemaVersion: 1`과 `requestId`가 필요합니다. 같은 요청 ID와 내용은 성공으로 응답하고 변경을 반복하지 않습니다. 같은 ID의 입력 충돌은 HTTP 409 및 MCP 도구 오류 상태로 전달합니다. HTTP 400은 입력 형식, 403은 다른 출처 쓰기, 404는 없는 자료나 경로, 413은 용량·일괄 쓰기 제한, 415는 콘텐츠 형식, 422는 저장할 수 없는 연결 또는 복구 입력에 사용합니다.

MCP의 도구 호출 실패는 JSON-RPC 도구 결과의 `isError`와 본문의 오류 상태로 읽습니다. HTTP 성공 상태만으로 저장 성공을 판단하지 않습니다.

## Phase 05 화면 조회

- `GET /api/dashboard?days=7`는 전체 집계와 최대 6개 최근 보고서, 최대 5개 증가·우선 검토 항목을 반환합니다.
- `GET /api/projects`는 `view`, `q`, 복수 필터, `sort`와 `dir`를 받습니다. 날짜 범위를 함께 적용하며 문자열 검색은 SQLite의 ASCII 대소문자 접기와 한글 문자열 검색을 사용합니다.
- `GET /api/reports`, `/api/ideas`, `/api/relations`, `/api/runs` 및 프로젝트 상세의 이력은 서버에서 페이지를 나눕니다. 목록 기본값은 25개(최대 50개)이고 상세 이력은 기본 20개입니다. 안정적 정렬 뒤 ID로 동률을 구분하며 동시 변경을 고정하는 읽기 스냅샷은 제공하지 않습니다.
- 성장 순위는 비교 가능하면 `growth.stars` 또는 `growth.forks`에 증가량, 기준·최신 관측 시각, 실제 비교 간격과 만료 시각을 반환합니다. 관측 부족은 null입니다.
- `/api/state`는 이전 연동용입니다. 화면을 열거나 탐색할 때는 이 전체 조회를 호출하지 않습니다.
- 화면 조회에 `metrics=1`을 지정하면 인증된 응답의 `Server-Timing`으로 실행 시간과 SQL 구문 수를 반환합니다. D1에서 모든 구문의 행 읽기 수를 제공했을 때만 `d1_rows`를 포함합니다.
