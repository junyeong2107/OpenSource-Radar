import {all, conditionSet, json, linkedSearch, pageRows, paging, rowData} from "../database/query.js";
import {archiveRows, archiveWindow, workspacePeriod} from "../database/archive.js";
import {id} from "../core/validation.js";
import {projectConditions, projectNames} from "../projects/filters.js";
import {fail} from "../core/http.js";
import {publicReportArgs, publicReportsCte} from "../reports/publication.js";

async function ideasPageData(db, params) {
  const page=paging(params,"ideaPage"), f=conditionSet();
  const archive=params.get("view")==="archive";
  const window=archive ? await archiveWindow(db,params) : null;
  for (const key of ["type","status"]) if (params.get(key)) f.add(`${json(key,"i") }=?`,params.get(key));
  if (archive) {
    workspacePeriod(f,params,"i.updated_at",window.at);
    const project=params.get("project");
    if (project) f.add("EXISTS (SELECT 1 FROM json_each(i.data,'$.projectIds') WHERE value=?)",id(project,"프로젝트"));
    if (params.get("active")==="1") f.add(`${json("status","i")} IN ('review','candidate','building')`);
  }
  const text=params.get("q")?.trim();
  const linked="FROM projects p WHERE p.id IN (SELECT value FROM json_each(i.data,'$.projectIds'))";
  let fields=`coalesce(${json("title","i")},'')||' '||coalesce(${json("body","i")},'')`;
  if (archive) fields+=`||' '||coalesce((SELECT group_concat(p.repo,' ') ${linked}), '')`;
  const filter=projectConditions(params,{includeText:false});
  linkedSearch(f,text,fields,linked,filter,"p.repo");
  const cte=filter.usesPublicReports ? publicReportsCte+" " : "";
  const cteArgs=filter.usesPublicReports ? await publicReportArgs(db) : [];
  const where=f.where();
  const result=archive ? await archiveRows(db,{page,window,cte,cteArgs,columns:"i.data",base:where,args:f.args,alias:"i",orderAt:"i.updated_at"})
    : pageRows(await all(db,`${cte}SELECT i.data FROM ideas i ${where} ORDER BY i.updated_at DESC,i.id LIMIT ? OFFSET ?`,
      ...cteArgs,...f.args,page.size+1,page.offset),page);
  if (result.stale) return result;
  return {...result,projects:await projectNames(db,result.items.flatMap(i=>i.projectIds))};
}

function relationOptions(where="") {
  // Reuse the append-only history and include legacy pairs that have no revision rows.
  return `WITH revisions AS (
    SELECT project_id,related_id,json_extract(data,'$.title') AS title,data,
      row_number() OVER (PARTITION BY project_id,related_id,json_extract(data,'$.title') ORDER BY at DESC,id DESC) AS rank
    FROM relation_revisions ${where}
  ), options AS (
    SELECT project_id,related_id,title,data FROM revisions WHERE rank=1
    UNION ALL
    SELECT project_id,related_id,json_extract(data,'$.title'),data FROM relations r
    ${where || "WHERE 1=1"} AND NOT EXISTS (
      SELECT 1 FROM revisions h WHERE h.project_id=r.project_id AND h.related_id=r.related_id AND h.title=json_extract(r.data,'$.title'))
  ) SELECT project_id,related_id,title,data FROM options`;
}
async function relationsPageData(db, params, projectId) {
  const page=paging(params,"relationPage");
  const scope=projectId ? "WHERE (project_id=? OR related_id=?)" : "";
  const keys=projectId ? Array(4).fill(projectId) : [];
  const rows=await all(db,relationOptions(scope)+" ORDER BY project_id,related_id,title LIMIT ? OFFSET ?",...keys,page.size+1,page.offset);
  const research=params.get("view")==="research";
  const result=pageRows(rows,page,r=>{
    const {sourceId,targetId,...relation}=rowData(r);
    const endpoints=[r.project_id,r.related_id];
    const directionKnown=sourceId!==targetId && endpoints.includes(sourceId) && endpoints.includes(targetId);
    return {...relation,from:r.project_id,to:r.related_id,...(research ? {directionKnown,...(directionKnown ? {sourceId,targetId} : {})} : {})};
  });
  return {...result,projects:await projectNames(db,result.items.flatMap(r=>[r.from,r.to]),research)};
}

async function ideaHistory(db, key, params) {
  const page=paging(params);
  const rows=await all(db,"SELECT at,data FROM idea_revisions WHERE idea_id=? ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",key,page.size+1,page.offset);
  if (page.page===1 && !rows.length) fail("아이디어를 찾을 수 없습니다.",404);
  return pageRows(rows,page,r=>({at:r.at,data:rowData(r)}));
}

export {ideaHistory, ideasPageData, relationOptions, relationsPageData};
