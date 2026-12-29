# OpenSource Radar — 초기 기획 및 개발 과정 리마인드

기록 기준: 2026-12-29 (KST) · 개발 마감 기준 커밋: [56ecd30a](https://github.com/junyeong2107/OpenSource-Radar/commit/56ecd30a3e9d520f0937c363f63ad757773aa069)

최초 제작 계기와 아이디어, 요구사항, 개발 환경 변화, 구현·검증·운영 및 개발 종료를 연결하는 독립 회고 문서다. 기존 README, 변경 이력, AI 활용 기록 및 검증 문서를 보존한다. 날짜는 한국 시간 기준이다.

## 1. 초기 기획: 왜 만들었는가

개발 학습 과정에서 새로운 오픈소스와 기술은 지속적으로 접할 수 있었지만, 어떤 기술을 먼저 공부할지, 그 기술을 실제 프로젝트에 어떻게 응용할지 판단하는 과정은 별개였다. GitHub Trending이나 기술 뉴스는 발견에는 유용해도 과거에 확인한 기술과의 연관성이나 구현·결합 가능성을 축적하기 어려웠다.

처음에는 일반 ChatGPT 대화에서 AI를 활용해 오픈소스를 조사하고 기술 특징, 구현 원리, 응용 아이디어를 정리했다. 그러나 보고서와 판단 근거가 여러 채팅에 분산돼 시간이 지나면 다시 검색하고 비교해야 했다. 이를 일회성 추천이나 인기 순위가 아닌 지속적으로 재사용 가능한 연구 자료로 전환하는 것이 초기 아이디어다. 서로 다른 목적으로 개발된 기술에도 공통점과 보완 관계가 있다는 관점에서 결합 연구와 새로운 프로젝트 아이디어 발굴을 기획했다.

최초 요구사항은 자동 수집을 먼저 실행하는 것이 아니라 고정된 주소의 비공개 연구 웹사이트와 저장 구조를 먼저 만들고, 이후 별도 조사 작업을 연결하는 것이었다. 한국어, 모바일 대응, 테마, 검색·필터·내보내기, 변경 이력과 지속 저장, 기존 운영 환경 유지가 초기 조건이었다. 초기 일반 채팅의 첫 발언 날짜는 이번 조사에서 확인하지 못했다. 2026-12-07의 Work 지시·최초 Sites 배포·공개 Git 이력이 확인 가능한 본격 구축 기준이다.

## 2. 목적·대상 및 기획 원칙

- 서비스 목적: 기술의 발견 → 이해 → 비교 → 연결 → 발전 → 축적을 하나의 연구 흐름으로 만든다. 이전 조사 자료를 후속 학습, 개인 프로젝트 기획, 기술 검증에 재사용한다.
- 대상: 신기술을 학습하는 개발자, 개인 프로젝트 주제를 찾는 개발자, 기술 적용·결합 후보를 연구하는 사람, 축적된 공개 연구 자료를 보는 방문자. 소유자는 별도 권한으로 연구 및 운영 자료를 관리한다.
- 개발 목적: 수익화가 아닌 취업용 개인 포트폴리오와 기술 역량 증명. 실제 사용 가능한 상용화 이전 단계까지 구현하고 기획·검증·운영의 문제 해결 사례를 남긴다.
- 판단 기준: 수집 건수나 인기도 자체보다 실제 해결 문제, 구현 근거, 이전 연구와의 관계, 응용·검증 가능성을 중시한다. Star/Fork 미관측 값을 임의로 보완하지 않으며 AI 제안과 실제 검증을 구분한다.
- 탐색 방식의 차이: Trending은 인기 탐색, 뉴스·블로그는 소개와 맥락, ChatGPT는 유연한 조사·질의에 적합하다. Radar는 출처와 이력, 평가, 관계, 보고서, 아이디어를 연결하고 저장해 연구의 연속성을 제공하려는 프로젝트다. 실제 시간 절감이나 시장 우위가 실증됐다는 주장은 하지 않는다.

## 3. 개발 환경과 단계별 연혁

일반 ChatGPT 기획 → ChatGPT Work에서 초기 사이트·소스와 연동 기반 구축 → GitHub 공개 저장소 정리 → IntelliJ IDEA + Codex에서 구현·검증 개선 → 2026-12-22 VS Code + Codex 주력 전환 → 최종 Codex 검수·Work 운영 반영 순으로 진행됐다. 원본 초기 개발 이력과 공개 저장소의 가져오기 커밋은 구분한다.

| 시기(KST) | 단계 및 개발 과정 | 대표 근거 |
| --- | --- | --- |
| 초기 기획(날짜 미확인) | 채팅 기반 조사·응용 아이디어의 분산 문제 인식, 연구 보관함과 단계별 자동화 기획 | [초기 개발 기록](ai-development/README.md) |
| 12-07 | Phase 01: Sites v1~v3, 대시보드·프로젝트·보고서·아이디어·HTTP API·D1·MCP 기반 구축, 주소 및 소유자 접근 확인 | [최초 공개 README](https://github.com/junyeong2107/OpenSource-Radar/blob/36b66373/README.md), [변경 이력](../CHANGELOG.md) |
| 12-07 | Phase 02: 별도 ChatGPT Work 조사·MCP 등록, 기술 응용·결합 연구와 보고서·아이디어의 저장/재조회. 실제 초기 예약 검증. | [자동화 기록](automation/README.md), [요구사항 대조](testing/requirements-traceability.md) |
| 12-07 | Phase 03: 운영을 유지한 채 공개 GitHub 등록, 민감 운영 자료 제외, AI 활용·설계·개발 문서 정리. 가져오기 준비와 소스 import | [35785c1a](https://github.com/junyeong2107/OpenSource-Radar/commit/35785c1a), [36b66373](https://github.com/junyeong2107/OpenSource-Radar/commit/36b66373) |
| 12-07 | Phase 04: 요청 중복·동시 저장·이력·복구·MCP 통합 및 관측 시각 검증, 운영과 요구사항 대조 | [1e0a03ab](https://github.com/junyeong2107/OpenSource-Radar/commit/1e0a03ab), [통합 시험](testing/phase-04-integration-test.md) |
| 12-07 | Phase 05: 목록과 상세 분리, 서버 필터·페이지 처리, 성장 관측 간격과 평가 근거 표시, 저장 조회 일괄화, CI·합성 성능 시험 | [99df30c2](https://github.com/junyeong2107/OpenSource-Radar/commit/99df30c2), [5604b03a](https://github.com/junyeong2107/OpenSource-Radar/commit/5604b03a) |
| 12-07~08 | Phase 06~06.4: 저채도 해안·돛단배 조립 인트로, 탐색·연결 연구·보관함으로 정보 구조 개편, 전체 화면 장면 전환, 분리된 Preview·Chrome 검수 파이프라인 | [2c355488](https://github.com/junyeong2107/OpenSource-Radar/commit/2c355488), [10a6ec7f](https://github.com/junyeong2107/OpenSource-Radar/commit/10a6ec7f), [f0558ea9](https://github.com/junyeong2107/OpenSource-Radar/commit/f0558ea9), [bb063b16](https://github.com/junyeong2107/OpenSource-Radar/commit/bb063b16) |
| 12-08~13 | Phase 06.x: 그래프 조작·가독성·반응형·공통 작업 화면, 스크롤·이력·검색 복원. 공개 보고서와 소유자 운영 정보 분리 | [63cf3dbf](https://github.com/junyeong2107/OpenSource-Radar/commit/63cf3dbf), [8b11b5fa](https://github.com/junyeong2107/OpenSource-Radar/commit/8b11b5fa), [5b388e8c](https://github.com/junyeong2107/OpenSource-Radar/commit/5b388e8c) |
| 12-13~14 | Phase 06.8~06.9: 공개 범위 문제 보완, 전체 자료 검색, 동시 신규 저장 때 OFFSET 경계 이동을 커서 방식으로 해결, DB 관리·격리 복원. Sites v10·v11 | [f54d4f06](https://github.com/junyeong2107/OpenSource-Radar/commit/f54d4f06), [5b1cc277](https://github.com/junyeong2107/OpenSource-Radar/commit/5b1cc277), [f51f9c83](https://github.com/junyeong2107/OpenSource-Radar/commit/f51f9c83) |
| 12-20~22 | Phase 07: 프로젝트 구조·빌드 의존성 통합, 공개 연구 대시보드, 자동화 쓰기 경계 및 UI 검수, 기획 의도·대상·가치 문서화, main 병합 및 Sites v13 운영 반영 기록 | [b34736b0](https://github.com/junyeong2107/OpenSource-Radar/commit/b34736b0), [f6e2f187](https://github.com/junyeong2107/OpenSource-Radar/commit/f6e2f187), [0a5ed49a](https://github.com/junyeong2107/OpenSource-Radar/commit/0a5ed49a) |
| 12-27 | Phase 07.5~07.6·08: 실행 경로 검수, 공개 정책·JSON 미디어 유형·손상 보고서 오류 보완, 백업·격리 복원, 최종 main 병합 및 개발 마감 문서 작성 | [b2b881df](https://github.com/junyeong2107/OpenSource-Radar/commit/b2b881df), [813fba03](https://github.com/junyeong2107/OpenSource-Radar/commit/813fba03), [56ecd30a](https://github.com/junyeong2107/OpenSource-Radar/commit/56ecd30a) |
| 12-27 | Work 07 최종 운영 Sites v14 및 개인 포트폴리오 v21 반영 완료는 이전 작업 종료·사용자 기록 기준. GitHub 마감 문서는 Sites v13 기준 배포 준비까지만 기록하므로 실제 v14 운영 상태는 이번 회고에서 독립 재검증하지 않음 | [운영 반영 준비](testing/phase-07.6-release-readiness.md), [운영 사이트](https://opensource-radar.fantasticdogwood33.chatgpt.site/), [개인 포트폴리오](https://junyoung-java-portfolio.fantasticdogwood33.chatgpt.site/#opensource-radar) |

## 4. 기술 구조와 주요 문제 해결

- HTML/CSS/JavaScript 화면, HTTP API와 MCP를 단일 JavaScript Worker로 빌드한다. Cloudflare D1에 프로젝트·별칭·관측·평가·보고서·아이디어·관계·실행 및 변경 이력을 저장한다. Work가 조사 결과를 전달하며, 자체 GitHub 크롤러나 예약 실행기가 저장소에 내장되어 있는 구조가 아니다.
- 요청 재시도·동시 저장에 의한 중복과 이력 손실: 요청 ID·해시·버전 및 D1 일괄 처리, 저장소 이름 변경에 대한 GitHub 숫자 ID와 별칭, 보고서 원문 보존으로 대응했다.
- 목록 성능과 동시 갱신: 보고서 본문을 상세 조회로 분리하고 서버 검색을 추가했다. 신규 자료 삽입으로 기존 OFFSET 페이지의 경계가 움직이는 결함을 정렬 시각·고유 ID 커서와 검색 갱신 안내로 해결했다.
- 접근 권한: 최초에는 소유자 전용 사이트로 출발했다. 이후 공개 연구 자료와 인증된 소유자 관리·백업을 분리하고 공개 목록·검색·상세 등에서 동일한 공개 정책을 적용했다.
- Phase 07.5: 공개 제외 자료의 연관 날짜 검색 노출, 잘못된 JSON 미디어 유형 허용, 손상 보고서로 목록 실패하는 문제를 격리 재현 후 보완했다. 동일 합성 SQLite 웜 캐시 비교에서 날짜 검색 중앙값 217.122ms → 10.532ms, p95 242.123ms → 12.351ms였다. 운영 D1 실측 수치가 아니다.
- 검증: Node 24/24, Chrome 16/16, GitHub Actions Test·Review·Preview 통과. 최종 운영 백업 13개 테이블·103행의 격리 복원, 원본 일치, 무결성 및 외래 키 검증이 보고됐다. 이번 회고는 기존 증거를 열람한 것으로 신규 테스트나 배포를 수행한 것은 아니다.

## 5. 개발 종료와 남은 개선 과제

개발 종료일은 이전 최종 작업 기록 기준 2026-12-27이다. 추가 필수 개발이 확인되지 않은 상태로 상용화 이전 포트폴리오 범위를 마감했다. 자동화 예약은 사용자 결정에 따라 중지 상태이며, 개발 종료와 별개로 자동 재개하지 않는다.

과거 운영 실행 기록과 보고서의 일부 연결 누락, Stars/Forks 미관측(growth 0행), 과거 실패 원인의 원본 증거 부족, MCP receipt가 입증하는 범위는 개선 과제로 보존한다. 모든 조사 품질, 모든 외부 기술의 실제 결합 가능성, 상용 규모 처리량, 운영 성능 및 장기 반복 자동화는 검증 완료로 과장하지 않는다. GitHub README의 운영 상태는 배포 준비 시점 기록이며 이 회고는 기존 종료 보고와 GitHub 근거의 시점을 구분한다.

## 6. AI 활용 및 프로젝트 소유자의 역할

소유자는 개발 학습 중의 문제를 정의하고 서비스 목적, 초기 구현 순서, 기획 요구사항, UI 방향, 공개·보안 범위, 개발 단계와 완료·검증 기준, 운영 반영 및 자동화 중지 여부를 결정했다. ChatGPT는 요구사항 구체화와 연구를, ChatGPT Work는 초기 구축과 외부 조사·운영 연동을, Codex는 코드 작성·구조 개선·테스트·문서 작성 등을 지원했다. 소유자의 직접 구현이나 직접 실행 검증으로 바꾸어 기록하지 않으며, 개별 검증의 수행 근거는 해당 보고서를 따른다.

## 7. 참조 및 갱신 기준

- [기획과 현재 구성](../README.md), [변경 이력](../CHANGELOG.md), [AI 활용](../AI_USAGE.md), [초기 AI 개발 기록](ai-development/README.md)
- [아키텍처](architecture/README.md), [DB](database/README.md), [연동 계약](../INTEGRATION.md), [Phase 04 요구사항 대조](testing/requirements-traceability.md)
- [Phase 07.5 검증](testing/phase-07.5-execution-audit.md), [CI 실행](https://github.com/junyeong2107/OpenSource-Radar/actions/runs/52057610814), [Phase 07.6 배포 준비](testing/phase-07.6-release-readiness.md), [개발 마감](project-closeout.md)
- [Git 커밋 이력](https://github.com/junyeong2107/OpenSource-Radar/commits/main/)

향후 포트폴리오나 지원 문서에서 초기 문제의식과 핵심 목적을 유지하고 실제 구현·검증·운영 이력의 근거를 대조한다. 마감 이후에는 추가 작업이 실제 확인될 경우에만 별도 날짜로 기록한다. 최초 기획 원문을 확보할 경우 출처와 함께 보완한다. 비공개 운영 데이터, 백업 원본, 자격 증명 및 개인 로컬 경로는 포함하지 않는다.
