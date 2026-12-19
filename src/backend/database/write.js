import {choice, id, list, record, repo, required, str} from "../core/validation.js";
import {fail} from "../core/http.js";
import {projectPatch} from "../projects/validation.js";
import {encode, hash, same} from "../core/serialization.js";
import {rowData} from "./query.js";
import {ideaStatuses, ideaTypes, immutable} from "../research/records.js";
import {validatePublicReport} from "../reports/publication.js";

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
    if (Object.hasOwn(entry,"projects")) for (const name of list(entry.projects,"관련 프로젝트",50)) names.add(repo(name).toLowerCase());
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
      if (old?.evaluation && !Object.hasOwn(patch,"evaluation") && Object.hasOwn(patch,"score") && patch.score!==old.evaluation.total) {
        fail("항목별 평가가 있는 프로젝트는 항목별 평가를 수정해 주세요.",409);
      }
      const hasGrowth = Object.hasOwn(patch,"stars") || Object.hasOwn(patch,"forks");
      for (const [metric, stamp] of [["stars","starsAt"],["forks","forksAt"]]) {
        if (!Object.hasOwn(patch,metric)) continue;
        const oldStamp = old?.[stamp] ?? (old?.[metric] != null ? old?.metricsAt : null);
        if (oldStamp && observed < oldStamp) merged[metric] = old[metric];
        else merged[stamp] = observed;
      }
      if (hasGrowth && (!old?.metricsAt || observed >= old.metricsAt)) merged.metricsAt = observed;
      const serialized = encode(merged);
      if (!old || encode(old) !== serialized) {
        queue("INSERT INTO projects VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET github_id=excluded.github_id,repo=excluded.repo,updated_at=excluded.updated_at,data=excluded.data",projectId,candidateGithub,merged.repo,now,serialized);
        queue("INSERT INTO project_revisions VALUES (?,?,?,?)",requestId+":p:"+i,projectId,now,serialized);
        counts.projects++;
        if (!old) counts.newProjects++;
        const evalKeys = ["score","applicationScore","monetizationScore","difficulty","verification","scoreReason","evaluation"];
        const evaluation = Object.fromEntries(evalKeys.filter(k => Object.hasOwn(merged,k)).map(k => [k,merged[k]]));
        if (Object.keys(evaluation).length && evalKeys.some(k => !same(old?.[k],merged[k]))) {
          queue("INSERT INTO evaluations VALUES (?,?,?,?)",requestId+":e:"+i,projectId,now,encode(evaluation));
        }
      }
      if (!byName) queue("INSERT INTO project_aliases VALUES (?,?)",patch.repo,projectId);
      inBatch.set(patch.repo.toLowerCase(), {id:projectId, github_id:candidateGithub, data:serialized});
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
      const projectIds = Object.hasOwn(n,"projects")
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

export {write};
