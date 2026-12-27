import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFile,spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import worker from "../dist/server/index.js";
import {archiveRepo,archiveTerm,archiveReportTerm,archiveIdeaTerm,archiveSize,seedArchive} from "../scripts/preview/archive-fixture.mjs";

const schema = readFileSync(new URL("../drizzle/0000_radar.sql",import.meta.url),"utf8");
function binding(path, initialize=true) {
  const db=new DatabaseSync(path,{enableForeignKeyConstraints:true});
  if(initialize)db.exec(schema);
  const statement=(sql,args=[])=>{
    const use=()=>{
      let s=db.prepare(sql);
      const v=sql.includes("?1")?[{"1":args[0]}]:args;
      return s.columns().length?{results:s.all(...v)}:{results:[],...s.run(...v)};
    };
    return {bind:(...args)=>statement(sql,args),first:async()=>use().results[0]??null,all:async()=>use(),run:use};
  };
  return {close:()=>db.close(),prepare:statement,batch:async sql=>{
    db.exec("BEGIN IMMEDIATE");
    try {
      const out=sql.map(s=>s.run());
      db.exec("COMMIT"); return out;
    } catch(err){db.exec("ROLLBACK");throw err;}
  }};
}
const monthAgo="2026-11-04T00:00:00.000Z", past="2026-12-06T09:20:00.000Z";
const sample={
  schemaVersion:1,requestId:"qa-1",
  projects:[{repo:"test-qa/example-one",githubId:"90898989",language:"Java",category:"분석",summary:"검증용 자료",stars:10,forks:3,score:80,observedAt:monthAgo},
    {repo:"test-qa/example-two",githubId:"90898990",category:"자동화",stars:4,forks:1,observedAt:monthAgo}],
  reports:[{id:"qa-report",type:"daily",title:"검증용 보고서",publishedAt:past,body:"한글 본문",projects:["test-qa/example-one"],sources:[{label:"확인 주소",url:"https://github.com/"}]}],
  ideas:[{id:"qa-idea",title:"검증용 아이디어",type:"application",projects:["test-qa/example-one"]}],
  relations:[{from:"test-qa/example-one",to:"test-qa/example-two",title:"검증용 결합"}],
  runs:[{id:"qa-run",status:"success",at:past,nextAt:"2026-12-08T09:20:00+09:00",newCount:2,dataStatus:"확인"}],
};
const testOwner = "owner@example.test";
test("OSR-001 applies report publication to all linked project date filters",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  const date="2026-12-07";
  const at=date+"T06:00:13.000Z";
  const open="audit/public-report", hidden="audit/hidden-report";
  const projects=[open,hidden].map(repo=>({repo,language:"Java",stars:12,firstPublicAt:"2026-12-01T00:00:00Z"}));
  const reports=[{id:"visible-report",title:"Visible",type:"daily",publishedAt:at,projects:[open]}];
  const ideas=[open,hidden].map((repo,i)=>({id:"audit-idea-"+i,title:"Shared topic",projects:[repo]}));
  assert.equal((await call(db,"/api/write",{schemaVersion:1,requestId:"osr-001",projects,reports,ideas})).res.status,200);
  const rows=(await call(db,"/api/projects?limit=2")).data.items;
  const hiddenId=rows.find(p=>p.repo===hidden).id;
  db.prepare("INSERT INTO reports VALUES (?,?,?)").bind("daily-20261207",at,JSON.stringify({
    id:"daily-20261207",title:"Synthetic",type:"daily",body:"x".repeat(904),projects:[hidden],publishedAt:at
  })).run();
  db.prepare("INSERT INTO report_projects VALUES (?,?)").bind("daily-20261207",hiddenId).run();
  // Exercise both the normalized link (hidden row above) and the legacy repo array.
  db.prepare("DELETE FROM report_projects WHERE report_id=?").bind("visible-report").run();
  const query=`reportFrom=${date}&reportTo=${date}&language=Java&metrics=1&limit=1`;
  for (const email of [null,testOwner]) {
    for (const view of ["","&view=trending&sort=velocity","&view=archive"]) {
      const path="/api/projects?"+query+view+"&q=audit";
      const {res,data}=await call(db,path,undefined,email);
      assert.equal(res.status,200);
      assert.deepEqual(data.items.map(p=>p.repo),[open]);
      assert.equal(data.total,1);
      assert.equal(data.hasNext,false);
      assert.match(res.headers.get("server-timing"),view.includes("trending")?/sql_statements;desc="2"/:/sql_statements;desc="3"/);
      const next=(await call(db,path+"&page=2",undefined,email)).data;
      assert.deepEqual(next.items,[]);
      assert.equal(next.total,1);
    }
    for (const view of ["","&view=archive"]) {
      const {res,data}=await call(db,"/api/ideas?"+query+view+"&q=Shared",undefined,email);
      assert.equal(res.status,200);
      assert.deepEqual(data.items.map(i=>i.id),["audit-idea-0"]);
      if(view)assert.equal(data.total,1);
    }
    const reportList=await call(db,"/api/reports?view=search&reportFrom="+date+"&reportTo="+date+"&q=audit",undefined,email);
    assert.equal(reportList.res.status,200);
    assert.deepEqual(reportList.data.items.map(r=>r.id),["visible-report"]);
  }
});

test("OSR-002 accepts the exact JSON media type and preserves HTTP and MCP errors",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  async function send(path,type,body,options={}) {
    return worker.fetch(new Request("https://radar.test"+path,{
      method:options.method??"POST", body,
      headers:{"oai-authenticated-user-id":"test-owner","oai-authenticated-user-email":testOwner,
        ...(type?{"content-type":type}:{}),...options.headers}
    }),{DB:db,RADAR_OWNER_EMAIL:testOwner});
  }
  const rpc=JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"radar_status"}});
  const input=JSON.stringify(sample);
  for(const type of ["application/json","Application/JSON ; charset=UTF-8"]) {
    assert.equal((await send("/api/write",type,input)).status,200);
    const response=await send("/mcp",type,rpc);
    assert.equal(response.status,200);
    assert.equal((await response.json()).result.isError,false);
  }
  for(const [type,body,status] of [
    ["application/jsonp",input,415],["application/jsonfoo; charset=utf-8",input,415],
    ["text/json",input,415],["application/json, text/plain",input,415],
    [null,undefined,415],["application/json",undefined,400],["application/json","",400],
    ["application/json","{bad",400],["application/json"," ".repeat(1000001),413]
  ]) assert.equal((await send("/api/write",type,body)).status,status,String(type));
  assert.equal((await send("/api/write","application/json",input,{headers:{"content-length":"1000001"}})).status,413);
  assert.equal((await send("/api/write","application/json",undefined,{method:"PUT"})).status,404);
  assert.equal((await send("/mcp","application/jsonp",rpc)).status,415);
  assert.equal((await send("/api/write","application/json",input,{headers:{origin:"https://other.example"}})).status,403);
});

test("OSR-003 isolates damaged report records from valid lists and details",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  assert.equal((await call(db,"/api/write",sample)).res.status,200);
  const project=(await call(db,"/api/projects")).data.items.find(p=>p.repo===sample.projects[0].repo);
  const broken=[["bad-json","{"],["null-json","null"],["array-json","[]"],["string-json",'"bad"'],
    ["number-json","7"],["bool-json","true"],["wrong-id",'{"id":"different"}'],
    ["daily-20261207",JSON.stringify({id:"daily-20261207",body:"x".repeat(904),publishedAt:"2026-12-07T06:00:13.000Z"})]];
  for(const [id,data] of broken) {
    db.prepare("INSERT INTO reports VALUES (?,?,?)").bind(id,"2026-12-07T06:00:13.000Z",data).run();
    db.prepare("INSERT INTO report_projects VALUES (?,?)").bind(id,project.id).run();
  }
  for(const email of [null,testOwner]) {
    for(const view of ["","?view=archive","?view=search","?view=workspace"]) {
      const {res,data}=await call(db,"/api/reports"+view,undefined,email);
      assert.equal(res.status,200,view);
      assert.deepEqual(data.items.map(r=>r.id),["qa-report"]);
      if(view==="?view=archive")assert.equal(data.total,1);
    }
    const overview=await call(db,"/api/overview",undefined,email);
    assert.equal(overview.res.status,200);
    assert.equal(overview.data.counts.reports,1);
    const detail=await call(db,"/api/projects/"+project.id,undefined,email);
    assert.equal(detail.res.status,200);
    assert.deepEqual(detail.data.reports.map(r=>r.id),["qa-report"]);
    assert.equal((await call(db,"/api/reports/qa-report",undefined,email)).res.status,200);
    for(const [id] of broken) assert.equal((await call(db,"/api/reports/"+id,undefined,email)).res.status,404,id);
  }
  for(const path of ["/api/state","/api/dashboard"]) {
    const {res,data}=await call(db,path);
    assert.equal(res.status,200);
    assert.ok(data.reports.some(r=>r.id==="qa-report"));
    assert.ok(!data.reports.some(r=>r.id==="bad-json"||r.id==="null-json"));
  }
  assert.equal((await call(db,"/api/backup")).data.tables.reports.length,broken.length+1);
});

test("a late SQL failure rolls back data and permits the identical request to be retried",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  db.prepare(`CREATE TRIGGER audit_failure BEFORE INSERT ON writes
    BEGIN SELECT RAISE(ABORT,'isolated write failure'); END`).run();
  const rejected=await call(db,"/api/write",sample);
  assert.equal(rejected.res.status,500);
  for(const table of ["projects","reports","ideas","relations","runs","writes"]) {
    assert.equal((await db.prepare(`SELECT count(*) AS count FROM ${table}`).first()).count,0,table);
  }
  assert.equal((await db.prepare("SELECT version FROM radar_state WHERE id=1").first()).version,0);
  db.prepare("DROP TRIGGER audit_failure").run();
  const retry=await call(db,"/api/write",sample);
  assert.equal(retry.res.status,200);
  assert.equal(retry.data.repeated,false);
  assert.equal((await call(db,"/api/write",sample)).data.repeated,true);
});

async function call(DB,path,input,email=testOwner) {
  const headers = new Headers();
  if (email) {
    headers.set("oai-authenticated-user-id","test-site-identity");
    headers.set("oai-authenticated-user-email",email);
  }
  if (input !== undefined) headers.set("content-type","application/json");
  const req=new Request("https://radar.test"+path,{headers,method:input===undefined?"GET":"POST",body:input===undefined?undefined:JSON.stringify(input)});
  const res=await worker.fetch(req,{DB,RADAR_OWNER_EMAIL:testOwner});
  return {res,data:res.headers.get("content-type")?.includes("application/json")?await res.json():await res.text()};
}
test("전체 보관함은 오래된 본문과 관련 프로젝트를 검색하고 페이지별 건수를 반환한다",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  await seedArchive(async payload=>{
    const saved=await call(db,"/api/write",payload);
    assert.ok(saved.res.ok,JSON.stringify(saved.data));
  },db);
  async function read(kind, params) {
    const result=await call(db,`/api/${kind}?${new URLSearchParams({view:"archive",...params})}`,undefined,null);
    assert.ok(result.res.ok,JSON.stringify(result.data));
    return result.data;
  }
  const picker=await read("projects",{q:"z-archive-older",limit:"12"});
  assert.deepEqual(picker.items.map(project=>project.repo),[archiveRepo]);
  const project=picker.items[0].id;
  const oldDate="2026-01-01T00:00:00.000Z";
  async function add(requestId,count) {
    const incoming=Array.from({length:count},(_,i)=>`${requestId}-${i}`);
    const result=await call(db,"/api/write",{schemaVersion:1,requestId,
      reports:incoming.map((id,i)=>({id:`report-${id}`,type:"daily",title:id,body:archiveTerm,
        publishedAt:i%2?oldDate:new Date().toISOString()})),
      ideas:incoming.map(id=>({id:`idea-${id}`,title:id,body:archiveTerm})),
    });
    assert.ok(result.res.ok,JSON.stringify(result.data));
  }
  // Tie the 12th and 13th ordering timestamps in both collections.
  for (const [table,column,prefix] of [["reports","published_at","report"],["ideas","updated_at","idea"]]) {
    db.prepare(`UPDATE ${table} SET ${column}=(SELECT ${column} FROM ${table} WHERE id=?) WHERE id=?`)
      .bind(`archive-${prefix}-11`,`archive-${prefix}-12`).run();
  }
  const first=new Map();
  for (const kind of ["reports","ideas"]) first.set(kind,await read(kind,{q:archiveTerm,limit:"12"}));
  await add("archive-insert-one",1);
  await add("archive-insert-many",3);
  const second=new Map();
  for (const [kind,pageKey] of [["reports","page"],["ideas","ideaPage"]]) {
    const start=first.get(kind);
    second.set(kind,await read(kind,{q:archiveTerm,limit:"12",snapshot:start.snapshot,cursor:start.nextCursor,[pageKey]:"2"}));
  }
  await add("archive-insert-after-page-two",2);
  for (const [kind,pageKey] of [["reports","page"],["ideas","ideaPage"]]) {
    const start=first.get(kind), middle=second.get(kind);
    const filters={q:archiveTerm,limit:"12",snapshot:start.snapshot};
    const end=await read(kind,{...filters,cursor:middle.nextCursor,[pageKey]:"3"});
    const backwards=await read(kind,filters);
    assert.deepEqual(backwards,start);
    assert.deepEqual(await read(kind,{...filters,cursor:start.nextCursor,[pageKey]:"2"}),middle);
    for (const result of [start,middle,end]) assert.equal(result.total,archiveSize);
    assert.deepEqual([start,middle,end].map(result=>result.items.length),[12,12,5]);
    assert.equal(end.nextCursor,null);
    const recovered=[start,middle,end].flatMap(result=>result.items.map(item=>item.id));
    assert.deepEqual(recovered,Array.from({length:archiveSize},(_,index)=>
      `archive-${kind.slice(0,-1)}-${String(index).padStart(2,"0")}`));
    assert.equal((await read(kind,{q:archiveTerm,project,period:"7"})).total,0);
  }
  const reports=await read("reports",{q:`${archiveReportTerm} z-archive-older`,project,period:"30"});
  assert.deepEqual(reports.items.map(item=>item.id),["archive-report-27"]);
  assert.equal(Object.hasOwn(reports.items[0],"body"),false);
  const ideas=await read("ideas",{q:`${archiveIdeaTerm} z-archive-older`,project,period:"30",status:"hold"});
  assert.deepEqual(ideas.items.map(item=>item.id),["archive-idea-27"]);
  const active=await read("ideas",{q:archiveTerm,project,period:"30",status:"candidate",active:"1"});
  assert.equal(active.total,5);
  assert.equal((await read("ideas",{project,active:"1",status:"hold"})).total,0);
  const edit=await call(db,"/api/write",{schemaVersion:1,requestId:"archive-existing-idea-update",
    ideas:[{id:"archive-idea-20",status:"hold"}]});
  assert.ok(edit.res.ok);
  assert.deepEqual(await read("ideas",{q:archiveTerm,limit:"12",snapshot:first.get("ideas").snapshot,
    cursor:first.get("ideas").nextCursor,ideaPage:"2"}),{stale:true});
  assert.deepEqual(await read("ideas",{q:archiveTerm,project,period:"30",status:"candidate",active:"1",
    snapshot:active.snapshot}),{stale:true});
  assert.equal((await read("ideas",{q:archiveTerm,project,period:"30",status:"candidate",active:"1"})).total,4);
});

test("성장률은 지표별 최신 시각과 비교 기간에 가까운 관측값만 사용", async t => {
  const db = binding(":memory:");
  t.after(() => db.close());
  const now = Date.now();
  const hourAgo = hours => new Date(now - hours * 3600_000).toISOString();
  const repo = "test-qa/growth-window";
  const observe = async (requestId, hours, metrics) => {
    const { res, data } = await call(db, "/api/write", {
      schemaVersion: 1, requestId, projects: [{repo, observedAt: hourAgo(hours), ...metrics}],
    });
    assert.ok(res.ok, JSON.stringify(data));
  };

  await observe("qa-growth-current", 0, {stars: 20});
  await observe("qa-growth-current-forks", 1, {forks: 7});
  await observe("qa-growth-close-stars", 25, {stars: 15});
  await observe("qa-growth-too-new-forks", 24.5, {forks: 5});
  await observe("qa-growth-close-forks", 26, {forks: 4});
  await observe("qa-growth-too-old-stars", 195, {stars: 9});
  await observe("qa-growth-close-week-forks", 177, {forks: 2});
  await observe("qa-growth-close-month", 736, {stars: 3, forks: 1});
  const stale = "test-qa/stale-growth";
  for (const [i, hours] of [3, 28].entries()) {
    const saved = await call(db, "/api/write", {
      schemaVersion: 1, requestId: `qa-stale-${i}`, projects: [{repo:stale, observedAt:hourAgo(hours), stars:8-i}],
    });
    assert.ok(saved.res.ok, JSON.stringify(saved.data));
  }

  const { data } = await call(db, "/api/state");
  const id = data.projects.find(p => p.repo === repo).id;
  const staleId = data.projects.find(p => p.repo === stale).id;
  assert.deepEqual(data.baselines[1][id], {project_id:id, stars:15, forks:4});
  assert.deepEqual(data.baselines[7][id], {project_id:id, stars:null, forks:2});
  assert.deepEqual(data.baselines[30][id], {project_id:id, stars:3, forks:1});
  assert.equal(data.baselines[1][staleId].stars, null);
});

test("Work 연동 계약 예시와 실행 기록 저장 실패의 원자성 및 복구",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  async function tool(name,args={}) {
    const {res,data}=await call(db,"/mcp",{jsonrpc:"2.0",id:7,method:"tools/call",params:{name,arguments:args}});
    assert.equal(res.status,200);
    const {isError,content}=data.result;
    return {isError,value:JSON.parse(content[0].text)};
  }
  const doc=readFileSync(new URL("../INTEGRATION.md",import.meta.url),"utf8");
  const example=JSON.parse(doc.match(/```json\s*([\s\S]*?)```/)[1]);
  const limit=Number(doc.match(/`dataStatus`는 (\d+)/)[1]);
  assert.match((await call(db,"/integration.md")).data,new RegExp("`dataStatus`는 "+limit));
  const run={...example.runs[0],publication:"posted",reportIds:[example.reports[0].id]};
  const invalid={...run,dataStatus:"가".repeat(limit+1)};
  const rejected=await tool("radar_write",{...example,runs:[invalid]});
  assert.equal(rejected.isError,true);
  assert.equal(rejected.value.status,400);
  assert.match(rejected.value.error,/데이터 갱신 상태/);
  const empty=(await tool("radar_status")).value;
  assert.equal(empty.reports,0);
  assert.equal(empty.lastRun,null);
  assert.equal(empty.updatedAt,null);
  assert.equal((await call(db,"/api/backup")).data.tables.writes.length,0);

  const reportOnly={...example,requestId:"qa-work-report",runs:[]};
  assert.equal((await tool("radar_write",reportOnly)).value.counts.reports,1);
  const partial=await tool("radar_write",{schemaVersion:1,requestId:"qa-work-rejected-log",runs:[invalid]});
  assert.equal(partial.isError,true);
  assert.equal(partial.value.status,400);
  const midway=(await tool("radar_status")).value;
  assert.equal(midway.reports,1);
  assert.ok(midway.updatedAt);
  assert.equal(midway.lastRun,null);
  assert.equal((await call(db,"/api/reports/"+run.reportIds[0],undefined,null)).res.status,200);

  const repair={schemaVersion:1,requestId:"qa-work-log",runs:[{...run,dataStatus:"가".repeat(limit)}]};
  assert.equal((await tool("radar_write",repair)).value.counts.runs,1);
  assert.deepEqual((await tool("radar_write",repair)).value,{requestId:repair.requestId,repeated:true});
  const status=(await tool("radar_status")).value;
  assert.equal(status.reports,1);
  assert.equal(status.lastRun.id,run.id);
  assert.deepEqual(status.lastRun.reportIds,run.reportIds);
  assert.equal((await tool("radar_write",{...repair,runs:[{...run,dataStatus:"변경"}]})).value.status,409);
  assert.equal((await tool("radar_write",{...repair,requestId:"qa-work-new-request",runs:[{...run,dataStatus:"변경"}]})).value.status,409);
  assert.equal((await call(db,"/api/runs",undefined,null)).res.status,403);
  assert.equal((await call(db,"/api/backup")).data.tables.runs.length,1);
});
test("MCP는 소유자만 기존 자료를 조회하고 요청과 실제 저장 기록을 대조한다",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  async function tool(name,args={},email=testOwner) {
    const response=await call(db,"/mcp",{jsonrpc:"2.0",id:7,method:"tools/call",params:{name,arguments:args}},email);
    assert.equal(response.res.status,200);
    const {content,isError}=response.data.result;
    return {data:JSON.parse(content[0].text),isError};
  }
  const reportId=sample.reports[0].id, runId=sample.runs[0].id;
  const data={...sample,runs:[{...sample.runs[0],reportIds:[reportId]}]};
  const receipt={resource:"receipt",requestId:data.requestId,runIds:[runId,"missing-run"],reportIds:[reportId,"missing-report"]};
  assert.equal((await tool("radar_read",receipt)).data.committedAt,null);
  const saved=await tool("radar_write",data);
  assert.equal(saved.isError,false);
  assert.equal((await tool("radar_write",data)).data.repeated,true);
  const actual=await tool("radar_read",receipt);
  assert.equal(actual.data.committedAt,saved.data.updatedAt);
  assert.deepEqual(actual.data.runs,[{id:runId,found:true,reportIds:[reportId]},{id:"missing-run",found:false,reportIds:[]}]);
  assert.deepEqual(actual.data.reports,[{id:reportId,found:true},{id:"missing-report",found:false}]);
  const otherWrite=await tool("radar_write",{schemaVersion:1,requestId:"independent-receipt",
    ideas:[{id:"unrelated-idea",title:"독립 요청"}]});
  assert.equal(otherWrite.isError,false);
  const independent=await tool("radar_read",{...receipt,requestId:"independent-receipt"});
  assert.equal(independent.data.committedAt,otherWrite.data.updatedAt);
  assert.deepEqual(independent.data.runs,actual.data.runs);
  assert.deepEqual(independent.data.reports,actual.data.reports);
  assert.equal((await tool("radar_read",{...receipt,requestId:"different-request"})).data.committedAt,null);
  assert.equal((await tool("radar_read",{resource:"runs",id:runId})).data.id,runId);
  assert.equal((await tool("radar_read",{resource:"runs",id:"missing-run"})).data.status,404);
  assert.equal((await tool("radar_read",{resource:"runs",limit:1})).data.items[0].id,runId);
  assert.equal((await tool("radar_read",{resource:"reports",q:"한글 본문"})).data.items[0].body,undefined);
  assert.equal((await tool("radar_read",{resource:"reports",id:reportId})).data.body,"한글 본문");
  assert.equal((await tool("radar_read",{resource:"ideas",q:"검증용 아이디어"})).data.items[0].id,sample.ideas[0].id);
  assert.equal((await tool("radar_read",{resource:"relations",limit:1})).data.items[0].title,sample.relations[0].title);
  const items=(await tool("radar_read",{resource:"projects",q:"test-qa",limit:1})).data;
  assert.equal(items.items.length,1);
  assert.equal(items.hasNext,true);
  const projectId=items.items[0].id;
  assert.equal((await tool("radar_read",{resource:"projects",id:projectId})).data.project.id,projectId);
  assert.equal((await tool("radar_read",{resource:"relations",id:projectId,limit:1})).data.items.length,1);
  assert.equal((await tool("radar_read",{resource:"relations",id:"missing-project"})).data.items.length,0);
  assert.equal((await tool("radar_read",{...receipt,limit:10})).data.status,400);
  assert.equal((await tool("radar_read",{resource:"ideas",limit:11})).data.status,400);
  assert.equal((await tool("radar_read",receipt,null)).data.status,403);
  assert.equal((await tool("radar_read",receipt,"visitor@example.test")).data.status,403);
  const metrics=await call(db,"/api/runs?metrics=1");
  assert.equal(metrics.res.status,200);
  assert.match(metrics.res.headers.get("server-timing"),/sql_statements;desc="4"/);
});

test("자료 입력, 동시성, 재접속, 이력 보존, 보고서 보호, 초기 복구와 MCP",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"radar-test-"));
  let db, restored;
  t.after(()=>{
    db?.close();
    restored?.close();
    rmSync(dir,{recursive:true,force:true});
  });
  const file=join(dir,"test.sqlite");
  db=binding(file);
  assert.equal((await call(db,"/api/status")).data.projects,0);
  const writes=await Promise.all([call(db,"/api/write",sample),call(db,"/api/write",sample)]);
  assert.ok(writes.every(w=>w.res.ok),JSON.stringify(writes.map(w=>w.data)));
  assert.equal(writes.filter(w=>w.data.repeated).length,1);
  assert.equal((await call(db,"/api/write",{...sample,ideas:[]})).res.status,409);
  const initial=(await call(db,"/api/state")).data;
  assert.equal(initial.projects.length,2);
  const id=initial.projects.find(p=>p.githubId==="90898989").id;
  const changed=await call(db,"/api/write",{schemaVersion:1,requestId:"qa-2",projects:[
    {repo:"test-qa/example-renamed",githubId:"90898989",stars:15,forks:5,score:91,watched:true,observedAt:past},
  ],ideas:[{id:"qa-idea",status:"candidate"}]});
  assert.ok(changed.res.ok,JSON.stringify(changed.data));
  const alias=await call(db,"/api/write",{schemaVersion:1,requestId:"qa-alias",projects:[{repo:"TEST-QA/EXAMPLE-ONE",summary:"이전 별칭 수정"}]});
  assert.ok(alias.res.ok,JSON.stringify(alias.data));
  assert.equal((await call(db,"/api/write",{schemaVersion:1,requestId:"qa-invalid",projects:[{repo:"test-qa/never-saved"}],
    reports:[{...sample.reports[0],body:"본문 덮어쓰기"}]})).res.status,409);
  const backfill=await call(db,"/api/write",{schemaVersion:1,requestId:"qa-3",projects:[{repo:"test-qa/example-renamed",stars:11,observedAt:"2026-11-15T01:00:00Z"}]});
  assert.ok(backfill.res.ok,JSON.stringify(backfill.data));
  db.close();
  db=undefined;
  db=binding(file,false);
  const detail=await call(db,"/api/projects/"+id);
  assert.ok(detail.res.ok,JSON.stringify(detail.data));
  assert.equal(detail.data.project.repo,"test-qa/example-renamed");
  assert.equal(detail.data.project.stars,15);
  assert.equal(detail.data.project.summary,"이전 별칭 수정");
  assert.equal(detail.data.growth.length,3);
  assert.equal(detail.data.evaluations.length,2);
  assert.equal(detail.data.reports[0].id,"qa-report");
  assert.equal(detail.data.relationHistory.length,1);
  const report=await call(db,"/api/reports/qa-report");
  assert.equal(report.data.body,"한글 본문");
  assert.equal(report.data.linkedProjects[0].id,id);
  assert.match((await call(db,"/projects/"+id)).data,/<html lang="ko"/);
  const backup=(await call(db,"/api/backup")).data;
  assert.equal(backup.tables.projects.length,2);
  assert.equal(backup.tables.idea_revisions.length,2);
  assert.equal((await call(db,"/api/restore",backup)).res.status,409);
  restored=binding(join(dir,"restored.sqlite"));
  assert.equal((await call(restored,"/api/restore",{...backup,checksum:"invalid"})).res.status,400);
  const restoredResult=await call(restored,"/api/restore",backup);
  assert.ok(restoredResult.res.ok,JSON.stringify(restoredResult.data));
  assert.equal((await call(restored,"/api/backup")).data.checksum,backup.checksum);
  const rpc=(method,params={})=>call(restored,"/mcp",{id:1,jsonrpc:"2.0",method,params});
  assert.ok((await rpc("tools/list")).data.result.tools.some(v=>v.name==="radar_write"));
  const status=(await rpc("tools/call",{name:"radar_status"})).data.result;
  assert.equal(JSON.parse(status.content[0].text).projects,2);
  const again=(await rpc("tools/call",{name:"radar_write",arguments:sample})).data.result;
  assert.equal(JSON.parse(again.content[0].text).repeated,true);
  const unauthorized=await worker.fetch(new Request("https://radar.test/api/write",{method:"POST",headers:{origin:"https://untrusted.test","oai-authenticated-user-id":"test-site-identity","oai-authenticated-user-email":testOwner}}),{DB:db,RADAR_OWNER_EMAIL:testOwner});
  assert.equal(unauthorized.status,403);
});

test("서버 필터, 페이지 경계, 보고서 검색, 아이디어·실행 기록과 집계",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  const saved=await call(db,"/api/write",sample);
  assert.ok(saved.res.ok);
  const dashboard=await call(db,"/api/dashboard?days=1");
  assert.ok(dashboard.res.ok, JSON.stringify(dashboard.data));
  assert.equal(dashboard.data.projects,2);
  assert.equal(dashboard.data.insufficient,2);
  assert.equal(dashboard.data.reports.length,1);
  assert.equal(dashboard.data.discovery.length,8);
  const first=(await call(db,"/api/projects?limit=1")).data;
  const second=(await call(db,"/api/projects?limit=1&page=2")).data;
  assert.equal(first.total,2);
  assert.equal(first.hasNext,true);
  assert.equal(second.hasNext,false);
  assert.notEqual(first.items[0].id,second.items[0].id);
  assert.equal((await call(db,"/api/projects?limit=51")).res.status,400);
  assert.equal((await call(db,"/api/projects?limit=1&page=3")).data.total,2);
  assert.equal((await call(db,"/api/projects?view=trending")).data.total,0);
  assert.equal((await call(db,"/api/projects?language=JAVA&minStars=10&minForks=3")).data.total,1);
  assert.equal((await call(db,"/api/projects?language=JAVA&minStars=11")).data.total,0);
  const withReport=(await call(db,"/api/projects?reportFrom=2026-12-06&reportTo=2026-12-06")).data;
  assert.equal(withReport.total,1);
  assert.equal((await call(db,"/api/projects?reportFrom=2026-12-07")).data.total,0);
  const {items:previews}= (await call(db,"/api/reports?view=search&language=JAVA&q=검증용")).data;
  assert.deepEqual(previews.map(r=>r.id),["qa-report"]);
  assert.equal(previews[0].body,undefined);
  assert.equal((await call(db,"/api/reports?view=search&language=Python&q=검증용")).data.items.length,0);
  assert.equal((await call(db,"/api/reports/qa-report")).data.body,"한글 본문");
  const {items,projects}=(await call(db,"/api/ideas?status=pending")).data;
  assert.equal(items[0].projectIds[0],projects[0].id);
  assert.equal((await call(db,"/api/ideas/qa-idea/history")).data.items.length,1);
  assert.equal((await call(db,"/api/relations")).data.items.length,1);
  assert.equal((await call(db,"/api/runs")).data.lastSuccess.id,"qa-run");
});

test("검색 공백과 본문, 연결된 프로젝트의 검색어·필터 조합", async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  const java="qa-search/Java-Bridge", python="qa-search/Python-Scanner";
  const saved=await call(db,"/api/write",{
    schemaVersion:1,requestId:"search-069",
    projects:[
      {repo:java,language:"Java",category:"데이터 처리",summary:"한글 레이더 분석"},
      {repo:python,language:"Python",category:"수집"},
    ],
    reports:[
      {id:"mixed",type:"deep",publishedAt:past,title:"연구 결과",body:"본문 전용 단어",projects:[java,python]},
      {id:"java-only",type:"deep",publishedAt:past,title:"Java Bridge 확인",projects:[java]},
    ],
    ideas:[
      {id:"java-idea",title:"통합 연구",type:"application",projects:[java]},
      {id:"python-idea",title:"통합 연구",type:"application",projects:[python]},
    ],
  });
  assert.equal(saved.res.status,200,JSON.stringify(saved.data));
  const find=async(path,filters)=>{
    const response=await call(db,path+"?"+new URLSearchParams(filters));
    assert.equal(response.res.status,200,JSON.stringify(response.data));
    return response.data.items.map(x=>x.repo??x.id).sort();
  };
  assert.deepEqual(await find("/api/projects",{q:"  jAVA-brid  ",language:"JAVA",category:"데이터"}),[java]);
  assert.deepEqual(await find("/api/projects",{q:"한글   레이더",language:"Java"}),[java]);
  assert.deepEqual(await find("/api/projects",{q:"한글 레이더",language:"Python"}),[]);
  assert.deepEqual(await find("/api/reports",{q:"본문 전용"}),["mixed"]);
  assert.deepEqual(await find("/api/reports",{view:"search",q:"Python-Scan",language:"Java"}),[]);
  assert.deepEqual(await find("/api/reports",{view:"search",q:"파이썬",language:"Java"}),[]);
  assert.deepEqual(await find("/api/reports",{view:"search",q:"jAVA-BRID",language:"Java"}),["java-only","mixed"]);
  assert.deepEqual(await find("/api/ideas",{q:"통합   연구",type:"application",language:"Java",category:"데이터"}),["java-idea"]);
  assert.deepEqual(await find("/api/ideas",{q:"python-scan",language:"Java"}),[]);
  assert.deepEqual(await find("/api/ideas",{q:"python-scan",type:"application"}),["python-idea"]);
});

test("공개 보고서의 신규 저장에서 운영 기록과 인증 자료를 거부한다",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  const report={id:"safe-public-report",type:"deep",publishedAt:past,title:"공개 기술 분석",
    summary:"24시간·7일 표본과 원본 릴리스를 대조했다.",
    body:"브라우저 워커 재기동과 반복 실행을 비교했다. 공개 CI는 매시 정각 예약 실행을 지원하며 테스트에서 GitHub API를 12회 요청했다. 예시 스키마의 publication: pending 필드와 requestId의 중복 방지를 설명했다. 표본 부족으로 성장률은 보류했다.",
    sources:[{label:"프로젝트 원문",url:"https://github.com/example/repo"}]};
  const unsafe=[
    {body:"조사 방법\n\n직전 정상 예약 회차를 이어 분석했다."},
    {summary:"운영 증거: 재전송 결과 repeated:true"},
    {title:"schedulerRunId: test-internal-run"},
    {body:"GitHub 커넥터 12회, 웹 검색 도구 호출 3회."},
    {body:"**자동화 기록**\n저장 결과는 관리자 기록을 참고."},
    {body:"GitHub 커넥터를 총 39번 호출했고 별도 자료를 대조했다."},
    {body:"운영 자동화 전체 실행 시간은 측정값으로 기록했다."},
    {body:"예약·수동 회차 반영 후 저장 결과를 대조했다."},
    {body:"저장 전 기준선은 기존 운영 자료다."},
    {body:"요청 식별자 = synthetic-run"},
    {body:"Work scheduler log: retry required"},
    {summary:"[예약 회차 상태]\n실행 결과를 이전 회차와 대조했다."},
    {body:"기존 자동화의 한국 시간 매시 정각 예약을 확인했다."},
    {sources:[{label:"실행 원본",url:"https://chatgpt.com/c/test-private-run"}]},
    {sources:[{label:"원본",url:"https://example.org/source?access_token=synthetic-secret"}]},
  ];
  for (const [index,change] of unsafe.entries()) {
    const id="blocked-report-"+index;
    const payload={schemaVersion:1,requestId:id,reports:[{...report,id,...change}]};
    const response=await call(db,"/api/write",payload);
    assert.equal(response.res.status,400,id);
    assert.doesNotMatch(JSON.stringify(response.data),/synthetic-secret|test-internal-run/);
    assert.equal((await call(db,"/api/reports/"+id,undefined,null)).res.status,404);
  }
  const payload={schemaVersion:1,requestId:"blocked-mcp-report",reports:[{...report,body:"requestId = synthetic-run"}]};
  const mcp=(await call(db,"/mcp",{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"radar_write",arguments:payload}})).data;
  assert.equal(mcp.result.isError,true);
  assert.equal((await call(db,"/api/write",{schemaVersion:1,requestId:"publish-safe",reports:[report]})).res.status,200);
  for (const viewer of [null,testOwner]) {
    const detail=await call(db,"/api/reports/"+report.id,undefined,viewer);
    assert.equal(detail.data.body,report.body);
    assert.deepEqual(detail.data.sources,report.sources);
  }
});

test("동일 길이로 변경된 기존 보고서를 모든 공개 조회에서 제외하고 소유자 원본을 보존한다",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  const privateText="SYNTHETIC-OPERATION-ONLY";
  const body=privateText+" ".repeat(904-privateText.length);
  const sources=[{label:"공개 출처",url:"https://github.com/example/public"}];
  const daily={id:"daily-20261207",type:"daily",publishedAt:"2026-12-07T06:00:13.000Z",
    title:"공개 연구",summary:"자료 범위",body,sources,projects:[]};
  const admin={...daily,id:"phase04-integration-20261207",publishedAt:"2026-12-07T06:07:23.550Z",summary:privateText};
  const repo=sample.projects[0].repo;
  const saved=await call(db,"/api/write",{...sample,requestId:"report-linked"});
  assert.equal(saved.res.status,200);
  const project=(await call(db,"/api/projects?repo="+encodeURIComponent(repo))).data.items[0];
  for(const report of [daily,admin]){
    db.prepare("INSERT INTO reports VALUES (?,?,?)").bind(report.id,report.publishedAt,JSON.stringify(report)).run();
    db.prepare("INSERT INTO report_projects VALUES (?,?)").bind(report.id,project.id).run();
  }
  for(const viewer of [null,testOwner]){
    const detail=await call(db,"/api/reports/"+daily.id,undefined,viewer);
    assert.equal(detail.res.status,404);
    assert.doesNotMatch(JSON.stringify(detail.data),new RegExp(privateText));
    const list=await call(db,"/api/reports",undefined,viewer);
    assert.deepEqual(list.data.items.map(r=>r.id),["qa-report"]);
    const overview=(await call(db,"/api/overview",undefined,viewer)).data;
    assert.equal(overview.counts.reports,1);
    assert.deepEqual(overview.reports.map(r=>r.id),["qa-report"]);
    assert.ok(!JSON.stringify(overview).includes(privateText));
    const linked=await call(db,"/api/projects/"+project.id,undefined,viewer);
    assert.deepEqual(linked.data.reports.map(r=>r.id),["qa-report"]);
    for (const suffix of ["","&view=search","&view=workspace","&view=archive"]){
      const found=(await call(db,"/api/reports?q="+privateText+suffix,undefined,viewer)).data;
      assert.equal(found.items.length,0);
      if (suffix.includes("archive")) assert.equal(found.total,0);
    }
    const filtered=await call(db,"/api/reports?view=archive&project="+project.id,undefined,viewer);
    assert.equal(filtered.data.total,1);
  }
  assert.equal((await call(db,"/api/backup",undefined,null)).res.status,403);
  const backup=await call(db,"/api/backup");
  assert.equal(backup.res.status,200);
  assert.ok(backup.data.tables.reports.some(row=>row.id===daily.id&&JSON.parse(row.data).body===body));
});

test("공개 통합 대시보드는 저장된 공개 지표만 표시하고 운영 권한을 열지 않는다",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  t.mock.timers.enable({apis:["Date"],now:new Date("2026-12-07T06:00:00Z")});
  const get=async path=>{
    const {res,data}=await call(db,path,undefined,null);
    assert.equal(res.status,200,JSON.stringify(data));
    return data;
  };
  const absent=await get("/api/overview");
  assert.deepEqual(absent.counts,{projects:0,foundToday:0,reports:0,ideas:0});
  for(const key of ["categories","reports","ideas","priority","trending","relations"]) assert.deepEqual(absent[key],[]);
  assert.ok((await call(db,"/api/write",{...sample,projects:[
    {...sample.projects[0],observedAt:new Date().toISOString(),discoveredAt:new Date().toISOString(),priority:true,watched:true,stars:12},
    {...sample.projects[1],discoveredAt:monthAgo},
  ]})).res.ok);
  const result=await get("/api/overview?days=1");
  assert.deepEqual(result.counts,{projects:2,foundToday:1,reports:1,ideas:1});
  assert.equal(result.discovery.length,8);
  assert.equal(result.discovery.reduce((sum,item)=>sum+(item.value??0),0),1);
  assert.equal(result.discovery.at(-1).value,null);
  assert.deepEqual(result.categories.map(v=>v.category),["분석","자동화"]);
  assert.deepEqual(result.priority.map(v=>v.repo),[sample.projects[0].repo]);
  assert.equal(result.reports[0].id,sample.reports[0].id);
  assert.equal(result.ideas[0].id,sample.ideas[0].id);
  assert.equal(result.relations[0].title,sample.relations[0].title);
  assert.deepEqual(result.trending,[]);
  assert.doesNotMatch(JSON.stringify(result),/qa-run|dataStatus|watched|한글 본문/);
  const page=await get("/overview");
  assert.match(page,/href="\/overview"/);
  assert.doesNotMatch(page,/data-radar-owner/);
  for(const path of ["/api/dashboard","/api/runs","/api/database","/api/backup"]){
    assert.equal((await call(db,path,undefined,null)).res.status,403);
  }
});

test("성장 기간 메타데이터, 2시간 경계, 0과 관측 부족을 구별", async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  t.mock.timers.enable({apis:["Date"],now:new Date("2026-12-07T06:00:00Z")});
  const make=(requestId,observedAt,stars,forks)=>call(db,"/api/write",{schemaVersion:1,requestId,
    projects:[{repo:"qa/growth",firstPublicAt:"2026-10-01T01:00:00Z",observedAt,stars,forks}]});
  assert.ok((await make("baseline","2026-12-06T03:00:00Z",10,null)).res.ok);
  assert.ok((await make("now","2026-12-07T04:00:00Z",10,2)).res.ok);
  const before=(await call(db,"/api/projects?view=trending&days=1")).data;
  assert.deepEqual(before.items[0].growth.stars,{delta:0,baselineAt:"2026-12-06T03:00:00.000Z",
    observedAt:"2026-12-07T04:00:00.000Z",intervalMs:25*3600000,expiresAt:"2026-12-07T06:00:00.000Z"});
  assert.equal(before.items[0].growth.forks,null);
  assert.equal((await call(db,"/api/dashboard")).data.increasing,0);
  t.mock.timers.tick(1);
  assert.equal((await call(db,"/api/projects?view=trending&days=1")).data.items[0].growth.stars,null);
});

test("평가·보고서 판본·아이디어 키·결합 방식과 실행 출처 보존",async t=>{
  const db=binding(":memory:");
  t.after(()=>db.close());
  assert.ok((await call(db,"/api/write",sample)).res.ok);
  const write=(requestId,value)=>call(db,"/api/write",{schemaVersion:1,requestId,...value});
  const project=sample.projects[0].repo;
  const weights={technical:15,growth:15,application:15,monetization:20,soloFit:15,differentiation:10,licenseMaintenance:10};
  const evaluationItems=Object.fromEntries(Object.entries(weights).map(([key,score])=>[key,{score,reason:"검증 근거",status:"verified"}]));
  const complete=await write("full",{projects:[{repo:project,evaluationItems,score:100}]});
  assert.ok(complete.res.ok,JSON.stringify(complete.data));
  const projectId=(await call(db,"/api/projects?repo="+encodeURIComponent(project))).data.items[0].id;
  const detail=()=>call(db,"/api/projects/"+projectId);
  assert.equal((await detail()).data.project.evaluation.grade,"S");
  assert.equal((await write("invalid",{projects:[{repo:project,evaluationItems,score:99}]})).res.status,400);
  assert.ok((await write("partial",{projects:[{repo:project,evaluationItems:{technical:evaluationItems.technical}}]})).res.ok);
  const partial=(await detail()).data.project;
  assert.equal(partial.score,null);
  assert.equal(partial.evaluation.items.growth.score,null);
  const report={...sample.reports[0],logicalKey:"topic",id:"v1"};
  assert.ok((await write("v1",{reports:[report]})).res.ok);
  assert.equal((await write("v2-duplicate",{reports:[{...report,id:"v2"}]})).res.status,409);
  assert.ok((await write("v2",{reports:[{...report,id:"v2",revisionOf:"v1",publishedAt:"2026-12-07T01:00:00Z"}]})).res.ok);
  assert.equal((await call(db,"/api/reports/v1")).data.body,report.body);
  const idea={...sample.ideas[0],logicalKey:"idea-topic"};
  assert.ok((await write("key",{ideas:[idea]})).res.ok);
  assert.equal((await write("duplicate-idea",{ideas:[{...idea,id:"other-id"}]})).res.status,409);
  const combination={...sample.relations[0],title:"또 다른 결합"};
  assert.ok((await write("options",{relations:[combination]})).res.ok);
  const options=(await detail()).data.relations.map(x=>x.title);
  assert.ok(options.includes(combination.title));
  assert.ok(options.includes(sample.relations[0].title));
  assert.equal((await call(db,"/api/projects/"+projectId+"?optionsPage=2&limit=1")).data.relations.length,1);
  const run={...sample.runs[0],id:"scheduled",trigger:"scheduled",schedulerRunId:"scheduler-1",
    scheduledFor:"2026-12-07T00:00:00Z",startedAt:"2026-12-06T23:59:00Z",publication:"no_update",newCount:0};
  assert.ok((await write("source",{runs:[run]})).res.ok);
  const stored=(await call(db,"/api/runs")).data.runs.items.find(r=>r.id==="scheduled");
  assert.equal(stored.schedulerRunId,"scheduler-1");
  assert.equal(stored.publication,"no_update");
  assert.equal(stored.newCount,0);
});

test("Phase 06 홈과 운영 화면, 캐시된 원본 자산, 연구 미리보기와 검색 계약", async t => {
  const db = binding(":memory:");
  t.after(() => db.close());
  const home = await call(db,"/");
  assert.match(home.data,/id="discovery"/);
  assert.match(home.data,/id="research"/);
  assert.match(home.data,/id="workspace"/);
  assert.match(home.data,/id="intro"/);
  assert.match(home.data,/src="\/phase64-home\.js"/);
  assert.match(home.data,/href="\/phase64-scenes\.css"/);
  assert.match(home.data,/data-scene="intro"/);
  const scenes = await call(db,"/phase64-scenes.js");
  assert.equal(scenes.res.status,200);
  const intro = await call(db,"/phase64-intro.js");
  assert.equal(intro.res.status,200);
  assert.match(home.data,/src="\/phase64-home.js"/);
  assert.match(home.data,/class="layout front-app" hidden>/);
  assert.match(home.data,/id="intro" class="phase64-intro" tabindex="-1">/);
  for (const path of ["/dashboard","/reports/qa-report","/operations","/search"]) {
    const shell = await call(db,path);
    assert.match(shell.data,/src="\/phase64-home.js"/);
    assert.match(shell.data,/phase64-scenes\.css/);
    assert.match(shell.data,/class="layout front-app">/);
  }
  const image = await worker.fetch(new Request("https://radar.test/shore.webp"),{DB:db});
  assert.equal(image.headers.get("content-type"),"image/webp");
  assert.equal(new TextDecoder().decode(new Uint8Array(await image.arrayBuffer()).slice(8,12)),"WEBP");
  const cached = await worker.fetch(new Request("https://radar.test/shore.webp",{
    headers:{"if-none-match":image.headers.get("etag")},
  }),{DB:db});
  assert.equal(cached.status,304);

  const seeded = await call(db,"/api/write",{
    ...sample,projects:sample.projects.map((p,i)=>i===0?{
      ...p,priority:true,scoreReason:"검증한 평가 근거",modules:"공용 모듈",
    }:p),reports:sample.reports.map(r=>({...r,summary:"저장한 연구 결론"})),
  });
  assert.ok(seeded.res.ok,JSON.stringify(seeded.data));
  const priority = await call(db,"/api/projects?priority=1&limit=5");
  assert.equal(priority.data.total,1);
  assert.equal(priority.data.items[0].scoreReason,"검증한 평가 근거");
  const regular = await call(db,"/api/projects");
  assert.equal(regular.data.items.find(p=>p.repo==="test-qa/example-one").scoreReason,undefined);
  const reports = await call(db,"/api/reports?view=workspace&limit=6");
  assert.equal(reports.data.items[0].summary,"저장한 연구 결론");
  assert.equal(reports.data.items[0].body,undefined);
  assert.equal(reports.data.items[0].linkedProjects[0].repo,"test-qa/example-one");
  const oldReports = await call(db,"/api/reports");
  assert.equal(oldReports.data.items[0].linkedProjects,undefined);
  const relations = await call(db,"/api/relations?view=research&limit=3");
  assert.equal(relations.data.items[0].title,"검증용 결합");
  assert.equal(relations.data.projects.find(p=>p.repo==="test-qa/example-one").modules,"공용 모듈");
  const ideas = await call(db,"/api/ideas?q="+encodeURIComponent("검증용"));
  assert.deepEqual(ideas.data.items.map(i=>i.id),["qa-idea"]);
  const noIdeas = await call(db,"/api/ideas?q="+encodeURIComponent("없는 내용"));
  assert.deepEqual(noIdeas.data.items,[]);
});

test("공개 열람과 소유자 관리 권한을 서버에서 분리", async t => {
  const db = binding(":memory:");
  t.after(() => db.close());
  assert.equal((await call(db,"/api/write",sample)).res.status,200);
  const initial=(await call(db,"/api/backup")).data.checksum;
  for (const visitor of [null,"visitor@example.test"]) {
    const home=await call(db,"/",undefined,visitor);
    assert.equal(home.res.status,200);
    assert.doesNotMatch(home.data,/<html lang="ko" data-radar-owner/);
    assert.equal((await call(db,"/api/projects",undefined,visitor)).res.status,200);
    assert.equal((await call(db,"/api/reports/qa-report",undefined,visitor)).res.status,200);
    for (const path of ["/api/backup","/api/database","/api/state","/api/runs","/api/status","/api/projects?view=watchlist","/api/reports?view=search&watch=yes","/api/ideas?watch=yes","/integration.md"]) {
      assert.equal((await call(db,path,undefined,visitor)).res.status,403,path);
    }
    assert.equal((await call(db,"/api/write",sample,visitor)).res.status,403);
    assert.equal((await call(db,"/api/restore",{},visitor)).res.status,403);
    const result=await call(db,"/mcp",{id:1,jsonrpc:"2.0",method:"tools/call",params:{name:"radar_write",arguments:sample}},visitor);
    assert.equal(result.data.result.isError,true);
    assert.equal(JSON.parse(result.data.result.content[0].text).status,403);
    assert.equal((await call(db,"/dashboard",undefined,visitor)).res.status,visitor ? 403 : 302);
    const admin=await call(db,"/database",undefined,visitor);
    assert.equal(admin.res.status,visitor ? 403 : 302);
    if (!visitor) assert.match(admin.res.headers.get("location"),/return_to=%2Fdatabase/);
  }
  assert.equal((await call(db,"/api/backup")).data.checksum,initial);
  assert.match((await call(db,"/dashboard")).data,/<html lang="ko" data-radar-owner/);
  assert.match((await call(db,"/database")).data,/<html lang="ko" data-radar-owner/);
  assert.equal((await worker.fetch(new Request("https://radar.test/api/backup",{headers:{"oai-authenticated-user-email":testOwner}}),{DB:db,RADAR_OWNER_EMAIL:testOwner})).status,403);
});

test("DB 관리 집계와 전체 백업의 격리 복구를 원문과 대조한다",async t=>{
  const db=binding(":memory:");
  const dir=mkdtempSync(join(tmpdir(),"radar-backup-test-"));
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const reportBody="긴 한글 원문 ".repeat(8_000)+"끝 표시";
  const payload={...sample,reports:[{...sample.reports[0],body:reportBody}]};
  assert.equal((await call(db,"/api/write",payload)).res.status,200);
  const overview=await call(db,"/api/database");
  assert.equal(overview.res.status,200);
  assert.match(overview.res.headers.get("cache-control"),/no-store/);
  assert.equal(overview.data.version,1);
  assert.ok(overview.data.lastWriteAt);
  const backup=await call(db,"/api/backup");
  assert.match(backup.res.headers.get("content-disposition"),/attachment/);
  assert.equal(JSON.parse(backup.data.tables.reports[0].data).body,reportBody);
  assert.deepEqual(Object.fromEntries(overview.data.tables.map(row=>[row.name,row.count])),
    Object.fromEntries(Object.entries(backup.data.tables).map(([name,rows])=>[name,rows.length])));
  assert.doesNotMatch(JSON.stringify(overview.data),/끝 표시|qa-report|example-one/);
  const file=join(dir,"opensource-radar-backup.json");
  const verify=()=>spawnSync(process.execPath,[fileURLToPath(new URL("../scripts/verify-backup.mjs",import.meta.url)),file],
    {encoding:"utf8"});
  writeFileSync(file,JSON.stringify(backup.data));
  const good=verify();
  assert.equal(good.status,0,good.stderr);
  const checked=JSON.parse(good.stdout);
  assert.equal(checked.verified,true);
  assert.equal(checked.integrityOk,true);
  assert.equal(checked.foreignKeysOk,true);
  assert.deepEqual(checked.tables.find(row=>row.name==="reports"),{name:"reports",expected:1,restored:1,matches:true});
  assert.doesNotMatch(good.stdout,/끝 표시|qa-report/);
  const historyScript=fileURLToPath(new URL("../scripts/backup-history.mjs",import.meta.url));
  const historyEnv={...process.env,RADAR_BACKUP_HISTORY_DIR:join(dir,"history")};
  const history=(...args)=>spawnSync(process.execPath,[historyScript,...args],{env:historyEnv,encoding:"utf8"});
  const unverified=history("--register",file);
  assert.equal(unverified.status,0,unverified.stderr);
  assert.equal(JSON.parse(unverified.stdout).status,"unverified");
  const execute=promisify(execFile);
  const duplicate=await Promise.all([1,2].map(()=>execute(process.execPath,[historyScript,file],{env:historyEnv})));
  for (const result of duplicate) {
    const recorded=JSON.parse(result.stdout);
    assert.equal(recorded.status,"verified");
    assert.equal(recorded.fileSha256,checked.fileSha256);
    assert.equal(recorded.dataChecksum,backup.data.checksum);
    assert.deepEqual(recorded.verification.tables,checked.tables);
  }
  assert.equal(JSON.parse(history("--register",file).stdout).status,"verified");
  assert.equal(JSON.parse(history().stdout).length,1);
  backup.data.tables.reports[0].data=backup.data.tables.reports[0].data.replace("끝 표시","변조됨");
  writeFileSync(file,JSON.stringify(backup.data));
  const bad=verify();
  assert.equal(bad.status,1);
  assert.match(bad.stderr,/무결성/);
  assert.doesNotMatch(bad.stderr,/변조됨/);
  const invalid=history(file);
  assert.equal(invalid.status,1);
  assert.equal(JSON.parse(invalid.stdout).status,"invalid");
  const missing=history(join(dir,"missing.json"));
  assert.equal(missing.status,1);
  assert.equal(JSON.parse(missing.stdout).status,"failed");
  const listed=history();
  assert.equal(listed.status,0,listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout).map(row=>row.status).sort(),["failed","invalid","verified"]);
  assert.doesNotMatch(listed.stdout,/끝 표시|변조됨|qa-report|missing\.json/);
});

test("연구 흐름은 기록한 방향을 반환하고 공개 보관함의 공통 틀을 유지", async t => {
  const db=binding(":memory:");
  t.after(()=>db.close());
  const seeded=await call(db,"/api/write",sample);
  assert.equal(seeded.res.status,200);
  const projects=(await call(db,"/api/projects")).data.items;
  const [source,target]=[...projects].sort((a,b)=>b.id.localeCompare(a.id));
  const saved=await call(db,"/api/write",{
    schemaVersion:1,requestId:"direction-061",
    relations:[{from:source.repo,to:target.repo,title:"방향 보존 시험",body:"결합 근거"}],
  });
  assert.equal(saved.res.status,200);
  const special=(await call(db,"/api/relations?view=research",undefined,null)).data.items.find(r=>r.title==="방향 보존 시험");
  assert.equal(special.directionKnown,true);
  assert.equal(special.sourceId,source.id);
  assert.equal(special.targetId,target.id);
  const regular=(await call(db,"/api/relations",undefined,null)).data.items.find(r=>r.title==="방향 보존 시험");
  assert.equal(regular.sourceId,undefined);
  for(const path of ["/","/reports","/reports/qa-report","/search","/projects/"+target.id]){
    const response=await call(db,path,undefined,null);
    assert.equal(response.res.status,200,path);
    assert.match(response.data,/연구 보관함 메뉴/);
    assert.doesNotMatch(response.data,/workspace-rail -->/);
  }
});
