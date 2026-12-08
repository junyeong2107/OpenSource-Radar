const base = Date.parse("2026-12-07T08:00:00Z");
const daysAgo = (days) => new Date(base - days * 86_400_000).toISOString();
const examples = [
  ["event-stream", "TypeScript", "이벤트 스트림 처리", "시간 창 집계"],
  ["trace-collector", "Python", "추적 데이터 수집", "요청 단위 샘플링"],
  ["schema-notebook", "TypeScript", "스키마 탐색", "필드 차이 계산"],
  ["time-series", "Rust", "시계열 저장", "블록 압축"],
  ["local-search", "Rust", "로컬 인덱스 검색", "역색인"],
  ["cache-audit", "Python", "캐시 동작 검증", "만료 정책 비교"],
];
const repos = examples.map(([name]) => `radar-local-fixtures/${name}`);

// Bump the fixture request ID whenever its contents change.
export const fixture = {
  schemaVersion: 1,
  requestId: "radar-local-fixture-v1",
  projects: examples.map(([, language, topic, algorithm], index) => ({
    repo: repos[index],
    language,
    category: index < 3 ? "데이터 처리" : "개발 도구",
    summary: `합성 프로젝트입니다. ${topic}에서 ${algorithm} 방식의 특성을 비교합니다.`,
    stars: 70 + index * 9,
    forks: 7 + index,
    score: 88 - index * 2,
    firstPublicAt: daysAgo(index + 1),
    discoveredAt: daysAgo(index),
    observedAt: daysAgo(0),
    coreTechnologies: topic,
    algorithms: algorithm,
    verification: "로컬 합성 자료",
    applications: index % 2 === 0 ? "처리량과 실패 원인 분석" : "",
    monetization: index === 2 ? "팀 단위 스키마 변경 검토 도구" : "",
    priority: index < 2,
    underrated: index > 2,
    watched: index === 0 || index === 4,
  })),
  reports: [
    ["이벤트 스트림과 추적 수집기 결합 연구", [0, 1]],
    ["스키마와 시계열 데이터 구조 비교", [2, 3]],
    ["로컬 인덱스와 캐시 동작 검증", [4, 5]],
  ].map(([title, projects], index) => ({
    id: `radar-local-report-${index + 1}`,
    type: "daily",
    title,
    summary: "합성 입력으로 저장 및 조회 흐름을 확인합니다.",
    body: "로컬 개발용 합성 보고서입니다. 입력 형식과 집계 결과를 비교하고 후속 검증 항목을 기록합니다.",
    publishedAt: daysAgo(index),
    projects: projects.map((project) => repos[project]),
  })),
  ideas: [
    ["이벤트와 추적 수집기 연동", "combination"],
    ["실험 입력 구조 설계", "development"],
    ["스키마 변경 검토 도구", "application"],
  ].map(([title, type], index) => ({
    id: `radar-local-idea-${index + 1}`,
    title,
    type,
    body: "합성 아이디어입니다. 적용 범위와 검증 근거를 확인합니다.",
    projects: [repos[index]],
  })),
  relations: [0, 2, 4].map((index) => ({
    from: repos[index],
    to: repos[index + 1],
    title: `${examples[index][2]}와 ${examples[index + 1][2]} 결합`,
    body: "공통 식별자를 사용해 입력과 출력 사이의 처리 비용을 비교합니다.",
  })),
  runs: [{
    id: "radar-local-run-1",
    status: "success",
    at: daysAgo(0),
    trigger: "manual",
    publication: "posted",
    reportIds: ["radar-local-report-1"],
    newCount: examples.length,
    message: "로컬 개발용 합성 실행 기록입니다.",
    dataStatus: "합성 자료",
  }],
};
