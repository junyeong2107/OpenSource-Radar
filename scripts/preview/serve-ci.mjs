import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../../dist/review-worker/worker.mjs';
import app from '../../dist/server/index.js';
import {seedArchive} from './archive-fixture.mjs';

const database = new DatabaseSync(':memory:', {enableForeignKeyConstraints:true});
database.exec(readFileSync(new URL('../../drizzle/0000_radar.sql', import.meta.url), 'utf8'));
function prepare(sql,args=[]) {
  const execute = () => {
    const statement=database.prepare(sql);
    const parameters=sql.includes('?1')?[{'1':args[0]}]:args;
    return statement.columns().length?{results:statement.all(...parameters)}:{results:[],...statement.run(...parameters)};
  };
  return {bind:(...values)=>prepare(sql,values),all:async()=>execute(),first:async()=>execute().results[0]??null,run:execute};
}
const env = {REVIEW_COMMIT:process.env.GITHUB_SHA ?? process.env.RADAR_REVIEW_COMMIT, PREVIEW_DB:{prepare,async batch(statements){
  database.exec('BEGIN IMMEDIATE');
  try {
    const results=statements.map(statement=>statement.run());
    database.exec('COMMIT');
    return results;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}}};
if (process.env.RADAR_ARCHIVE_REVIEW==="1") {
  const owner="archive-owner@example.test";
  await seedArchive(async payload=>{
    const response=await app.fetch(new Request("https://archive-test.invalid/api/write",{
      method:"POST", headers:{"content-type":"application/json","oai-authenticated-user-id":"archive-test","oai-authenticated-user-email":owner},
      body:JSON.stringify(payload),
    }),{DB:env.PREVIEW_DB,RADAR_OWNER_EMAIL:owner});
    if (!response.ok) throw new Error(await response.text());
  },env.PREVIEW_DB);
}
createServer(async (request,response)=>{
  try {
    const result=await worker.fetch(new Request(new URL(request.url,'http://127.0.0.1:8814'),{method:request.method,headers:request.headers}),env);
    response.writeHead(result.status,Object.fromEntries(result.headers));
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch(error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(Number(process.env.RADAR_REVIEW_PORT??8814),'127.0.0.1');
