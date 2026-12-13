const dayMs = 86400000;
const freshnessMs = 7200000;
const growthPeriods = new Map([[1,2],[7,12],[30,24]]);
const json = (key, alias="p") => `json_extract(${alias}.data,'$.${key}')`;
const hasText = keys => keys.map(key => `coalesce(${json(key)},'') <> ''`).join(" OR ");
const reportPreview = "json_remove(r.data,'$.body','$.sources') AS data";
const projectPreview = ["id","repo","summary","category","language","stars","forks","score","firstPublicAt"];
const technicalFields = ["technicalValue","coreTechnologies","codeStructure","algorithms","modules","libraries","performance","security","scoreReason"];
const researchFields = ["applications","crossDomain","algorithmReuse","featureExpansion","optimization","serviceImprovement","productRedesign","koreanMarket"];
const projectTextFields = ["category","language","license","difficulty","verification"];
const numericFilters = {
  minStars:["stars",">="],maxStars:["stars","<="],minForks:["forks",">="],maxForks:["forks","<="],
  score:["score",">="],applicationScore:["applicationScore",">="],monetizationScore:["monetizationScore",">="],
};

function paging(params, key="page", defaultSize=25, maxSize=50) {
  const read = (key, fallback, max) => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > max) fail("페이지 지정이 올바르지 않습니다.");
    return Number(raw);
  };
  const size = read("limit",defaultSize,maxSize), page = read(key,1,100000);
  return {page,size,offset:(page-1)*size};
}
function pageRows(rows, page, map=rowData) {
  return {items:rows.slice(0,page.size).map(map),page:page.page,size:page.size,hasNext:rows.length>page.size};
}
function archiveToken(value) {
  return btoa(JSON.stringify(value)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
function readArchiveToken(raw) {
  try {
    if (!/^[\w-]{1,1400}$/.test(raw)) throw Error();
    return JSON.parse(atob(raw.replaceAll("-","+").replaceAll("_","/")));
  } catch { fail("보관함 페이지 정보가 올바르지 않습니다."); }
}
async function archiveWindow(db, params, reports, reportArgs=[]) {
  const kind=reports?"reports":"ideas";
  const raw=params.get("snapshot");
  // Pin by insertion order so reports published with an earlier date stay outside this search.
  // The token holds a public ID, never the internal SQLite row number.
  const state=raw ? readArchiveToken(raw) : {
    at:new Date().toISOString(),
    anchor:(await all(db,reports
      ? `${publicReportsCte} SELECT r.id FROM public_reports r JOIN reports live ON live.id=r.id ORDER BY live.rowid DESC LIMIT 1`
      : "SELECT id FROM ideas ORDER BY rowid DESC LIMIT 1",...reportArgs))[0]?.id??"",
  };
  if (raw && state?.kind!==kind) fail("보관함 페이지 정보가 올바르지 않습니다.");
  const {anchor,at,revision}=state;
  if (anchor!=="") id(anchor,"보관함");
  if (raw && !reports && !/^[a-f0-9]{64}$/.test(revision??"")) fail("보관함 페이지 정보가 올바르지 않습니다.");
  const since=date(at,"보관함 검색 시각");
  const cursor=params.get("cursor");
  const after=cursor ? readArchiveToken(cursor) : null;
  if (cursor) {
    if (!raw || !after || after.kind!==kind) fail("보관함 페이지 정보가 올바르지 않습니다.");
    after.at=date(after.at,"페이지 정렬 시각");
    id(after.id,"페이지 자료");
  }
  return {anchor,at:since,revision,raw,after,kind};
}
async function archiveRows(db,{page,window,cte="",columns,base,args,alias,orderAt,map=rowData,reportArgs=[]}) {
  const {after,anchor,kind}=window;
  const where=`${base ? " AND" : " WHERE"} ${kind==="reports"
    ? "EXISTS (SELECT 1 FROM reports live WHERE live.id=r.id AND live.rowid <= (SELECT pinned.rowid FROM reports pinned JOIN public_reports visible ON visible.id=pinned.id WHERE pinned.id=?))"
    : "i.rowid <= (SELECT rowid FROM ideas WHERE id=?)"}`;
  const from=`FROM ${kind==="reports"?"public_reports r":"ideas i"} ${base}${where}`;
  const whereAfter=after ? ` AND (${orderAt} < ? OR (${orderAt} = ? AND ${alias}.id > ?))` : "";
  const filter=[...reportArgs,...args,anchor];
  const statements=[
    db.prepare(`${cte} SELECT ${columns},${orderAt} AS cursor_at,${alias}.id AS cursor_id ${from}${whereAfter}
      ORDER BY ${orderAt} DESC,${alias}.id ASC LIMIT ?`).bind(...filter,...(after?[after.at,after.at,after.id]:[]),page.size+1),
    db.prepare(`${cte} SELECT count(*) AS total ${from}`).bind(...filter),
  ];
  // New ideas are excluded by the anchor. Edits to existing ideas can change the ordering or filters.
  if (kind==="ideas") statements.push(db.prepare(`SELECT h.id,h.at FROM idea_revisions h
    JOIN ideas i ON i.id=h.idea_id WHERE i.rowid <= (SELECT rowid FROM ideas WHERE id=?)
    ORDER BY h.rowid DESC LIMIT 1`).bind(anchor));
  const [rows,count,history]=await db.batch(statements);
  const revision=history ? await hash([anchor,history.results[0]??null]) : undefined;
  if (window.raw && revision!==window.revision) return {stale:true};
  // A previously public anchor can be withdrawn by the integrity check.
  if (after && !count.results[0].total) return {stale:true};
  const result=pageRows(rows.results,page,map);
  const last=rows.results[page.size-1];
  return {...result,total:count.results[0].total,snapshot:window.raw??archiveToken({kind,anchor,at:window.at,revision}),
    nextCursor:result.hasNext?archiveToken({kind,at:last.cursor_at,id:last.cursor_id}):null};
}
function conditionSet() {
  const clauses=[], args=[];
  return {
    args, add(sql,...values) { clauses.push(sql); args.push(...values); },
    where() { return clauses.length ? "WHERE "+clauses.join(" AND ") : ""; },
  };
}
function localDateConditions(filter, params, key, column) {
  for (const [suffix,operator] of [["From",">="],["To","<"]]) {
    const raw=params.get(key+suffix);
    if (!raw) continue;
    if (!/^\d{4}-\d\d-\d\d$/.test(raw)) fail("검색 날짜가 올바르지 않습니다.");
    const start=date(raw+"T00:00:00+09:00","검색");
    const cutoff=suffix==="To" ? new Date(Date.parse(start)+dayMs).toISOString() : start;
    filter.add(`${column} ${operator} ?`,cutoff);
  }
}
function searchIn(expression) {
  return `NOT EXISTS (SELECT 1 FROM json_each(?) term
    WHERE instr(lower(coalesce(${expression},'')), lower(term.value)) = 0)`;
}
const searchTerms = value => JSON.stringify(value.trim().split(/\s+/u));
const projectWords = "(SELECT group_concat(value,' ') FROM json_each(p.data) WHERE type='text')";
function projectConditions(params,{includeText=true, includeReportDates=true}={}) {
  const f=conditionSet();
  const text=params.get("q")?.trim();
  if (includeText && text) f.add(searchIn(projectWords),searchTerms(text));
  for (const key of [...projectTextFields,"feature"]) {
    const value=params.get(key)?.trim();
    if (value) f.add(searchIn(json(key==="feature"?"summary":key)),searchTerms(value));
  }
  for (const [key,[column,op]] of Object.entries(numericFilters)) {
    const value=params.get(key);
    if (!value) continue;
    if (!Number.isFinite(Number(value))) fail("검색 수치가 올바르지 않습니다.");
    f.add(`${json(column)} ${op} ?`,Number(value));
  }
  localDateConditions(f,params,"public",json("firstPublicAt"));
  localDateConditions(f,params,"found",json("discoveredAt"));
  if (params.get("priority")==="1") f.add(`${json("priority")}=1`);
  const watch=params.get("watch");
  if (watch) f.add("coalesce(json_extract(p.data,'$.watched'),0)=?",watch==="yes"?1:0);
  if (includeReportDates && (params.get("reportFrom") || params.get("reportTo"))) {
    const dates=conditionSet();
    localDateConditions(dates,params,"report","r.published_at");
    f.add(`EXISTS (SELECT 1 FROM reports r ${dates.where()} AND (
      EXISTS (SELECT 1 FROM report_projects l WHERE l.report_id=r.id AND l.project_id=p.id)
      OR EXISTS (SELECT 1 FROM json_each(r.data,'$.projects') n WHERE n.value=p.repo COLLATE NOCASE)))`,...dates.args);
  }
  return f;
}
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
function growthCte(filter, now, period) {
  const params=[now, `-${period} days`, `-${growthPeriods.get(period)} hours`,...filter.args];
  const query=`WITH clock(at,age,lag) AS (VALUES (?,?,?)), points AS MATERIALIZED (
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
  const item=full?p:Object.fromEntries(fields.filter(key=>own(p,key)).map(key=>[key,key==="summary"?p[key]?.slice(0,105):p[key]]));
  item.updatedAt=row.updated_at;
  if (own(row,"velocity")) {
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
  const field=params.get("sort"), sort=own(sorts,field)?sorts[field]:sorts[fallback];
  const direction=params.get("dir")==="asc"?"ASC":"DESC";
  const order=`ORDER BY sort_value IS NULL,sort_value COLLATE ${field==="repo"?"NOCASE":"BINARY"} ${direction},result.updated_at DESC,result.id ASC`;
  const g=ranking?growthCte(f,now,growthPeriods.has(period)?period:1):null;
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
  const [rows,count]=await db.batch([
    db.prepare(`SELECT ${fields} FROM (SELECT p.id,p.data,p.updated_at,${sort} AS sort_value ${candidates}
      ORDER BY sort_value IS NULL,sort_value COLLATE ${field==="repo"?"NOCASE":"BINARY"} ${direction},p.updated_at DESC,p.id ASC LIMIT ? OFFSET ?) result ${order}`).bind(...f.args,page.size+1,page.offset),
    db.prepare(`SELECT count(*) AS total ${candidates}`).bind(...f.args),
  ]);
  return {...pageRows(rows.results,page,r=>previewProject(r,full,previewFields)),total:count.results[0].total};
}
function linkedSearch(filter, text, fields, linked, projectFilter, linkedFields) {
  const criteria=projectFilter.where().replace(/^WHERE /," AND ");
  if (criteria) filter.add(`EXISTS (SELECT 1 ${linked}${criteria})`,...projectFilter.args);
  if (text) {
    const terms=searchTerms(text);
    filter.add(`(${searchIn(fields)} OR EXISTS (SELECT 1 ${linked}${criteria} AND ${searchIn(linkedFields)}))`,
      terms,...projectFilter.args,terms);
  }
}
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
function workspacePeriod(f, params, column, asOf) {
  const raw=params.get("period");
  if (!raw) return;
  const days=Number(raw);
  if (!["7","30","90"].includes(raw)) fail("보관함 기간이 올바르지 않습니다.");
  f.add(`${column} >= ?`,new Date(Date.parse(asOf)-days*dayMs).toISOString());
}
async function reportsPageData(db, params) {
  const page=paging(params), f=reportsFilter(params);
  const archive=params.get("view")==="archive";
  const includeLinks=archive || params.get("view")==="workspace";
  const reportArgs=await publicReportArgs(db);
  const window=archive ? await archiveWindow(db,params,true,reportArgs) : null;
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
    base:f.where(),args:f.args,alias:"r",orderAt:"r.published_at",map,reportArgs});
  return pageRows(await all(db,list,...args,page.size+1,page.offset),page,map);
}
async function ideasPageData(db, params) {
  const page=paging(params,"ideaPage"), f=conditionSet();
  const archive=params.get("view")==="archive";
  const window=archive ? await archiveWindow(db,params,false) : null;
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
  linkedSearch(f,text,fields,linked,projectConditions(params,{includeText:false}),"p.repo");
  const base=`FROM ideas i ${f.where()}`;
  const list=`SELECT i.data ${base} ORDER BY i.updated_at DESC,i.id LIMIT ? OFFSET ?`;
  const args=[...f.args,page.size+1,page.offset];
  const result=archive ? await archiveRows(db,{page,window,columns:"i.data",base:f.where(),args:f.args,alias:"i",orderAt:"i.updated_at"})
    : pageRows(await all(db,list,...args),page);
  if (result.stale) return result;
  return {...result,projects:await projectNames(db,result.items.flatMap(i=>i.projectIds))};
}
async function projectNames(db, ids, research=false) {
  if (!ids.length) return [];
  const fields=["coreTechnologies","algorithms","modules","applications","developmentPlan","verification"];
  const extra=research ? "," + fields.map(key=>`substr(${json(key)},1,440) AS ${key}`).join(",") : "";
  return all(db,`SELECT id,repo${extra} FROM projects p WHERE id IN (SELECT value FROM json_each(?))`,JSON.stringify([...new Set(ids)]));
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
async function relationsPageData(db, params) {
  const page=paging(params,"relationPage");
  const rows=await all(db,relationOptions()+" ORDER BY project_id,related_id,title LIMIT ? OFFSET ?",page.size+1,page.offset);
  const research=params.get("view")==="research";
  const result=pageRows(rows,page,r=>{
    const {sourceId,targetId,...relation}=rowData(r);
    const endpoints=[r.project_id,r.related_id];
    const directionKnown=sourceId!==targetId && endpoints.includes(sourceId) && endpoints.includes(targetId);
    return {...relation,from:r.project_id,to:r.related_id,...(research ? {directionKnown,...(directionKnown ? {sourceId,targetId} : {})} : {})};
  });
  return {...result,projects:await projectNames(db,result.items.flatMap(r=>[r.from,r.to]),research)};
}
async function operationsData(db, params) {
  const page=paging(params), issues=paging(params,"issuePage");
  const [overview,success,runs,incidents]=await Promise.all([
    summary(db),
    all(db,"SELECT data FROM runs WHERE json_extract(data,'$.status')='success' ORDER BY at DESC,id DESC LIMIT 1"),
    all(db,"SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",page.size+1,page.offset),
    all(db,`SELECT data FROM runs WHERE json_extract(data,'$.status') IN ('error','missed','paused','resumed')
      ORDER BY at DESC,id DESC LIMIT ? OFFSET ?`,issues.size+1,issues.offset),
  ]);
  return {...overview,lastSuccess:success[0]?rowData(success[0]):null,runs:pageRows(runs,page),issues:pageRows(incidents,issues)};
}
async function dashboardData(db, params) {
  const option=Number(params.get("days")), days=[1,7,30].includes(option)?option:7;
  const now=Date.now(), iso=new Date(now).toISOString();
  const startToday=Math.floor((now+9*3600000)/dayMs)*dayMs-9*3600000;
  const start=startToday-(days===1?0:days-1)*dayMs, unit=days===1?3*3600000:dayMs;
  const from=new Date(start).toISOString(), today=new Date(startToday).toISOString(), until=new Date(startToday+dayMs).toISOString();
  const g=growthCte(conditionSet(),iso,1);
  const [counts,bins,reports,priority,growth]=await db.batch([
    db.prepare(`WITH bounds(today,until) AS (VALUES (?,?)) SELECT count(*) AS projects,
      count(CASE WHEN ${json("discoveredAt")}>=bounds.today AND ${json("discoveredAt")}<bounds.until THEN 1 END) AS foundToday,
      count(CASE WHEN ${json("priority")}=1 THEN 1 END) AS priority,
      (SELECT count(*) FROM ideas WHERE json_extract(data,'$.createdAt')>=bounds.today AND json_extract(data,'$.createdAt')<bounds.until AND json_extract(data,'$.type')='application') AS applications,
      (SELECT count(*) FROM ideas WHERE json_extract(data,'$.createdAt')>=bounds.today AND json_extract(data,'$.createdAt')<bounds.until AND json_extract(data,'$.type')='monetization') AS monetization,
      (SELECT max(at) FROM writes) AS updatedAt FROM projects p CROSS JOIN bounds`).bind(today,until),
    db.prepare(`WITH bounds(start,unit,finish) AS (VALUES (?,?,?))
      SELECT CAST((unixepoch(${json("discoveredAt")})-unixepoch(bounds.start))/bounds.unit AS INTEGER) AS bucket,count(*) AS value
      FROM projects p CROSS JOIN bounds WHERE ${json("discoveredAt")}>=bounds.start AND ${json("discoveredAt")}<bounds.finish GROUP BY bucket`).bind(from,unit/1000,until),
    db.prepare(`SELECT json_object('id',r.id,'title',${json("title","r")},'type',${json("type","r")}) AS data FROM reports r ORDER BY r.published_at DESC,r.id LIMIT 6`),
    db.prepare(`SELECT id,repo,${json("score")} AS score FROM projects p WHERE ${json("priority")}=1 ORDER BY score DESC,p.id LIMIT 5`),
    db.prepare(`${g.query}, sample AS MATERIALIZED (
      SELECT * FROM deltas WHERE starDelta>0 OR forkDelta>0 ORDER BY coalesce(starDelta,0) DESC,updated_at DESC,id LIMIT 5
    ) SELECT count(CASE WHEN starDelta>0 OR forkDelta>0 THEN 1 END) AS increasing,
      count(CASE WHEN starDelta IS NULL AND forkDelta IS NULL THEN 1 END) AS insufficient,
      (SELECT json_group_array(json_object('data',data,'stars_base',stars_base,'forks_base',forks_base,
        'updated_at',updated_at,'velocity',velocity)) FROM sample) AS samples
      FROM deltas`).bind(...g.params),
  ]);
  const values=new Map(bins.results.map(({bucket,value})=>[bucket,value]));
  const discovery=Array.from({length:days===1?8:days},(_,i)=>({at:start+i*unit,value:start+i*unit>now?null:(values.get(i)??0)}));
  const {samples,...growthCounts}=growth.results[0];
  return {...counts.results[0],...growthCounts,discovery,reports:reports.results.map(rowData),
    priorityProjects:priority.results,increasingProjects:JSON.parse(samples).map(r=>previewProject(r))};
}
