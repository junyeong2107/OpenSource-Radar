const reportTypes = ["daily", "weekly", "monthly", "urgent", "deep"];
const ideaTypes = ["application", "combination", "monetization", "development"];
const ideaStatuses = ["pending", "review", "candidate", "building", "hold", "excluded"];
const runStatuses = ["success", "error", "missed", "paused", "resumed", "waiting"];
const projectText = ["category", "summary", "language", "license", "verification", "difficulty",
  "technicalValue", "coreTechnologies", "codeStructure", "algorithms", "modules", "libraries",
  "performance", "security", "applications", "combinations", "monetization", "competition",
  "developmentPlan", "scoreReason", "marketDemand", "differentiation", "developmentCost",
  "operatingCost", "revenueModel", "soloFit", "businessRisk", "crossDomain",
  "algorithmReuse", "featureExpansion", "optimization", "serviceImprovement", "productRedesign", "koreanMarket"];
const tables = {
  projects: ["id", "github_id", "repo", "updated_at", "data"],
  project_aliases: ["repo", "project_id"],
  project_revisions: ["id", "project_id", "at", "data"],
  growth: ["project_id", "at", "stars", "forks"],
  evaluations: ["id", "project_id", "at", "data"],
  reports: ["id", "published_at", "data"],
  report_projects: ["report_id", "project_id"],
  ideas: ["id", "updated_at", "data"],
  idea_revisions: ["id", "idea_id", "at", "data"],
  relations: ["project_id", "related_id", "data"],
  relation_revisions: ["id", "project_id", "related_id", "at", "data"],
  runs: ["id", "at", "data"],
  writes: ["id", "hash", "at"],
};
const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
};
const respond = (data, status = 200) => Response.json(data, {status, headers});
const fail = (message, status = 400) => { throw new HttpError(message, status); };
class HttpError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
const own = (o, k) => Object.hasOwn(o, k);
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const rowData = (r) => JSON.parse(r.data);
const stable = (v) => Array.isArray(v) ? v.map(stable) : object(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
const encode = (v) => JSON.stringify(stable(v));
const same = (a,b) => encode(a) === encode(b);
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/;
const repoPattern = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/;
function str(v, key, max = 6000) {
  if (typeof v !== "string" || v.length > max) fail(key + " 입력이 올바르지 않습니다.");
  return v.trim();
}
function required(v, key, max) {
  const s = str(v, key, max);
  if (!s) fail(key + " 값을 입력해 주세요.");
  return s;
}
function id(v, key) {
  if (typeof v !== "string" || !idPattern.test(v)) fail(key + " 식별자가 올바르지 않습니다.");
  return v;
}
function repo(v) {
  if (typeof v !== "string" || !repoPattern.test(v) || [".",".."].includes(v.split("/")[1])) fail("GitHub 저장소를 소유자/저장소 형식으로 입력해 주세요.");
  return v;
}
function choice(v, options, key) {
  if (!options.includes(v)) fail(key + " 값이 올바르지 않습니다.");
  return v;
}
function date(v, key) {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v) || !Number.isFinite(Date.parse(v))) fail(key + "에 시간대가 포함된 날짜를 입력해 주세요.");
  const [year, month, day] = v.slice(0,10).split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year,month,0)).getUTCDate()) fail(key + " 날짜가 올바르지 않습니다.");
  return new Date(v).toISOString();
}
function number(v, key, max, integer = true) {
  if (v === null) return v;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max || (integer && !Number.isInteger(v))) fail(key + " 수치가 올바르지 않습니다.");
  return v;
}
function list(v, key, max = 25) {
  if (!Array.isArray(v) || v.length > max) fail(key + " 항목은 최대 " + max + "개입니다.");
  return v;
}
function record(v, key) {
  if (!object(v)) fail(key + " 형식이 올바르지 않습니다.");
  return v;
}
function sources(v) {
  return list(v,"출처").map(s => {
    record(s,"출처");
    let u;
    try { u = new URL(s.url); } catch { fail("출처 URL이 올바르지 않습니다."); }
    if (!["https:","http:"].includes(u.protocol) || u.username || u.password || u.href.length > 2000) fail("출처 URL이 올바르지 않습니다.");
    return {url:u.href, label:s.label ? str(s.label,"출처 이름",300) : u.hostname};
  });
}
const evaluationWeights = {
  technical:15, growth:15, application:15, monetization:20,
  soloFit:15, differentiation:10, licenseMaintenance:10,
};
function structuredEvaluation(input) {
  const value=record(input,"항목별 평가");
  if (Object.keys(value).some(key=>!own(evaluationWeights,key))) fail("지원하지 않는 평가 항목입니다.");
  const items=Object.fromEntries(Object.entries(evaluationWeights).map(([key,max])=>{
    const item=own(value,key)?record(value[key],"평가 항목"):null;
    const status=item?choice(item.status,["verified","estimated","unverified"],"평가 검증 상태"):"unverified";
    const score=item?.score==null?null:number(item.score,"항목 점수",max);
    if ((status==="unverified") !== (score===null)) fail("점수와 평가 검증 상태가 일치하지 않습니다.");
    const reason=status==="unverified"?str(item?.reason??"","평가 근거"):required(item.reason,"평가 근거",6000);
    return [key,{status,score,reason}];
  }));
  const values=Object.values(items);
  const total=values.every(item=>item.status==="verified")?values.reduce((sum,item)=>sum+item.score,0):null;
  const grade=total===null?null:total>=90?"S":total>=80?"A":total>=70?"B":total>=60?"C":"D";
  return {items,total,grade};
}
function projectPatch(v) {
  record(v,"프로젝트");
  const n = {repo:repo(v.repo)};
  if (own(v,"projectId")) n.projectId = id(v.projectId,"프로젝트");
  if (own(v,"githubId")) {
    if (typeof v.githubId !== "string" || !/^[1-9]\d{0,19}$/.test(v.githubId)) fail("GitHub 저장소 ID는 숫자 문자열입니다.");
    n.githubId = v.githubId;
  }
  for (const key of projectText) if (own(v,key)) n[key] = str(v[key],key);
  for (const key of ["firstPublicAt","discoveredAt","observedAt"]) if (own(v,key)) n[key] = v[key] === null ? null : date(v[key],key);
  for (const key of ["stars","forks"]) if (own(v,key)) n[key] = number(v[key],key,Number.MAX_SAFE_INTEGER);
  for (const key of ["score","applicationScore","monetizationScore"]) if (own(v,key)) n[key] = number(v[key],key,100,false);
  if (own(v,"evaluationItems")) {
    n.evaluation=structuredEvaluation(v.evaluationItems);
    if (own(n,"score") && n.score!==n.evaluation.total) fail("항목별 평가 합계와 총점이 일치하지 않습니다.");
    n.score=n.evaluation.total;
  }
  for (const key of ["priority","underrated","watched"]) if (own(v,key)) {
    if (typeof v[key] !== "boolean") fail(key + " 값은 참 또는 거짓이어야 합니다.");
    n[key] = v[key];
  }
  if (own(v,"sources")) n.sources = sources(v.sources);
  return n;
}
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
    message:str(v.message ?? "","실행 내용"), dataStatus:str(v.dataStatus ?? "","데이터 갱신 상태",200),
    ...(v.trigger?{trigger:choice(v.trigger,["scheduled","manual","unknown"],"실행 유형")}:{}),
    ...(v.schedulerRunId?{schedulerRunId:id(v.schedulerRunId,"예약 실행")}:{}),
    ...Object.fromEntries(["scheduledFor","startedAt","completedAt"].filter(key=>v[key]).map(key=>[key,date(v[key],key)])),
    ...(own(v,"publication")?{publication:choice(v.publication,["posted","no_update","failed","unknown"],"게시 상태")}:{}),
    ...(own(v,"reportIds")?{reportIds:[...new Set(list(v.reportIds,"게시 보고서",10).map(x=>id(x,"게시 보고서")))]}:{}),
  };
}
async function hash(v) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(encode(v)));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,"0")).join("");
}
async function write(db, input) {
  record(input,"입력");
  if (input.schemaVersion !== 1) fail("schemaVersion은 1이어야 합니다.");
  const requestId = id(input.requestId,"요청");
  for (const key of Object.keys(input)) if (!["schemaVersion","requestId","projects","reports","ideas","relations","runs"].includes(key)) fail("지원하지 않는 입력 항목입니다. " + key);
  const projects=list(input.projects ?? [],"프로젝트",20).map(projectPatch);
  const reports=list(input.reports ?? [],"보고서",10);
  const ideas=list(input.ideas ?? [],"아이디어",25);
  const relations=list(input.relations ?? [],"결합 관계",25);
  const runs=list(input.runs ?? [],"실행 기록",25);
  const names=new Set(projects.map(p=>p.repo.toLowerCase()));
  for (const entry of [...reports,...ideas]) {
    record(entry,"등록 항목");
    if (own(entry,"projects")) for (const name of list(entry.projects,"관련 프로젝트",50)) names.add(repo(name).toLowerCase());
  }
  for (const entry of relations) {
    record(entry,"결합 관계");
    names.add(repo(entry.from).toLowerCase()); names.add(repo(entry.to).toLowerCase());
  }
  const digest = await hash(input);
  const now = new Date().toISOString();
  const prep = (sql,...v) => db.prepare(sql).bind(...v);
  const get = (sql,...v) => prep(sql,...v).first();
  for (let attempt = 0; attempt < 4; attempt++) {
    const [prev,state]=await db.batch([prep("SELECT hash FROM writes WHERE id=?",requestId),prep("SELECT version FROM radar_state WHERE id=1")]);
    const prior=prev.results[0];
    if (prior) {
      if (prior.hash !== digest) fail("같은 요청 ID에 다른 내용이 전달됐습니다.",409);
      return {requestId, repeated:true};
    }
    const {version}=state.results[0];
    const lookup = (sql,values) => prep(sql,JSON.stringify([...values]));
    const [aliases,identities,oldReports,oldIdeas,oldRuns]=await db.batch([
      lookup("SELECT a.repo AS alias,p.* FROM project_aliases a JOIN projects p ON p.id=a.project_id WHERE a.repo IN (SELECT value FROM json_each(?))",names),
      prep(`SELECT p.* FROM projects p WHERE p.github_id IN (SELECT value FROM json_each(?))
        OR p.id IN (SELECT value FROM json_each(?))`,
        JSON.stringify(projects.flatMap(p=>p.githubId?[p.githubId]:[])),JSON.stringify(projects.flatMap(p=>p.projectId?[p.projectId]:[]))),
      lookup("SELECT id,data FROM reports WHERE id IN (SELECT value FROM json_each(?))",reports.map(r=>r.id)),
      lookup("SELECT id,data FROM ideas WHERE id IN (SELECT value FROM json_each(?))",ideas.map(r=>r.id)),
      lookup("SELECT id,data FROM runs WHERE id IN (SELECT value FROM json_each(?))",runs.map(r=>r?.id)),
    ]);
    const indexed=(rows,key)=>new Map(rows.results.map(row=>[row[key],row]));
    const byAlias=new Map(aliases.results.map(row=>[row.alias.toLowerCase(),row]));
    const byGithub=indexed(identities,"github_id"), byId=indexed(identities,"id");
    const reportRows=indexed(oldReports,"id"),ideaRows=indexed(oldIdeas,"id"),runRows=indexed(oldRuns,"id");
    const statements = [prep("UPDATE radar_state SET version = CASE WHEN version = ? THEN version + 1 ELSE -1 END WHERE id = 1",version)];
    const queue = (sql,...v) => statements.push(prep(sql,...v));
    const inBatch = new Map(), used = new Set(), relatedKeys = new Set(), itemIds = new Set();
    const counts = {projects:0, newProjects:0, reports:0, ideas:0, relations:0, runs:0};
    const byRepo = name => inBatch.get(name.toLowerCase()) ?? byAlias.get(name.toLowerCase());
    const findProject = name => {
      const p = byRepo(repo(name));
      if (!p) fail("먼저 프로젝트를 등록해 주세요. " + name,422);
      return p.id;
    };
    const guardItem = (kind,key) => {
      const item = kind + ":" + key;
      if (itemIds.has(item)) fail("요청에 같은 항목이 두 번 들어 있습니다. " + key,409);
      itemIds.add(item);
    };
    for (const [i, normalized] of projects.entries()) {
      const patch={...normalized};
      const byName = byRepo(patch.repo);
      const byNumeric = patch.githubId ? byGithub.get(patch.githubId) : null;
      if (byName && byNumeric && byName.id !== byNumeric.id) fail("저장소 이름과 GitHub ID가 서로 다른 기존 프로젝트를 가리킵니다.",409);
      const byStableId = patch.projectId ? byId.get(patch.projectId) : null;
      if (patch.projectId && !byStableId) fail("수정할 프로젝트를 찾을 수 없습니다.",404);
      if (byStableId && [byName,byNumeric].some(row=>row&&row.id!==byStableId.id)) fail("다른 프로젝트에 이미 연결된 저장소입니다.",409);
      delete patch.projectId;
      const found = byStableId ?? byNumeric ?? byName;
      if (found?.github_id && patch.githubId && found.github_id !== patch.githubId) fail("등록된 GitHub ID와 일치하지 않습니다.",409);
      const old = found ? rowData(found) : null;
      const projectId = found?.id ?? crypto.randomUUID();
      const candidateGithub = patch.githubId ?? found?.github_id ?? null;
      const identity = candidateGithub ? "github:" + candidateGithub : "repo:" + patch.repo.toLowerCase();
      if (used.has(projectId) || used.has(identity)) fail("요청에 같은 프로젝트가 두 번 들어 있습니다.",409);
      used.add(projectId); used.add(identity);
      const observed = patch.observedAt ?? now;
      delete patch.observedAt;
      if (old && byName && !byStableId && patch.repo.toLowerCase() !== old.repo.toLowerCase()) patch.repo = old.repo;
      const merged = {...(old ?? {discoveredAt:now}), ...patch, id:projectId};
      if (old?.discoveredAt && (!patch.discoveredAt || old.discoveredAt < patch.discoveredAt)) merged.discoveredAt = old.discoveredAt;
      if (old?.firstPublicAt && patch.firstPublicAt === null) merged.firstPublicAt = old.firstPublicAt;
      if (old?.evaluation && !own(patch,"evaluation") && own(patch,"score") && patch.score!==old.evaluation.total) {
        fail("항목별 평가가 있는 프로젝트는 항목별 평가를 수정해 주세요.",409);
      }
      const hasGrowth = own(patch,"stars") || own(patch,"forks");
      for (const [metric, stamp] of [["stars","starsAt"],["forks","forksAt"]]) {
        if (!own(patch,metric)) continue;
        const oldStamp = old?.[stamp] ?? (old?.[metric] != null ? old?.metricsAt : null);
        if (oldStamp && observed < oldStamp) merged[metric] = old[metric];
        else merged[stamp] = observed;
      }
      if (hasGrowth && (!old?.metricsAt || observed >= old.metricsAt)) merged.metricsAt = observed;
      if (!old || !same(old,merged)) {
        const serialized = encode(merged);
        queue("INSERT INTO projects VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET github_id=excluded.github_id,repo=excluded.repo,updated_at=excluded.updated_at,data=excluded.data",projectId,candidateGithub,merged.repo,now,serialized);
        queue("INSERT INTO project_revisions VALUES (?,?,?,?)",requestId+":p:"+i,projectId,now,serialized);
        counts.projects++;
        if (!old) counts.newProjects++;
        const evalKeys = ["score","applicationScore","monetizationScore","difficulty","verification","scoreReason","evaluation"];
        const evaluation = Object.fromEntries(evalKeys.filter(k => own(merged,k)).map(k => [k,merged[k]]));
        if (Object.keys(evaluation).length && evalKeys.some(k => !same(old?.[k],merged[k]))) {
          queue("INSERT INTO evaluations VALUES (?,?,?,?)",requestId+":e:"+i,projectId,now,encode(evaluation));
        }
      }
      if (!byName) queue("INSERT INTO project_aliases VALUES (?,?)",patch.repo,projectId);
      inBatch.set(patch.repo.toLowerCase(), {id:projectId, github_id:candidateGithub, data:encode(merged)});
      if (hasGrowth) {
        const sample = await get("SELECT stars,forks FROM growth WHERE project_id=? AND at=?",projectId,observed);
        if (sample && ["stars","forks"].some(k => patch[k] != null && sample[k] !== null && sample[k] !== patch[k])) fail("같은 측정 시각에 다른 Star·Fork 값이 저장되어 있습니다.",409);
        queue("INSERT INTO growth VALUES (?,?,?,?) ON CONFLICT(project_id,at) DO UPDATE SET stars=coalesce(growth.stars,excluded.stars),forks=coalesce(growth.forks,excluded.forks)",projectId,observed,patch.stars ?? null,patch.forks ?? null);
      }
    }
    const reportTopics=new Set();
    for (const raw of reports) {
      const n = immutable(raw,"report",now);
      guardItem("report",n.id);
      const old = reportRows.get(n.id);
      if (old && !same(rowData(old),n)) fail("기존 보고서는 수정할 수 없습니다. 새 보고서 ID를 사용해 주세요.",409);
      if (old) continue;
      validatePublicReport(n);
      if (n.revisionOf && !n.logicalKey) fail("보고서 판본에는 동일 주제 키가 필요합니다.");
      if (n.logicalKey) {
        if (reportTopics.has(n.logicalKey)) fail("한 요청에서 같은 주제의 보고서는 한 판본만 등록할 수 있습니다.",409);
        reportTopics.add(n.logicalKey);
        const priorReport=await get("SELECT id FROM reports WHERE json_extract(data,'$.logicalKey')=? ORDER BY published_at DESC,id DESC LIMIT 1",n.logicalKey);
        if ((priorReport?.id??null)!==(n.revisionOf??null)) fail("같은 주제의 최신 보고서 판본을 지정해 주세요.",409);
        if (priorReport) {
          const original=await get("SELECT data FROM reports WHERE id=?",priorReport.id);
          if (n.publishedAt<=rowData(original).publishedAt) fail("새 보고서 판본 시각은 이전 판본 이후여야 합니다.",409);
        }
      }
      queue("INSERT INTO reports VALUES (?,?,?)",n.id,n.publishedAt,encode(n)); counts.reports++;
      for (const projectId of new Set(n.projects.map(findProject))) {
        queue("INSERT INTO report_projects VALUES (?,?)",n.id,projectId);
      }
    }
    const ideaTopics=new Set();
    for (const [i, raw] of ideas.entries()) {
      const n = {...record(raw,"아이디어")}; id(n.id,"아이디어"); guardItem("idea",n.id);
      const oldRow = ideaRows.get(n.id);
      const old = oldRow ? rowData(oldRow) : null;
      const logicalKey=n.logicalKey?id(n.logicalKey,"아이디어 동일 주제"):old?.logicalKey;
      if (old?.logicalKey && logicalKey!==old.logicalKey) fail("아이디어 동일 주제 키는 변경할 수 없습니다.",409);
      if (logicalKey) {
        if (ideaTopics.has(logicalKey)) fail("같은 주제의 아이디어가 중복됐습니다.",409);
        ideaTopics.add(logicalKey);
        const existing=await get("SELECT id FROM ideas WHERE json_extract(data,'$.logicalKey')=? LIMIT 1",logicalKey);
        if (existing && existing.id!==n.id) fail("기존 아이디어 ID로 판본을 저장해 주세요. "+existing.id,409);
      }
      const projectIds = own(n,"projects")
        ? [...new Set(list(n.projects,"관련 프로젝트").map(findProject))].sort()
        : old?.projectIds ?? [];
      const next = {id:n.id, ...(logicalKey?{logicalKey}:{}), projectIds, type:choice(n.type ?? old?.type ?? "development",ideaTypes,"아이디어 분류"),
        status:choice(n.status ?? old?.status ?? "pending",ideaStatuses,"검토 상태"),
        title:required(n.title ?? old?.title,"아이디어 제목",250),
        body:str(n.body ?? old?.body ?? "","아이디어 내용",30000), createdAt:old?.createdAt ?? now};
      if (same(old,next)) continue;
      queue("INSERT INTO ideas VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at,data=excluded.data",n.id,now,encode(next));
      queue("INSERT INTO idea_revisions VALUES (?,?,?,?)",requestId+":i:"+i,n.id,now,encode(next)); counts.ideas++;
    }
    for (const [i, raw] of relations.entries()) {
      record(raw,"결합 관계");
      const sourceId=findProject(raw.from), targetId=findProject(raw.to);
      const ids=[sourceId,targetId].sort();
      if (ids[0] === ids[1]) fail("서로 다른 프로젝트를 선택해 주세요.");
      const relation = {title:required(raw.title,"결합 제목",250),body:str(raw.body ?? "","결합 내용",30000),sourceId,targetId};
      const key=JSON.stringify([...ids,relation.title]);
      if (relatedKeys.has(key)) fail("같은 결합 방식이 중복됐습니다.",409);
      relatedKeys.add(key);
      const old=await get(`SELECT data FROM relation_revisions WHERE project_id=? AND related_id=?
        AND json_extract(data,'$.title')=? ORDER BY at DESC,id DESC LIMIT 1`,...ids,relation.title);
      if (old) {
        const previous=rowData(old);
        if (same(previous,relation) || (!previous.sourceId && previous.title===relation.title && previous.body===relation.body)) continue;
      }
      queue("INSERT INTO relations VALUES (?,?,?) ON CONFLICT(project_id,related_id) DO UPDATE SET data=excluded.data",...ids,encode(relation));
      queue("INSERT INTO relation_revisions VALUES (?,?,?,?,?)",requestId+":r:"+i,...ids,now,encode(relation)); counts.relations++;
    }
    for (const raw of runs) {
      const n = immutable(raw,"run",now); guardItem("run",n.id);
      if (n.gapStart && n.gapEnd && n.gapStart > n.gapEnd) fail("누락 종료 시각은 시작 이후여야 합니다.");
      if (n.startedAt && n.completedAt && n.startedAt>n.completedAt) fail("실행 종료 시각은 시작 이후여야 합니다.");
      const old=runRows.get(n.id);
      if (old && !same(rowData(old),n)) fail("기존 실행 기록과 실행 ID가 중복됐습니다.",409);
      if (old) continue;
      queue("INSERT INTO runs VALUES (?,?,?)",n.id,n.at,encode(n)); counts.runs++;
    }
    if (statements.length === 1 && !["projects","reports","ideas","relations","runs"].some(k => input[k]?.length)) fail("저장할 항목이 없습니다.");
    if (statements.length > 94) fail("한 요청에 저장할 항목이 너무 많습니다. 여러 요청으로 나눠 주세요.",413);
    queue("INSERT INTO writes VALUES (?,?,?)",requestId,digest,now);
    try {
      await db.batch(statements);
      return {requestId,repeated:false,counts,updatedAt:now};
    } catch (error) {
      if ((await get("SELECT version FROM radar_state WHERE id=1")).version === version) throw error;
    }
  }
  fail("동시에 여러 변경이 들어왔습니다. 같은 요청 ID로 다시 시도해 주세요.",409);
}
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
function growthBaseline(metric) {
  const observedAt = `coalesce(json_extract(p.data, '$.${metric}At'), json_extract(p.data, '$.metricsAt'))`;
  return `(SELECT ${metric} FROM growth
    WHERE project_id=p.id AND ${metric} IS NOT NULL
      AND ${observedAt} BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 hours')
                          AND strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND at BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ',${observedAt},period.age,period.lag)
                 AND strftime('%Y-%m-%dT%H:%M:%fZ',${observedAt},period.age)
    ORDER BY at DESC LIMIT 1) AS ${metric}`;
}
async function state(db) {
  const periods = [[1, 2], [7, 12], [30, 24]];
  const statements = [
    "SELECT data,updated_at FROM projects ORDER BY updated_at DESC,id",
    "SELECT json_remove(r.data, '$.body') AS data,(SELECT json_group_array(l.project_id) FROM report_projects l WHERE l.report_id=r.id) AS project_ids FROM reports r ORDER BY r.published_at DESC,r.id",
    "SELECT data FROM ideas ORDER BY updated_at DESC,id",
    "SELECT project_id,related_id,data FROM relations ORDER BY project_id,related_id",
    "SELECT data FROM runs ORDER BY at DESC,id",
    "SELECT max(at) AS updatedAt FROM writes",
  ];
  const baselineSql = `WITH period AS (SELECT ? AS age, ? AS lag)
    SELECT p.id AS project_id, ${growthBaseline("stars")}, ${growthBaseline("forks")} FROM projects p CROSS JOIN period`;
  const baselines = periods.map(([days, lag]) => db.prepare(baselineSql).bind(`-${days} days`, `-${lag} hours`));
  const [p,r,i,l,u,t,...metrics] = await db.batch([...statements.map(sql => db.prepare(sql)), ...baselines]);
  return {
    projects:p.results.map(r => ({...rowData(r),updatedAt:r.updated_at})),
    reports:r.results.map(r => { const {body,...report}=rowData(r); return {...report,projectIds:JSON.parse(r.project_ids)}; }),
    ideas:i.results.map(rowData),
    relations:l.results.map(r => ({...rowData(r),from:r.project_id,to:r.related_id})),
    runs:u.results.map(rowData),
    updatedAt:t.results[0].updatedAt,
    baselines:Object.fromEntries(metrics.map((s,i) => [periods[i][0],Object.fromEntries(s.results.map(x => [x.project_id,x]))])),
  };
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
async function reportDetail(db, reportId) {
  const [r,p] = await db.batch([
    db.prepare("SELECT id,published_at,data FROM reports WHERE id=?").bind(reportId),
    db.prepare("SELECT p.data FROM projects p JOIN report_projects l ON p.id=l.project_id WHERE l.report_id=?").bind(reportId),
  ]);
  const report=r.results.length ? await publicReport(r.results[0]) : null;
  if (!report) fail("보고서를 찾을 수 없습니다.",404);
  return {...report, linkedProjects:p.results.map(rowData).map(({id,repo}) => ({id,repo}))};
}
async function backup(db) {
  const sets = await db.batch(Object.entries(tables).map(([table,cols]) => db.prepare(
    "SELECT " + cols.join(",") + " FROM " + table + " ORDER BY " + cols.join(","))));
  const data = Object.fromEntries(Object.keys(tables).map((t,i) => [t,sets[i].results]));
  return {format:"opensource-radar-backup",schemaVersion:1,createdAt:new Date().toISOString(),tables:data,checksum:await hash(data)};
}
async function databaseOverview(db) {
  const names=Object.keys(tables);
  const results=await db.batch([
    ...names.map(name=>db.prepare("SELECT count(*) AS count FROM "+name)),
    db.prepare("SELECT version FROM radar_state WHERE id=1"),
    db.prepare("SELECT max(at) AS at FROM writes"),
  ]);
  const state=results[names.length].results[0];
  return {checkedAt:new Date().toISOString(),version:state?.version??null,
    lastWriteAt:results[names.length+1].results[0].at,
    tables:names.map((name,i)=>({name,count:results[i].results[0].count}))};
}
async function restore(db, bundle, {local=false}={}) {
  if (bundle?.format !== "opensource-radar-backup" || bundle.schemaVersion !== 1 || !object(bundle.tables)
    || Object.keys(bundle.tables).length !== Object.keys(tables).length) fail("지원하는 백업 파일을 선택해 주세요.");
  if (bundle.checksum !== await hash(bundle.tables)) fail("백업의 무결성 확인에 실패했습니다.");
  const statements = [db.prepare("UPDATE radar_state SET version=CASE WHEN version=0 THEN 1 ELSE -1 END WHERE id=1")];
  const size = new TextEncoder();
  for (const [table,cols] of Object.entries(tables)) {
    let chunk = [], bytes = 2;
    const flush = () => {
      if (!chunk.length) return;
      const values = cols.map((_,i) => "json_extract(value,'$[" + i + "]')");
      statements.push(db.prepare("INSERT INTO " + table + "(" + cols.join(",") + ") SELECT " + values.join(",") + " FROM json_each(?)").bind(JSON.stringify(chunk)));
      chunk = []; bytes = 2;
    };
    for (const row of list(bundle.tables[table],"백업의 " + table,local?Number.MAX_SAFE_INTEGER:50000)) {
      if (!object(row) || Object.keys(row).length !== cols.length || !cols.every(col => own(row,col))) fail("백업 행의 형식이 올바르지 않습니다.");
      const values = cols.map(col => row[col]);
      if (!values.every(v => v === null || typeof v === "string" || Number.isSafeInteger(v))) fail("백업 값의 형식이 올바르지 않습니다.");
      const length = size.encode(JSON.stringify(values)).length + 1;
      if (length > 750000) fail("백업 행이 너무 큽니다.",413);
      if (bytes + length >= 750000) flush();
      chunk.push(values); bytes += length;
    }
    flush();
  }
  if (!local && statements.length > 94) fail("이 백업 파일은 사이트의 한 번 복구 용량을 초과했습니다.",413);
  try { await db.batch(statements); }
  catch {
    const status = await db.prepare("SELECT version FROM radar_state WHERE id=1").first();
    if (status.version > 0) fail("복구는 데이터가 없는 초기 저장소에서만 가능합니다.",409);
    fail("백업을 복구할 수 없습니다. 저장된 자료를 확인해 주세요.",422);
  }
  return {restored:true, counts:Object.fromEntries(Object.entries(bundle.tables).map(([k,v]) => [k,v.length]))};
}
const mcpTools = [
  {name:"radar_status",description:"OpenSource Radar의 저장 건수와 최근 실행 상태를 읽습니다.",inputSchema:{type:"object",properties:{}}},
  {name:"radar_write",description:"실제 GitHub 분석 자료와 실행 기록을 기존 비공개 사이트에 저장합니다. /integration.md 입력 계약을 사용합니다. 같은 requestId 및 입력의 재시도는 한 번만 저장됩니다.",
    inputSchema:{type:"object",required:["schemaVersion","requestId"],properties:{
      schemaVersion:{type:"integer",const:1},requestId:{type:"string"},
      ...Object.fromEntries(["projects","reports","ideas","relations","runs"].map(k=>[k,{type:"array",items:{type:"object"}}])),
    },additionalProperties:false}},
];
async function readJson(req, limit = 1000000) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) fail("application/json 형식이 필요합니다.",415);
  if (Number(req.headers.get("content-length")) > limit) fail("전송 용량을 초과했습니다.",413);
  const reader = req.body?.getReader();
  if (!reader) fail("JSON 입력이 필요합니다.");
  const chunks = [];
  let length = 0;
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      fail("전송 용량을 초과했습니다.",413);
    }
    chunks.push(value);
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk,offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(data)); }
  catch { fail("JSON 입력을 읽을 수 없습니다."); }
}
async function summary(db) {
  const [counts,last] = await db.batch([
    db.prepare("SELECT (SELECT count(*) FROM projects) AS projects, (SELECT count(*) FROM reports) AS reports, (SELECT count(*) FROM ideas) AS ideas, (SELECT max(at) FROM writes) AS updatedAt"),
    db.prepare("SELECT data FROM runs ORDER BY at DESC,id DESC LIMIT 1"),
  ]);
  return {...counts.results[0],lastRun:last.results[0] ? rowData(last.results[0]) : null};
}
async function mcp(req,db,isOwner) {
  const packet = await readJson(req);
  const requestId = packet?.id ?? null;
  const result = (value) => respond({jsonrpc:"2.0",id:requestId,result:value});
  const error = (code,message) => respond({jsonrpc:"2.0",id:requestId,error:{code,message}});
  if (!object(packet) || packet.jsonrpc !== "2.0" || typeof packet.method !== "string") return error(-32600,"Invalid Request");
  const capabilities = {tools:{}};
  const serverInfo = {name:"OpenSource Radar",version:"1.0.0"};
  if (packet.method === "server/discover") return result({supportedVersions:["2026-07-28"],capabilities,serverInfo});
  if (packet.method === "initialize") return result({protocolVersion:packet.params?.protocolVersion ?? "2026-07-28",capabilities,serverInfo});
  if (packet.method.startsWith("notifications/")) return new Response(null,{status:202,headers});
  if (packet.method === "ping") return result({});
  if (packet.method === "tools/list") return result({tools:mcpTools});
  if (packet.method !== "tools/call") return error(-32601,"Method not found");
  const name = packet.params?.name;
  const content = (value,isError) => result({content:[{type:"text",text:JSON.stringify(value)}],isError});
  if (!mcpTools.some(t => t.name === name)) return content({error:"알 수 없는 도구입니다."},true);
  if (!isOwner) return content({error:"사이트 소유자만 이용할 수 있습니다.",status:403},true);
  try {
    return content(name === "radar_status" ? await summary(db) : await write(db,packet.params?.arguments),false);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error("radar_mcp_error",err.message);
    return content({error:err instanceof HttpError ? err.message : "저장소 처리 중 오류가 발생했습니다.",status:err.status ?? 500},true);
  }
}
async function measuredRead(db, handler, params) {
  if (params.get("metrics")!=="1") return respond(await handler(db,params));
  const start=performance.now();
  let rows=0, statements=0, measured=0;
  const capture = result => {
    statements++;
    if (typeof result.meta?.rows_read==="number") {
      rows+=result.meta.rows_read; measured++;
    }
    return result;
  };
  const wrapped = new WeakMap();
  function observe(statement) {
    const proxy={bind:(...args)=>observe(statement.bind(...args)),all:async()=>capture(await statement.all())};
    wrapped.set(proxy,statement);
    return proxy;
  }
  const source={
    prepare:sql=>observe(db.prepare(sql)),
    batch:async queries=>(await db.batch(queries.map(query=>wrapped.get(query)))).map(capture),
  };
  const payload=await handler(source,params);
  const metrics=[`worker;dur=${(performance.now()-start).toFixed(2)}`,`sql_statements;desc="${statements}"`];
  if (statements && statements===measured) metrics.push(`d1_rows;desc="${rows}"`);
  return Response.json(payload,{headers:{...headers,"server-timing":metrics.join(", ")}});
}
const ownerPages = new Set(["/dashboard","/database","/operations","/watchlist"]);
const ownerReads = new Set(["/api/backup","/api/dashboard","/api/database","/api/runs","/api/state","/api/status","/integration.md"]);
function withoutWatch(project) {
  const {watched,...publicProject} = project;
  return publicProject;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    const account = req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
    const owner = env.RADAR_OWNER_EMAIL?.trim().toLowerCase();
    const isOwner = Boolean(account && owner && account === owner && req.headers.get("oai-authenticated-user-id"));
    try {
      if (!isOwner && ownerPages.has(path)) {
        if (!account && (req.method === "GET" || req.method === "HEAD")) {
          return new Response(null,{status:302,headers:{...headers,location:"/signin-with-chatgpt?return_to="+encodeURIComponent(path)}});
        }
        fail("사이트 소유자만 이용할 수 있습니다.",403);
      }
      if (!isOwner && (ownerReads.has(path) || /^\/api\/ideas\/[^/]+\/history$/.test(path)
        || (["/api/projects","/api/reports","/api/ideas"].includes(path) &&
          (url.searchParams.has("watch") || url.searchParams.get("view")==="watchlist")))) {
        fail("사이트 소유자만 이용할 수 있습니다.",403);
      }
      if (req.method === "POST") {
        const origin = req.headers.get("origin");
        if (origin && origin !== url.origin) fail("이 사이트에서 요청을 다시 보내 주세요.",403);
        if (path === "/mcp") return await mcp(req,env.DB,isOwner);
        if (!isOwner && (path === "/api/write" || path === "/api/restore")) {
          fail("사이트 소유자만 이용할 수 있습니다.",403);
        }
        if (path === "/api/write") return respond(await write(env.DB,await readJson(req)));
        if (path === "/api/restore") return respond(await restore(env.DB,await readJson(req,8000000)));
      }
      if (req.method === "GET" || req.method === "HEAD") {
        const detail = path.match(/^\/(projects|reports)\/([a-zA-Z0-9._:%-]+)$/);
        const asset = assets[detail || /^(?:\/(new|trending|underrated|technical|applications|combinations|monetization|ideas|reports|search))$/.test(path) || ownerPages.has(path) ? "/workspace-shell.html" : path];
        if (asset) {
          const [type,content,etag] = asset;
          const assetHeaders = {...headers,"content-type":type};
          if (etag) {
            Object.assign(assetHeaders,{"cache-control":"private, no-cache",etag});
            if (req.headers.get("if-none-match")===etag) return new Response(null,{status:304,headers:assetHeaders});
          }
          let body = req.method === "HEAD" ? null : type === "image/webp" ? Uint8Array.from(atob(content), c=>c.charCodeAt(0)) : content;
          if (isOwner && body && type.startsWith("text/html")) body = body.replace('<html lang="ko"', '<html lang="ko" data-radar-owner');
          return new Response(body,{headers:assetHeaders});
        }
        if (path === "/api/status") return respond(await summary(env.DB));
        const queries = {
          "/api/dashboard": dashboardData, "/api/projects": async (db,params) => {
            const result = await projectsPage(db,params);
            return isOwner ? result : {...result,items:result.items.map(withoutWatch)};
          }, "/api/reports": reportsPageData,
          "/api/ideas": ideasPageData, "/api/relations": relationsPageData, "/api/runs": operationsData,
        };
        if (own(queries,path)) return await measuredRead(env.DB,queries[path],url.searchParams);
        if (path === "/api/state") return respond(await state(env.DB));
        const idea = path.match(/^\/api\/ideas\/([^/]+)\/history$/);
        if (idea) {
          let key;
          try { key = decodeURIComponent(idea[1]); } catch { fail("주소를 확인해 주세요."); }
          const page=paging(url.searchParams);
          const rows=await all(env.DB,"SELECT at,data FROM idea_revisions WHERE idea_id=? ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",id(key,"아이디어"),page.size+1,page.offset);
          if (page.page===1 && !rows.length) fail("아이디어를 찾을 수 없습니다.",404);
          return respond(pageRows(rows,page,r=>({at:r.at,data:rowData(r)})));
        }
        if (path === "/api/database") return respond(await databaseOverview(env.DB));
        if (path === "/api/backup") {
          const b = await backup(env.DB);
          return new Response(JSON.stringify(b),{headers:{...headers,"content-type":"application/json; charset=utf-8",
            "content-disposition":'attachment; filename="opensource-radar-backup.json"'}});
        }
        const match = path.match(/^\/api\/(projects|reports)\/([^/]+)$/);
        if (match) {
          let key;
          try { key = decodeURIComponent(match[2]); } catch { fail("주소를 확인해 주세요."); }
          id(key,"주소");
          return respond(match[1] === "projects" ? await projectDetail(env.DB,key,url.searchParams,isOwner) : await reportDetail(env.DB,key));
        }
      }
      return respond({error:"요청한 주소를 찾을 수 없습니다."},404);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error("radar_request_error",path,error.message);
      return respond({error:error instanceof HttpError ? error.message : "저장소 처리 중 오류가 발생했습니다."},error.status ?? 500);
    }
  },
};

export {backup,restore};
