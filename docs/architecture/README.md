# 시스템 설계

[전체 구성도](../../README.md#기술-구성)에서 Sites가 요청 접근을 관리하고 Worker가 화면·HTTP API·MCP를 응답하는 구조를 볼 수 있습니다. [빌드 스크립트](../../build.mjs)는 정적 화면 자산과 연동 문서를 Worker 응답에 포함합니다. [Worker 소스](../../src/worker.js)는 HTTP와 MCP 쓰기 요청을 같은 저장 함수에 전달합니다.

## 데이터 흐름

~~~mermaid
flowchart TB
  GitHub["GitHub 저장소와 출처"] --> Work["Work · 자료 조사와 검증"]
  Work -->|출처·관측·분석·실행 기록| Intake["Worker · 입력 검증"]
  Intake --> Store[("D1 · 현재 상태와 이력")]
  Store --> Read["프로젝트 검색과 보고서 상세"]
  Read --> Export["CSV · Excel · 브라우저 인쇄"]
~~~

## 같은 요청 재시도

~~~mermaid
sequenceDiagram
  participant W as Work
  participant S as Sites 접근 계층
  participant A as Worker 저장 로직
  participant D as D1
  W->>S: radar_write와 요청 ID 전달
  S->>A: 인증된 호출 전달
  A->>D: 기존 요청 해시 조회
  alt 같은 ID와 같은 해시
    A-->>W: 이전 처리로 인정
  else 같은 ID와 다른 해시
    A-->>W: 저장 충돌 응답
  else 새 요청
    A->>D: 버전 확인과 변경 묶음 적용
    D-->>A: 저장 결과
    A-->>W: 저장 건수와 갱신 시각
  end
~~~

브라우저는 처음 접근할 때 전체 상태 API를 호출합니다. 프로젝트·보고서 상세 화면은 고유 ID로 필요한 상세 자료를 가져옵니다. 인증은 운영 배포 환경의 접근 계층이 담당합니다.

## Phase 06 웹 화면

홈 HTML은 관리·상세 화면과 별도로 제공됩니다. 홈에서 뷰포트에 가까워진 섹션만 기존 읽기 API를 사용하고 조립 모듈은 조각에 접근했을 때 불러옵니다. 통계는 `/dashboard`에서 엽니다. [홈 설계](../design/phase-06-ui-design.md)
