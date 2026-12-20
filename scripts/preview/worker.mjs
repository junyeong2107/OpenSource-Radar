import app from './radar-build.mjs';
import {fixture} from './preview-fixture.mjs';

const owner='radar-preview-seed@example.test';
const reads=new Set(['/api/overview','/api/projects','/api/relations','/api/reports','/api/ideas']);
const pages=new Set(['/','/overview','/search','/technical','/applications','/combinations','/monetization','/ideas','/reports','/new','/trending','/underrated']);
const files=/^\/(?:phase64[a-z.-]*\.(?:js|css)|(?:radar|export)\.js|(?:radar|workspace)\.css|icon\.svg)$/;
const detail=/^\/(?:api\/)?(?:projects|reports)\/[^/]+$/;
let ready;

function seed(env){
  return app.fetch(new Request('https://radar-preview.invalid/api/write',{
    method:'POST',headers:{'content-type':'application/json','oai-authenticated-user-email':owner,'oai-authenticated-user-id':'radar-preview-seed'},body:JSON.stringify(fixture),
  }),env).then(response=>{if(!response.ok)throw Error(`Preview seed HTTP ${response.status}`);});
}

export default {async fetch(request,{PREVIEW_DB,REVIEW_COMMIT}){
  const url=new URL(request.url), path=url.pathname;
  const headers={'cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-radar-review-commit':REVIEW_COMMIT??'local'};
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers});
  if(!(reads.has(path)||pages.has(path)||files.test(path)||detail.test(path)))return new Response(null,{status:404,headers});
  if(!PREVIEW_DB)return new Response(null,{status:503,headers});
  const env={DB:PREVIEW_DB,RADAR_OWNER_EMAIL:owner};
  try{await (ready??=seed(env));}catch{ready=undefined;return new Response('Preview data unavailable',{status:503,headers});}
  const raw=await app.fetch(new Request(url,{method:request.method}),env);
  const response=new Response(raw.body,raw);
  for(const [name,value] of Object.entries(headers))response.headers.set(name,value);
  return response;
}};
