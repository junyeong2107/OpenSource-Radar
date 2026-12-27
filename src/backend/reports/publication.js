import {all, rowData} from "../database/query.js";
import {hash} from "../core/serialization.js";
import {fail} from "../core/http.js";

// SHA-256 of each reviewed report's canonical stored JSON, with approved
// code-point ranges where operations text was excluded. No original is bundled.
const reportReview = {
  "deep-20261207-game-anything-mod-evidence": ["2026-12-07T08:57:47.000Z", 1991, "bac68c8d9c494ebe6333fc227e45bd03077e2441b81ae9b861826e29c0f81b19", [[33,1691],[1744,186],[1965,27]]],
  "deep-20261207-gtfa-0267": ["2026-12-07T08:06:45.000Z", 1580, "7375661488ba8a096e2947284742becf7909e38eff72edc2bf32bbebf93f0e15", [[111,71],[216,1365]]],
  "deep-20261207-privacy-please-120": ["2026-12-07T07:01:17.000Z", 1871, "76f270c260c11a9b6c398737e3eab1155060d3a5b1d529b77704060cf5094521", [[6,1],[221,1449],[1709,106],[1835,37]]],
  "phase04-integration-20261207": ["2026-12-07T06:07:23.550Z", 8270, "5594a487b732be89b9567b9c6fcf0e4b4a45e9a601fa3003c2a66826f9384574", [[588,254],[1202,76],[1647,20],[1781,16],[2159,212],[2540,239],[2805,51],[2926,136],[7152,943]]],
  "phase04-research-20261207": ["2026-12-07T06:00:22.214Z", 1271, "59af640c50dfced37d4ca8ea1d9def563570da78d89991d3b0aa3f4a2840b1bb", null],
  "daily-20261207": ["2026-12-07T06:00:13.000Z", 904, "ce176ae2f32784ed4c64ed1f89b94497ad75f2ccf5d6d4d6904aeb08b1630830", [[1,49],[168,682]]],
  "weekly-20261207": ["2026-12-07T06:00:13.000Z", 1441, "def44dfacdc6c82423e56181b8dad0f914a4604305a0bea6080a0704dbe5314a", [[1,49],[96,46],[170,222],[429,98],[581,861]]],
  "initial-20261207-browser-performance": ["2026-12-07T02:33:54.945Z", 1156, "a8209f2f9f7d5244f90a6b807fe0f2719ff30238873ab8dd4390c15c2e95dd18", null],
};
const reviewedReportIds = JSON.stringify(Object.keys(reportReview));

async function publicReport(row) {
  let report;
  try { report=rowData(row); } catch { return null; }
  if (report?.id!==row.id) return null;
  if (!Object.hasOwn(reportReview,row.id)) return report;
  const [publishedAt,length,digest,ranges] = reportReview[row.id];
  if (row.published_at!==publishedAt || typeof report.body!=="string") return null;
  const characters=Array.from(report.body);
  if (characters.length!==length || await hash(report)!==digest) return null;
  return ranges ? {...report,
    summary:report.id==="phase04-integration-20261207"?"":report.summary,
    body:ranges.map(([start,count])=>characters.slice(start-1,start-1+count).join("")).join("").trim(),
  } : report;
}

// Reviewed IDs never fall back to stored JSON, even if the underlying row
// changes between validation and the query that consumes this projection.
// SQLite does not guarantee evaluation order for AND terms. CASE gates JSON access.
const validReportRow = `CASE WHEN json_valid(r.data) THEN
  json_type(r.data,'$.id')='text' AND json_extract(r.data,'$.id')=r.id ELSE 0 END`;
const publicReportsSource = `public_reports(id,published_at,data) AS (
  SELECT r.id,r.published_at,r.data FROM reports r
    WHERE r.id NOT IN (SELECT value FROM json_each(?)) AND (${validReportRow})
  UNION ALL SELECT json_extract(value,'$.id'),json_extract(value,'$.publishedAt'),value FROM json_each(?)
)`;
const publicReportsCte = "WITH " + publicReportsSource;

async function publicReportArgs(db) {
  const reviewed=await all(db,"SELECT id,published_at,data FROM reports WHERE id IN (SELECT value FROM json_each(?))",reviewedReportIds);
  const projected=await Promise.all(reviewed.map(publicReport));
  return [reviewedReportIds,JSON.stringify(projected.filter(Boolean))];
}

const reportOperationalHeading = /^(?:운영\s*(?:증거|기록|로그)|(?:Work\s+)?(?:실행|예약|자동화)(?:\s*(?:실행|회차))?\s*(?:기록|로그|이력|상태)|(?:Work\s+)?(?:execution|scheduler)\s+(?:record|log))$/iu;
const reportOperationalText = [
  /(?:직전|이전|마지막|다음|예정된)\s*(?:정상\s*)?예약\s*(?:조사\s*종료|회차|실행)|(?:Work|(?:기존|운영)\s*자동화)(?:의)?\s*(?:한국\s*시간\s*|KST\s*)?매시\s*정각\s*(?:예약|실행)|(?:회차|예약)\s*(?:ID|식별자)|예약\s*(?:[·/]|및|과)\s*수동\s*회차|저장\s*전\s*기준선|운영\s*자동화\s*(?:전체\s*)?실행\s*시간/iu,
  /(?:웹\s*검색\s*도구|GitHub\s*커넥터)(?:를|을)?\s*(?:호출|요청)?\s*(?:총\s*)?\d+\s*(?:회|번|건)/iu,
  /\b(?:scheduler[_ -]?run[_ -]?id|request[_ -]?id|run[_ -]?id|scheduled[_ -]?for|next[_ -]?at|gap[_ -]?(?:start|end)|started[_ -]?at|completed[_ -]?at)["'`]?\s*[:=]\s*\S|(?:요청|회차|예약)\s*식별자\s*[:=]\s*\S/iu,
  /\b(?:publication["'`]?\s*[:=]\s*["']?(?:posted|no_update|failed|unknown)|repeated["'`]?\s*[:=]\s*(?:true|false))\b/iu,
  /\b(?:appg(?:prj|dep|ver)|Automation)_[a-z0-9_-]{12,}\b/iu,
  /\b(?:gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|sk-(?:proj-)?[a-z0-9_-]{24,}|AKIA[A-Z0-9]{16})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bbearer\s+[a-z0-9_.=-]{16,}|\b(?:access[_-]?token|api[_-]?key|client[_-]?secret|password)\s*["']?\s*[:=]\s*["']?[a-z0-9_.=-]{8,}/iu,
];
const normalizeReportText = value => value.normalize("NFKC").replace(/[\u200b-\u200f\u2060\ufeff]/gu,"");

function hasOperationalHeading(text) {
  return text.split(/\r?\n/).some(line=>{
    const heading=line.split(/[:：]/u,1)[0].replace(/^[\s*#>\[\]-]+|[\s*\]\x60]+$/gu,"");
    return reportOperationalHeading.test(heading);
  });
}

function reportPrivateLink(address) {
  let url;
  try { url=new URL(address); } catch { return false; }
  const path=url.pathname;
  if (url.username || url.password || url.hostname==="localhost" || url.hostname.endsWith(".localhost") ||
      /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\]$)/.test(url.hostname)) return true;
  if (/(?:^|\.)chatgpt\.com$/i.test(url.hostname) && /^\/(?:c|tasks)(?:\/|$)|^\/g\/[^/]+\/c(?:\/|$)/i.test(path)) return true;
  if (/(?:^|\.)chatgpt\.site$/i.test(url.hostname) &&
      /^\/(?:dashboard|database|operations|watchlist|integration\.md|mcp|api\/(?:runs|status|state|backup|dashboard|database|write|restore))(?:\/|$)/i.test(path)) return true;
  return [...url.searchParams.keys()].some(key=>/^(?:token|access[_-]?token|api[_-]?key|client[_-]?secret|password|sig(?:nature)?|x-amz-(?:credential|signature|security-token))$/i.test(key));
}

function validatePublicReport(report) {
  const fields=[report.id,report.logicalKey??"",report.revisionOf??"",report.title,report.summary,report.body,
    ...report.sources.flatMap(source=>[source.label,source.url])];
  const blocked=report.sources.some(source=>reportPrivateLink(source.url)) || fields.some(value=>{
    const text=normalizeReportText(value);
    const urls=text.match(/https?:\/\/[^\s<>"'\])]+/giu)??[];
    return hasOperationalHeading(text) || reportOperationalText.some(rule=>rule.test(text)) || urls.some(reportPrivateLink);
  });
  if (blocked) {
    fail("공개 보고서에는 관리용 실행 기록, 비공개 링크 또는 인증 정보를 넣을 수 없습니다. 실행 기록은 runs 배열을 사용하세요.");
  }
}

export {publicReport, publicReportArgs, publicReportsCte, publicReportsSource, validReportRow, validatePublicReport};
