import {fail} from "../core/http.js";
import {choice, id, list, number, record, str} from "../core/validation.js";
import {all, rowData} from "../database/query.js";
import {projectsPage, projectDetail} from "../projects/projects.js";
import {reportsPageData, reportDetail} from "../reports/reports.js";
import {ideasPageData, relationsPageData} from "../research/research.js";
import {runsPage} from "./runs.js";

const resources = ["projects", "reports", "ideas", "relations", "runs", "receipt"];
const handlers = {projects:projectsPage, reports:reportsPageData, ideas:ideasPageData, relations:relationsPageData, runs:runsPage};
const pageKeys = {ideas:"ideaPage", relations:"relationPage"};

const readTool = {
  name:"radar_read",
  description:"사이트 소유자용. 기존 연구 자료를 페이지별로 조회하거나 요청 ID와 보고서·실행 기록의 저장 여부를 확인합니다. /integration.md를 참고하세요.",
  inputSchema:{type:"object",required:["resource"],additionalProperties:false,properties:{
    resource:{type:"string",enum:resources},
    q:{type:"string",maxLength:200},
    page:{type:"integer",minimum:1,maximum:100000},
    limit:{type:"integer",minimum:1,maximum:10},
    id:{type:"string",maxLength:100},
    requestId:{type:"string",maxLength:100},
    runIds:{type:"array",maxItems:25,items:{type:"string",maxLength:100}},
    reportIds:{type:"array",maxItems:10,items:{type:"string",maxLength:100}},
  }},
};

function allowKeys(input, allowed) {
  if (Object.keys(input).some(key=>key!=="resource" && !allowed.includes(key))) {
    fail("선택한 조회에서 지원하지 않는 입력 항목이 있습니다.");
  }
}

async function readReceipt(db, input) {
  allowKeys(input,["requestId","runIds","reportIds"]);
  const requestId=id(input.requestId,"요청");
  const runIds=[...new Set(list(input.runIds ?? [],"실행 기록",25).map(key=>id(key,"실행 기록")))];
  const reportIds=[...new Set(list(input.reportIds ?? [],"보고서",10).map(key=>id(key,"보고서")))];
  const queries=[db.prepare("SELECT at FROM writes WHERE id=?").bind(requestId)];
  if (runIds.length) queries.push(db.prepare(
    "SELECT id,CASE WHEN json_type(data,'$.reportIds')='array' THEN json_extract(data,'$.reportIds') END AS report_ids FROM runs WHERE id IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(runIds)));
  if (reportIds.length) queries.push(db.prepare(
    "SELECT id FROM reports WHERE id IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(reportIds)));
  const [write,...rows]=await db.batch(queries);
  const runs=new Map((runIds.length ? rows.shift().results : []).map(row=>[row.id,JSON.parse(row.report_ids ?? "[]")]));
  const reports=new Set((reportIds.length ? rows[0].results : []).map(row=>row.id));
  return {
    requestId, committedAt:write.results[0]?.at ?? null,
    runs:runIds.map(key=>({id:key,found:runs.has(key),reportIds:runs.get(key) ?? []})),
    reports:reportIds.map(key=>({id:key,found:reports.has(key)})),
  };
}

async function readRadar(db, input) {
  record(input,"조회");
  const resource=choice(input.resource,resources,"조회 대상");
  if (resource==="receipt") return readReceipt(db,input);
  if (resource!=="relations" && Object.hasOwn(input,"id")) {
    allowKeys(input,["id"]);
    const key=id(input.id,"조회");
    if (resource==="projects") return projectDetail(db,key,new URLSearchParams({limit:5}),true);
    if (resource==="reports") return reportDetail(db,key);
    if (resource==="runs") {
      const rows=await all(db,"SELECT data FROM runs WHERE id=?",key);
      if (!rows.length) fail("실행 기록을 찾을 수 없습니다.",404);
      return rowData(rows[0]);
    }
    fail("해당 조회 대상은 목록 조회를 사용해 주세요.");
  }
  const searchable=["projects","reports","ideas"].includes(resource);
  const extra=searchable ? ["q"] : resource==="relations" ? ["id"] : [];
  allowKeys(input,["page","limit",...extra]);
  const page=number(input.page ?? 1,"페이지",100000);
  const limit=number(input.limit ?? 5,"페이지 크기",10);
  if (!page || !limit) fail("페이지 지정이 올바르지 않습니다.");
  const params=new URLSearchParams({[pageKeys[resource] ?? "page"]:page,limit});
  if (Object.hasOwn(input,"q")) params.set("q",str(input.q,"검색어",200));
  const projectId=Object.hasOwn(input,"id") ? id(input.id,"프로젝트") : undefined;
  return handlers[resource](db,params,projectId);
}

export {readRadar, readTool};
