# 데이터베이스 설계

[SQL 마이그레이션](../../drizzle/0000_radar.sql)은 D1 테이블 14개를 정의합니다. 고유 식별자와 관계 조건은 SQL 열로 관리하고, 분석과 본문처럼 바뀌기 쉬운 속성은 JSON 문자열로 저장합니다.

~~~mermaid
erDiagram
  projects ||--o{ project_aliases : has
  projects ||--o{ project_revisions : tracks
  projects ||--o{ growth : observes
  projects ||--o{ evaluations : receives
  projects ||--o{ report_projects : referenced
  reports ||--o{ report_projects : links
~~~

~~~mermaid
erDiagram
  ideas ||--o{ idea_revisions : tracks
  projects ||--o{ relations : source
  projects ||--o{ relations : target
  projects ||--o{ relation_revisions : source
  projects ||--o{ relation_revisions : target
~~~

아이디어와 관련 프로젝트의 연결은 아이디어 JSON의 `projectIds`에 저장합니다. `runs`는 실행 기록, `writes`는 요청 ID·해시, `radar_state`는 쓰기 버전을 담습니다. 이 테이블에는 관계용 외래 키가 없습니다.

- 저장소 이름은 대소문자를 구분하지 않는 고유 키입니다. GitHub 숫자 ID를 함께 보관하면 이름 변경 후에도 같은 프로젝트로 갱신할 수 있습니다.
- 성장 측정값은 프로젝트 ID와 측정 시각 조합으로 식별합니다. 보고서와 프로젝트는 연결 테이블로 이어집니다.
- 현재값 갱신과 변경 이력, 요청 ID 기록을 같은 D1 일괄 쓰기에 포함합니다.
- 백업과 복구에는 명시된 열만 사용합니다. 무결성 검사와 빈 저장소 조건을 통과한 경우에 복구를 적용합니다.
