import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import worker from "../dist/server/index.js";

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
async function call(DB,path,input) {
  const req=new Request("https://radar.test"+path,input===undefined?undefined:{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)});
  const res=await worker.fetch(req,{DB});
  return {res,data:res.headers.get("content-type")?.includes("application/json")?await res.json():await res.text()};
}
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
test("자료 입력, 동시성, 재접속, 이력 보존, 보고서 보호, 초기 복구와 MCP",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"radar-test-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,"test.sqlite");
  let db=binding(file);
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
  db.close(); db=binding(file,false);
  t.after(()=>db.close());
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
  const restored=binding(join(dir,"restored.sqlite"));
  t.after(()=>restored.close());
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
  const unauthorized=await worker.fetch(new Request("https://radar.test/api/write",{method:"POST",headers:{origin:"https://untrusted.test"}}),{DB:db});
  assert.equal(unauthorized.status,403);
});
