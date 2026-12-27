import {all, conditionSet, dayMs, json, pageRows, paging, rowData, searchIn, searchTerms} from "../database/query.js";
import {projectConditions, projectNames} from "./filters.js";
import {id, list, repo} from "../core/validation.js";
import {publicReportArgs, publicReportsCte, publicReportsSource, validReportRow} from "../reports/publication.js";
import {reportPreview} from "../reports/reports.js";
import {relationOptions} from "../research/research.js";
import {fail} from "../core/http.js";

const freshnessMs = 7200000;
const growthPeriods = new Map([[1,2],[7,12],[30,24]]);

const hasText = keys => keys.map(key => `coalesce(${json(key)},'') <> ''`).join(" OR ");

const projectPreview = ["id","repo","summary","category","language","stars","forks","score","firstPublicAt"];
const technicalFields = ["technicalValue","coreTechnologies","codeStructure","algorithms","modules","libraries","performance","security","scoreReason"];
const researchFields = ["applications","crossDomain","algorithmReuse","featureExpansion","optimization","serviceImprovement","productRedesign","koreanMarket"];

function growthProjection(metric) {
  const observed=`COALESCE(${json(metric+"At")},${json("metricsAt")})`;
  return `CASE WHEN ${json(metric)} IS NOT NULL AND ${observed}
      BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ',clock.at,'-2 hours') AND clock.at
    THEN (SELECT json_array(g.at,g.${metric}) FROM growth g
      WHERE g.project_id=p.id AND g.${metric} IS NOT NULL
        AND g.at >= strftime('%Y-%m-%dT%H:%M:%fZ',${observed},clock.age,clock.lag)
        AND g.at <= strftime('%Y-%m-%dT%H:%M:%fZ',${observed},clock.age)
      ORDER BY g.at DESC LIMIT 1) END AS ${metric}_base`;
}
function growthValue(p, row, metric) {
  const base=row[metric+"_base"];
  if (!base) return null;
  const [baselineAt,value]=JSON.parse(base);
  const observedAt=p[metric+"At"]??p.metricsAt;
  return {delta:p[metric]-value,baselineAt,observedAt,intervalMs:Date.parse(observedAt)-Date.parse(baselineAt),
    expiresAt:new Date(Date.parse(observedAt)+freshnessMs).toISOString()};
}
const velocitySql = `CASE WHEN ${json("firstPublicAt")}<=clock.at THEN
  ${json("stars")}/max(1,(julianday(clock.at)-julianday(${json("firstPublicAt")}))) END`;
function growthCte(filter, now, period, reportArgs=[]) {
  const params=[...reportArgs,now, `-${period} days`, `-${growthPeriods.get(period)} hours`,...filter.args];
  const query=`WITH ${filter.usesPublicReports ? publicReportsSource+", " : ""}clock(at,age,lag) AS (VALUES (?,?,?)), points AS MATERIALIZED (
    SELECT p.id,p.repo,p.data,p.updated_at,${velocitySql} AS velocity,
      ${growthProjection("stars")}, ${growthProjection("forks")}
    FROM projects p CROSS JOIN clock ${filter.where()}
  ), deltas AS (
    SELECT *, ${json("stars","points")}-json_extract(stars_base,'$[1]') AS starDelta,
      ${json("forks","points")}-json_extract(forks_base,'$[1]') AS forkDelta FROM points
  )`;
  return {params,query};
}
function previewProject(row, full=false, fields=projectPreview) {
  const p=rowData(row);
  const item=full?p:Object.fromEntries(fields.filter(key=>Object.hasOwn(p,key)).map(key=>[key,key==="summary"?p[key]?.slice(0,105):p[key]]));
  item.updatedAt=row.updated_at;
  if (Object.hasOwn(row,"velocity")) {
    item.velocity=row.velocity;
    item.growth={stars:growthValue(p,row,"stars"),forks:growthValue(p,row,"forks")};
  }
  return item;
}
async function projectsPage(db, params) {
  const page=paging(params), view=params.get("view"), ranking=view==="trending";
  const now=new Date().toISOString();
  const f=projectConditions(params,{includeText:view!=="archive"});
  const text=params.get("q")?.trim();
  if (view==="archive" && text) f.add(searchIn("p.repo"),searchTerms(text));
  const byRepo=params.get("repo");
  if (byRepo) f.add("p.id=(SELECT project_id FROM project_aliases WHERE repo=?)",repo(byRepo));
  const ids=params.getAll("id");
  if (ids.length) f.add("p.id IN (SELECT value FROM json_each(?))",JSON.stringify(list(ids,"프로젝트",50).map(x=>id(x,"프로젝트"))));
  const period=Number(params.get("days")??(ranking?1:7));
  if (view==="new") {
    const days=[1,3,7,14,30].includes(period)?period:7;
    f.add(`${json("firstPublicAt")} BETWEEN ? AND ?`,new Date(Date.parse(now)-days*dayMs).toISOString(),now);
  }
  if (view==="underrated" || view==="watchlist") f.add(`${json(view==="watchlist"?"watched":"underrated")}=1`);
  if (view==="technical") f.add("("+hasText(technicalFields)+")");
  if (view==="applications") f.add(`(${json("applicationScore")} IS NOT NULL OR ${hasText(researchFields)})`);
  if (view==="combinations") f.add(`(${hasText(["combinations"])} OR EXISTS (
    SELECT 1 FROM relations l WHERE l.project_id=p.id OR l.related_id=p.id))`);
  if (view==="monetization") f.add(`(${json("monetizationScore")} IS NOT NULL OR ${hasText(["monetization","marketDemand"])})`);
  const sorts={repo:"p.repo COLLATE NOCASE",updatedAt:"p.updated_at",public:json("firstPublicAt")};
  for (const key of ["category","language","stars","forks","score"]) sorts[key]=json(key);
  if (ranking) Object.assign(sorts,{starDelta:"p.starDelta",forkDelta:"p.forkDelta",velocity:"p.velocity"});
  const fallback=ranking?"starDelta":view==="new"?"public":"updatedAt";
  const field=params.get("sort"), sort=Object.hasOwn(sorts,field)?sorts[field]:sorts[fallback];
  const direction=params.get("dir")==="asc"?"ASC":"DESC";
  const order=`ORDER BY sort_value IS NULL,sort_value COLLATE ${field==="repo"?"NOCASE":"BINARY"} ${direction},result.updated_at DESC,result.id ASC`;
  const reportArgs=f.usesPublicReports ? await publicReportArgs(db) : [];
  const g=ranking?growthCte(f,now,growthPeriods.has(period)?period:1,reportArgs):null;
  const candidates=g?"FROM deltas p WHERE starDelta IS NOT NULL OR forkDelta IS NOT NULL OR velocity IS NOT NULL":
    `FROM projects p ${f.where()}`;
  const full=params.get("full")==="1";
  const previewFields=params.get("priority")==="1" ? [...projectPreview,"scoreReason"] : projectPreview;
  const fields=full||ranking?"result.*":`result.updated_at,json_object(${previewFields.map(key=>`'${key}',${key==="summary"?"substr("+json(key,"result")+",1,105)":json(key,"result")}`).join(",")}) AS data`;
  if (g) {
    // Reuse the growth lookup for the page and total without repeating the period probes.
    const rows=await all(db,`${g.query}, eligible AS MATERIALIZED (SELECT p.*, ${sort} AS sort_value ${candidates}),
      paged AS (SELECT * FROM eligible result ${order} LIMIT ? OFFSET ?)
      SELECT result.*, total.total FROM (SELECT count(*) AS total FROM eligible) total
      LEFT JOIN paged result ON 1=1 ${order}`,...g.params,page.size+1,page.offset);
    return {...pageRows(rows[0].id===null?[]:rows,page,r=>previewProject(r,full)),total:rows[0].total};
  }
  const cte=f.usesPublicReports ? publicReportsCte+" " : "";
  const args=[...reportArgs,...f.args];
  const [rows,count]=await db.batch([
    db.prepare(`${cte}SELECT ${fields} FROM (SELECT p.id,p.data,p.updated_at,${sort} AS sort_value ${candidates}
      ORDER BY sort_value IS NULL,sort_value COLLATE ${field==="repo"?"NOCASE":"BINARY"} ${direction},p.updated_at DESC,p.id ASC LIMIT ? OFFSET ?) result ${order}`).bind(...args,page.size+1,page.offset),
    db.prepare(`${cte}SELECT count(*) AS total ${candidates}`).bind(...args),
  ]);
  return {...pageRows(rows.results,page,r=>previewProject(r,full,previewFields)),total:count.results[0].total};
}

function discoveryWindow(params) {
  const option=Number(params.get("days")), days=[1,7,30].includes(option)?option:7;
  const now=Date.now(), iso=new Date(now).toISOString();
  const startToday=Math.floor((now+9*3600000)/dayMs)*dayMs-9*3600000;
  const start=startToday-(days===1?0:days-1)*dayMs, unit=days===1?3*3600000:dayMs;
  const from=new Date(start).toISOString(), today=new Date(startToday).toISOString(), until=new Date(startToday+dayMs).toISOString();
  return {days,now,iso,start,unit,from,today,until};
}

function discoveryQuery(db, {from,unit,until}) {
  return db.prepare(`WITH bounds(start,unit,finish) AS (VALUES (?,?,?))
    SELECT CAST((unixepoch(${json("discoveredAt")})-unixepoch(bounds.start))/bounds.unit AS INTEGER) AS bucket,count(*) AS value
    FROM projects p CROSS JOIN bounds WHERE ${json("discoveredAt")}>=bounds.start AND ${json("discoveredAt")}<bounds.finish GROUP BY bucket`).bind(from,unit/1000,until);
}

function discoverySeries({days,now,start,unit}, rows) {
  const values=new Map(rows.map(({bucket,value})=>[bucket,value]));
  return Array.from({length:days===1?8:days},(_,i)=>({at:start+i*unit,value:start+i*unit>now?null:(values.get(i)??0)}));
}

const priorityRows = `SELECT id,repo,${json("score")} AS score FROM projects p WHERE ${json("priority")}=1 ORDER BY score DESC,p.id LIMIT 5`;

async function overviewData(db, params) {
  const window=discoveryWindow(params);
  const growth=growthCte(conditionSet(),window.iso,1);
  const reportArgs=await publicReportArgs(db);
  const [counts,bins,categories,reports,ideas,priority,trending,relations]=await db.batch([
    db.prepare(`${publicReportsCte} SELECT
      (SELECT count(*) FROM projects) AS projects,
      (SELECT count(*) FROM projects p WHERE ${json("discoveredAt")} BETWEEN ? AND ?) AS foundToday,
      (SELECT count(*) FROM public_reports) AS reports,
      (SELECT count(*) FROM ideas) AS ideas`).bind(...reportArgs,window.today,window.iso),
    discoveryQuery(db,window),
    db.prepare(`SELECT nullif(trim(${json("category")}), '') AS category,count(*) AS count
      FROM projects p GROUP BY category ORDER BY count DESC,category LIMIT 8`),
    db.prepare(`${publicReportsCte}
      SELECT r.id,r.published_at AS publishedAt,${json("type","r")} AS type,${json("title","r")} AS title,
        substr(${json("summary","r")},1,160) AS summary
      FROM public_reports r ORDER BY r.published_at DESC,r.id LIMIT 4`).bind(...reportArgs),
    db.prepare(`SELECT id,${json("title","i")} AS title,${json("type","i")} AS type,${json("status","i")} AS status
      FROM ideas i ORDER BY i.updated_at DESC,id LIMIT 4`),
    db.prepare(priorityRows),
    db.prepare(`${growth.query} SELECT id,repo,starDelta,forkDelta FROM deltas
      WHERE starDelta>0 OR forkDelta>0 ORDER BY coalesce(starDelta,0) DESC,updated_at DESC,id LIMIT 5`).bind(...growth.params),
    db.prepare(`SELECT l.project_id AS a,l.related_id AS b,p.repo AS aRepo,q.repo AS bRepo,${json("title","l")} AS title
      FROM relations l JOIN projects p ON p.id=l.project_id JOIN projects q ON q.id=l.related_id
      ORDER BY l.project_id,l.related_id LIMIT 4`),
  ]);
  return {counts:counts.results[0],days:window.days,discovery:discoverySeries(window,bins.results),
    categories:categories.results,reports:reports.results,ideas:ideas.results,priority:priority.results,
    trending:trending.results,relations:relations.results};
}

async function dashboardData(db, params) {
  const window=discoveryWindow(params);
  const {iso,today,until}=window;
  const g=growthCte(conditionSet(),iso,1);
  const [counts,bins,reports,priority,growth]=await db.batch([
    db.prepare(`WITH bounds(today,until) AS (VALUES (?,?)) SELECT count(*) AS projects,
      count(CASE WHEN ${json("discoveredAt")}>=bounds.today AND ${json("discoveredAt")}<bounds.until THEN 1 END) AS foundToday,
      count(CASE WHEN ${json("priority")}=1 THEN 1 END) AS priority,
      (SELECT count(*) FROM ideas WHERE json_extract(data,'$.createdAt')>=bounds.today AND json_extract(data,'$.createdAt')<bounds.until AND json_extract(data,'$.type')='application') AS applications,
      (SELECT count(*) FROM ideas WHERE json_extract(data,'$.createdAt')>=bounds.today AND json_extract(data,'$.createdAt')<bounds.until AND json_extract(data,'$.type')='monetization') AS monetization,
      (SELECT max(at) FROM writes) AS updatedAt FROM projects p CROSS JOIN bounds`).bind(today,until),
    discoveryQuery(db,window),
    db.prepare(`SELECT json_object('id',r.id,'title',${json("title","r")},'type',${json("type","r")}) AS data FROM reports r WHERE ${validReportRow} ORDER BY r.published_at DESC,r.id LIMIT 6`),
    db.prepare(priorityRows),
    db.prepare(`${g.query}, sample AS MATERIALIZED (
      SELECT * FROM deltas WHERE starDelta>0 OR forkDelta>0 ORDER BY coalesce(starDelta,0) DESC,updated_at DESC,id LIMIT 5
    ) SELECT count(CASE WHEN starDelta>0 OR forkDelta>0 THEN 1 END) AS increasing,
      count(CASE WHEN starDelta IS NULL AND forkDelta IS NULL THEN 1 END) AS insufficient,
      (SELECT json_group_array(json_object('data',data,'stars_base',stars_base,'forks_base',forks_base,
        'updated_at',updated_at,'velocity',velocity)) FROM sample) AS samples
      FROM deltas`).bind(...g.params),
  ]);
  const {samples,...growthCounts}=growth.results[0];
  return {...counts.results[0],...growthCounts,discovery:discoverySeries(window,bins.results),reports:reports.results.map(rowData),
    priorityProjects:priority.results,increasingProjects:JSON.parse(samples).map(r=>previewProject(r))};
}

function withoutWatch(project) {
  const {watched,...publicProject} = project;
  return publicProject;
}

async function projectDetail(db, projectId, params, isOwner) {
  const sections = {
    growth: "SELECT at,stars,forks FROM growth WHERE project_id=? ORDER BY at DESC",
    history: "SELECT at,data FROM project_revisions WHERE project_id=? ORDER BY at DESC,id DESC",
    evaluations: "SELECT at,data FROM evaluations WHERE project_id=? ORDER BY at DESC,id DESC",
    reports: `${publicReportsCte} SELECT ${reportPreview} FROM public_reports r JOIN report_projects l ON r.id=l.report_id WHERE l.project_id=? ORDER BY r.published_at DESC,r.id`,
    relationHistory: "SELECT at,project_id,related_id,data FROM relation_revisions WHERE (project_id=? OR related_id=?) ORDER BY at DESC,id DESC",
  };
  const keys=Object.keys(sections).filter(key=>isOwner || (key!=="history" && key!=="relationHistory"));
  const relationPage=paging(params,"optionsPage",20);
  const pages=Object.fromEntries(keys.map(key=>[key,paging(params,key+"Page",20)]));
  const reportArgs=await publicReportArgs(db);
  const [p,relations,...results]=await db.batch([
    db.prepare("SELECT data,updated_at FROM projects WHERE id=?").bind(projectId),
    db.prepare(relationOptions("WHERE (project_id=? OR related_id=?)")+" ORDER BY project_id,related_id,title LIMIT ? OFFSET ?").bind(projectId,projectId,projectId,projectId,relationPage.size+1,relationPage.offset),
    ...keys.map(key=>db.prepare(sections[key]+" LIMIT ? OFFSET ?").bind(
      ...(key==="reports"?reportArgs:[]),projectId,...(key==="relationHistory"?[projectId]:[]),pages[key].size+1,pages[key].offset)),
  ]);
  const project=p.results[0];
  if (!project) fail("프로젝트를 찾을 수 없습니다.",404);
  const history = r => ({at:r.at,data:rowData(r)});
  const mappers={growth:r=>r,history,evaluations:history,reports:rowData,
    relationHistory:r=>({...history(r),from:r.project_id,to:r.related_id})};
  const record = rowData(project);
  const result={project:{...(isOwner ? record : withoutWatch(record)),updatedAt:project.updated_at},pages:{},history:[],relationHistory:[]};
  keys.forEach((key,i)=>{
    const page=pageRows(results[i].results,pages[key],mappers[key]);
    result[key]=key==="growth"?page.items.reverse():page.items;
    result.pages[key]={page:page.page,hasNext:page.hasNext};
  });
  const last=isOwner ? results[keys.indexOf("history")].results[pages.history.size] : null;
  result.previousRevision=last?rowData(last):null;
  const options=pageRows(relations.results,relationPage,r=>({...rowData(r),from:r.project_id,to:r.related_id}));
  result.relations=options.items;
  result.pages.options={page:options.page,hasNext:options.hasNext};
  result.projects=await projectNames(db,result.relations.flatMap(r=>[r.from,r.to]));
  return result;
}

export {dashboardData, overviewData, projectDetail, projectsPage, withoutWatch};
