// Retained code-point ranges for the six immutable reports reviewed before
// publication. No original operational text is copied into the source or build.
const reviewedReportBodies = {
  "deep-20261207-game-anything-mod-evidence": ["2026-12-07T08:57:47.000Z", 1991, [[33,1691],[1744,186],[1965,27]]],
  "deep-20261207-gtfa-0267": ["2026-12-07T08:06:45.000Z", 1580, [[111,71],[216,1365]]],
  "deep-20261207-privacy-please-120": ["2026-12-07T07:01:17.000Z", 1871, [[6,1],[221,1449],[1709,106],[1835,37]]],
  "daily-20261207": ["2026-12-07T06:00:13.000Z", 904, [[1,49],[168,682]]],
  "weekly-20261207": ["2026-12-07T06:00:13.000Z", 1441, [[1,49],[96,46],[170,222],[429,98],[581,861]]],
  "phase04-integration-20261207": ["2026-12-07T06:07:23.550Z", 8270, [[588,254],[1202,76],[1647,20],[1781,16],[2159,212],[2540,239],[2805,51],[2926,136],[7152,943]]],
};

function publicReportText(field) {
  const original=json(field,"r");
  if (field==="summary") {
    return "CASE r.id WHEN 'phase04-integration-20261207' THEN '' ELSE "+original+" END";
  }
  const reviewed=Object.entries(reviewedReportBodies).map(([id,[publishedAt,length,ranges]])=>{
    const pieces=ranges.map(([start,count])=>`substr(${original},${start},${count})`).join("||");
    // A changed copy of a reviewed ID must be reviewed again before its body
    // is served. This also applies to searches against that copy.
    return `WHEN '${id}' THEN CASE WHEN r.published_at='${publishedAt}' AND length(${original})=${length} THEN trim(${pieces}, char(9,10,13,32)) ELSE '' END`;
  }).join(" ");
  return `CASE r.id ${reviewed} ELSE ${original} END`;
}

const reportOperationalText = [
  /(?:^|\n)\s*(?:[-*]\s*)?(?:[#>]+\s*)?(?:운영\s*(?:증거|기록|로그)|실행\s*(?:기록|로그)|예약\s*(?:기록|로그)|execution\s+(?:record|log)|scheduler\s+log)\s*(?:[:：]|\r?\n|$)/iu,
  /(?:직전|이전|마지막|다음|예정된)\s*(?:정상\s*)?예약\s*(?:조사\s*종료|회차|실행)|(?:한국\s*시간|KST)?\s*매시\s*정각\s*(?:예약|실행)|(?:회차|예약)\s*(?:ID|식별자)|웹\s*검색\s*도구\s*(?:호출\s*)?\d+\s*회|GitHub\s*커넥터\s*(?:요청\s*)?\d+\s*회/iu,
  /\b(?:scheduler[_ -]?run[_ -]?id|request[_ -]?id|run[_ -]?id|scheduled[_ -]?for|next[_ -]?at|gap[_ -]?(?:start|end)|started[_ -]?at|completed[_ -]?at|publication|repeated)["']?\s*[:=]\s*\S/iu,
  /\b(?:appg(?:prj|dep|ver)|Automation)_[a-z0-9_-]{12,}\b/iu,
  /\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|sk-(?:proj-)?[a-z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bbearer\s+[a-z0-9_.=-]{16,}|\b(?:access[_-]?token|api[_-]?key|client[_-]?secret|password)\s*["']?\s*[:=]\s*["']?[a-z0-9_.=-]{8,}/iu,
];
const normalizeReportText = value => value.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/gu,"");

function reportPrivateLink(address) {
  let url;
  try { url=new URL(address); } catch { return false; }
  const path=url.pathname;
  if (url.username || url.password || url.hostname==="localhost" || url.hostname.endsWith(".localhost") ||
      /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\]$)/.test(url.hostname)) return true;
  if (/(?:^|\.)chatgpt\.com$/i.test(url.hostname) && /^\/(?:c|tasks)(?:\/|$)|^\/g\/[^/]+\/c(?:\/|$)/i.test(path)) return true;
  if (/(?:^|\.)chatgpt\.site$/i.test(url.hostname) &&
      /^\/(?:dashboard|operations|watchlist|integration\.md|mcp|api\/(?:runs|status|state|backup|dashboard|write|restore))(?:\/|$)/i.test(path)) return true;
  return [...url.searchParams.keys()].some(key=>/^(?:token|access[_-]?token|api[_-]?key|client[_-]?secret|password|sig(?:nature)?|x-amz-(?:credential|signature|security-token))$/i.test(key));
}

function validatePublicReport(report) {
  const fields=[report.id,report.logicalKey??"",report.revisionOf??"",report.title,report.summary,report.body,
    ...report.sources.flatMap(source=>[source.label,source.url])];
  const blocked=report.sources.some(source=>reportPrivateLink(source.url)) || fields.some(value=>{
    const text=normalizeReportText(value);
    const urls=text.match(/https?:\/\/[^\s<>"'\])]+/giu)??[];
    return reportOperationalText.some(rule=>rule.test(text)) || urls.some(reportPrivateLink);
  });
  if (blocked) {
    fail("공개 보고서에는 관리용 실행 기록, 비공개 링크 또는 인증 정보를 넣을 수 없습니다. 실행 기록은 runs 배열을 사용하세요.");
  }
}
