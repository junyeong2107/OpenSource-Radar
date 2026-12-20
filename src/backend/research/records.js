import {choice, date, id, list, number, record, repo, required, sources, str} from "../core/validation.js";

const reportTypes = ["daily", "weekly", "monthly", "urgent", "deep"];
const ideaTypes = ["application", "combination", "monetization", "development"];
const ideaStatuses = ["pending", "review", "candidate", "building", "hold", "excluded"];
const runStatuses = ["success", "error", "missed", "paused", "resumed", "waiting"];

function immutable(v, kind, now) {
  record(v,kind);
  if (kind === "report") return {
    id:id(v.id,"보고서"), type:choice(v.type,reportTypes,"보고서 종류"),
    publishedAt:date(v.publishedAt,"작성 시각"), title:required(v.title,"보고서 제목",250),
    summary:str(v.summary ?? "","보고서 요약",10000), body:str(v.body ?? "","보고서 본문",75000),
    projects:[...new Set(list(v.projects ?? [],"관련 프로젝트",50).map(v => repo(v).toLowerCase()))].sort(),
    sources:sources(v.sources ?? []),
    ...(v.logicalKey?{logicalKey:id(v.logicalKey,"보고서 동일 주제")}:{}),
    ...(v.revisionOf?{revisionOf:id(v.revisionOf,"이전 판본")}:{}),
  };
  return {
    id:id(v.id,"실행 기록"), status:choice(v.status,runStatuses,"실행 상태"), at:date(v.at,"실행 시각"),
    nextAt:v.nextAt ? date(v.nextAt,"다음 실행") : null,
    gapStart:v.gapStart ? date(v.gapStart,"누락 시작") : null, gapEnd:v.gapEnd ? date(v.gapEnd,"누락 종료") : null,
    newCount:number(v.newCount ?? 0,"신규 프로젝트 수",Number.MAX_SAFE_INTEGER),
    message:str(v.message ?? "","실행 내용"), dataStatus:str(v.dataStatus ?? "","데이터 갱신 상태(runs.dataStatus, 최대 200자)",200),
    ...(v.trigger?{trigger:choice(v.trigger,["scheduled","manual","unknown"],"실행 유형")}:{}),
    ...(v.schedulerRunId?{schedulerRunId:id(v.schedulerRunId,"예약 실행")}:{}),
    ...Object.fromEntries(["scheduledFor","startedAt","completedAt"].filter(key=>v[key]).map(key=>[key,date(v[key],key)])),
    ...(Object.hasOwn(v,"publication")?{publication:choice(v.publication,["posted","no_update","failed","unknown"],"게시 상태")}:{}),
    ...(Object.hasOwn(v,"reportIds")?{reportIds:[...new Set(list(v.reportIds,"게시 보고서",10).map(x=>id(x,"게시 보고서")))]}:{}),
  };
}

export {ideaStatuses, ideaTypes, immutable};
