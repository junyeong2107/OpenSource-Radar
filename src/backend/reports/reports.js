import {all, conditionSet, json, linkedSearch, localDateConditions, pageRows, paging, rowData} from "../database/query.js";
import {projectConditions, projectWords} from "../projects/filters.js";
import {publicReport, publicReportArgs, publicReportsCte} from "./publication.js";
import {archiveRows, archiveWindow, workspacePeriod} from "../database/archive.js";
import {id} from "../core/validation.js";
import {fail} from "../core/http.js";

const reportPreview = "json_remove(r.data,'$.body','$.sources') AS data";

function reportsFilter(params) {
  const f=conditionSet();
  localDateConditions(f,params,"report","r.published_at");
  if (params.get("type")) f.add(`${json("type","r") }=?`,params.get("type"));
  const text=params.get("q")?.trim();
  const linked="FROM report_projects l JOIN projects p ON p.id=l.project_id WHERE l.report_id=r.id";
  const combined=params.get("view")==="search";
  const projects=combined ? projectConditions(params,{includeText:false,includeReportDates:false}) : conditionSet();
  const fields=["title","summary","body"].map(key=>`coalesce(${json(key,"r")},'')`);
  if (!projects.where()) fields.push("coalesce((SELECT group_concat(value,' ') FROM json_each(r.data,'$.projects')),'')");
  if (params.get("view")==="archive") fields.push(`coalesce((SELECT group_concat(p.repo,' ') ${linked}), '')`);
  linkedSearch(f,text,fields.join("||' '||"),linked,projects,combined ? projectWords : "p.repo");
  return f;
}

async function reportsPageData(db, params) {
  const page=paging(params), f=reportsFilter(params);
  const archive=params.get("view")==="archive";
  const includeLinks=archive || params.get("view")==="workspace";
  const reportArgs=await publicReportArgs(db);
  const window=archive ? await archiveWindow(db,params,{cte:publicReportsCte,args:reportArgs}) : null;
  const projectLinks=includeLinks ? `,(SELECT json_group_array(json_object('id',p.id,'repo',p.repo))
    FROM report_projects l JOIN projects p ON p.id=l.project_id WHERE l.report_id=r.id) AS links` : "";
  if (archive) {
    workspacePeriod(f,params,"r.published_at",window.at);
    const project=params.get("project");
    if (project) f.add("EXISTS (SELECT 1 FROM report_projects l WHERE l.report_id=r.id AND l.project_id=?)",id(project,"프로젝트"));
  }
  const base=`FROM public_reports r ${f.where()}`;
  const args=[...reportArgs,...f.args];
  const list=`${publicReportsCte} SELECT ${reportPreview}${projectLinks} ${base}
    ORDER BY r.published_at DESC,r.id ASC LIMIT ? OFFSET ?`;
  const map=includeLinks ? row=>({...rowData(row),linkedProjects:JSON.parse(row.links)}) : rowData;
  if (archive) return archiveRows(db,{page,window,cte:publicReportsCte,columns:reportPreview+projectLinks,
    base:f.where(),args:f.args,alias:"r",orderAt:"r.published_at",map,cteArgs:reportArgs});
  return pageRows(await all(db,list,...args,page.size+1,page.offset),page,map);
}

async function reportDetail(db, reportId) {
  const [r,p] = await db.batch([
    db.prepare("SELECT id,published_at,data FROM reports WHERE id=?").bind(reportId),
    db.prepare("SELECT p.data FROM projects p JOIN report_projects l ON p.id=l.project_id WHERE l.report_id=?").bind(reportId),
  ]);
  const report=r.results.length ? await publicReport(r.results[0]) : null;
  if (!report) fail("보고서를 찾을 수 없습니다.",404);
  return {...report, linkedProjects:p.results.map(rowData).map(({id,repo}) => ({id,repo}))};
}

export {reportDetail, reportPreview, reportsPageData};
