import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import current from "../dist/server/index.js";

const ref=process.argv[2]??"1e0a03abafab0aa2c2f90a13eff66ca20fe69159";
const sizes=process.argv.slice(3).map(Number);
const baselineSource="const assets = {};\n"+execFileSync("git",["show",ref+":src/worker.js"],{encoding:"utf8"});
const {default:before}=await import("data:text/javascript;base64,"+Buffer.from(baselineSource).toString("base64"));
const schema=readFileSync(new URL("../drizzle/0000_radar.sql",import.meta.url),"utf8");
const now=Date.now();
const at=hours=>new Date(now-hours*3600000).toISOString();
const plans=new Set();

function fixture(size) {
  const sql=new DatabaseSync(":memory:");
  sql.exec(schema);
  const p=sql.prepare("INSERT INTO projects VALUES (?,?,?,?,?)"), g=sql.prepare("INSERT INTO growth VALUES (?,?,?,?)");
  const r=sql.prepare("INSERT INTO reports VALUES (?,?,?)"), l=sql.prepare("INSERT INTO report_projects VALUES (?,?)");
  const a=sql.prepare("INSERT INTO project_aliases VALUES (?,?)");
  sql.exec("BEGIN");
  for(let i=0;i<size;i++) {
    const id="p-"+i, repo="radar-benchmark/example-"+i, reportId="r-"+i;
    p.run(id,String(i+1),repo,at(0),JSON.stringify({id,repo,category:"자동화",language:i%3?"Java":"JavaScript",
      summary:"합성 프로젝트 요약 ".repeat(12),technicalValue:"합성 분석 ".repeat(40),applications:"예제 응용 ".repeat(25),
      firstPublicAt:at(1000+i),discoveredAt:at(i%600),stars:100+i,forks:10,metricsAt:at(0),priority:i%25===0}));
    a.run(repo,id);
    for(const hours of [0,25,175,730]) g.run(id,at(hours),100+i-hours,10);
    r.run(reportId,at(i%600),JSON.stringify({id:reportId,title:"예제 보고서 "+i,summary:"합성 요약 ".repeat(25),
      body:"합성 본문 ".repeat(300),type:"daily",publishedAt:at(i%600),projects:[repo],sources:[]}));
    l.run(reportId,id);
  }
  sql.exec("COMMIT");
  let stats;
  function statement(query,args=[]) {
    const run=()=>{
      const s=sql.prepare(query);
      const results=s.columns().length?s.all(...args):[];
      if (!s.columns().length) s.run(...args);
      stats.returned+=results.length;
      stats.statements++;
      return {results};
    };
    return {query,args,bind:(...args)=>statement(query,args),
      all:async()=>{stats.calls++;return run();},first:async()=>{stats.calls++;return run().results[0]??null;},run};
  }
  const binding={
    prepare:statement,
    batch:async statements=>{
      stats.calls++;
      statements.forEach(s=>{if(stats.explain && /FROM growth/.test(s.query)) for(const row of sql.prepare("EXPLAIN QUERY PLAN "+s.query).all(...s.args)) plans.add(row.detail);});
      sql.exec("BEGIN");
      try {const output=statements.map(s=>s.run());sql.exec("COMMIT");return output;}
      catch(error){sql.exec("ROLLBACK");throw error;}
    },
  };
  async function request(worker,path,input,explain=false) {
    stats={calls:0,statements:0,returned:0,explain};
    const request=new Request("https://radar.test"+path,input?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)}:undefined);
    const start=performance.now();
    const res=await worker.fetch(request,{DB:binding});
    const raw=await res.text();
    const duration=performance.now()-start;
    assert.ok(res.ok,raw);
    return {ms:duration,bytes:Buffer.byteLength(raw),...stats};
  }
  return {sql,request};
}
async function measure(size, label, worker, path, input) {
  const env=fixture(size);
  const samples=[];
  for(let i=0;i<25;i++) {
    const params=input?.(i);
    const result=await env.request(worker,path,params,i===0);
    if(i>=5)samples.push(result);
  }
  env.sql.close();
  samples.sort((a,b)=>a.ms-b.ms);
  const exemplar=samples[10];
  console.log(JSON.stringify({size,label,path,bytes:exemplar.bytes,median_ms:+((samples[9].ms+samples[10].ms)/2).toFixed(2),
    p95_ms:+samples[18].ms.toFixed(2),sql_calls:exemplar.calls,sql_statements:exemplar.statements,rows_returned:exemplar.returned}));
}

for(const size of sizes.length?sizes:[5,100,1000]) {
  await measure(size,"beforeInitial",before,"/api/state");
  await measure(size,"dashboard",current,"/api/dashboard?days=7");
  await measure(size,"projects",current,"/api/projects?language=Java&minStars=100");
  await measure(size,"trending",current,"/api/projects?view=trending&days=1");
  await measure(size,"reports",current,"/api/reports");
  await measure(size,"projectDetail",current,"/api/projects/p-1");
  const write=i=>({schemaVersion:1,requestId:"write-"+i,projects:Array.from({length:Math.min(size,10)},(_,index)=>({
    repo:"radar-benchmark/example-"+index,githubId:String(index+1),watched:i%2===0,
  })),reports:[{id:"added-"+i,type:"deep",publishedAt:at(0),title:"합성 연구 "+i,projects:["radar-benchmark/example-1"]}]});
  await measure(size,"writeBefore",before,"/api/write",write);
  await measure(size,"writeAfter",current,"/api/write",write);
}
console.log(JSON.stringify({node:process.version,baseline:ref,elapsedSamples:20,plans:[...plans]}));
