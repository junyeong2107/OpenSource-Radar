import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const base=new URL(process.env.RADAR_REVIEW_URL??'http://127.0.0.1:8871').origin;
const baseline=process.env.RADAR_DIAGRAM_BASELINE;
const out=process.env.RADAR_REVIEW_DIR??'dist/diagram-layout';
const label=process.env.RADAR_REVIEW_LABEL??'after';
const browser=await chromium.launch({channel:process.env.RADAR_REVIEW_CHANNEL||'chrome'});
const viewTypes=['flow','relationships','combination','application'];
const profiles={desktop:{width:1440,height:900},tablet:{width:768,height:850},mobile:{width:390,height:844}};
await mkdir(out,{recursive:true});

async function verifyDiagram(page,result,profile,type) {
  const stats=await page.locator('.graph-world').evaluate(world=>{
    const boxes=selector=>[...world.querySelectorAll(selector)].map(element=>element.getBoundingClientRect());
    const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.75 &&
      Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.75;
    const labels=boxes('.graph-wire-label rect');
    const nodes=boxes('.graph-node');
    const cropped=[...world.querySelectorAll('.graph-wire-label')].filter(label=>{
      const box=label.querySelector('rect').getBoundingClientRect();
      const text=label.querySelector('text').getBoundingClientRect();
      return text.left<box.left-1 || text.right>box.right+1 || text.top<box.top-1 || text.bottom>box.bottom+1;
    }).length;
    const rotations=[...world.querySelectorAll('.graph-wire-label')].filter(label=>/rotate/i.test(label.getAttribute('transform')??'')).length;
    const labelTitles=[...world.querySelectorAll('.graph-wire-label text')].map(text=>text.textContent);
    return {labels:labels.length,nodes:nodes.length,cropped,rotations,labelTitles,
      nodeHits:labels.filter(label=>nodes.some(node=>overlaps(label,node))).length,
      labelHits:labels.filter((label,i)=>labels.slice(i+1).some(other=>overlaps(label,other))).length};
  });
  for(const key of ['rotations','nodeHits','labelHits','cropped']) {
    if(stats[key]) result.failures.push(`${profile}:${type} ${key}=${stats[key]}`);
  }
  return stats;
}

async function capture(base,label) {
  const result={browser:browser.version(),profiles:{},failures:[]};
  try {
    for(const [profile,viewport] of Object.entries(profiles)){
      const context=await browser.newContext({viewport,reducedMotion:'reduce'});
      try {
        const page=await context.newPage();
        await page.goto(base+'/#research',{waitUntil:'domcontentloaded'});
        const graph=page.locator('[data-graph-viewport][data-lab-drawn]');
        await graph.waitFor();
        await page.waitForFunction(()=>performance.getEntriesByName('radar-research-details','mark').length>0);
        await page.evaluate(()=>document.fonts.ready);
        result.profiles[profile]={};
        for(const type of viewTypes){
          await page.locator('[data-research-type]').selectOption(type);
          await graph.waitFor();
          const info=await verifyDiagram(page,result,profile,type);
          assert.ok(info.labels>0&&info.nodes>0,[profile,type].join('/'));
          result.profiles[profile][type]=info;
          await graph.scrollIntoViewIfNeeded();
          await page.screenshot({path:join(out,`${label}-${profile}-${type}.png`)});
          const selected=page.locator('[data-graph-edge]').first();
          await selected.press('Enter');
          assert.equal(await selected.getAttribute('aria-pressed'),'true');
        }
        const stress=await page.evaluate(async()=>{
          const {renderGraph}=await import('/phase64-graph.js');
          const root=document.querySelector('[data-research-graph]');
          const shared='기록된 한글 기술 인터페이스와 장기 운용 지표의 연결 설명';
          const graph=renderGraph(root,{
            nodes:[{id:'a',title:'example-organization/supremely-long-korean-research-repository-name',kind:'project',column:0,row:0},
              {id:'b',title:'두 번째 노드',kind:'project',column:0,row:1},
              {id:'c',title:'세 번째 노드',kind:'project',column:1,row:0}],
            edges:[{id:'a-b',from:'a',to:'b',label:shared,directed:true},{id:'a-c',from:'a',to:'c',label:shared+' 추가 구간'}],
          },()=>{});
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const first=root.querySelector('[data-graph-node="a"]');
          const caption=root.querySelector('[data-graph-edge="a-b"] .graph-wire-label');
          window.radarTestDispose=graph.dispose;
          return {ownerAndRepository:first.querySelector('.graph-project-owner')?.textContent==='example-organization'&&
            first.querySelector('.graph-project-name')?.textContent==='supremely-long-korean-research-repository-name',
            fullCaption:caption.querySelector('text').textContent.replaceAll(' ','')===shared.replaceAll(' ','')};
        });
        result.profiles[profile].stress=await verifyDiagram(page,result,profile,'stress');
        if(!stress.ownerAndRepository)result.failures.push(`${profile}:stress long project title not separated`);
        if(!stress.fullCaption)result.failures.push(`${profile}:stress long caption clipped or truncated`);
        await graph.scrollIntoViewIfNeeded();
        await page.screenshot({path:join(out,`${label}-${profile}-long-labels.png`)});
        await page.emulateMedia({reducedMotion:'no-preference'});
        const cancelled=await page.evaluate(async()=>{
          const svg=document.querySelector('.graph-wires');
          svg.style.animation='graph-node-in 12s linear both';
          await new Promise(resolve=>requestAnimationFrame(resolve));
          const active=svg.getAnimations()[0];
          window.radarTestDispose();
          delete window.radarTestDispose;
          return Boolean(active && active.playState==='idle');
        });
        if(!cancelled)result.failures.push(`${profile}:stress detached SVG animation remained active`);
      }finally{await context.close();}
    }
  }finally{
    await writeFile(join(out,`${label}-diagram-layout.json`),JSON.stringify(result,null,2));
  }
  return result;
}

try{
  if(baseline)await capture(new URL(baseline).origin,'before');
  assert.deepEqual((await capture(base,label)).failures,[]);
}finally{await browser.close();}
